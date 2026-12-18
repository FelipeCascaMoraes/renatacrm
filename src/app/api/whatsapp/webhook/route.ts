import { after } from "next/server";
import {
  aguardarClienteTerminar,
  entregarRespostaIA,
  esperaResposta,
  registrarFalhaDeEntrega,
  registrarMensagemDaClinica,
  registrarMensagemRecebida,
  responderComIA,
} from "@/lib/atendimento";
import { lerBanco } from "@/lib/store";
import { extrairMensagens, extrairStatus, instanciaDoPayload, instanciaWhatsApp, mostrarDigitando, nomeEvento, tokenWebhookValido } from "@/lib/whatsapp";
import type { MensagemRecebida, StatusEntrega } from "@/lib/whatsapp";

// Webhook da Evolution API. Não exige login: a Evolution chama direto, com ?token=EVOLUTION_WEBHOOK_TOKEN na URL.
export const maxDuration = 60;

/** Eventos da Evolution: responde 200 na hora e processa depois. */
export async function POST(request: Request) {
  if (!tokenWebhookValido(new URL(request.url).searchParams.get("token"))) {
    return new Response("Token inválido", { status: 401 });
  }
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return new Response("JSON inválido", { status: 400 });
  }
  const instancia = instanciaDoPayload(payload);
  if (instancia && instancia !== instanciaWhatsApp()) return new Response("ok", { status: 200 }); // outra instância

  const evento = nomeEvento(payload);
  if (evento === "connection.update") {
    console.log(`[WhatsApp] conexão: ${JSON.stringify((payload as { data?: { state?: string } }).data?.state ?? "")}`);
  }
  const mensagens = extrairMensagens(payload);
  if (mensagens.length) after(() => processar(mensagens));
  const status = extrairStatus(payload);
  if (status.length) after(() => registrarStatus(status));
  return new Response("ok", { status: 200 });
}

/**
 * Grava as mensagens e responde com debounce: espera a cliente parar de escrever
 * (mostrando "digitando…") e só a chamada da última mensagem aciona a IA.
 * Mensagens mandadas em sequência viram uma resposta só.
 */
async function processar(mensagens: MensagemRecebida[]) {
  const ultimas = new Map<string, { mensagemId: string; de: string }>(); // por conversa
  for (const m of mensagens) {
    try {
      if (m.daClinica) {
        await registrarMensagemDaClinica({ telefone: m.de, texto: m.texto, waId: m.waId });
        continue;
      }
      const r = await registrarMensagemRecebida({ telefone: `+${m.de}`, texto: m.texto, nome: m.nome, whatsapp: m.de, waId: m.waId });
      if (r) ultimas.set(r.conversaId, { mensagemId: r.mensagemId, de: m.de }); // null = mensagem repetida
    } catch (e) {
      console.error("[WhatsApp] falha ao registrar mensagem:", e);
    }
  }
  if (!ultimas.size) return;
  const espera = esperaResposta(await lerBanco());
  await Promise.all([...ultimas].map(([conversaId, u]) => responderDepoisDaEspera(conversaId, u.mensagemId, u.de, espera)));
}

async function responderDepoisDaEspera(conversaId: string, mensagemId: string, de: string, espera: number) {
  try {
    if (espera > 0) mostrarDigitando(de, espera * 1000);
    if (!(await aguardarClienteTerminar(conversaId, mensagemId, espera))) return; // chegou outra: ela responde
    mostrarDigitando(de, 20_000); // enquanto a IA pensa; some quando a resposta chega
    const ia = await responderComIA(conversaId);
    if (ia.descartada) return;
    await entregarRespostaIA(conversaId, ia, de);
  } catch (e) {
    console.error("[WhatsApp] falha ao responder:", e);
  }
}

/** Só as falhas viram aviso na conversa; os demais status ficam no log. */
async function registrarStatus(lista: StatusEntrega[]) {
  for (const st of lista) {
    if (st.status !== "ERROR") continue;
    console.warn(`[WhatsApp] mensagem ${st.waId} para ${st.para} não entregue`);
    try {
      await registrarFalhaDeEntrega(st.waId, st.para);
    } catch (e) {
      console.error("[WhatsApp] falha ao registrar status:", e);
    }
  }
}

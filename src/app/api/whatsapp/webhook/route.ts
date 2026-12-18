import { after } from "next/server";
import { alterarBanco } from "@/lib/store";
import { criarMensagem, registrarMensagemRecebida, responderComIA } from "@/lib/atendimento";
import { assinaturaValida, enviarTextoWhatsApp, extrairMensagens, extrairStatus, mesmoTelefone, whatsappConfigurado } from "@/lib/whatsapp";
import type { StatusEntrega } from "@/lib/whatsapp";

// Webhook da API oficial do WhatsApp (Meta). Não exige login: a Meta chama direto.
export const maxDuration = 60;

/** Verificação do webhook: a Meta chama com hub.challenge ao salvar a URL no painel. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const modo = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const desafio = url.searchParams.get("hub.challenge");
  const esperado = process.env.WHATSAPP_VERIFY_TOKEN;
  if (modo === "subscribe" && esperado && token === esperado && desafio) {
    return new Response(desafio, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new Response("Token de verificação inválido", { status: 403 });
}

/** Mensagens recebidas: responde 200 na hora e processa depois (a Meta reenvia se demorar). */
export async function POST(request: Request) {
  const corpo = await request.text();
  if (!assinaturaValida(corpo, request.headers.get("x-hub-signature-256"))) {
    return new Response("Assinatura inválida", { status: 401 });
  }
  let payload: unknown;
  try {
    payload = JSON.parse(corpo);
  } catch {
    return new Response("JSON inválido", { status: 400 });
  }

  const mensagens = extrairMensagens(payload);
  if (mensagens.length) after(() => processar(mensagens));
  const status = extrairStatus(payload);
  if (status.length) after(() => registrarStatus(status));
  return new Response("ok", { status: 200 });
}

async function processar(mensagens: ReturnType<typeof extrairMensagens>) {
  for (const m of mensagens) {
    try {
      const r = await registrarMensagemRecebida({ telefone: `+${m.de}`, texto: m.texto, nome: m.nome, whatsapp: m.de, waId: m.waId });
      if (!r) continue; // mensagem repetida
      const ia = await responderComIA(r.conversaId);
      if (!ia.resposta || !whatsappConfigurado()) continue;
      try {
        await enviarTextoWhatsApp(m.de, ia.resposta);
      } catch (e) {
        const erro = e instanceof Error ? e.message : String(e);
        console.error("[WhatsApp] falha ao enviar resposta da IA:", erro);
        await alterarBanco((b) => {
          const c = b.conversas.find((x) => x.id === r.conversaId);
          c?.mensagens.push(criarMensagem("sistema", `A resposta da IA não foi entregue no WhatsApp (${erro.slice(0, 160)}).`));
        });
      }
    } catch (e) {
      console.error("[WhatsApp] falha ao processar mensagem:", e);
    }
  }
}

/** Avisos de entrega da Meta. Falhas viram mensagem de sistema na conversa da cliente. */
async function registrarStatus(lista: StatusEntrega[]) {
  for (const st of lista) {
    console.log(`[WhatsApp] status ${st.status} para ${st.para}${st.erro ? ` — ${st.erro}` : ""}`);
    if (st.status !== "failed") continue;
    try {
      await alterarBanco((b) => {
        const contato = b.contatos.find((c) => mesmoTelefone(c.whatsapp ?? c.telefone, st.para));
        const conversa = contato && b.conversas.find((c) => c.contatoId === contato.id && c.status !== "encerrada");
        if (!conversa) return;
        conversa.mensagens.push(criarMensagem("sistema", `Mensagem não entregue no WhatsApp: ${st.erro ?? "motivo não informado pela Meta"}.`));
        conversa.naoLidas += 1;
        conversa.atualizadoEm = new Date().toISOString();
      });
    } catch (e) {
      console.error("[WhatsApp] falha ao registrar status:", e);
    }
  }
}

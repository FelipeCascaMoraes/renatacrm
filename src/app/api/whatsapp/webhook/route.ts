import { after } from "next/server";
import { alterarBanco } from "@/lib/store";
import { criarMensagem, registrarMensagemRecebida, responderComIA } from "@/lib/atendimento";
import { assinaturaValida, enviarTextoWhatsApp, extrairMensagens, whatsappConfigurado } from "@/lib/whatsapp";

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

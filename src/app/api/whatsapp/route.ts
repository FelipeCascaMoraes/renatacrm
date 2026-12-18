import { exigirLogin } from "@/lib/firebase-admin";
import { conectar, desconectar, estadoConexao, instanciaWhatsApp, perfilConectado, qrCode, whatsappConfigurado } from "@/lib/whatsapp";

// Status e conexão do WhatsApp (Evolution API), usados na tela de Configurações.

const NAO_CONFIGURADO = "Defina EVOLUTION_API_URL, EVOLUTION_API_KEY e EVOLUTION_WEBHOOK_TOKEN nas variáveis de ambiente.";

/** Estado da conexão. Com ?qr=1 e o WhatsApp desconectado, devolve também o QR code atual. */
export async function GET(request: Request) {
  const negado = await exigirLogin(request);
  if (negado) return negado;
  if (!whatsappConfigurado()) return Response.json({ configurado: false, erro: NAO_CONFIGURADO });
  try {
    const estado = await estadoConexao();
    const resp: Record<string, unknown> = { configurado: true, instancia: instanciaWhatsApp(), estado };
    if (estado === "open") Object.assign(resp, await perfilConectado());
    else if (new URL(request.url).searchParams.get("qr") === "1" && estado !== "inexistente") {
      Object.assign(resp, await qrCode());
    }
    return Response.json(resp);
  } catch (e) {
    return Response.json({ configurado: true, instancia: instanciaWhatsApp(), erro: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}

/** { acao: "conectar" } cria a instância, configura o webhook e devolve o QR code; { acao: "desconectar" } faz logout. */
export async function POST(request: Request) {
  const negado = await exigirLogin(request);
  if (negado) return negado;
  if (!whatsappConfigurado()) return Response.json({ erro: NAO_CONFIGURADO }, { status: 400 });
  const { acao } = (await request.json().catch(() => ({}))) as { acao?: string };
  try {
    if (acao === "conectar") {
      const url = urlWebhook(request);
      if (/\/\/(localhost|127\.|0\.0\.0\.0)/.test(url)) {
        return Response.json({ erro: "A Evolution não alcança localhost. Defina APP_URL com o endereço público do CRM (ou use um túnel, como ngrok)." }, { status: 400 });
      }
      return Response.json(await conectar(url));
    }
    if (acao === "desconectar") {
      await desconectar();
      return Response.json({ ok: true });
    }
    return Response.json({ erro: "Ação inválida" }, { status: 400 });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : String(e) }, { status: 502 });
  }
}

/** Endereço público do webhook: APP_URL, se definido, ou o endereço pelo qual o CRM foi aberto. */
function urlWebhook(request: Request) {
  const origem = (process.env.APP_URL?.trim() || new URL(request.url).origin).replace(/\/+$/, "");
  return `${origem}/api/whatsapp/webhook?token=${encodeURIComponent(process.env.EVOLUTION_WEBHOOK_TOKEN ?? "")}`;
}

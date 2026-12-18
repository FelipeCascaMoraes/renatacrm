import "server-only";
import { createHmac, timingSafeEqual } from "crypto";

// Integração com a API oficial do WhatsApp (Meta Cloud API).
// Variáveis: WHATSAPP_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_VERIFY_TOKEN, WHATSAPP_APP_SECRET.

const VERSAO_GRAPH = process.env.WHATSAPP_GRAPH_VERSION || "v23.0";

export const whatsappConfigurado = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

/** Converte um telefone do CRM para o formato da API (só dígitos, com DDI 55). */
export function paraNumeroWhatsApp(telefone: string) {
  const d = telefone.replace(/\D/g, "");
  return d.length <= 11 ? `55${d}` : d;
}

/**
 * Compara dois telefones brasileiros ignorando formatação, DDI e o nono dígito
 * (a Meta às vezes entrega o número sem o 9 depois do DDD).
 */
export function mesmoTelefone(a: string, b: string) {
  const chave = (t: string) => {
    let d = t.replace(/\D/g, "");
    if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
    if (d.length === 11 && d[2] === "9") d = d.slice(0, 2) + d.slice(3);
    return d;
  };
  const ka = chave(a);
  return ka.length >= 8 && ka === chave(b);
}

/** Envia uma mensagem de texto. Fora da janela de 24h a Meta recusa (é preciso usar template). */
export async function enviarTextoWhatsApp(para: string, texto: string) {
  const r = await fetch(`https://graph.facebook.com/${VERSAO_GRAPH}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: para.replace(/\D/g, ""),
      type: "text",
      text: { preview_url: false, body: texto },
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`WhatsApp ${r.status}: ${json?.error?.message ?? "erro desconhecido"}`);
  return json?.messages?.[0]?.id as string | undefined;
}

/** Confere a assinatura X-Hub-Signature-256 enviada pela Meta (se WHATSAPP_APP_SECRET estiver definido). */
export function assinaturaValida(corpo: string, assinatura: string | null) {
  const segredo = process.env.WHATSAPP_APP_SECRET;
  if (!segredo) return true;
  if (!assinatura?.startsWith("sha256=")) return false;
  const esperado = Buffer.from(createHmac("sha256", segredo).update(corpo).digest("hex"));
  const recebido = Buffer.from(assinatura.slice(7));
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
}

export interface MensagemRecebida {
  waId: string; // id da mensagem (wamid), usado para não processar duas vezes
  de: string; // número de quem enviou, ex.: 5511999999999
  nome?: string;
  texto: string;
}

/** Extrai as mensagens do payload do webhook. Mídia vira um aviso em texto. */
export function extrairMensagens(payload: unknown): MensagemRecebida[] {
  const saida: MensagemRecebida[] = [];
  const p = payload as {
    entry?: { changes?: { field?: string; value?: { contacts?: { wa_id: string; profile?: { name?: string } }[]; messages?: Record<string, unknown>[] } }[] }[];
  };
  for (const entry of p.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "messages") continue;
      const v = change.value ?? {};
      for (const m of v.messages ?? []) {
        const de = String(m.from ?? "");
        const nome = v.contacts?.find((c) => c.wa_id === de)?.profile?.name;
        const tipo = String(m.type ?? "");
        let texto: string;
        if (tipo === "text") texto = (m.text as { body?: string })?.body ?? "";
        else if (tipo === "button") texto = (m.button as { text?: string })?.text ?? "";
        else if (tipo === "interactive") {
          const i = m.interactive as { button_reply?: { title?: string }; list_reply?: { title?: string } };
          texto = i?.button_reply?.title ?? i?.list_reply?.title ?? "";
        } else {
          const nomes: Record<string, string> = { image: "uma imagem", audio: "um áudio", video: "um vídeo", document: "um documento", sticker: "uma figurinha", location: "uma localização" };
          texto = `[A cliente enviou ${nomes[tipo] ?? "uma mensagem não suportada"}]`;
        }
        if (de && texto.trim()) saida.push({ waId: String(m.id ?? ""), de, nome, texto: texto.trim() });
      }
    }
  }
  return saida;
}

export interface StatusEntrega {
  waId: string;
  status: string; // sent | delivered | read | failed
  para: string;
  erro?: string;
}

/** Extrai os avisos de entrega (enviada, entregue, lida, falhou) do payload do webhook. */
export function extrairStatus(payload: unknown): StatusEntrega[] {
  const saida: StatusEntrega[] = [];
  const p = payload as {
    entry?: { changes?: { field?: string; value?: { statuses?: Record<string, unknown>[] } }[] }[];
  };
  for (const entry of p.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change.field !== "messages") continue;
      for (const st of change.value?.statuses ?? []) {
        const erros = (st.errors as { code?: number; title?: string; message?: string; error_data?: { details?: string } }[] | undefined) ?? [];
        const erro = erros
          .map((e) => [e.code ? `#${e.code}` : "", e.title || e.message, e.error_data?.details].filter(Boolean).join(" "))
          .join("; ");
        saida.push({ waId: String(st.id ?? ""), status: String(st.status ?? ""), para: String(st.recipient_id ?? ""), erro: erro || undefined });
      }
    }
  }
  return saida;
}

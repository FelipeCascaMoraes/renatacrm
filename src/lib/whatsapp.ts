import "server-only";
import { timingSafeEqual } from "crypto";

// Integração com o WhatsApp pela Evolution API (v2).
// Variáveis: EVOLUTION_API_URL, EVOLUTION_API_KEY, EVOLUTION_INSTANCE, EVOLUTION_WEBHOOK_TOKEN e, opcional, APP_URL.

const base = () => (process.env.EVOLUTION_API_URL ?? "").replace(/\/+$/, "");
export const instanciaWhatsApp = () => process.env.EVOLUTION_INSTANCE?.trim() || "renata";

export const whatsappConfigurado = () =>
  Boolean(process.env.EVOLUTION_API_URL && process.env.EVOLUTION_API_KEY && process.env.EVOLUTION_WEBHOOK_TOKEN);

/** Chamada à Evolution API. Lança erro com a mensagem da API quando a resposta não é 2xx. */
async function evolution<T = Record<string, unknown>>(caminho: string, metodo = "GET", corpo?: unknown): Promise<T> {
  const r = await fetch(`${base()}${caminho}`, {
    method: metodo,
    headers: { apikey: process.env.EVOLUTION_API_KEY ?? "", "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) {
    const resp = (json as { response?: { message?: unknown } })?.response?.message;
    const msg = Array.isArray(resp) ? resp.flat().join("; ") : (resp ?? (json as { message?: string })?.message ?? (json as { error?: string })?.error);
    throw new ErroEvolution(r.status, `Evolution ${r.status}: ${msg ? String(msg) : "erro desconhecido"}`);
  }
  return json as T;
}

export class ErroEvolution extends Error {
  constructor(public status: number, mensagem: string) {
    super(mensagem);
  }
}

/** Converte um telefone do CRM para o formato da API (só dígitos, com DDI 55). */
export function paraNumeroWhatsApp(telefone: string) {
  const d = telefone.replace(/\D/g, "");
  return d.length <= 11 ? `55${d}` : d;
}

/**
 * Compara dois telefones brasileiros ignorando formatação, DDI e o nono dígito
 * (o WhatsApp às vezes entrega o número sem o 9 depois do DDD).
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

/** Envia uma mensagem de texto. Retorna o id da mensagem no WhatsApp, quando a API informa. */
export async function enviarTextoWhatsApp(para: string, texto: string) {
  const json = await evolution<{ key?: { id?: string } }>(`/message/sendText/${encodeURIComponent(instanciaWhatsApp())}`, "POST", {
    number: para.replace(/\D/g, ""),
    text: texto,
  });
  return json?.key?.id;
}

/**
 * Envia uma imagem a partir de um link público (o servidor da Evolution baixa a foto).
 * Retorna o id da mensagem no WhatsApp, quando a API informa.
 */
export async function enviarImagemWhatsApp(para: string, url: string, legenda?: string) {
  const caminho = `/message/sendMedia/${encodeURIComponent(instanciaWhatsApp())}`;
  const numero = para.replace(/\D/g, "");
  const ext = url.split("?")[0].split(".").pop()?.toLowerCase();
  const midia = {
    mediatype: "image",
    mimetype: ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg",
    media: url,
    caption: legenda ?? "",
    fileName: `foto.${ext === "png" || ext === "webp" ? ext : "jpg"}`,
  };
  try {
    const json = await evolution<{ key?: { id?: string } }>(caminho, "POST", { number: numero, ...midia });
    return json?.key?.id;
  } catch (e) {
    // Versões mais antigas esperam os dados da mídia dentro de "mediaMessage".
    if (!(e instanceof ErroEvolution) || e.status !== 400) throw e;
    const json = await evolution<{ key?: { id?: string } }>(caminho, "POST", { number: numero, mediaMessage: midia });
    return json?.key?.id;
  }
}

/**
 * Mostra "digitando…" para a cliente por alguns segundos. Não espera a Evolution
 * (ela só responde quando o tempo acaba) e ignora falhas: é só um detalhe visual.
 */
export function mostrarDigitando(para: string, ms: number) {
  if (!whatsappConfigurado()) return;
  const duracao = Math.min(Math.max(ms, 1000), 60_000);
  const nome = encodeURIComponent(instanciaWhatsApp());
  const numero = para.replace(/\D/g, "");
  const t0 = Date.now();
  const id = Math.random().toString(36).slice(2, 7);
  // Diagnóstico temporário do "digitando…" (o log da Vercel mostra o horário de cada linha).
  console.log(`[digitando ${id}] início para ${numero} por ${duracao} ms`);
  void (async () => {
    try {
      // O WhatsApp só mostra "digitando…" de quem está disponível (online); a instância fica indisponível
      // de propósito, para o celular da clínica continuar recebendo notificações.
      await evolution(`/instance/setPresence/${nome}`, "POST", { presence: "available" });
      console.log(`[digitando ${id}] disponível ok em ${Date.now() - t0} ms; enviando "composing"`);
      // A Evolution só responde quando o tempo acaba: não esperamos por ela.
      const r = await fetch(`${base()}/chat/sendPresence/${nome}`, {
        method: "POST",
        headers: { apikey: process.env.EVOLUTION_API_KEY ?? "", "Content-Type": "application/json" },
        body: JSON.stringify({ number: numero, presence: "composing", delay: duracao }),
        signal: AbortSignal.timeout(duracao + 5000),
        cache: "no-store",
      });
      const corpo = (await r.text()).slice(0, 200);
      console.log(`[digitando ${id}] Evolution respondeu HTTP ${r.status} após ${Date.now() - t0} ms: ${corpo}`);
      if (!r.ok) console.warn(`[WhatsApp] "digitando" recusado: HTTP ${r.status} ${corpo}`);
    } catch (e) {
      const msg = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
      console.warn(`[digitando ${id}] interrompido após ${Date.now() - t0} ms: ${msg}`);
    }
  })();
}

/**
 * Marca mensagens da cliente como lidas (as setinhas ficam azuis para ela).
 * Ignora falhas: é só um detalhe visual.
 */
export async function marcarComoLidas(mensagens: Array<{ jid: string; waId: string }>) {
  const lista = mensagens.filter((m) => m.waId && m.jid);
  if (!whatsappConfigurado() || !lista.length) return;
  try {
    await evolution(`/chat/markMessageAsRead/${encodeURIComponent(instanciaWhatsApp())}`, "POST", {
      readMessages: lista.map((m) => ({ remoteJid: m.jid, fromMe: false, id: m.waId })),
    });
  } catch (e) {
    console.warn("[WhatsApp] falha ao marcar como lida:", e instanceof Error ? e.message : e);
  }
}

/** Volta a instância para indisponível (o celular da clínica volta a receber notificações). */
export async function ficarIndisponivel() {
  if (!whatsappConfigurado()) return;
  try {
    await evolution(`/instance/setPresence/${encodeURIComponent(instanciaWhatsApp())}`, "POST", { presence: "unavailable" });
    console.log("[digitando] instância voltou a indisponível");
  } catch (e) {
    console.warn("[WhatsApp] falha ao ficar indisponível:", e instanceof Error ? e.message : e);
  }
}

/** O webhook leva um token secreto na URL (?token=...), porque a Evolution não assina as chamadas. */
export function tokenWebhookValido(token: string | null) {
  const esperado = process.env.EVOLUTION_WEBHOOK_TOKEN;
  if (!esperado || !token) return false;
  const a = Buffer.from(esperado);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------- Conexão (QR code) ----------

export type EstadoConexao = "open" | "connecting" | "close" | "inexistente";

export async function estadoConexao(): Promise<EstadoConexao> {
  try {
    const r = await evolution<{ instance?: { state?: string } }>(`/instance/connectionState/${encodeURIComponent(instanciaWhatsApp())}`);
    const s = r?.instance?.state;
    return s === "open" || s === "connecting" ? s : "close";
  } catch (e) {
    if (e instanceof ErroEvolution && e.status === 404) return "inexistente";
    throw e;
  }
}

/** Número e nome do WhatsApp conectado (quando a API informa). */
export async function perfilConectado(): Promise<{ numero?: string; nome?: string }> {
  try {
    const r = await evolution<unknown>(`/instance/fetchInstances?instanceName=${encodeURIComponent(instanciaWhatsApp())}`);
    const i = (Array.isArray(r) ? r[0] : r) as { ownerJid?: string; profileName?: string; instance?: { owner?: string; profileName?: string } } | undefined;
    const jid = i?.ownerJid ?? i?.instance?.owner;
    return { numero: jid ? jid.split("@")[0].split(":")[0] : undefined, nome: i?.profileName ?? i?.instance?.profileName };
  } catch {
    return {};
  }
}

const EVENTOS = ["MESSAGES_UPSERT", "MESSAGES_UPDATE", "CONNECTION_UPDATE"];

/** Cria a instância (se não existir), aponta o webhook para o CRM e devolve o QR code para conectar. */
export async function conectar(urlWebhook: string): Promise<{ estado: EstadoConexao; qr?: string; codigo?: string }> {
  if ((await estadoConexao()) === "inexistente") {
    await evolution("/instance/create", "POST", {
      instanceName: instanciaWhatsApp(),
      integration: "WHATSAPP-BAILEYS",
      qrcode: false,
      groupsIgnore: true,
      readMessages: false,
      alwaysOnline: false,
    });
  }
  await configurarWebhook(urlWebhook);
  return qrCode();
}

/** QR code atual para parear o celular (o QR expira em poucos segundos; a tela busca de novo). */
export async function qrCode(): Promise<{ estado: EstadoConexao; qr?: string; codigo?: string }> {
  const r = await evolution<{ base64?: string; pairingCode?: string; instance?: { state?: string } }>(`/instance/connect/${encodeURIComponent(instanciaWhatsApp())}`);
  if (r?.instance?.state === "open") return { estado: "open" };
  return { estado: "connecting", qr: r?.base64, codigo: r?.pairingCode ?? undefined };
}

async function configurarWebhook(url: string) {
  const nome = encodeURIComponent(instanciaWhatsApp());
  try {
    await evolution(`/webhook/set/${nome}`, "POST", { webhook: { enabled: true, url, byEvents: false, base64: false, events: EVENTOS } });
  } catch (e) {
    // Versões 2.0/2.1 usam outros nomes de campo.
    if (!(e instanceof ErroEvolution) || e.status !== 400) throw e;
    await evolution(`/webhook/set/${nome}`, "POST", { webhook: { enabled: true, url, webhookByEvents: false, webhookBase64: false, events: EVENTOS } });
  }
}

export async function desconectar() {
  await evolution(`/instance/logout/${encodeURIComponent(instanciaWhatsApp())}`, "DELETE");
}

// ---------- Webhook ----------

/** "messages.upsert", "MESSAGES_UPSERT" e "messages-upsert" viram "messages.upsert". */
export function nomeEvento(payload: unknown) {
  return String((payload as { event?: unknown })?.event ?? "").toLowerCase().replace(/[_-]/g, ".");
}

export function instanciaDoPayload(payload: unknown) {
  const i = (payload as { instance?: unknown })?.instance;
  return typeof i === "string" ? i : typeof i === "object" && i ? String((i as { instanceName?: unknown }).instanceName ?? "") : "";
}

export interface MensagemRecebida {
  waId: string; // id da mensagem no WhatsApp, usado para não processar duas vezes
  de: string; // número da cliente, ex.: 5511999999999
  jid: string; // chat da mensagem como o WhatsApp informa (pode ser @lid), usado para marcar como lida
  nome?: string;
  texto: string;
  /** true quando foi enviada pelo próprio WhatsApp da clínica (celular, WhatsApp Web ou pela API). */
  daClinica: boolean;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});

/** Acha o número de telefone da conversa. Chats endereçados por LID trazem o número em campos alternativos. */
function numeroDaConversa(key: Obj, dados: Obj): string | null {
  const candidatos = [key.remoteJid, key.remoteJidAlt, key.senderPn, dados.senderPn, key.participantAlt].map((x) => (typeof x === "string" ? x : ""));
  const remoto = candidatos[0];
  if (/@g\.us$|@broadcast$|@newsletter$/.test(remoto)) return null; // grupos, status e canais
  const pn = candidatos.find((j) => j.endsWith("@s.whatsapp.net"));
  return pn ? pn.split("@")[0].split(":")[0] : null;
}

const NOMES_MIDIA: Record<string, string> = {
  imageMessage: "uma imagem",
  audioMessage: "um áudio",
  videoMessage: "um vídeo",
  documentMessage: "um documento",
  stickerMessage: "uma figurinha",
  locationMessage: "uma localização",
  liveLocationMessage: "uma localização",
  contactMessage: "um contato",
  contactsArrayMessage: "contatos",
};

/** Tira o texto de uma mensagem do WhatsApp. Mídia vira um aviso em texto; reações e mensagens de protocolo são ignoradas. */
function textoDaMensagem(mensagem: Obj, daClinica: boolean): string {
  let m = mensagem;
  // Mensagens temporárias e de visualização única vêm embrulhadas.
  for (const k of ["ephemeralMessage", "viewOnceMessage", "viewOnceMessageV2", "viewOnceMessageV2Extension", "documentWithCaptionMessage"]) {
    const dentro = obj(obj(m[k]).message);
    if (Object.keys(dentro).length) m = dentro;
  }
  if (typeof m.conversation === "string") return m.conversation;
  const ext = obj(m.extendedTextMessage);
  if (typeof ext.text === "string") return ext.text;
  const botao = obj(m.buttonsResponseMessage).selectedDisplayText ?? obj(m.templateButtonReplyMessage).selectedDisplayText ?? obj(m.listResponseMessage).title;
  if (typeof botao === "string") return botao;
  for (const [tipo, nome] of Object.entries(NOMES_MIDIA)) {
    if (!m[tipo]) continue;
    const legenda = obj(m[tipo]).caption;
    const aviso = daClinica ? `[Enviado pelo celular: ${nome}]` : `[A cliente enviou ${nome}]`;
    return typeof legenda === "string" && legenda.trim() ? `${aviso} ${legenda.trim()}` : aviso;
  }
  return "";
}

/** Extrai as mensagens de um evento messages.upsert (o campo data pode ser um objeto ou uma lista). */
export function extrairMensagens(payload: unknown): MensagemRecebida[] {
  if (nomeEvento(payload) !== "messages.upsert") return [];
  const dados = (payload as { data?: unknown }).data;
  const lista = Array.isArray(dados) ? dados : Array.isArray(obj(dados).messages) ? (obj(dados).messages as unknown[]) : [dados];
  const saida: MensagemRecebida[] = [];
  for (const item of lista) {
    const d = obj(item);
    const key = obj(d.key);
    const de = numeroDaConversa(key, d);
    if (!de) {
      if (key.remoteJid && !/@g\.us$|@broadcast$|@newsletter$/.test(String(key.remoteJid))) {
        console.warn(`[WhatsApp] mensagem ignorada: não foi possível achar o número de ${String(key.remoteJid)}`);
      }
      continue;
    }
    const daClinica = key.fromMe === true;
    const texto = textoDaMensagem(obj(d.message), daClinica).trim();
    if (!texto) continue;
    saida.push({
      waId: String(key.id ?? ""),
      de,
      jid: typeof key.remoteJid === "string" ? key.remoteJid : `${de}@s.whatsapp.net`,
      nome: daClinica ? undefined : typeof d.pushName === "string" ? d.pushName : undefined,
      texto,
      daClinica,
    });
  }
  return saida;
}

export interface StatusEntrega {
  waId: string;
  status: string; // ERROR | PENDING | SERVER_ACK | DELIVERY_ACK | READ | PLAYED
  para: string;
}

/** Extrai os avisos de entrega de um evento messages.update. */
export function extrairStatus(payload: unknown): StatusEntrega[] {
  if (nomeEvento(payload) !== "messages.update") return [];
  const dados = (payload as { data?: unknown }).data;
  const lista = Array.isArray(dados) ? dados : [dados];
  return lista.map((item) => {
    const d = obj(item);
    const key = obj(d.key);
    const status = d.status ?? obj(d.update).status;
    return {
      waId: String(d.keyId ?? key.id ?? ""),
      status: typeof status === "number" ? (["ERROR", "PENDING", "SERVER_ACK", "DELIVERY_ACK", "READ", "PLAYED"][status] ?? "") : String(status ?? ""),
      para: String(d.remoteJid ?? key.remoteJid ?? "").split("@")[0],
    };
  });
}

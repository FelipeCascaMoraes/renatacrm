import "server-only";
import { alterarBanco, lerBanco, novoId } from "./store";
import { gerarResposta, resolverFotos } from "./agente";
import { enviarImagemWhatsApp, enviarTextoWhatsApp, mesmoTelefone, mostrarDigitando, whatsappConfigurado } from "./whatsapp";
import { dataPorExtenso, paraMinutos, proximosHorarios, verificarHorario } from "./disponibilidade";
import type { MotivoIndisponivel } from "./disponibilidade";
import type { Banco, Contato, Conversa, Mensagem } from "./types";

export function criarMensagem(autor: Mensagem["autor"], texto: string): Mensagem {
  return { id: novoId("m"), autor, texto, criadoEm: new Date().toISOString() };
}

/**
 * Faz a IA responder a conversa, se ela estiver com a IA e a assistente estiver ativa.
 * A chamada ao modelo acontece fora da trava de escrita do banco.
 */
export interface RespostaIA {
  erro?: string;
  modo?: string;
  resposta?: string;
  mensagemId?: string;
  /** A resposta dividida em balões, cada um já gravado na conversa como uma mensagem. */
  baloes?: Array<{ mensagemId: string; texto: string }>;
  /** Fotos da base que a IA mandou junto, já gravadas na conversa (enviar depois do texto). */
  fotos?: Array<{ mensagemId: string; url: string }>;
  /** true quando a cliente mandou outra mensagem enquanto a IA pensava: a resposta foi jogada fora. */
  descartada?: boolean;
}

const ultimaDaCliente = (c: Conversa) => [...c.mensagens].reverse().find((m) => m.autor === "cliente");

/** Segundos de espera antes de responder (debounce), entre 0 e 30. */
export function esperaResposta(banco: Banco) {
  const s = banco.configuracoes.assistente.esperaRespostaSeg;
  return Math.min(30, Math.max(0, typeof s === "number" && Number.isFinite(s) ? s : 8));
}

/**
 * Debounce: espera a cliente parar de digitar. Devolve true se a mensagem informada
 * ainda é a última da cliente depois da espera (então esta chamada responde);
 * false se chegou outra depois (a chamada da mensagem mais nova é que responde).
 */
export async function aguardarClienteTerminar(conversaId: string, mensagemId: string, segundos: number) {
  if (segundos > 0) await new Promise((r) => setTimeout(r, segundos * 1000));
  const c = (await lerBanco()).conversas.find((x) => x.id === conversaId);
  return Boolean(c && ultimaDaCliente(c)?.id === mensagemId);
}

export async function responderComIA(conversaId: string): Promise<RespostaIA> {
  const banco = await lerBanco();
  const conversa = banco.conversas.find((c) => c.id === conversaId);
  if (!conversa || conversa.status !== "ia" || !banco.configuracoes.assistente.ativo) return {};
  const ultima = conversa.mensagens[conversa.mensagens.length - 1];
  if (!ultima || ultima.autor !== "cliente") return {};
  const respondendoA = ultima.id;

  let decisao;
  try {
    decisao = await gerarResposta(banco, conversa);
  } catch (e) {
    const erro = e instanceof Error ? e.message : String(e);
    console.error("[IA] falha ao gerar resposta:", erro);
    await alterarBanco((b) => {
      const c = b.conversas.find((x) => x.id === conversaId);
      if (!c) return;
      c.mensagens.push(criarMensagem("sistema", `A IA não conseguiu responder (${erro.slice(0, 160)}). Conversa enviada para a equipe.`));
      c.status = "equipe";
      c.motivoEscalacao = "Falha técnica da IA.";
      c.naoLidas += 1;
      c.atualizadoEm = new Date().toISOString();
    });
    return { erro };
  }

  // Cada bloco da resposta vira uma mensagem (um balão no WhatsApp).
  let msgsIA = dividirEmBaloes(decisao.resposta).map((t) => criarMensagem("ia", t));
  // Fotos escolhidas pela IA: os códigos valem para a base lida antes de chamar o modelo.
  let msgsFotos = resolverFotos(banco, decisao.fotosEnviar).map((f) => ({
    ...criarMensagem("ia", `[Foto enviada: ${f.item}${f.legenda ? ` — ${f.legenda}` : ""}]`),
    midia: { url: f.url, ...(f.legenda ? { legenda: f.legenda } : {}) },
  }));
  const enviada = await alterarBanco((b) => {
    const c = b.conversas.find((x) => x.id === conversaId);
    if (!c || c.status !== "ia") return false; // a equipe pode ter assumido enquanto a IA pensava
    // A cliente escreveu de novo enquanto a IA pensava: a resposta da mensagem nova cobre tudo.
    if (ultimaDaCliente(c)?.id !== respondendoA) return "descartada" as const;
    const agora = new Date().toISOString();
    const contato = b.contatos.find((x) => x.id === c.contatoId);
    let etapaSugerida = decisao.etapaSugeridaId;

    if (contato) {
      if (decisao.nomeCliente?.trim() && /^\+?[\d\s()-]+$/.test(contato.nome)) {
        contato.nome = decisao.nomeCliente.trim();
      }
      if (decisao.procedimentoInteresse && !contato.procedimentoInteresse) {
        const proc = b.configuracoes.procedimentos.find((p) => p.nome === decisao.procedimentoInteresse);
        contato.procedimentoInteresse = decisao.procedimentoInteresse;
        if (proc && !contato.valorEstimado) contato.valorEstimado = proc.preco;
      }
    }

    // A IA escolheu um horário: confere de novo (a agenda pode ter mudado) e marca.
    const marcar = contato && b.configuracoes.agenda?.iaAgenda && decisao.agendarData?.trim() && decisao.agendarHorario?.trim();
    if (marcar) {
      const r = marcarAvaliacao(b, contato, decisao.agendarData.trim(), decisao.agendarHorario.trim(), decisao.procedimentoInteresse || contato.procedimentoInteresse);
      if (r.ok) {
        if (r.novo) {
          c.mensagens.push(criarMensagem("sistema", `Avaliação marcada pela IA na agenda: ${r.descricao}.`));
          c.naoLidas += 1;
        }
      } else {
        msgsIA = [criarMensagem("ia", r.resposta)];
        etapaSugerida = contato.etapaId;
        msgsFotos = []; // a resposta virou outra (horário indisponível): as fotos não fazem mais sentido
      }
    }

    c.mensagens.push(...msgsIA, ...msgsFotos);
    if (decisao.escalar) {
      c.status = "equipe";
      c.motivoEscalacao = decisao.motivoEscalacao || "A IA pediu ajuda da equipe.";
      c.naoLidas += 1;
      c.mensagens.push(criarMensagem("sistema", `Conversa transferida para a equipe: ${c.motivoEscalacao}`));
    }
    c.atualizadoEm = agora;

    if (contato) {
      const etapas = b.configuracoes.etapas;
      const atual = etapas.findIndex((e) => e.id === contato.etapaId);
      const sugerida = etapas.findIndex((e) => e.id === etapaSugerida);
      // A IA só avança etapas abertas; nunca marca ganho/perda nem volta etapas.
      if (sugerida > atual && etapas[sugerida]?.tipo === "aberta" && etapas[atual]?.tipo === "aberta") {
        contato.etapaId = etapas[sugerida].id;
      }
      contato.atualizadoEm = agora;
    }
    return true;
  });
  if (enviada === "descartada") return { modo: decisao.modo, descartada: true };
  if (!enviada) return { modo: decisao.modo };
  return {
    modo: decisao.modo,
    resposta: msgsIA.map((m) => m.texto).join("\n\n"),
    mensagemId: msgsIA[0].id,
    baloes: msgsIA.map((m) => ({ mensagemId: m.id, texto: m.texto })),
    fotos: msgsFotos.map((m) => ({ mensagemId: m.id, url: m.midia.url })),
  };
}

const MAX_BALOES = 4;

/** Divide a resposta da IA nos blocos separados por linha em branco; o que passar do limite vai junto no último. */
export function dividirEmBaloes(texto: string) {
  const partes = texto.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);
  if (!partes.length) return [texto.trim()];
  if (partes.length <= MAX_BALOES) return partes;
  return [...partes.slice(0, MAX_BALOES - 1), partes.slice(MAX_BALOES - 1).join("\n\n")];
}

/** Tempo de "digitando…" antes de um balão, proporcional ao tamanho (entre 1,2 s e 3,5 s). */
const pausaAntesDe = (texto: string) => Math.min(3500, Math.max(1200, texto.length * 35));

const MOTIVOS: Record<MotivoIndisponivel, string> = {
  formato: "Não consegui reservar esse horário",
  passado: "Esse horário já não dá mais para marcar",
  longe: "Ainda não abrimos a agenda para essa data",
  fechado: "Nesse dia a clínica não atende",
  "fora-do-expediente": "Esse horário fica fora do nosso horário de atendimento",
  ocupado: "Esse horário já está marcado",
};

const horaFalada = (hhmm: string) => (hhmm.endsWith(":00") ? `${Number(hhmm.slice(0, 2))}h` : hhmm.replace(":", "h"));

/**
 * Cria o agendamento da avaliação se o horário estiver livre. Se não estiver,
 * devolve uma resposta para a cliente com outros horários livres.
 */
export function marcarAvaliacao(
  b: Banco,
  contato: Contato,
  data: string,
  inicio: string,
  procedimento?: string,
): { ok: true; novo: boolean; descricao: string } | { ok: false; resposta: string } {
  const cfg = b.configuracoes.agenda;
  const duracao = cfg.duracaoAvaliacaoMin || 30;
  const descricao = `${dataPorExtenso(data)} às ${inicio}`;
  // Mesma cliente, mesmo horário: já está marcado (a IA repetiu a escolha).
  if (b.agendamentos.some((a) => a.contatoId === contato.id && a.data === data && a.inicio === inicio && a.status !== "cancelado")) {
    return { ok: true, novo: false, descricao };
  }
  const motivo = verificarHorario(b, data, inicio, duracao);
  if (!motivo) {
    const agora = new Date().toISOString();
    b.agendamentos.push({
      id: novoId("a"),
      contatoId: contato.id,
      clienteNome: contato.nome,
      procedimento: procedimento ? `Avaliação · ${procedimento}` : "Avaliação gratuita",
      data,
      inicio,
      duracaoMin: duracao,
      status: "agendado",
      observacoes: "Marcado pela IA no WhatsApp.",
      criadoEm: agora,
      atualizadoEm: agora,
    });
    return { ok: true, novo: true, descricao };
  }

  // Sugere outros horários: no mesmo dia, se houver; senão, no próximo dia com vaga.
  const dias = proximosHorarios(b, duracao).filter((d) => d.horarios.length);
  const mesmoDia = dias.find((d) => d.data === data);
  const alvo = mesmoDia ?? dias.find((d) => d.data > data) ?? dias[0];
  if (!alvo) return { ok: false, resposta: `${MOTIVOS[motivo]} e a agenda dos próximos dias está cheia. Vou pedir para a Renata ver um encaixe para você, tá?` };
  // Os 3 horários livres mais perto do horário que a cliente pediu, em ordem.
  const pedido = /^\d\d:\d\d$/.test(inicio) ? paraMinutos(inicio) : 0;
  const opcoes = [...alvo.horarios]
    .sort((x, y) => Math.abs(paraMinutos(x) - pedido) - Math.abs(paraMinutos(y) - pedido))
    .slice(0, 3)
    .sort();
  const lista = opcoes.map(horaFalada).join(", ").replace(/, ([^,]*)$/, " ou $1");
  const quando = mesmoDia ? "Nesse dia tenho livre" : `O próximo dia com horário livre é ${dataPorExtenso(alvo.data)}:`;
  const fimFrase = motivo === "ocupado" && !mesmoDia ? ", esse dia já está todo marcado" : "";
  return { ok: false, resposta: `${MOTIVOS[motivo]}${fimFrase} 😕 ${quando} ${lista}. Algum desses fica bom para você?` };
}

/**
 * Envia pelo WhatsApp uma mensagem já gravada na conversa e guarda o id dela
 * (assim o eco que volta pelo webhook não é registrado de novo).
 * Se falhar, deixa um aviso de sistema na conversa e devolve o erro.
 */
export async function entregarNoWhatsApp(conversaId: string, mensagemId: string, destino: string, texto: string, imagemUrl?: string): Promise<string | null> {
  if (!whatsappConfigurado()) return null;
  try {
    const waId = imagemUrl ? await enviarImagemWhatsApp(destino, imagemUrl) : await enviarTextoWhatsApp(destino, texto);
    if (waId) {
      await alterarBanco((b) => {
        const m = b.conversas.find((x) => x.id === conversaId)?.mensagens.find((x) => x.id === mensagemId);
        if (m) m.waId = waId;
      });
    }
    return null;
  } catch (e) {
    const erro = e instanceof Error ? e.message : String(e);
    console.error("[WhatsApp] falha ao enviar:", erro);
    await alterarBanco((b) => {
      const c = b.conversas.find((x) => x.id === conversaId);
      if (!c) return;
      c.mensagens.push(criarMensagem("sistema", `${imagemUrl ? "Foto não entregue" : "Mensagem não entregue"} no WhatsApp (${erro.slice(0, 160)}).`));
      c.naoLidas += 1;
      c.atualizadoEm = new Date().toISOString();
    });
    return erro;
  }
}

/**
 * Envia a resposta da IA: um balão de cada vez, com "digitando…" entre eles
 * (como uma pessoa escrevendo), e depois as fotos, na ordem.
 */
export async function entregarRespostaIA(conversaId: string, ia: RespostaIA, destino: string) {
  const baloes = ia.baloes ?? (ia.resposta && ia.mensagemId ? [{ mensagemId: ia.mensagemId, texto: ia.resposta }] : []);
  if (!baloes.length) return;
  for (const [i, b] of baloes.entries()) {
    if (i > 0) {
      const pausa = pausaAntesDe(b.texto);
      mostrarDigitando(destino, pausa + 1000);
      await new Promise((r) => setTimeout(r, pausa));
    }
    const erro = await entregarNoWhatsApp(conversaId, b.mensagemId, destino, b.texto);
    if (erro) return; // não manda o resto fora de ordem nem as fotos soltas
  }
  for (const f of ia.fotos ?? []) await entregarNoWhatsApp(conversaId, f.mensagemId, destino, "", f.url);
}

/**
 * Mensagem enviada pelo próprio WhatsApp da clínica (celular ou WhatsApp Web).
 * Se for o eco de algo que o CRM enviou, só guarda o id. Se alguém da equipe
 * respondeu direto pelo celular, registra como mensagem da equipe e tira a conversa da IA.
 */
export async function registrarMensagemDaClinica(dados: { telefone: string; texto: string; waId: string }) {
  await alterarBanco((b) => {
    if (dados.waId && b.conversas.some((c) => c.mensagens.some((m) => m.waId === dados.waId))) return;
    const contato = b.contatos.find((c) => mesmoTelefone(c.whatsapp ?? c.telefone, dados.telefone) || mesmoTelefone(c.telefone, dados.telefone));
    if (!contato) return; // conversa com alguém que não está no CRM: ignora
    const conversa = b.conversas.find((c) => c.contatoId === contato.id && c.status !== "encerrada");
    if (!conversa) return;
    const texto = dados.texto.trim();
    const limite = Date.now() - 5 * 60_000;
    // Eco de uma mensagem enviada pelo CRM cujo id ainda não tinha sido gravado.
    // Foto enviada pelo CRM volta como "[Enviado pelo celular: uma imagem]".
    const ecoDeImagem = texto.startsWith("[Enviado pelo celular: uma imagem]");
    const eco = [...conversa.mensagens]
      .reverse()
      .find(
        (m) =>
          (m.autor === "ia" || m.autor === "equipe") &&
          !m.waId &&
          (m.midia ? ecoDeImagem : m.texto.trim() === texto) &&
          Date.parse(m.criadoEm) >= limite,
      );
    if (eco) {
      eco.waId = dados.waId;
      return;
    }
    if (conversa.status === "ia") conversa.mensagens.push(criarMensagem("sistema", "A equipe respondeu pelo celular e assumiu o atendimento."));
    conversa.mensagens.push({ ...criarMensagem("equipe", texto), ...(dados.waId ? { waId: dados.waId } : {}) });
    conversa.status = "equipe";
    conversa.naoLidas = 0;
    conversa.atualizadoEm = new Date().toISOString();
  });
}

/** Mensagem que o WhatsApp avisou que não foi entregue. */
export async function registrarFalhaDeEntrega(waId: string, telefone: string) {
  await alterarBanco((b) => {
    const conversa =
      (waId && b.conversas.find((c) => c.mensagens.some((m) => m.waId === waId))) ||
      b.conversas.find((c) => {
        const contato = b.contatos.find((x) => x.id === c.contatoId);
        return c.status !== "encerrada" && contato && mesmoTelefone(contato.whatsapp ?? contato.telefone, telefone);
      });
    if (!conversa) return;
    conversa.mensagens.push(criarMensagem("sistema", "O WhatsApp avisou que uma mensagem não foi entregue."));
    conversa.naoLidas += 1;
    conversa.atualizadoEm = new Date().toISOString();
  });
}

/**
 * Registra uma mensagem recebida da cliente: acha (ou cria) o contato pelo telefone
 * e a conversa aberta dele. Retorna null se a mensagem já tinha sido registrada (waId repetido).
 */
export async function registrarMensagemRecebida(dados: {
  telefone: string;
  texto: string;
  nome?: string;
  origem?: Contato["origem"];
  whatsapp?: string;
  waId?: string;
}): Promise<{ conversaId: string; contatoId: string; mensagemId: string } | null> {
  return alterarBanco((b) => {
    if (dados.waId && b.conversas.some((c) => c.mensagens.some((m) => m.waId === dados.waId))) return null;
    const agora = new Date().toISOString();
    let contato = b.contatos.find((c) => mesmoTelefone(c.whatsapp ?? c.telefone, dados.telefone) || mesmoTelefone(c.telefone, dados.telefone));
    if (!contato) {
      contato = {
        id: novoId("c"),
        nome: dados.nome?.trim() || dados.telefone.trim(),
        telefone: dados.telefone.trim(),
        origem: dados.origem ?? "WhatsApp",
        etapaId: b.configuracoes.etapas[0]?.id ?? "novo",
        tags: [],
        criadoEm: agora,
        atualizadoEm: agora,
      };
      b.contatos.unshift(contato);
    }
    if (dados.whatsapp) contato.whatsapp = dados.whatsapp;
    let conversa = b.conversas.find((c) => c.contatoId === contato!.id && c.status !== "encerrada");
    if (!conversa) {
      conversa = { id: novoId("v"), contatoId: contato.id, canal: "whatsapp", status: "ia", naoLidas: 0, mensagens: [], atualizadoEm: agora };
      b.conversas.unshift(conversa);
    }
    const msg = criarMensagem("cliente", dados.texto.trim());
    conversa.mensagens.push({ ...msg, ...(dados.waId ? { waId: dados.waId } : {}) });
    conversa.naoLidas += 1;
    conversa.atualizadoEm = agora;
    return { conversaId: conversa.id, contatoId: contato.id, mensagemId: msg.id };
  });
}

export function ordenarConversas(conversas: Conversa[]) {
  return [...conversas].sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
}

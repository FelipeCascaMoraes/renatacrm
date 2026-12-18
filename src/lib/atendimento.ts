import "server-only";
import { alterarBanco, lerBanco, novoId } from "./store";
import { gerarResposta } from "./agente";
import { enviarTextoWhatsApp, mesmoTelefone, whatsappConfigurado } from "./whatsapp";
import type { Contato, Conversa, Mensagem } from "./types";

export function criarMensagem(autor: Mensagem["autor"], texto: string): Mensagem {
  return { id: novoId("m"), autor, texto, criadoEm: new Date().toISOString() };
}

/**
 * Faz a IA responder a conversa, se ela estiver com a IA e a assistente estiver ativa.
 * A chamada ao modelo acontece fora da trava de escrita do banco.
 */
export async function responderComIA(conversaId: string): Promise<{ erro?: string; modo?: string; resposta?: string; mensagemId?: string }> {
  const banco = await lerBanco();
  const conversa = banco.conversas.find((c) => c.id === conversaId);
  if (!conversa || conversa.status !== "ia" || !banco.configuracoes.assistente.ativo) return {};
  const ultima = conversa.mensagens[conversa.mensagens.length - 1];
  if (!ultima || ultima.autor !== "cliente") return {};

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

  const msgIA = criarMensagem("ia", decisao.resposta);
  const enviada = await alterarBanco((b) => {
    const c = b.conversas.find((x) => x.id === conversaId);
    if (!c || c.status !== "ia") return false; // a equipe pode ter assumido enquanto a IA pensava
    const agora = new Date().toISOString();
    c.mensagens.push(msgIA);
    if (decisao.escalar) {
      c.status = "equipe";
      c.motivoEscalacao = decisao.motivoEscalacao || "A IA pediu ajuda da equipe.";
      c.naoLidas += 1;
      c.mensagens.push(criarMensagem("sistema", `Conversa transferida para a equipe: ${c.motivoEscalacao}`));
    }
    c.atualizadoEm = agora;

    const contato = b.contatos.find((x) => x.id === c.contatoId);
    if (contato) {
      const etapas = b.configuracoes.etapas;
      const atual = etapas.findIndex((e) => e.id === contato.etapaId);
      const sugerida = etapas.findIndex((e) => e.id === decisao.etapaSugeridaId);
      // A IA só avança etapas abertas; nunca marca ganho/perda nem volta etapas.
      if (sugerida > atual && etapas[sugerida]?.tipo === "aberta" && etapas[atual]?.tipo === "aberta") {
        contato.etapaId = etapas[sugerida].id;
      }
      if (decisao.nomeCliente?.trim() && /^\+?[\d\s()-]+$/.test(contato.nome)) {
        contato.nome = decisao.nomeCliente.trim();
      }
      if (decisao.procedimentoInteresse && !contato.procedimentoInteresse) {
        const proc = b.configuracoes.procedimentos.find((p) => p.nome === decisao.procedimentoInteresse);
        contato.procedimentoInteresse = decisao.procedimentoInteresse;
        if (proc && !contato.valorEstimado) contato.valorEstimado = proc.preco;
      }
      contato.atualizadoEm = agora;
    }
    return true;
  });
  return enviada ? { modo: decisao.modo, resposta: decisao.resposta, mensagemId: msgIA.id } : { modo: decisao.modo };
}

/**
 * Envia pelo WhatsApp uma mensagem já gravada na conversa e guarda o id dela
 * (assim o eco que volta pelo webhook não é registrado de novo).
 * Se falhar, deixa um aviso de sistema na conversa e devolve o erro.
 */
export async function entregarNoWhatsApp(conversaId: string, mensagemId: string, destino: string, texto: string): Promise<string | null> {
  if (!whatsappConfigurado()) return null;
  try {
    const waId = await enviarTextoWhatsApp(destino, texto);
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
      c.mensagens.push(criarMensagem("sistema", `Mensagem não entregue no WhatsApp (${erro.slice(0, 160)}).`));
      c.naoLidas += 1;
      c.atualizadoEm = new Date().toISOString();
    });
    return erro;
  }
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
    const eco = [...conversa.mensagens]
      .reverse()
      .find((m) => (m.autor === "ia" || m.autor === "equipe") && !m.waId && m.texto.trim() === texto && Date.parse(m.criadoEm) >= limite);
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
}): Promise<{ conversaId: string; contatoId: string } | null> {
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
    conversa.mensagens.push({ ...criarMensagem("cliente", dados.texto.trim()), ...(dados.waId ? { waId: dados.waId } : {}) });
    conversa.naoLidas += 1;
    conversa.atualizadoEm = agora;
    return { conversaId: conversa.id, contatoId: contato.id };
  });
}

export function ordenarConversas(conversas: Conversa[]) {
  return [...conversas].sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
}

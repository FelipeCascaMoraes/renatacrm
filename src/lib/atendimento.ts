import "server-only";
import { alterarBanco, lerBanco, novoId } from "./store";
import { gerarResposta } from "./agente";
import type { Conversa, Mensagem } from "./types";

export function criarMensagem(autor: Mensagem["autor"], texto: string): Mensagem {
  return { id: novoId("m"), autor, texto, criadoEm: new Date().toISOString() };
}

/**
 * Faz a IA responder a conversa, se ela estiver com a IA e a assistente estiver ativa.
 * A chamada ao modelo acontece fora da trava de escrita do banco.
 */
export async function responderComIA(conversaId: string): Promise<{ erro?: string; modo?: string }> {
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

  await alterarBanco((b) => {
    const c = b.conversas.find((x) => x.id === conversaId);
    if (!c || c.status !== "ia") return; // a equipe pode ter assumido enquanto a IA pensava
    const agora = new Date().toISOString();
    c.mensagens.push(criarMensagem("ia", decisao.resposta));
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
      if (decisao.procedimentoInteresse && !contato.procedimentoInteresse) {
        const proc = b.configuracoes.procedimentos.find((p) => p.nome === decisao.procedimentoInteresse);
        contato.procedimentoInteresse = decisao.procedimentoInteresse;
        if (proc && !contato.valorEstimado) contato.valorEstimado = proc.preco;
      }
      contato.atualizadoEm = agora;
    }
  });
  return { modo: decisao.modo };
}

export function ordenarConversas(conversas: Conversa[]) {
  return [...conversas].sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
}

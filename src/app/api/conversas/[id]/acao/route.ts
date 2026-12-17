import { exigirLogin } from "@/lib/firebase-admin";
import { alterarBanco, novoId } from "@/lib/store";
import { criarMensagem, responderComIA } from "@/lib/atendimento";

type Acao = "assumir" | "devolver" | "pausar" | "encerrar" | "reabrir" | "lida" | "aceite";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const negado = await exigirLogin(request);
  if (negado) return negado;
  const { id } = await params;
  const { acao, valor, procedimento, formaPagamento } = (await request.json()) as {
    acao: Acao;
    valor?: number;
    procedimento?: string;
    formaPagamento?: string;
  };

  const resultado = await alterarBanco((b) => {
    const c = b.conversas.find((x) => x.id === id);
    if (!c) return null;
    const agora = new Date().toISOString();
    const sistema = (t: string) => c.mensagens.push(criarMensagem("sistema", t));
    switch (acao) {
      case "assumir":
        c.status = "equipe";
        sistema("A equipe assumiu o atendimento.");
        break;
      case "devolver":
        c.status = "ia";
        c.motivoEscalacao = undefined;
        sistema("Atendimento devolvido para a IA.");
        break;
      case "pausar":
        c.status = "pausada";
        sistema("Atendimento pausado: a IA não responde até ser retomado.");
        break;
      case "encerrar":
        c.status = "encerrada";
        c.naoLidas = 0;
        sistema("Atendimento encerrado.");
        break;
      case "reabrir":
        c.status = "ia";
        sistema("Atendimento reaberto com a IA.");
        break;
      case "lida":
        c.naoLidas = 0;
        return c;
      case "aceite": {
        // Cliente aceitou o orçamento: move para "Fechado" e lança a receita (pendente) no financeiro.
        const contato = b.contatos.find((x) => x.id === c.contatoId);
        const ganho = b.configuracoes.etapas.find((e) => e.tipo === "ganho");
        const proc = procedimento || contato?.procedimentoInteresse || "Procedimento";
        const v = Number(valor ?? contato?.valorEstimado ?? 0);
        if (contato && ganho) {
          contato.etapaId = ganho.id;
          contato.valorEstimado = v;
          contato.atualizadoEm = agora;
        }
        b.transacoes.unshift({
          id: novoId("t"),
          tipo: "receita",
          descricao: proc,
          categoria: "Procedimento",
          valor: v,
          data: agora.slice(0, 10),
          status: "pendente",
          formaPagamento: (formaPagamento as never) ?? "Pix",
          contatoId: c.contatoId,
        });
        sistema(`Aceite registrado: ${proc} · ${v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}.`);
        break;
      }
      default:
        return null;
    }
    c.atualizadoEm = agora;
    return c;
  });

  if (!resultado) return Response.json({ erro: "Ação inválida" }, { status: 400 });
  // Ao devolver para a IA, ela responde se a última mensagem for da cliente.
  if (acao === "devolver" || acao === "reabrir") await responderComIA(id);
  return Response.json({ ok: true });
}

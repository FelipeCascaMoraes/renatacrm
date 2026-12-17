"use client";
import { useMemo, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, CheckCircle2, HandCoins, Pencil, Plus, Scale, Trash2 } from "lucide-react";
import { useDados } from "@/lib/cliente";
import { Carregando, Kpi, Modal, Vazio } from "@/components/ui";
import { brl, dataBR, hojeISO, normalizar } from "@/lib/formato";
import type { Transacao } from "@/lib/types";

const FORMAS: Transacao["formaPagamento"][] = ["Pix", "Cartão de crédito", "Cartão de débito", "Dinheiro", "Boleto"];
const CATEGORIAS = { receita: ["Procedimento", "Pacote", "Produto", "Outro"], despesa: ["Aluguel", "Insumos", "Marketing", "Equipamentos", "Impostos", "Outro"] };

function TransacaoForm({ transacao, onSalvo }: { transacao?: Transacao; onSalvo: () => void }) {
  const { banco, criar, atualizar } = useDados();
  const [f, setF] = useState({
    tipo: transacao?.tipo ?? ("receita" as Transacao["tipo"]),
    descricao: transacao?.descricao ?? "",
    categoria: transacao?.categoria ?? "Procedimento",
    valor: transacao?.valor?.toString() ?? "",
    data: transacao?.data ?? hojeISO(),
    status: transacao?.status ?? ("pago" as Transacao["status"]),
    formaPagamento: transacao?.formaPagamento ?? ("Pix" as Transacao["formaPagamento"]),
    contatoId: transacao?.contatoId ?? "",
  });
  const [erro, setErro] = useState("");
  if (!banco) return null;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!f.descricao.trim() || !Number(f.valor)) return setErro("Informe descrição e valor.");
    const dados = { ...f, valor: Number(f.valor), contatoId: f.contatoId || undefined };
    if (transacao) await atualizar("transacoes", transacao.id, dados);
    else await criar("transacoes", dados);
    onSalvo();
  }

  return (
    <form onSubmit={salvar} className="grid grid-cols-2 gap-4">
      <div className="col-span-2 flex gap-2">
        {(["receita", "despesa"] as const).map((t) => (
          <button
            type="button"
            key={t}
            onClick={() => setF((s) => ({ ...s, tipo: t, categoria: CATEGORIAS[t][0] }))}
            className={`btn flex-1 border ${f.tipo === t ? "border-ameixa bg-ameixa text-white" : "border-linha bg-white text-texto"}`}
          >
            {t === "receita" ? "Receita" : "Despesa"}
          </button>
        ))}
      </div>
      <div className="col-span-2">
        <label className="rotulo">Descrição *</label>
        <input className="campo" list="procs" value={f.descricao} onChange={set("descricao")} autoFocus />
        <datalist id="procs">{banco.configuracoes.procedimentos.map((p) => <option key={p.id} value={p.nome} />)}</datalist>
      </div>
      <div>
        <label className="rotulo">Valor (R$) *</label>
        <input className="campo" type="number" min={0} step="0.01" value={f.valor} onChange={set("valor")} />
      </div>
      <div>
        <label className="rotulo">Data</label>
        <input className="campo" type="date" value={f.data} onChange={set("data")} />
      </div>
      <div>
        <label className="rotulo">Categoria</label>
        <select className="campo" value={f.categoria} onChange={set("categoria")}>
          {CATEGORIAS[f.tipo].map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="rotulo">Forma de pagamento</label>
        <select className="campo" value={f.formaPagamento} onChange={set("formaPagamento")}>
          {FORMAS.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="rotulo">Situação</label>
        <select className="campo" value={f.status} onChange={set("status")}>
          <option value="pago">{f.tipo === "receita" ? "Recebido" : "Pago"}</option>
          <option value="pendente">Pendente</option>
        </select>
      </div>
      {f.tipo === "receita" && (
        <div>
          <label className="rotulo">Cliente</label>
          <select className="campo" value={f.contatoId} onChange={set("contatoId")}>
            <option value="">—</option>
            {banco.contatos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </div>
      )}
      {erro && <p className="col-span-2 text-sm text-perigo">{erro}</p>}
      <div className="col-span-2 flex justify-end">
        <button className="btn-primario">{transacao ? "Salvar alterações" : "Lançar"}</button>
      </div>
    </form>
  );
}

export default function Financeiro() {
  const { banco, busca, atualizar, excluir } = useDados();
  const [mes, setMes] = useState(() => hojeISO().slice(0, 7));
  const [tipo, setTipo] = useState<"" | "receita" | "despesa">("");
  const [situacao, setSituacao] = useState<"" | "pago" | "pendente">("");
  const [editando, setEditando] = useState<Transacao | "nova" | null>(null);

  const resumo = useMemo(() => {
    if (!banco) return null;
    const doMes = banco.transacoes.filter((t) => !mes || t.data.startsWith(mes));
    const soma = (fn: (t: Transacao) => boolean) => doMes.filter(fn).reduce((s, t) => s + t.valor, 0);
    const receitas = soma((t) => t.tipo === "receita" && t.status === "pago");
    const despesas = soma((t) => t.tipo === "despesa" && t.status === "pago");
    const qtd = doMes.filter((t) => t.tipo === "receita" && t.status === "pago").length;
    return {
      receitas,
      despesas,
      saldo: receitas - despesas,
      aReceber: soma((t) => t.tipo === "receita" && t.status === "pendente"),
      aPagar: soma((t) => t.tipo === "despesa" && t.status === "pendente"),
      ticket: qtd ? receitas / qtd : 0,
      qtd,
    };
  }, [banco, mes]);

  if (!banco || !resumo) return <Carregando />;
  const q = normalizar(busca);
  const nome = (id?: string) => banco.contatos.find((c) => c.id === id)?.nome;
  const lista = banco.transacoes
    .filter((t) => (!mes || t.data.startsWith(mes)) && (!tipo || t.tipo === tipo) && (!situacao || t.status === situacao))
    .filter((t) => !q || normalizar(`${t.descricao} ${t.categoria} ${nome(t.contatoId) ?? ""}`).includes(q))
    .sort((a, b) => b.data.localeCompare(a.data));

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi titulo="Receitas" valor={brl(resumo.receitas)} detalhe={`${resumo.qtd} atendimentos · ticket médio ${brl(resumo.ticket)}`} icone={<ArrowUpCircle size={18} />} />
        <Kpi titulo="Despesas" valor={brl(resumo.despesas)} detalhe={`A pagar ${brl(resumo.aPagar)}`} icone={<ArrowDownCircle size={18} />} />
        <Kpi titulo="Saldo" valor={brl(resumo.saldo)} detalhe="receitas − despesas pagas" icone={<Scale size={18} />} />
        <Kpi titulo="A receber" valor={brl(resumo.aReceber)} detalhe="receitas pendentes no período" icone={<HandCoins size={18} />} />
      </div>

      <div className="cartao">
        <div className="flex flex-wrap items-center gap-3 border-b border-linha p-4">
          <input type="month" className="campo w-auto" value={mes} onChange={(e) => setMes(e.target.value)} />
          <button className="text-xs text-suave hover:text-ameixa" onClick={() => setMes("")}>Todo o período</button>
          <select className="campo w-auto" value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
            <option value="">Receitas e despesas</option>
            <option value="receita">Receitas</option>
            <option value="despesa">Despesas</option>
          </select>
          <select className="campo w-auto" value={situacao} onChange={(e) => setSituacao(e.target.value as typeof situacao)}>
            <option value="">Todas as situações</option>
            <option value="pago">Pagas / recebidas</option>
            <option value="pendente">Pendentes</option>
          </select>
          <button className="btn-primario ml-auto" onClick={() => setEditando("nova")}>
            <Plus size={16} /> Novo lançamento
          </button>
        </div>
        {lista.length === 0 ? (
          <Vazio texto="Nenhum lançamento neste período." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-suave">
                <th className="px-4 py-3 font-medium">Data</th>
                <th className="px-4 py-3 font-medium">Descrição</th>
                <th className="px-4 py-3 font-medium">Categoria</th>
                <th className="px-4 py-3 font-medium">Pagamento</th>
                <th className="px-4 py-3 font-medium">Situação</th>
                <th className="px-4 py-3 text-right font-medium">Valor</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {lista.map((t) => (
                <tr key={t.id} className="border-t border-linha hover:bg-fundo">
                  <td className="px-4 py-3 text-texto">{dataBR(t.data)}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium">{t.descricao}</div>
                    {nome(t.contatoId) && <div className="text-xs text-mudo">{nome(t.contatoId)}</div>}
                  </td>
                  <td className="px-4 py-3 text-texto">{t.categoria}</td>
                  <td className="px-4 py-3 text-texto">{t.formaPagamento}</td>
                  <td className="px-4 py-3">
                    {t.status === "pago" ? (
                      <span className="chip bg-[#E7F5EC] text-[#17703B]">{t.tipo === "receita" ? "Recebido" : "Pago"}</span>
                    ) : (
                      <span className="chip bg-[#FBF1DF] text-ouro-esc">Pendente</span>
                    )}
                  </td>
                  <td className={`px-4 py-3 text-right font-semibold tabular-nums ${t.tipo === "receita" ? "text-[#17703B]" : "text-perigo"}`}>
                    {t.tipo === "receita" ? "+" : "−"} {brl(t.valor)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      {t.status === "pendente" && (
                        <button onClick={() => atualizar("transacoes", t.id, { status: "pago" })} className="rounded-full p-2 text-suave hover:bg-bege hover:text-verde" title="Marcar como pago">
                          <CheckCircle2 size={16} />
                        </button>
                      )}
                      <button onClick={() => setEditando(t)} className="rounded-full p-2 text-suave hover:bg-bege hover:text-ameixa" title="Editar">
                        <Pencil size={16} />
                      </button>
                      <button onClick={() => confirm("Excluir este lançamento?") && excluir("transacoes", t.id)} className="rounded-full p-2 text-suave hover:bg-bege hover:text-perigo" title="Excluir">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Modal aberto={editando !== null} onFechar={() => setEditando(null)} titulo={editando === "nova" ? "Novo lançamento" : "Editar lançamento"}>
        {editando !== null && <TransacaoForm transacao={editando === "nova" ? undefined : editando} onSalvo={() => setEditando(null)} />}
      </Modal>
    </div>
  );
}

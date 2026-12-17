"use client";
import { useState } from "react";
import { Bot, Eraser, Pencil, Plus, Send, Trash2 } from "lucide-react";
import { useDados } from "@/lib/cliente";
import { Carregando, Modal, Vazio } from "@/components/ui";
import { normalizar } from "@/lib/formato";
import type { CategoriaConhecimento, ItemConhecimento } from "@/lib/types";

const CATEGORIAS: CategoriaConhecimento[] = ["Procedimentos", "Preços", "Políticas", "Clínica", "Perguntas frequentes"];

function ItemForm({ item, onSalvo }: { item?: ItemConhecimento; onSalvo: () => void }) {
  const { criar, atualizar } = useDados();
  const [f, setF] = useState({ titulo: item?.titulo ?? "", categoria: item?.categoria ?? ("Perguntas frequentes" as CategoriaConhecimento), conteudo: item?.conteudo ?? "", ativo: item?.ativo ?? true });
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!f.titulo.trim() || !f.conteudo.trim()) return;
        if (item) await atualizar("conhecimento", item.id, f);
        else await criar("conhecimento", f);
        onSalvo();
      }}
    >
      <div>
        <label className="rotulo">Título *</label>
        <input className="campo" value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="Ex.: Cuidados após a limpeza de pele" autoFocus />
      </div>
      <div>
        <label className="rotulo">Categoria</label>
        <select className="campo" value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value as CategoriaConhecimento })}>
          {CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <div>
        <label className="rotulo">Conteúdo *</label>
        <textarea className="campo min-h-40" value={f.conteudo} onChange={(e) => setF({ ...f, conteudo: e.target.value })} placeholder="Escreva como você explicaria para uma cliente. A IA usa só o que estiver aqui." />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} className="accent-ameixa" />
        Ativo (a IA usa este conteúdo nas respostas)
      </label>
      <div className="flex justify-end">
        <button className="btn-primario">{item ? "Salvar" : "Adicionar"}</button>
      </div>
    </form>
  );
}

interface MsgSim {
  autor: "cliente" | "ia";
  texto: string;
  info?: string;
}

function Simulador() {
  const { banco, api } = useDados();
  const [msgs, setMsgs] = useState<MsgSim[]>([]);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const t = texto.trim();
    if (!t || pensando) return;
    const historico = [...msgs, { autor: "cliente" as const, texto: t }];
    setMsgs(historico);
    setTexto("");
    setPensando(true);
    try {
      const j = await api<{ resposta: string; escalar: boolean; motivoEscalacao: string; etapaSugeridaId: string; procedimentoInteresse: string; modo: string }>(
        "/api/ia/testar",
        "POST",
        { historico: historico.map(({ autor, texto }) => ({ autor, texto })) },
      );
      const etapa = banco?.configuracoes.etapas.find((x) => x.id === j.etapaSugeridaId)?.nome ?? j.etapaSugeridaId;
      const info = [j.escalar ? `⚠ Transferiria para a equipe: ${j.motivoEscalacao}` : null, `Etapa sugerida: ${etapa}`, j.procedimentoInteresse ? `Interesse: ${j.procedimentoInteresse}` : null, j.modo === "demonstracao" ? "modo demonstração" : null]
        .filter(Boolean)
        .join(" · ");
      setMsgs((m) => [...m, { autor: "ia", texto: j.resposta, info }]);
    } catch (err) {
      setMsgs((m) => [...m, { autor: "ia", texto: `Erro: ${err instanceof Error ? err.message : err}` }]);
    } finally {
      setPensando(false);
    }
  }

  return (
    <div className="cartao flex h-[calc(100vh-92px-64px)] flex-col">
      <div className="flex items-center justify-between border-b border-linha p-4">
        <div>
          <h2 className="flex items-center gap-2 font-serif text-lg"><Bot size={18} className="text-ouro" /> Testar a IA</h2>
          <p className="text-xs text-mudo">Converse como uma cliente. Nada é salvo.</p>
        </div>
        <button onClick={() => setMsgs([])} className="rounded-full p-2 text-suave hover:bg-bege" title="Limpar"><Eraser size={16} /></button>
      </div>
      <div className="rolagem flex-1 space-y-3 overflow-y-auto bg-fundo/60 p-4">
        {msgs.length === 0 && <p className="pt-10 text-center text-sm text-mudo">Pergunte algo como “Quanto custa o botox?” ou “Vocês têm estacionamento?”</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`flex flex-col ${m.autor === "ia" ? "items-end" : "items-start"}`}>
            <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm ${m.autor === "ia" ? "rounded-tr-md bg-ameixa text-white" : "rounded-tl-md border border-linha bg-white"}`}>{m.texto}</div>
            {m.info && <span className="mt-1 max-w-[85%] text-right text-[11px] text-suave">{m.info}</span>}
          </div>
        ))}
        {pensando && <div className="text-right text-sm text-suave animate-pulse">digitando…</div>}
      </div>
      <form onSubmit={enviar} className="flex gap-2 border-t border-linha p-3">
        <input className="campo rounded-full" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Mensagem da cliente…" />
        <button className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ameixa text-white disabled:opacity-50" disabled={!texto.trim() || pensando} aria-label="Enviar"><Send size={16} /></button>
      </form>
    </div>
  );
}

export default function BaseConhecimento() {
  const { banco, busca, atualizar, excluir } = useDados();
  const [categoria, setCategoria] = useState<"" | CategoriaConhecimento>("");
  const [editando, setEditando] = useState<ItemConhecimento | "novo" | null>(null);
  if (!banco) return <Carregando />;
  const q = normalizar(busca);
  const itens = banco.conhecimento.filter((k) => (!categoria || k.categoria === categoria) && (!q || normalizar(`${k.titulo} ${k.conteudo}`).includes(q)));
  const ativos = banco.conhecimento.filter((k) => k.ativo).length;

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {(["", ...CATEGORIAS] as const).map((c) => (
            <button key={c || "todas"} onClick={() => setCategoria(c)} className={`chip px-3 py-1.5 text-[13px] ${categoria === c ? "bg-ameixa text-white" : "bg-white text-texto border border-linha hover:border-ouro"}`}>
              {c || "Todas"}
            </button>
          ))}
          <span className="text-sm text-mudo">{ativos} de {banco.conhecimento.length} ativos</span>
          <button className="btn-primario ml-auto" onClick={() => setEditando("novo")}><Plus size={16} /> Novo conteúdo</button>
        </div>
        {itens.length === 0 ? (
          <div className="cartao"><Vazio texto="Nenhum conteúdo encontrado." /></div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {itens.map((k) => (
              <article key={k.id} className={`cartao flex flex-col p-5 ${k.ativo ? "" : "opacity-60"}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="chip bg-bege text-ouro-esc">{k.categoria}</span>
                    <h3 className="mt-2 font-serif text-lg leading-snug">{k.titulo}</h3>
                  </div>
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-suave" title="A IA usa apenas conteúdos ativos">
                    <input type="checkbox" checked={k.ativo} onChange={(e) => atualizar("conhecimento", k.id, { ativo: e.target.checked })} className="accent-ameixa" />
                    Ativo
                  </label>
                </div>
                <p className="mt-2 line-clamp-5 flex-1 whitespace-pre-wrap text-sm leading-relaxed text-texto">{k.conteudo}</p>
                <div className="mt-3 flex justify-end gap-1">
                  <button onClick={() => setEditando(k)} className="rounded-full p-2 text-suave hover:bg-bege hover:text-ameixa" title="Editar"><Pencil size={16} /></button>
                  <button onClick={() => confirm(`Excluir "${k.titulo}"?`) && excluir("conhecimento", k.id)} className="rounded-full p-2 text-suave hover:bg-bege hover:text-perigo" title="Excluir"><Trash2 size={16} /></button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
      <div className="xl:sticky xl:top-0 xl:self-start">
        <Simulador />
      </div>
      <Modal aberto={editando !== null} onFechar={() => setEditando(null)} titulo={editando === "novo" ? "Novo conteúdo" : "Editar conteúdo"} largura={640}>
        {editando !== null && <ItemForm item={editando === "novo" ? undefined : editando} onSalvo={() => setEditando(null)} />}
      </Modal>
    </div>
  );
}

"use client";
import { useState } from "react";
import { useDados } from "@/lib/cliente";
import type { Contato, Origem } from "@/lib/types";

const ORIGENS: Origem[] = ["Instagram", "Google", "Indicação", "Site", "WhatsApp", "Facebook", "Outro"];

export function ContatoForm({ contato, etapaInicial, onSalvo }: { contato?: Contato; etapaInicial?: string; onSalvo: () => void }) {
  const { banco, criar, atualizar } = useDados();
  const [f, setF] = useState({
    nome: contato?.nome ?? "",
    telefone: contato?.telefone ?? "",
    email: contato?.email ?? "",
    origem: contato?.origem ?? ("Instagram" as Origem),
    etapaId: contato?.etapaId ?? etapaInicial ?? banco?.configuracoes.etapas[0]?.id ?? "novo",
    procedimentoInteresse: contato?.procedimentoInteresse ?? "",
    valorEstimado: contato?.valorEstimado?.toString() ?? "",
    tags: contato?.tags.join(", ") ?? "",
    aniversario: contato?.aniversario ?? "",
    observacoes: contato?.observacoes ?? "",
  });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  if (!banco) return null;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const v = e.target.value;
    setF((s) => {
      const n = { ...s, [k]: v };
      if (k === "procedimentoInteresse" && !s.valorEstimado) {
        const p = banco.configuracoes.procedimentos.find((x) => x.nome === v);
        if (p) n.valorEstimado = String(p.preco);
      }
      return n;
    });
  };

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!f.nome.trim() || !f.telefone.trim()) return setErro("Nome e telefone são obrigatórios.");
    setSalvando(true);
    const dados = {
      ...f,
      nome: f.nome.trim(),
      valorEstimado: f.valorEstimado ? Number(f.valorEstimado) : undefined,
      tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean),
    };
    try {
      if (contato) await atualizar("contatos", contato.id, dados);
      else await criar("contatos", dados);
      onSalvo();
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao salvar");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form onSubmit={salvar} className="grid grid-cols-2 gap-4">
      <div className="col-span-2">
        <label className="rotulo">Nome *</label>
        <input className="campo" value={f.nome} onChange={set("nome")} autoFocus />
      </div>
      <div>
        <label className="rotulo">WhatsApp *</label>
        <input className="campo" value={f.telefone} onChange={set("telefone")} placeholder="(11) 90000-0000" />
      </div>
      <div>
        <label className="rotulo">E-mail</label>
        <input className="campo" type="email" value={f.email} onChange={set("email")} />
      </div>
      <div>
        <label className="rotulo">Origem</label>
        <select className="campo" value={f.origem} onChange={set("origem")}>
          {ORIGENS.map((o) => <option key={o}>{o}</option>)}
        </select>
      </div>
      <div>
        <label className="rotulo">Etapa do funil</label>
        <select className="campo" value={f.etapaId} onChange={set("etapaId")}>
          {banco.configuracoes.etapas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
        </select>
      </div>
      <div>
        <label className="rotulo">Procedimento de interesse</label>
        <select className="campo" value={f.procedimentoInteresse} onChange={set("procedimentoInteresse")}>
          <option value="">—</option>
          {banco.configuracoes.procedimentos.map((p) => <option key={p.id}>{p.nome}</option>)}
        </select>
      </div>
      <div>
        <label className="rotulo">Valor estimado (R$)</label>
        <input className="campo" type="number" min={0} step="0.01" value={f.valorEstimado} onChange={set("valorEstimado")} />
      </div>
      <div>
        <label className="rotulo">Aniversário</label>
        <input className="campo" type="date" value={f.aniversario} onChange={set("aniversario")} />
      </div>
      <div>
        <label className="rotulo">Tags (separadas por vírgula)</label>
        <input className="campo" value={f.tags} onChange={set("tags")} placeholder="primeira vez, VIP" />
      </div>
      <div className="col-span-2">
        <label className="rotulo">Observações</label>
        <textarea className="campo min-h-20" value={f.observacoes} onChange={set("observacoes")} />
      </div>
      {erro && <p className="col-span-2 text-sm text-perigo">{erro}</p>}
      <div className="col-span-2 flex justify-end gap-2">
        <button type="submit" className="btn-primario" disabled={salvando}>
          {salvando ? "Salvando…" : contato ? "Salvar alterações" : "Cadastrar contato"}
        </button>
      </div>
    </form>
  );
}

"use client";
import Link from "next/link";
import { useState } from "react";
import { MessageCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { useDados } from "@/lib/cliente";
import { Avatar, Carregando, ChipStatus, Modal, Vazio } from "@/components/ui";
import { ContatoForm } from "@/components/contato-form";
import { brl, dataBR, normalizar } from "@/lib/formato";
import type { Contato } from "@/lib/types";

export default function Contatos() {
  const { banco, busca, excluir } = useDados();
  const [etapa, setEtapa] = useState("");
  const [origem, setOrigem] = useState("");
  const [editando, setEditando] = useState<Contato | "novo" | null>(null);
  if (!banco) return <Carregando />;

  const q = normalizar(busca);
  const lista = banco.contatos.filter(
    (c) =>
      (!etapa || c.etapaId === etapa) &&
      (!origem || c.origem === origem) &&
      (!q || [c.nome, c.telefone, c.email, c.procedimentoInteresse, c.tags.join(" ")].some((x) => normalizar(x ?? "").includes(q) || (x ?? "").replace(/\D/g, "").includes(q.replace(/\D/g, "") || "§"))),
  );
  const etapaDe = (id: string) => banco.configuracoes.etapas.find((e) => e.id === id);
  const origens = [...new Set(banco.contatos.map((c) => c.origem))];

  return (
    <div className="cartao">
      <div className="flex flex-wrap items-center gap-3 border-b border-linha p-4">
        <select className="campo w-auto" value={etapa} onChange={(e) => setEtapa(e.target.value)}>
          <option value="">Todas as etapas</option>
          {banco.configuracoes.etapas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
        </select>
        <select className="campo w-auto" value={origem} onChange={(e) => setOrigem(e.target.value)}>
          <option value="">Todas as origens</option>
          {origens.map((o) => <option key={o}>{o}</option>)}
        </select>
        <span className="text-sm text-mudo">{lista.length} contato{lista.length === 1 ? "" : "s"}</span>
        <button className="btn-primario ml-auto" onClick={() => setEditando("novo")}>
          <Plus size={16} /> Novo contato
        </button>
      </div>

      {lista.length === 0 ? (
        <Vazio texto="Nenhum contato encontrado." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wider text-suave">
                <th className="px-4 py-3 font-medium">Contato</th>
                <th className="px-4 py-3 font-medium">Etapa</th>
                <th className="px-4 py-3 font-medium">Interesse</th>
                <th className="px-4 py-3 font-medium">Origem</th>
                <th className="px-4 py-3 text-right font-medium">Valor</th>
                <th className="px-4 py-3 font-medium">Atendimento</th>
                <th className="px-4 py-3 font-medium">Cadastro</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {lista.map((c) => {
                const e = etapaDe(c.etapaId);
                const conversa = banco.conversas.find((v) => v.contatoId === c.id && v.status !== "encerrada") ?? banco.conversas.find((v) => v.contatoId === c.id);
                return (
                  <tr key={c.id} className="border-t border-linha hover:bg-fundo">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Avatar nome={c.nome} tamanho={36} />
                        <div>
                          <div className="whitespace-nowrap font-medium text-tinta">{c.nome}</div>
                          <div className="text-xs text-mudo">{c.telefone}</div>
                        </div>
                        {c.tags.map((t) => <span key={t} className="chip whitespace-nowrap bg-bege text-texto">{t}</span>)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {e && (
                        <span className="chip whitespace-nowrap" style={{ background: `${e.cor}22`, color: "#2A2926" }}>
                          <span className="h-2 w-2 rounded-full" style={{ background: e.cor }} />
                          {e.nome}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-texto">{c.procedimentoInteresse || "—"}</td>
                    <td className="px-4 py-3 text-texto">{c.origem}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{c.valorEstimado ? brl(c.valorEstimado) : "—"}</td>
                    <td className="px-4 py-3">{conversa ? <ChipStatus status={conversa.status} /> : <span className="text-mudo">—</span>}</td>
                    <td className="px-4 py-3 text-texto">{dataBR(c.criadoEm)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {conversa && (
                          <Link href={`/conversas?c=${conversa.id}`} className="rounded-full p-2 text-suave hover:bg-bege hover:text-ameixa" title="Abrir conversa">
                            <MessageCircle size={16} />
                          </Link>
                        )}
                        <button onClick={() => setEditando(c)} className="rounded-full p-2 text-suave hover:bg-bege hover:text-ameixa" title="Editar">
                          <Pencil size={16} />
                        </button>
                        <button
                          onClick={() => confirm(`Excluir ${c.nome} e suas conversas?`) && excluir("contatos", c.id)}
                          className="rounded-full p-2 text-suave hover:bg-bege hover:text-perigo"
                          title="Excluir"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal aberto={editando !== null} onFechar={() => setEditando(null)} titulo={editando === "novo" ? "Novo contato" : "Editar contato"} largura={620}>
        {editando !== null && <ContatoForm contato={editando === "novo" ? undefined : editando} onSalvo={() => setEditando(null)} />}
      </Modal>
    </div>
  );
}

"use client";
import Link from "next/link";
import { useState } from "react";
import { MessageCircle, Plus } from "lucide-react";
import { useDados } from "@/lib/cliente";
import { Avatar, Carregando, ChipStatus, Modal } from "@/components/ui";
import { ContatoForm } from "@/components/contato-form";
import { brl, normalizar } from "@/lib/formato";
import type { Contato } from "@/lib/types";

export default function Funil() {
  const { banco, busca, atualizar } = useDados();
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [editando, setEditando] = useState<Contato | null>(null);
  const [novoEm, setNovoEm] = useState<string | null>(null);
  if (!banco) return <Carregando />;

  const q = normalizar(busca);
  const contatos = banco.contatos.filter((c) => !q || normalizar(`${c.nome} ${c.telefone} ${c.procedimentoInteresse ?? ""}`).includes(q));

  async function mover(contatoId: string, etapaId: string) {
    const c = banco!.contatos.find((x) => x.id === contatoId);
    if (c && c.etapaId !== etapaId) await atualizar("contatos", contatoId, { etapaId });
  }

  return (
    <>
      <div className="rolagem flex h-[calc(100vh-92px-64px)] gap-4 overflow-x-auto pb-2">
        {banco.configuracoes.etapas.map((e) => {
          const cards = contatos.filter((c) => c.etapaId === e.id);
          const total = cards.reduce((s, c) => s + (c.valorEstimado ?? 0), 0);
          return (
            <div
              key={e.id}
              onDragOver={(ev) => {
                ev.preventDefault();
                setSobre(e.id);
              }}
              onDragLeave={() => setSobre((s) => (s === e.id ? null : s))}
              onDrop={(ev) => {
                ev.preventDefault();
                const id = ev.dataTransfer.getData("text/plain");
                setSobre(null);
                setArrastando(null);
                if (id) mover(id, e.id);
              }}
              className={`flex w-[280px] shrink-0 flex-col rounded-2xl border bg-bege/60 transition-colors ${sobre === e.id ? "border-ouro bg-bege2" : "border-transparent"}`}
            >
              <div className="px-4 pt-4">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: e.cor }} />
                  <span className="flex-1 text-sm font-semibold text-tinta">{e.nome}</span>
                  <span className="chip bg-white text-texto">{cards.length}</span>
                </div>
                <div className="mt-1 text-xs text-mudo">{brl(total)}</div>
              </div>
              <div className="rolagem flex-1 space-y-2 overflow-y-auto p-3">
                {cards.map((c) => {
                  const conversa = banco.conversas.find((v) => v.contatoId === c.id && v.status !== "encerrada");
                  return (
                    <div
                      key={c.id}
                      draggable
                      onDragStart={(ev) => {
                        ev.dataTransfer.setData("text/plain", c.id);
                        setArrastando(c.id);
                      }}
                      onDragEnd={() => setArrastando(null)}
                      onClick={() => setEditando(c)}
                      className={`cartao cursor-grab p-3 hover:border-ouro/60 active:cursor-grabbing ${arrastando === c.id ? "opacity-50" : ""}`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Avatar nome={c.nome} tamanho={32} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-sm font-medium">{c.nome}</div>
                          <div className="text-xs text-mudo">{c.origem}</div>
                        </div>
                        {conversa && (
                          <Link
                            href={`/conversas?c=${conversa.id}`}
                            onClick={(ev) => ev.stopPropagation()}
                            className="rounded-full p-1.5 text-suave hover:bg-bege hover:text-ameixa"
                            title="Abrir conversa"
                          >
                            <MessageCircle size={15} />
                          </Link>
                        )}
                      </div>
                      {c.procedimentoInteresse && <div className="mt-2 text-xs text-texto">{c.procedimentoInteresse}</div>}
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-sm font-semibold text-ameixa">{c.valorEstimado ? brl(c.valorEstimado) : "—"}</span>
                        {conversa && <ChipStatus status={conversa.status} />}
                      </div>
                    </div>
                  );
                })}
                <button onClick={() => setNovoEm(e.id)} className="flex w-full items-center justify-center gap-1 rounded-xl py-2 text-xs text-suave hover:bg-white">
                  <Plus size={14} /> Adicionar
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <Modal aberto={!!editando} onFechar={() => setEditando(null)} titulo="Editar lead" largura={620}>
        {editando && <ContatoForm contato={editando} onSalvo={() => setEditando(null)} />}
      </Modal>
      <Modal aberto={!!novoEm} onFechar={() => setNovoEm(null)} titulo="Novo lead" largura={620}>
        {novoEm && <ContatoForm etapaInicial={novoEm} onSalvo={() => setNovoEm(null)} />}
      </Modal>
    </>
  );
}

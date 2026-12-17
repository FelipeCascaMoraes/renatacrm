"use client";
import { X } from "lucide-react";
import { useEffect } from "react";
import { iniciais } from "@/lib/formato";
import type { StatusConversa } from "@/lib/types";

export function Avatar({ nome, tamanho = 40, ponto }: { nome: string; tamanho?: number; ponto?: string }) {
  return (
    <div className="relative shrink-0" style={{ width: tamanho, height: tamanho }}>
      <div
        className="flex h-full w-full items-center justify-center rounded-full bg-ameixa-claro font-semibold text-ameixa"
        style={{ fontSize: tamanho * 0.36 }}
      >
        {iniciais(nome)}
      </div>
      {ponto && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white" style={{ background: ponto }} />}
    </div>
  );
}

export const STATUS_CONVERSA: Record<StatusConversa, { rotulo: string; cor: string; fundo: string; ponto: string }> = {
  ia: { rotulo: "IA", cor: "#4A2B4C", fundo: "#F2ECF2", ponto: "#1FA855" },
  equipe: { rotulo: "Equipe", cor: "#96733F", fundo: "#F8F0E2", ponto: "#B0894F" },
  pausada: { rotulo: "Pausada", cor: "#6B6862", fundo: "#EFECE6", ponto: "#87837A" },
  encerrada: { rotulo: "Encerrada", cor: "#87837A", fundo: "#F3F1ED", ponto: "#C9C3B8" },
};

export function ChipStatus({ status }: { status: StatusConversa }) {
  const s = STATUS_CONVERSA[status];
  return (
    <span className="chip" style={{ color: s.cor, background: s.fundo }}>
      {s.rotulo}
    </span>
  );
}

export function Modal({
  aberto,
  onFechar,
  titulo,
  children,
  largura = 520,
}: {
  aberto: boolean;
  onFechar: () => void;
  titulo: string;
  children: React.ReactNode;
  largura?: number;
}) {
  useEffect(() => {
    if (!aberto) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [aberto, onFechar]);
  if (!aberto) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-tinta/40" onClick={onFechar} />
      <div className="cartao relative max-h-[90vh] w-full overflow-y-auto rolagem p-6" style={{ maxWidth: largura }}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="font-serif text-xl text-tinta">{titulo}</h2>
          <button onClick={onFechar} className="rounded-full p-1.5 text-suave hover:bg-bege" aria-label="Fechar">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Vazio({ texto }: { texto: string }) {
  return <div className="py-12 text-center text-sm text-mudo">{texto}</div>;
}

export function Carregando() {
  return <div className="flex h-64 items-center justify-center text-sm text-mudo">Carregando…</div>;
}

export function Kpi({ titulo, valor, detalhe, icone }: { titulo: string; valor: string; detalhe?: string; icone?: React.ReactNode }) {
  return (
    <div className="cartao p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-suave">{titulo}</span>
        {icone && <span className="text-ouro">{icone}</span>}
      </div>
      <div className="mt-2 font-serif text-[28px] leading-tight text-tinta">{valor}</div>
      {detalhe && <div className="mt-1 text-xs text-mudo">{detalhe}</div>}
    </div>
  );
}

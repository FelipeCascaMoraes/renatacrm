"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useSessao } from "./sessao";
import type { Banco, Colecao } from "./types";

export type BancoCliente = Banco & { ia: { conectada: boolean; modelo: string } };

interface Ctx {
  banco: BancoCliente | null;
  recarregar: () => Promise<void>;
  api: <T = unknown>(url: string, metodo?: string, corpo?: unknown) => Promise<T>;
  criar: (colecao: Colecao, item: object) => Promise<void>;
  atualizar: (colecao: Colecao, id: string, dados: object) => Promise<void>;
  excluir: (colecao: Colecao, id: string) => Promise<void>;
  busca: string;
  setBusca: (s: string) => void;
}

const DadosCtx = createContext<Ctx | null>(null);

export function DadosProvider({ children }: { children: React.ReactNode }) {
  const [banco, setBanco] = useState<BancoCliente | null>(null);
  const [busca, setBusca] = useState("");
  const montado = useRef(true);
  const { usuario, token, loginAtivo } = useSessao();
  const liberado = loginAtivo ? Boolean(usuario) : true;

  // Envia o token do Firebase (quando o login está ativo) em todas as chamadas à API.
  const cabecalhos = useCallback(async (): Promise<Record<string, string>> => {
    const t = await token();
    return t ? { Authorization: `Bearer ${t}` } : {};
  }, [token]);

  const recarregar = useCallback(async () => {
    const r = await fetch("/api/banco", { cache: "no-store", headers: await cabecalhos() });
    if (r.ok && montado.current) setBanco(await r.json());
  }, [cabecalhos]);

  const api = useCallback(
    async <T,>(url: string, metodo = "POST", corpo?: unknown): Promise<T> => {
      const r = await fetch(url, {
        method: metodo,
        headers: { "Content-Type": "application/json", ...(await cabecalhos()) },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
      const json = await r.json().catch(() => ({}));
      await recarregar();
      if (!r.ok) throw new Error(json.erro ?? `Erro ${r.status}`);
      return json as T;
    },
    [recarregar, cabecalhos],
  );

  useEffect(() => {
    if (!liberado) return;
    montado.current = true;
    recarregar();
    // Atualiza a cada 5s para refletir respostas da IA e novas mensagens.
    const t = setInterval(recarregar, 5000);
    return () => {
      montado.current = false;
      clearInterval(t);
    };
  }, [recarregar, liberado]);

  const valor: Ctx = {
    banco,
    recarregar,
    api,
    busca,
    setBusca,
    criar: async (c, item) => void (await api(`/api/${c}`, "POST", item)),
    atualizar: async (c, id, dados) => void (await api(`/api/${c}/${id}`, "PATCH", dados)),
    excluir: async (c, id) => void (await api(`/api/${c}/${id}`, "DELETE")),
  };
  return <DadosCtx.Provider value={valor}>{children}</DadosCtx.Provider>;
}

export function useDados() {
  const c = useContext(DadosCtx);
  if (!c) throw new Error("useDados fora do DadosProvider");
  return c;
}

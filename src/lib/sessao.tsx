"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { onIdTokenChanged, signOut, type User } from "firebase/auth";
import { authCliente, loginAtivo } from "./firebase-client";

interface Sessao {
  /** undefined = ainda verificando; null = deslogado */
  usuario: User | null | undefined;
  loginAtivo: boolean;
  token: () => Promise<string | null>;
  sair: () => Promise<void>;
}

const SessaoCtx = createContext<Sessao | null>(null);

export function SessaoProvider({ children }: { children: React.ReactNode }) {
  const [usuario, setUsuario] = useState<User | null | undefined>(loginAtivo ? undefined : null);

  useEffect(() => {
    const auth = authCliente();
    if (!auth) return;
    return onIdTokenChanged(auth, (u) => setUsuario(u));
  }, []);

  // Funções estáveis: evitam recriar o polling de dados a cada renderização.
  const token = useCallback(async () => {
    const atual = authCliente()?.currentUser;
    return atual ? atual.getIdToken() : null;
  }, []);
  const sair = useCallback(async () => {
    const auth = authCliente();
    if (auth) await signOut(auth);
  }, []);
  const valor = useMemo<Sessao>(() => ({ usuario, loginAtivo, token, sair }), [usuario, token, sair]);
  return <SessaoCtx.Provider value={valor}>{children}</SessaoCtx.Provider>;
}

export function useSessao() {
  const s = useContext(SessaoCtx);
  if (!s) throw new Error("useSessao fora do SessaoProvider");
  return s;
}

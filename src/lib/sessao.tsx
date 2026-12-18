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
  /** Recarrega os dados do usuário (nome, foto, e-mail) depois de editar o perfil. */
  atualizar: () => Promise<void>;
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
  // O Firebase altera o mesmo objeto User ao editar o perfil; o contador força a nova renderização.
  const [revisao, setRevisao] = useState(0);
  const atualizar = useCallback(async () => {
    const atual = authCliente()?.currentUser;
    if (!atual) return;
    await atual.reload();
    setUsuario(authCliente()?.currentUser ?? null);
    setRevisao((r) => r + 1);
  }, []);
  const valor = useMemo<Sessao>(
    () => ({ usuario, loginAtivo, token, sair, atualizar }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [usuario, token, sair, atualizar, revisao],
  );
  return <SessaoCtx.Provider value={valor}>{children}</SessaoCtx.Provider>;
}

export function useSessao() {
  const s = useContext(SessaoCtx);
  if (!s) throw new Error("useSessao fora do SessaoProvider");
  return s;
}

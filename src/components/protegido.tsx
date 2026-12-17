"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSessao } from "@/lib/sessao";
import { Carregando } from "./ui";

/** Só mostra o CRM para quem está logado (quando o login está ativo). */
export function Protegido({ children }: { children: React.ReactNode }) {
  const { usuario, loginAtivo } = useSessao();
  const router = useRouter();
  const bloqueado = loginAtivo && !usuario;

  useEffect(() => {
    if (loginAtivo && usuario === null) router.replace("/login");
  }, [loginAtivo, usuario, router]);

  if (bloqueado) return <div className="h-screen"><Carregando /></div>;
  return <>{children}</>;
}

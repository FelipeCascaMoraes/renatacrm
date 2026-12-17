"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { authCliente } from "@/lib/firebase-client";
import { useSessao } from "@/lib/sessao";

const MENSAGENS: Record<string, string> = {
  "auth/invalid-credential": "E-mail ou senha incorretos.",
  "auth/invalid-email": "E-mail inválido.",
  "auth/user-disabled": "Este usuário foi desativado.",
  "auth/too-many-requests": "Muitas tentativas. Aguarde alguns minutos e tente de novo.",
  "auth/network-request-failed": "Sem conexão. Verifique sua internet.",
};

const traduzir = (e: unknown) => MENSAGENS[(e as { code?: string })?.code ?? ""] ?? "Não foi possível entrar. Tente novamente.";

export default function Login() {
  const router = useRouter();
  const { usuario, loginAtivo } = useSessao();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  // Já logado (ou login desativado em modo local): vai direto para o CRM.
  useEffect(() => {
    if (usuario || !loginAtivo) router.replace("/dashboard");
  }, [usuario, loginAtivo, router]);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    const auth = authCliente();
    if (!auth) return;
    setErro("");
    setAviso("");
    setCarregando(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), senha);
      router.replace("/dashboard");
    } catch (err) {
      setErro(traduzir(err));
      setCarregando(false);
    }
  }

  async function esqueci() {
    const auth = authCliente();
    setErro("");
    setAviso("");
    if (!auth || !email.trim()) return setErro("Digite seu e-mail para receber o link de redefinição.");
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setAviso("Se o e-mail estiver cadastrado, você vai receber um link para criar uma nova senha.");
    } catch (err) {
      setErro(traduzir(err));
    }
  }

  return (
    <div className="flex min-h-screen">
      <div className="relative hidden w-[46%] overflow-hidden bg-ameixa lg:block">
        <Image src="/brand/renata.jpg" alt="Renata Cascaioli" fill className="object-cover object-top opacity-80" priority sizes="46vw" />
        <div className="absolute inset-0 bg-gradient-to-t from-ameixa-esc via-ameixa/30 to-transparent" />
        <div className="absolute bottom-0 p-12 text-white">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ouro-claro">Estética e Sobrancelhas · Jundiaí</p>
          <h2 className="mt-3 font-serif text-4xl leading-tight">Beleza com verdade, atendimento com cuidado.</h2>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center p-6">
        <form onSubmit={entrar} className="w-full max-w-sm">
          <Image src="/brand/logo-recortado.png" alt="Renata Cascaioli – Estética e Sobrancelhas" width={407} height={184} className="mx-auto h-auto w-[220px] mix-blend-multiply" priority />
          <h1 className="mt-8 text-center font-serif text-2xl text-tinta">Acesse o painel</h1>
          <p className="mt-1 text-center text-sm text-suave">Acesso restrito à equipe</p>

          <div className="mt-8 space-y-4">
            <div>
              <label className="rotulo" htmlFor="email">E-mail</label>
              <input id="email" type="email" autoComplete="email" className="campo py-2.5" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
            </div>
            <div>
              <label className="rotulo" htmlFor="senha">Senha</label>
              <div className="relative">
                <input id="senha" type={verSenha ? "text" : "password"} autoComplete="current-password" className="campo py-2.5 pr-10" value={senha} onChange={(e) => setSenha(e.target.value)} required />
                <button type="button" onClick={() => setVerSenha((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-mudo hover:text-ameixa" aria-label={verSenha ? "Ocultar senha" : "Mostrar senha"}>
                  {verSenha ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
            {erro && <p className="text-sm text-perigo">{erro}</p>}
            {aviso && <p className="text-sm text-verde">{aviso}</p>}
            <button className="btn-primario w-full py-3" disabled={carregando || !loginAtivo}>
              <LogIn size={17} /> {carregando ? "Entrando…" : "Entrar"}
            </button>
            <button type="button" onClick={esqueci} className="block w-full text-center text-sm text-ouro-esc hover:underline">
              Esqueci minha senha
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { sendPasswordResetEmail, signInWithEmailAndPassword } from "firebase/auth";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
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
    <div className="flex min-h-screen bg-white">
      {/* Painel da marca */}
      <aside className="relative hidden w-[48%] flex-col justify-between overflow-hidden bg-gradient-to-br from-ameixa-esc via-ameixa to-[#5a3a5c] p-14 text-white lg:flex">
        <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-ouro/15 blur-3xl" />
        <span aria-hidden className="pointer-events-none absolute -bottom-24 -right-4 select-none font-serif text-[22rem] leading-none text-white/[0.05]">
          RC
        </span>

        <div className="relative">
          <span className="block h-px w-10 bg-ouro-claro" />
          <p className="mt-6 font-serif text-lg uppercase tracking-[0.25em]">Renata Cascaioli</p>
          <p className="mt-2 text-[11px] font-medium uppercase tracking-[0.25em] text-white/60">Estética &amp; Sobrancelhas · Jundiaí</p>
        </div>

        <div className="relative max-w-md">
          <h2 className="font-serif text-5xl leading-[1.15]">Beleza com verdade, atendimento com cuidado.</h2>
          <p className="mt-6 text-[15px] leading-relaxed text-white/70">
            Cada conversa, cada agendamento e cada retorno em um só lugar — para a equipe chegar preparada em todo atendimento.
          </p>
        </div>

        <p className="relative text-[11px] font-medium uppercase tracking-[0.25em] text-white/45">Painel administrativo · Acesso restrito</p>
      </aside>

      {/* Formulário */}
      <main className="flex flex-1 items-center justify-center p-6 sm:p-12">
        <form onSubmit={entrar} className="w-full max-w-[420px]">
          <Image src="/brand/logo-recortado.png" alt="Renata Cascaioli – Estética e Sobrancelhas" width={407} height={184} className="mb-10 h-auto w-[180px] mix-blend-multiply lg:hidden" priority />

          <span className="block h-px w-10 bg-ouro" />
          <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.25em] text-ouro-esc">Espaço da equipe</p>
          <h1 className="mt-2 font-serif text-4xl text-tinta">Acesse o painel</h1>
          <p className="mt-3 text-[15px] text-suave">Entre com seu e-mail e senha para acompanhar o dia a dia da clínica.</p>

          <div className="mt-10 space-y-5">
            <div>
              <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.18em] text-suave" htmlFor="email">E-mail</label>
              <div className="relative">
                <Mail size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mudo" />
                <input id="email" type="email" autoComplete="email" placeholder="seu@email.com" className="campo rounded-xl py-3.5 pl-11" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
              </div>
            </div>
            <div>
              <label className="mb-2 block text-[11px] font-semibold uppercase tracking-[0.18em] text-suave" htmlFor="senha">Senha</label>
              <div className="relative">
                <Lock size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mudo" />
                <input id="senha" type={verSenha ? "text" : "password"} autoComplete="current-password" placeholder="Sua senha" className="campo rounded-xl py-3.5 pl-11 pr-11" value={senha} onChange={(e) => setSenha(e.target.value)} required />
                <button type="button" onClick={() => setVerSenha((v) => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-mudo hover:text-ameixa" aria-label={verSenha ? "Ocultar senha" : "Mostrar senha"}>
                  {verSenha ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <button type="button" onClick={esqueci} className="text-sm text-ouro-esc underline decoration-ouro/40 underline-offset-4 hover:decoration-ouro-esc">
                Esqueci minha senha
              </button>
            </div>

            {erro && <p className="text-sm text-perigo">{erro}</p>}
            {aviso && <p className="text-sm text-verde">{aviso}</p>}

            <button className="btn-primario w-full rounded-xl py-4 text-sm font-semibold uppercase tracking-[0.2em]" disabled={carregando || !loginAtivo}>
              {carregando ? "Entrando…" : "Entrar"}
            </button>
          </div>

          <p className="mt-12 text-center text-xs text-mudo">Renata Cascaioli · Estética &amp; Sobrancelhas</p>
        </form>
      </main>
    </div>
  );
}

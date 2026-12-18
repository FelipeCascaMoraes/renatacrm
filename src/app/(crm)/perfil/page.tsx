"use client";
import { useRef, useState } from "react";
import { Camera, KeyRound, Loader2, Mail, Save, Trash2, UserRound } from "lucide-react";
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
  type User,
} from "firebase/auth";
import { useSessao } from "@/lib/sessao";
import { useDados } from "@/lib/cliente";
import { prepararImagem } from "@/lib/imagem";
import { Carregando } from "@/components/ui";

const FOTO_PADRAO = "/brand/renata.jpg";
const ehBlob = (url?: string | null) => Boolean(url && /^https:\/\/[a-z0-9.-]+\.blob\.vercel-storage\.com\//i.test(url));

/** Mensagens do Firebase em português. */
function mensagemErro(e: unknown): string {
  const codigo = (e as { code?: string })?.code ?? "";
  const mapa: Record<string, string> = {
    "auth/wrong-password": "A senha atual está incorreta.",
    "auth/invalid-credential": "A senha atual está incorreta.",
    "auth/missing-password": "Digite a senha atual.",
    "auth/weak-password": "A nova senha é fraca demais. Use pelo menos 6 caracteres.",
    "auth/email-already-in-use": "Esse e-mail já está em uso por outra conta.",
    "auth/invalid-email": "Esse e-mail não é válido.",
    "auth/too-many-requests": "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.",
    "auth/requires-recent-login": "Por segurança, saia e entre de novo na conta antes de fazer essa alteração.",
    "auth/network-request-failed": "Sem conexão com a internet. Tente de novo.",
  };
  if (mapa[codigo]) return mapa[codigo];
  return e instanceof Error ? e.message : "Não foi possível salvar. Tente de novo.";
}

/** Confirma a senha atual: o Firebase exige login recente para trocar e-mail e senha. */
async function confirmarSenha(usuario: User, senhaAtual: string) {
  if (!usuario.email) throw new Error("Conta sem e-mail cadastrado.");
  await reauthenticateWithCredential(usuario, EmailAuthProvider.credential(usuario.email, senhaAtual));
}

type Aviso = { tipo: "ok" | "erro"; texto: string } | null;

function AvisoLinha({ aviso }: { aviso: Aviso }) {
  if (!aviso) return null;
  return (
    <p className={`rounded-xl px-3 py-2 text-sm ${aviso.tipo === "ok" ? "bg-[#EAF6EE] text-[#1E7A44]" : "bg-[#FBEAEA] text-[#A23B3B]"}`}>{aviso.texto}</p>
  );
}

function Secao({ icone, titulo, descricao, children }: { icone: React.ReactNode; titulo: string; descricao: string; children: React.ReactNode }) {
  return (
    <section className="cartao p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="mt-0.5 rounded-xl bg-ameixa-claro p-2 text-ameixa">{icone}</span>
        <div>
          <h2 className="font-serif text-lg text-tinta">{titulo}</h2>
          <p className="text-sm text-suave">{descricao}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

export default function PerfilPage() {
  const { usuario, loginAtivo } = useSessao();
  if (!loginAtivo) {
    return (
      <div className="cartao mx-auto max-w-2xl p-6 text-sm text-suave">
        O login está desativado neste ambiente (modo demonstração), então não há perfil para editar. Configure as variáveis
        <code className="mx-1 rounded bg-bege px-1">NEXT_PUBLIC_FIREBASE_*</code>para ativar o login e o perfil.
      </div>
    );
  }
  if (!usuario) return <Carregando />;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <DadosPessoais usuario={usuario} />
      <TrocarEmail usuario={usuario} />
      <TrocarSenha usuario={usuario} />
    </div>
  );
}

/* ---------------- Foto e nome ---------------- */

function DadosPessoais({ usuario }: { usuario: User }) {
  const { atualizar } = useSessao();
  const { api } = useDados();
  const [nome, setNome] = useState(usuario.displayName ?? "");
  const [salvando, setSalvando] = useState(false);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [aviso, setAviso] = useState<Aviso>(null);
  const input = useRef<HTMLInputElement>(null);

  const foto = usuario.photoURL || FOTO_PADRAO;
  const nomeAlterado = nome.trim() !== (usuario.displayName ?? "");

  async function trocarFoto(arquivo: File | undefined) {
    if (!arquivo) return;
    if (!arquivo.type.startsWith("image/")) return setAviso({ tipo: "erro", texto: "Escolha um arquivo de imagem (JPG, PNG ou WEBP)." });
    setAviso(null);
    setEnviandoFoto(true);
    const anterior = usuario.photoURL;
    try {
      const { tipo, dados } = await prepararImagem(arquivo, 512);
      const { url } = await api<{ url: string }>("/api/upload", "POST", { nome: "perfil", tipo, dados, pasta: "perfil" });
      await updateProfile(usuario, { photoURL: url });
      await atualizar();
      if (ehBlob(anterior)) api("/api/upload", "DELETE", { urls: [anterior] }).catch(() => undefined);
      setAviso({ tipo: "ok", texto: "Foto atualizada." });
    } catch (e) {
      setAviso({ tipo: "erro", texto: mensagemErro(e) });
    } finally {
      setEnviandoFoto(false);
      if (input.current) input.current.value = "";
    }
  }

  async function removerFoto() {
    const anterior = usuario.photoURL;
    setAviso(null);
    setEnviandoFoto(true);
    try {
      await updateProfile(usuario, { photoURL: null });
      await atualizar();
      if (ehBlob(anterior)) api("/api/upload", "DELETE", { urls: [anterior] }).catch(() => undefined);
      setAviso({ tipo: "ok", texto: "Foto removida. Voltamos a usar a foto padrão da clínica." });
    } catch (e) {
      setAviso({ tipo: "erro", texto: mensagemErro(e) });
    } finally {
      setEnviandoFoto(false);
    }
  }

  async function salvarNome(e: React.FormEvent) {
    e.preventDefault();
    const limpo = nome.trim();
    if (!limpo) return setAviso({ tipo: "erro", texto: "Digite seu nome." });
    setAviso(null);
    setSalvando(true);
    try {
      await updateProfile(usuario, { displayName: limpo });
      await atualizar();
      setNome(limpo);
      setAviso({ tipo: "ok", texto: "Nome atualizado." });
    } catch (e) {
      setAviso({ tipo: "erro", texto: mensagemErro(e) });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Secao icone={<UserRound size={18} />} titulo="Seus dados" descricao="Como você aparece no topo do sistema.">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
        <div className="flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={enviandoFoto}
            className="group relative h-28 w-28 overflow-hidden rounded-full ring-4 ring-ouro/30"
            aria-label="Trocar foto"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- foto pode vir do Vercel Blob */}
            <img src={foto} alt={usuario.displayName || "Foto de perfil"} className="h-full w-full object-cover object-top" />
            <span
              className={`absolute inset-0 flex items-center justify-center bg-tinta/45 text-white transition-opacity ${
                enviandoFoto ? "opacity-100" : "opacity-0 group-hover:opacity-100"
              }`}
            >
              {enviandoFoto ? <Loader2 size={24} className="animate-spin" /> : <Camera size={24} />}
            </span>
          </button>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => trocarFoto(e.target.files?.[0])} />
          <div className="flex gap-2">
            <button type="button" onClick={() => input.current?.click()} disabled={enviandoFoto} className="btn-linha px-3 py-1.5 text-xs">
              <Camera size={14} /> Trocar foto
            </button>
            {usuario.photoURL && (
              <button type="button" onClick={removerFoto} disabled={enviandoFoto} className="btn-linha px-3 py-1.5 text-xs" aria-label="Remover foto">
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>

        <form onSubmit={salvarNome} className="flex-1 space-y-4">
          <label className="block">
            <span className="rotulo">Nome</span>
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Seu nome" maxLength={60} className="campo" />
          </label>
          <label className="block">
            <span className="rotulo">E-mail de acesso</span>
            <input value={usuario.email ?? ""} disabled className="campo bg-bege/60 text-suave" />
          </label>
          <div className="flex items-center justify-end gap-3">
            <button type="submit" disabled={!nomeAlterado || salvando} className="btn-primario">
              {salvando ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Salvar nome
            </button>
          </div>
        </form>
      </div>
      <div className="mt-4">
        <AvisoLinha aviso={aviso} />
      </div>
    </Secao>
  );
}

/* ---------------- E-mail ---------------- */

function TrocarEmail({ usuario }: { usuario: User }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<Aviso>(null);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    const novo = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(novo)) return setAviso({ tipo: "erro", texto: "Digite um e-mail válido." });
    if (novo === usuario.email?.toLowerCase()) return setAviso({ tipo: "erro", texto: "Esse já é o seu e-mail atual." });
    setAviso(null);
    setSalvando(true);
    try {
      await confirmarSenha(usuario, senha);
      await verifyBeforeUpdateEmail(usuario, novo);
      setEmail("");
      setSenha("");
      setAviso({
        tipo: "ok",
        texto: `Enviamos um link de confirmação para ${novo}. O e-mail de acesso só muda depois que você clicar no link. Até lá, continue entrando com ${usuario.email}.`,
      });
    } catch (e) {
      setAviso({ tipo: "erro", texto: mensagemErro(e) });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Secao icone={<Mail size={18} />} titulo="Trocar e-mail" descricao="O e-mail que você usa para entrar no sistema. Pedimos a senha atual por segurança.">
      <form onSubmit={salvar} className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="rotulo">Novo e-mail</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@exemplo.com" autoComplete="email" className="campo" />
        </label>
        <label className="block">
          <span className="rotulo">Senha atual</span>
          <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" className="campo" />
        </label>
        <div className="sm:col-span-2 flex flex-col gap-3">
          <AvisoLinha aviso={aviso} />
          <div className="flex justify-end">
            <button type="submit" disabled={!email || !senha || salvando} className="btn-primario">
              {salvando ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />} Enviar confirmação
            </button>
          </div>
        </div>
      </form>
    </Secao>
  );
}

/* ---------------- Senha ---------------- */

function TrocarSenha({ usuario }: { usuario: User }) {
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [repetir, setRepetir] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [aviso, setAviso] = useState<Aviso>(null);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (nova.length < 6) return setAviso({ tipo: "erro", texto: "A nova senha precisa ter pelo menos 6 caracteres." });
    if (nova !== repetir) return setAviso({ tipo: "erro", texto: "As duas senhas novas não são iguais." });
    if (nova === atual) return setAviso({ tipo: "erro", texto: "A nova senha precisa ser diferente da atual." });
    setAviso(null);
    setSalvando(true);
    try {
      await confirmarSenha(usuario, atual);
      await updatePassword(usuario, nova);
      setAtual("");
      setNova("");
      setRepetir("");
      setAviso({ tipo: "ok", texto: "Senha alterada. Use a nova senha no próximo login." });
    } catch (e) {
      setAviso({ tipo: "erro", texto: mensagemErro(e) });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Secao icone={<KeyRound size={18} />} titulo="Trocar senha" descricao="Use pelo menos 6 caracteres. Pedimos a senha atual por segurança.">
      <form onSubmit={salvar} className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className="rotulo">Senha atual</span>
          <input type="password" value={atual} onChange={(e) => setAtual(e.target.value)} autoComplete="current-password" className="campo" />
        </label>
        <label className="block">
          <span className="rotulo">Nova senha</span>
          <input type="password" value={nova} onChange={(e) => setNova(e.target.value)} autoComplete="new-password" className="campo" />
        </label>
        <label className="block">
          <span className="rotulo">Repita a nova senha</span>
          <input type="password" value={repetir} onChange={(e) => setRepetir(e.target.value)} autoComplete="new-password" className="campo" />
        </label>
        <div className="sm:col-span-3 flex flex-col gap-3">
          <AvisoLinha aviso={aviso} />
          <div className="flex justify-end">
            <button type="submit" disabled={!atual || !nova || !repetir || salvando} className="btn-primario">
              {salvando ? <Loader2 size={16} className="animate-spin" /> : <KeyRound size={16} />} Trocar senha
            </button>
          </div>
        </div>
      </form>
    </Secao>
  );
}

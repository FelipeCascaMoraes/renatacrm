"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, BookOpen, CalendarDays, LogOut, Kanban, LayoutDashboard, MessagesSquare, Search, Settings, UserRound, Users, Wallet } from "lucide-react";
import { useDados } from "@/lib/cliente";
import { useSessao } from "@/lib/sessao";

export const PAGINAS = [
  { href: "/dashboard", rotulo: "Dashboard", icone: LayoutDashboard, sub: "Visão geral dos atendimentos, do funil e do financeiro." },
  { href: "/contatos", rotulo: "Contatos", icone: Users, sub: "Todas as clientes e leads em um só lugar." },
  { href: "/agenda", rotulo: "Agenda", icone: CalendarDays, sub: "Atendimentos por dia e horário: mês, semana ou dia." },
  { href: "/funil", rotulo: "Funil de vendas", icone: Kanban, sub: "Arraste os cards para acompanhar cada lead até o fechamento." },
  { href: "/financeiro", rotulo: "Financeiro", icone: Wallet, sub: "Receitas, despesas e valores a receber." },
  { href: "/conversas", rotulo: "Central de conversas", icone: MessagesSquare, sub: "Acompanhe o assistente virtual e entre na conversa quando fizer sentido." },
  { href: "/base-conhecimento", rotulo: "Base de conhecimento", icone: BookOpen, sub: "O que a IA sabe sobre a clínica, os procedimentos e as políticas." },
  { href: "/configuracoes", rotulo: "Configurações", icone: Settings, sub: "Dados da clínica, assistente virtual, funil e procedimentos." },
  // Fora do menu lateral: aberta pelo nome/foto no topo.
  { href: "/perfil", rotulo: "Meu perfil", icone: UserRound, sub: "Seu nome, sua foto, seu e-mail de acesso e sua senha." },
];

const GRUPOS = [
  { titulo: "Atendimento", hrefs: ["/dashboard", "/contatos", "/agenda", "/funil", "/conversas"] },
  { titulo: "Gestão", hrefs: ["/financeiro"] },
  { titulo: "Inteligência artificial", hrefs: ["/base-conhecimento"] },
  { titulo: "Sistema", hrefs: ["/configuracoes"] },
];

export function Sidebar() {
  const path = usePathname();
  const { banco } = useDados();
  const { loginAtivo, sair } = useSessao();
  const pendentes = banco?.conversas.filter((c) => c.status === "equipe" && c.naoLidas > 0).length ?? 0;
  return (
    <aside className="flex w-[248px] shrink-0 flex-col border-r border-rosa-linha bg-gradient-to-b from-rosa-claro via-rosa to-rosa-medio">
      <div className="flex h-[92px] items-center justify-center border-b border-rosa-linha px-4">
        <Image src="/brand/logo-recortado.png" alt="Renata Cascaioli – Estética e Sobrancelhas" width={407} height={184} className="h-auto w-[180px]" priority />
      </div>
      <nav className="flex-1 space-y-4 overflow-y-auto p-3">
        {GRUPOS.map((g) => (
          <div key={g.titulo}>
            <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-suave">{g.titulo}</div>
            <div className="space-y-1">
              {PAGINAS.filter((p) => g.hrefs.includes(p.href)).map((p) => {
                const ativo = path.startsWith(p.href);
                const Icone = p.icone;
                return (
                  <Link
                    key={p.href}
                    href={p.href}
                    className={`relative flex items-center gap-3 rounded-xl border px-3 py-2 text-sm transition-colors ${
                      ativo
                        ? "border-white/80 bg-white/75 font-medium text-ameixa shadow-sm"
                        : "border-transparent text-texto hover:bg-white/45"
                    }`}
                  >
                    {ativo && <span className="absolute -left-3 top-1/2 h-6 w-1 -translate-y-1/2 rounded-r-full bg-ameixa" />}
                    <Icone size={18} className={ativo ? "text-ameixa" : "text-ouro"} />
                    <span className="flex-1">{p.rotulo}</span>
                    {p.href === "/conversas" && pendentes > 0 && (
                      <span className="chip bg-ouro px-2 text-white">{pendentes}</span>
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      {loginAtivo && (
        <div className="border-t border-rosa-linha p-3">
          <button
            onClick={sair}
            className="flex w-full items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 text-sm text-texto transition-colors hover:bg-white/45 hover:text-ameixa"
          >
            <LogOut size={18} className="text-ouro" />
            <span>Sair da conta</span>
          </button>
        </div>
      )}
    </aside>
  );
}

export function Topbar() {
  const path = usePathname();
  const { busca, setBusca, banco } = useDados();
  const { usuario } = useSessao();
  const pagina = PAGINAS.find((p) => path.startsWith(p.href)) ?? PAGINAS[0];
  const alertas = banco?.conversas.filter((c) => c.status === "equipe" && c.naoLidas > 0).length ?? 0;
  return (
    <header className="flex h-[92px] shrink-0 items-center gap-6 border-b border-linha bg-white px-8">
      <div className="min-w-0 flex-1">
        <h1 className="font-serif text-[26px] leading-tight text-tinta">{pagina.rotulo}</h1>
        <p className="truncate text-sm text-suave">{pagina.sub}</p>
      </div>
      <label className="relative hidden w-[300px] md:block">
        <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mudo" />
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar contato, telefone ou procedimento" className="campo rounded-full py-2.5 pl-10" />
      </label>
      <Link href="/conversas" className="relative rounded-full p-2 text-suave hover:bg-bege" aria-label="Notificações">
        <Bell size={20} />
        {alertas > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-ouro" />}
      </Link>
      <Link
        href="/perfil"
        title="Meu perfil"
        className={`group -mr-2 flex items-center gap-3 rounded-full py-1 pl-4 pr-2 transition-colors hover:bg-bege ${path.startsWith("/perfil") ? "bg-bege" : ""}`}
      >
        <div className="text-right leading-tight">
          <div className="text-sm font-semibold text-tinta group-hover:text-ameixa">{usuario?.displayName || "Renata Cascaioli"}</div>
          <div className="max-w-[200px] truncate text-xs text-suave">{usuario?.email ?? "Farmacêutica esteta"}</div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element -- foto pode vir do Vercel Blob */}
        <img
          src={usuario?.photoURL || "/brand/renata.jpg"}
          alt={usuario?.displayName || "Renata Cascaioli"}
          width={44}
          height={44}
          className="h-11 w-11 rounded-full object-cover object-top ring-2 ring-ouro/40"
        />
      </Link>
    </header>
  );
}

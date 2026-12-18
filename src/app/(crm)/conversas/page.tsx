"use client";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Bot, Check, CirclePause, CircleStop, EllipsisVertical, MessageSquarePlus, RotateCcw, Search, Send, ShieldCheck, User, UserRound } from "lucide-react";
import { useDados } from "@/lib/cliente";
import { Avatar, Carregando, ChipStatus, Modal, STATUS_CONVERSA } from "@/components/ui";
import { brl, dataHora, horaCurta, normalizar } from "@/lib/formato";
import type { Conversa, StatusConversa } from "@/lib/types";

type Filtro = "todas" | "naoLidas" | StatusConversa;
const FILTROS: Array<{ id: Filtro; rotulo: string }> = [
  { id: "todas", rotulo: "Todas" },
  { id: "naoLidas", rotulo: "Não lidas" },
  { id: "ia", rotulo: "Com a IA" },
  { id: "equipe", rotulo: "Com a equipe" },
  { id: "pausada", rotulo: "Pausadas" },
  { id: "encerrada", rotulo: "Encerradas" },
];

function filtrar(c: Conversa, f: Filtro) {
  if (f === "todas") return c.status !== "encerrada";
  if (f === "naoLidas") return c.naoLidas > 0;
  return c.status === f;
}

export default function Page() {
  return (
    <Suspense fallback={<Carregando />}>
      <Central />
    </Suspense>
  );
}

function Central() {
  const { banco, api } = useDados();
  const params = useSearchParams();
  const router = useRouter();
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");
  const [novaAberta, setNovaAberta] = useState(false);
  const selecionada = params.get("c");

  const lista = useMemo(() => {
    if (!banco) return [];
    const q = normalizar(busca);
    return [...banco.conversas]
      .filter((c) => filtrar(c, filtro))
      .filter((c) => {
        if (!q) return true;
        const ct = banco.contatos.find((x) => x.id === c.contatoId);
        return normalizar(`${ct?.nome} ${ct?.telefone} ${ct?.procedimentoInteresse ?? ""}`).includes(q) || (ct?.telefone ?? "").replace(/\D/g, "").includes(busca.replace(/\D/g, "") || "§");
      })
      .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
  }, [banco, filtro, busca]);

  const atual = banco?.conversas.find((c) => c.id === selecionada) ?? null;

  // Seleciona a primeira conversa automaticamente
  useEffect(() => {
    if (!selecionada && lista[0]) router.replace(`/conversas?c=${lista[0].id}`);
  }, [selecionada, lista, router]);

  // Marca como lida ao abrir
  useEffect(() => {
    if (atual && atual.naoLidas > 0) api(`/api/conversas/${atual.id}/acao`, "POST", { acao: "lida" }).catch(() => {});
  }, [atual?.id, atual?.naoLidas]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!banco) return <Carregando />;
  const contagem = (f: Filtro) => banco.conversas.filter((c) => filtrar(c, f)).length;

  return (
    <div className="cartao -m-2 flex h-[calc(100vh-92px-48px)] overflow-hidden">
      {/* Lista */}
      <aside className="flex w-[380px] shrink-0 flex-col border-r border-linha">
        <div className="space-y-3 p-4">
          <label className="relative block">
            <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-mudo" />
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, telefone ou procedimento" className="campo rounded-full py-2.5 pl-10" />
          </label>
          <div className="flex flex-wrap gap-2">
            {FILTROS.map((f) => {
              const ativo = filtro === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => setFiltro(f.id)}
                  className={`chip px-3 py-1.5 text-[13px] transition-colors ${ativo ? "bg-ameixa text-white" : "bg-bege text-texto hover:bg-bege2"}`}
                >
                  {f.rotulo}
                  <span className={`rounded-full px-1.5 text-xs ${ativo ? "bg-white/20" : "bg-white"}`}>{contagem(f.id)}</span>
                </button>
              );
            })}
          </div>
        </div>
        <ul className="rolagem flex-1 space-y-1 overflow-y-auto px-2">
          {lista.map((c) => {
            const ct = banco.contatos.find((x) => x.id === c.contatoId);
            let ultima = [...c.mensagens].reverse().find((m) => m.autor !== "sistema");
            const prefixo = ultima?.autor === "ia" ? "Assistente: " : ultima?.autor === "equipe" ? "Você: " : "";
            if (ultima?.midia) ultima = { ...ultima, texto: "📷 Foto" };
            return (
              <li key={c.id}>
                <button
                  onClick={() => router.replace(`/conversas?c=${c.id}`)}
                  className={`flex w-full gap-3 rounded-xl p-3 text-left transition-colors ${c.id === selecionada ? "bg-bege" : "hover:bg-fundo"}`}
                >
                  <Avatar nome={ct?.nome ?? "?"} tamanho={44} ponto={STATUS_CONVERSA[c.status].ponto} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={`truncate text-[15px] ${c.naoLidas ? "font-semibold" : "font-medium"}`}>{ct?.nome ?? "Contato"}</span>
                      <span className={`shrink-0 text-xs ${c.naoLidas ? "font-semibold text-ouro-esc" : "text-mudo"}`}>{horaCurta(c.atualizadoEm)}</span>
                    </div>
                    <p className="truncate text-sm text-suave">
                      {prefixo && <span className="font-medium text-texto">{prefixo}</span>}
                      {ultima?.texto}
                    </p>
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="truncate text-xs text-mudo">{ct?.procedimentoInteresse ?? ct?.telefone}</span>
                      <div className="flex items-center gap-1.5">
                        {c.naoLidas > 0 && <span className="chip bg-ouro px-2 text-white">{c.naoLidas}</span>}
                        <ChipStatus status={c.status} />
                      </div>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
          {lista.length === 0 && <li className="py-10 text-center text-sm text-mudo">Nenhuma conversa aqui.</li>}
        </ul>
        <div className="flex items-center justify-between border-t border-linha px-4 py-3">
          <span className="text-sm text-mudo">{lista.length} conversa{lista.length === 1 ? "" : "s"}</span>
          <button className="btn-suave py-1.5" onClick={() => setNovaAberta(true)} title="Simula uma mensagem chegando no WhatsApp">
            <MessageSquarePlus size={15} /> Simular nova conversa
          </button>
        </div>
      </aside>

      {/* Conversa */}
      {atual ? <Painel key={atual.id} conversa={atual} /> : <div className="flex flex-1 items-center justify-center text-sm text-mudo">Selecione uma conversa</div>}

      <NovaConversa
        aberta={novaAberta}
        onFechar={(id) => {
          setNovaAberta(false);
          if (id) {
            setFiltro("todas");
            router.replace(`/conversas?c=${id}`);
          }
        }}
      />
    </div>
  );
}

function Painel({ conversa }: { conversa: Conversa }) {
  const { banco, api } = useDados();
  const [texto, setTexto] = useState("");
  const [comoCliente, setComoCliente] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [iaPensando, setIaPensando] = useState(false);
  const [menu, setMenu] = useState(false);
  const [aceite, setAceite] = useState(false);
  const [erro, setErro] = useState("");
  const fim = useRef<HTMLDivElement>(null);
  const contato = banco!.contatos.find((c) => c.id === conversa.contatoId);
  const etapa = banco!.configuracoes.etapas.find((e) => e.id === contato?.etapaId);
  const nomeIA = banco!.configuracoes.assistente.nome;

  useEffect(() => {
    fim.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversa.mensagens.length, iaPensando]);

  async function acao(a: string, extra?: object) {
    setMenu(false);
    setErro("");
    if (a === "devolver" || a === "reabrir") setIaPensando(true);
    try {
      await api(`/api/conversas/${conversa.id}/acao`, "POST", { acao: a, ...extra });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro");
    } finally {
      setIaPensando(false);
    }
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const t = texto.trim();
    if (!t || enviando) return;
    setEnviando(true);
    setErro("");
    setTexto("");
    const iaVaiResponder = comoCliente && (conversa.status === "ia" || conversa.status === "encerrada") && banco!.configuracoes.assistente.ativo;
    if (iaVaiResponder) setIaPensando(true);
    try {
      const r = await api<{ ia?: { erro?: string } }>(`/api/conversas/${conversa.id}/mensagens`, "POST", { autor: comoCliente ? "cliente" : "equipe", texto: t });
      if (r.ia?.erro) setErro(`A IA falhou: ${r.ia.erro}`);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Erro ao enviar");
      setTexto(t);
    } finally {
      setEnviando(false);
      setIaPensando(false);
    }
  }

  const controle =
    conversa.status === "ia"
      ? banco!.configuracoes.assistente.ativo
        ? `A ${nomeIA.toLowerCase()} está conduzindo este atendimento.`
        : "A assistente virtual está desativada nas configurações."
      : conversa.status === "equipe"
        ? "Você está no controle deste atendimento."
        : conversa.status === "pausada"
          ? "Atendimento pausado: ninguém responde automaticamente."
          : "Atendimento encerrado. Uma nova mensagem da cliente reabre com a IA.";

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      {/* Cabeçalho */}
      <header className="flex items-start gap-4 border-b border-linha px-6 py-5">
        <Avatar nome={contato?.nome ?? "?"} tamanho={56} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-serif text-xl text-tinta">{contato?.nome}</h2>
          <p className="text-sm text-suave">
            {contato?.telefone} · via WhatsApp{contato?.procedimentoInteresse ? ` · ${contato.procedimentoInteresse}` : ""}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <ChipStatus status={conversa.status} />
            {etapa && (
              <span className="chip bg-bege text-texto">
                <span className="h-2 w-2 rounded-full" style={{ background: etapa.cor }} />
                {etapa.nome}
              </span>
            )}
            {conversa.status === "equipe" && conversa.motivoEscalacao && <span className="text-xs text-ouro-esc">Motivo: {conversa.motivoEscalacao}</span>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {conversa.status === "ia" ? (
            <button className="btn-primario" onClick={() => acao("assumir")}>
              <UserRound size={16} /> Assumir conversa
            </button>
          ) : conversa.status === "encerrada" ? (
            <button className="btn-primario" onClick={() => acao("reabrir")}>
              <RotateCcw size={16} /> Reabrir com a IA
            </button>
          ) : (
            <button className="btn-primario" onClick={() => acao("devolver")}>
              <Bot size={16} /> Devolver para a IA
            </button>
          )}
          <button className="btn-linha" onClick={() => setAceite(true)}>
            <Check size={16} /> Registrar aceite
          </button>
          <div className="relative">
            <button className="rounded-full p-2 text-suave hover:bg-bege" onClick={() => setMenu((m) => !m)} aria-label="Mais ações">
              <EllipsisVertical size={18} />
            </button>
            {menu && (
              <div className="cartao absolute right-0 z-10 mt-1 w-52 p-1 shadow-lg">
                {conversa.status !== "pausada" && conversa.status !== "encerrada" && (
                  <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-bege" onClick={() => acao("pausar")}>
                    <CirclePause size={16} /> Pausar atendimento
                  </button>
                )}
                {conversa.status !== "encerrada" && (
                  <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-bege" onClick={() => acao("encerrar")}>
                    <CircleStop size={16} /> Encerrar atendimento
                  </button>
                )}
                {conversa.status === "encerrada" && (
                  <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-bege" onClick={() => acao("reabrir")}>
                    <RotateCcw size={16} /> Reabrir
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mensagens */}
      <div className="rolagem flex-1 space-y-3 overflow-y-auto bg-fundo/60 px-6 py-5">
        <div className="flex items-center justify-center gap-1.5 text-xs text-mudo">
          <ShieldCheck size={14} /> Histórico privado da clínica
        </div>
        {conversa.mensagens.map((m) => {
          if (m.autor === "sistema")
            return (
              <div key={m.id} className="flex justify-center">
                <span className="rounded-full bg-bege px-3 py-1 text-xs text-suave">{m.texto}</span>
              </div>
            );
          const daClinica = m.autor !== "cliente";
          return (
            <div key={m.id} className={`flex gap-2.5 ${daClinica ? "flex-row-reverse" : ""}`}>
              {m.autor === "cliente" ? (
                <Avatar nome={contato?.nome ?? "?"} tamanho={34} />
              ) : (
                <div className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-xs font-semibold ${m.autor === "ia" ? "bg-ameixa-claro text-ameixa" : "bg-[#F8F0E2] text-ouro-esc"}`}>
                  {m.autor === "ia" ? "IA" : "RC"}
                </div>
              )}
              <div className={`flex max-w-[68%] flex-col ${daClinica ? "items-end" : "items-start"}`}>
                <span className="mb-1 text-xs text-suave">{m.autor === "cliente" ? contato?.nome : m.autor === "ia" ? nomeIA : "Renata (equipe)"}</span>
                {m.midia ? (
                  <a href={m.midia.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl border border-linha bg-white" title={m.midia.legenda ?? "Foto enviada"}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.midia.url} alt={m.midia.legenda ?? "Foto enviada"} className="max-h-64 w-auto object-cover" />
                    {m.midia.legenda && <span className="block px-3 py-1.5 text-xs text-suave">{m.midia.legenda}</span>}
                  </a>
                ) : (
                <div
                  className={`whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed ${
                    m.autor === "cliente" ? "rounded-tl-md bg-white text-tinta border border-linha" : m.autor === "ia" ? "rounded-tr-md bg-ameixa text-white" : "rounded-tr-md bg-ouro text-white"
                  }`}
                >
                  {m.texto}
                </div>
                )}
                <span className="mt-1 text-[11px] text-mudo">{dataHora(m.criadoEm)}</span>
              </div>
            </div>
          );
        })}
        {iaPensando && (
          <div className="flex flex-row-reverse gap-2.5">
            <div className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-ameixa-claro text-xs font-semibold text-ameixa">IA</div>
            <div className="rounded-2xl rounded-tr-md bg-ameixa/80 px-4 py-3 text-sm text-white">
              <span className="animate-pulse">digitando…</span>
            </div>
          </div>
        )}
        <div ref={fim} />
      </div>

      {/* Compositor */}
      <div className="border-t border-linha px-6 py-3">
        <div className="mb-2 flex items-center justify-between gap-4">
          <p className="flex items-center gap-1.5 text-sm text-suave">
            <User size={15} /> {controle}
          </p>
          <div className="flex rounded-full bg-bege p-0.5 text-xs" title="Sem WhatsApp conectado, use 'Simular cliente' para testar a IA">
            <button type="button" onClick={() => setComoCliente(false)} className={`rounded-full px-3 py-1 ${!comoCliente ? "bg-white font-medium text-ameixa shadow-sm" : "text-suave"}`}>
              Responder como equipe
            </button>
            <button type="button" onClick={() => setComoCliente(true)} className={`rounded-full px-3 py-1 ${comoCliente ? "bg-white font-medium text-ameixa shadow-sm" : "text-suave"}`}>
              Simular cliente
            </button>
          </div>
        </div>
        {erro && <p className="mb-2 text-sm text-perigo">{erro}</p>}
        <form onSubmit={enviar} className="flex items-center gap-2 rounded-full border border-linha bg-white py-1.5 pl-5 pr-1.5 focus-within:border-ouro">
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder={comoCliente ? `Escreva como ${contato?.nome.split(" ")[0] ?? "a cliente"} (simulação)…` : "Digite uma mensagem…"}
            className="flex-1 bg-transparent text-[15px] outline-none placeholder:text-mudo"
          />
          <button className="flex h-10 w-10 items-center justify-center rounded-full bg-ameixa text-white hover:bg-ameixa-esc disabled:opacity-50" disabled={!texto.trim() || enviando} aria-label="Enviar">
            <Send size={17} />
          </button>
        </form>
        {!comoCliente && conversa.status === "ia" && <p className="mt-1.5 text-xs text-mudo">Ao enviar, você assume a conversa e a IA para de responder.</p>}
      </div>

      <Modal aberto={aceite} onFechar={() => setAceite(false)} titulo="Registrar aceite">
        <AceiteForm
          procedimentoPadrao={contato?.procedimentoInteresse ?? ""}
          valorPadrao={contato?.valorEstimado ?? 0}
          onConfirmar={async (dados) => {
            await acao("aceite", dados);
            setAceite(false);
          }}
        />
      </Modal>
    </section>
  );
}

function AceiteForm({
  procedimentoPadrao,
  valorPadrao,
  onConfirmar,
}: {
  procedimentoPadrao: string;
  valorPadrao: number;
  onConfirmar: (d: { procedimento: string; valor: number; formaPagamento: string }) => Promise<void>;
}) {
  const { banco } = useDados();
  const [procedimento, setProcedimento] = useState(procedimentoPadrao);
  const [valor, setValor] = useState(String(valorPadrao || ""));
  const [forma, setForma] = useState("Pix");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onConfirmar({ procedimento, valor: Number(valor), formaPagamento: forma });
      }}
      className="space-y-4"
    >
      <p className="text-sm text-suave">O lead vai para a etapa de ganho do funil e uma receita pendente é lançada no financeiro.</p>
      <div>
        <label className="rotulo">Procedimento</label>
        <select
          className="campo"
          value={procedimento}
          onChange={(e) => {
            setProcedimento(e.target.value);
            const p = banco?.configuracoes.procedimentos.find((x) => x.nome === e.target.value);
            if (p) setValor(String(p.preco));
          }}
        >
          <option value="">—</option>
          {banco?.configuracoes.procedimentos.map((p) => <option key={p.id}>{p.nome}</option>)}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="rotulo">Valor fechado (R$)</label>
          <input className="campo" type="number" min={0} step="0.01" value={valor} onChange={(e) => setValor(e.target.value)} />
        </div>
        <div>
          <label className="rotulo">Forma de pagamento</label>
          <select className="campo" value={forma} onChange={(e) => setForma(e.target.value)}>
            {["Pix", "Cartão de crédito", "Cartão de débito", "Dinheiro", "Boleto"].map((f) => <option key={f}>{f}</option>)}
          </select>
        </div>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-sm text-texto">Total: <strong>{brl(Number(valor) || 0)}</strong></span>
        <button className="btn-primario" disabled={!procedimento || !Number(valor)}>
          <Check size={16} /> Confirmar aceite
        </button>
      </div>
    </form>
  );
}

function NovaConversa({ aberta, onFechar }: { aberta: boolean; onFechar: (id?: string) => void }) {
  const { api } = useDados();
  const [f, setF] = useState({ nome: "", telefone: "", origem: "Instagram", texto: "" });
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  return (
    <Modal aberto={aberta} onFechar={() => onFechar()} titulo="Simular nova conversa">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setEnviando(true);
          setErro("");
          try {
            const r = await api<{ conversaId: string }>("/api/conversas/nova", "POST", f);
            setF({ nome: "", telefone: "", origem: "Instagram", texto: "" });
            onFechar(r.conversaId);
          } catch (err) {
            setErro(err instanceof Error ? err.message : "Erro");
          } finally {
            setEnviando(false);
          }
        }}
        className="space-y-4"
      >
        <p className="text-sm text-suave">Simula uma mensagem chegando no WhatsApp da clínica. Se o número for novo, o contato é criado como novo lead e a IA responde.</p>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="rotulo">Nome no WhatsApp</label>
            <input className="campo" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Ana Paula" />
          </div>
          <div>
            <label className="rotulo">Telefone *</label>
            <input className="campo" value={f.telefone} onChange={(e) => setF({ ...f, telefone: e.target.value })} placeholder="(11) 90000-0000" />
          </div>
        </div>
        <div>
          <label className="rotulo">Origem</label>
          <select className="campo" value={f.origem} onChange={(e) => setF({ ...f, origem: e.target.value })}>
            {["Instagram", "Google", "Indicação", "Site", "WhatsApp", "Facebook", "Outro"].map((o) => <option key={o}>{o}</option>)}
          </select>
        </div>
        <div>
          <label className="rotulo">Mensagem *</label>
          <textarea className="campo min-h-20" value={f.texto} onChange={(e) => setF({ ...f, texto: e.target.value })} placeholder="Oi! Quanto custa o microagulhamento?" />
        </div>
        {erro && <p className="text-sm text-perigo">{erro}</p>}
        <div className="flex justify-end">
          <button className="btn-primario" disabled={enviando || !f.telefone.trim() || !f.texto.trim()}>
            {enviando ? "A IA está respondendo…" : "Enviar mensagem"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

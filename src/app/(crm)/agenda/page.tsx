"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock, Plus, Trash2, Users, Wallet } from "lucide-react";
import { useDados } from "@/lib/cliente";
import { Carregando, Modal, Vazio } from "@/components/ui";
import { brl, hojeISO, normalizar } from "@/lib/formato";
import type { Agendamento, Banco, StatusAgendamento, TipoAgendamento } from "@/lib/types";

/* ---------------- Datas (sempre no fuso local, como texto YYYY-MM-DD) ---------------- */

const DIAS_SEMANA = ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"];
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

const paraData = (iso: string) => {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d);
};
const paraISO = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const somarDias = (iso: string, n: number) => {
  const d = paraData(iso);
  d.setDate(d.getDate() + n);
  return paraISO(d);
};
/** Segunda-feira da semana da data. */
const inicioSemana = (iso: string) => somarDias(iso, -((paraData(iso).getDay() + 6) % 7));
const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const fim = (a: Agendamento) => minutos(a.inicio) + (a.duracaoMin || 30);

/* ---------------- Status ---------------- */

const STATUS: Record<StatusAgendamento, { rotulo: string; cor: string; fundo: string }> = {
  agendado: { rotulo: "Agendado", cor: "#96733F", fundo: "#F8F0E2" },
  confirmado: { rotulo: "Confirmado", cor: "#4A2B4C", fundo: "#F2ECF2" },
  concluido: { rotulo: "Concluído", cor: "#16803F", fundo: "#E5F5EB" },
  cancelado: { rotulo: "Cancelado", cor: "#87837A", fundo: "#F3F1ED" },
};

type Visao = "mes" | "semana" | "dia";

// Grade de horários: expediente padrão, ampliada se houver atendimento fora dele.
const ABERTURA = 8 * 60;
const FECHAMENTO = 20 * 60;
const ALTURA_HORA = 64; // px

/* ---------------- Formulário ---------------- */

// Vários procedimentos no mesmo atendimento ficam no mesmo campo de texto, separados por " + ".
const SEPARADOR_PROCS = " + ";
const separarProcedimentos = (texto?: string) =>
  (texto ?? "").split(SEPARADOR_PROCS).map((p) => p.trim()).filter(Boolean);
const juntarProcedimentos = (lista: string[]) => lista.map((p) => p.trim()).filter(Boolean).join(SEPARADOR_PROCS);
const precoProcedimento = (banco: Banco, nome: string) => banco.configuracoes.procedimentos.find((x) => normalizar(x.nome) === normalizar(nome));
const somaPrecos = (banco: Banco, lista: string[]) => lista.reduce((t, nome) => t + (precoProcedimento(banco, nome)?.preco ?? 0), 0);

function AgendamentoForm({
  agendamento,
  sugestao,
  onSalvo,
}: {
  agendamento?: Agendamento;
  sugestao?: { data: string; inicio: string };
  onSalvo: () => void;
}) {
  const { banco, criar, atualizar, excluir } = useDados();
  const [f, setF] = useState({
    tipo: agendamento?.tipo ?? ("atendimento" as TipoAgendamento),
    clienteNome: agendamento?.clienteNome ?? "",
    procedimento: agendamento?.procedimento ?? "",
    data: agendamento?.data ?? sugestao?.data ?? hojeISO(),
    inicio: agendamento?.inicio ?? sugestao?.inicio ?? "09:00",
    duracaoMin: String(agendamento?.duracaoMin ?? 60),
    status: agendamento?.status ?? ("agendado" as StatusAgendamento),
    observacoes: agendamento?.observacoes ?? "",
  });
  const [procs, setProcs] = useState<string[]>(() => separarProcedimentos(agendamento?.procedimento));
  const [novoProc, setNovoProc] = useState("");
  const [valor, setValor] = useState(() => {
    const v = agendamento?.valor ?? (banco ? somaPrecos(banco, separarProcedimentos(agendamento?.procedimento)) : 0);
    return v ? String(v) : "";
  });
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  if (!banco) return null;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((s) => ({ ...s, [k]: e.target.value }));

  // A duração e o valor passam a ser a soma dos procedimentos do catálogo escolhidos (dá para ajustar depois).
  const mudarProcs = (lista: string[]) => {
    setProcs(lista);
    const preco = somaPrecos(banco, lista);
    setValor(preco ? String(preco) : "");
    const total = lista.reduce((t, nome) => t + (banco.configuracoes.procedimentos.find((x) => x.nome === nome)?.duracaoMin ?? 0), 0);
    if (total > 0) setF((s) => ({ ...s, duracaoMin: String(total) }));
  };
  const adicionarProc = (nome: string) => {
    const n = nome.trim();
    setNovoProc("");
    if (!n || procs.some((p) => normalizar(p) === normalizar(n))) return;
    mudarProcs([...procs, n]);
  };
  const digitarProc = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nome = e.target.value;
    // Escolheu da lista: entra direto.
    if (banco.configuracoes.procedimentos.some((x) => x.nome === nome)) adicionarProc(nome);
    else setNovoProc(nome);
  };

  // Aviso (não bloqueia) quando o horário cruza com outro atendimento do dia.
  const ini = minutos(f.inicio || "00:00");
  const conflito = banco.agendamentos.find(
    (a) =>
      a.id !== agendamento?.id &&
      a.status !== "cancelado" &&
      a.data === f.data &&
      minutos(a.inicio) < ini + (Number(f.duracaoMin) || 30) &&
      fim(a) > ini,
  );

  const bloqueio = f.tipo === "bloqueio";
  // Dia inteiro = todo o expediente configurado para aquele dia da semana.
  const expediente = (() => {
    const h = banco.configuracoes.agenda?.semana[paraData(f.data || hojeISO()).getDay()];
    return h?.aberto ? { inicio: h.inicio, duracao: minutos(h.fim) - minutos(h.inicio) } : { inicio: hhmm(ABERTURA), duracao: FECHAMENTO - ABERTURA };
  })();
  const diaInteiro = bloqueio && f.inicio === expediente.inicio && Number(f.duracaoMin) === expediente.duracao;

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!f.clienteNome.trim() || !f.data || !f.inicio) return setErro(bloqueio ? "Informe a descrição, a data e o horário." : "Informe cliente, data e horário.");
    const contato = bloqueio ? undefined : banco!.contatos.find((c) => normalizar(c.nome) === normalizar(f.clienteNome.trim()));
    const dados = {
      ...f,
      clienteNome: f.clienteNome.trim(),
      procedimento: bloqueio ? "" : juntarProcedimentos([...procs, ...(procs.includes(novoProc.trim()) ? [] : [novoProc])]),
      status: bloqueio ? ("confirmado" as StatusAgendamento) : f.status,
      duracaoMin: Number(f.duracaoMin) || 30,
      valor: bloqueio || valor.trim() === "" ? null : Math.max(0, Number(valor.replace(",", ".")) || 0),
      contatoId: contato?.id,
    };
    setSalvando(true);
    try {
      if (agendamento) await atualizar("agendamentos", agendamento.id, dados);
      else await criar("agendamentos", dados);
      onSalvo();
    } catch (err) {
      setErro((err as Error).message);
      setSalvando(false);
    }
  }

  async function remover() {
    if (!agendamento || !confirm(bloqueio ? `Excluir o compromisso "${agendamento.clienteNome}"?` : `Excluir o agendamento de ${agendamento.clienteNome}?`)) return;
    await excluir("agendamentos", agendamento.id);
    onSalvo();
  }

  return (
    <form onSubmit={salvar} className="grid grid-cols-2 gap-4">
      <div className="col-span-2 flex rounded-full bg-bege p-0.5 text-sm">
        {([["atendimento", "Atendimento"], ["bloqueio", "Compromisso da Renata"]] as const).map(([t, rotulo]) => (
          <button
            type="button"
            key={t}
            onClick={() => setF((x) => ({ ...x, tipo: t }))}
            className={`flex-1 rounded-full px-3 py-1.5 ${f.tipo === t ? "bg-white font-medium text-tinta shadow-sm" : "text-suave"}`}
          >
            {rotulo}
          </button>
        ))}
      </div>
      {bloqueio ? (
        <div className="col-span-2">
          <label className="rotulo">Descrição *</label>
          <input className="campo" value={f.clienteNome} onChange={set("clienteNome")} autoFocus placeholder="Ex.: Curso fora da clínica, médico, viagem" />
          <p className="mt-1 text-xs text-mudo">Bloqueia o horário: a IA não oferece nem marca nada nele e só diz à cliente que o horário já está marcado.</p>
        </div>
      ) : (
      <div className="col-span-2">
        <label className="rotulo">Cliente *</label>
        <input className="campo" list="agenda-clientes" value={f.clienteNome} onChange={set("clienteNome")} autoFocus placeholder="Nome da cliente" />
        <datalist id="agenda-clientes">{banco.contatos.map((c) => <option key={c.id} value={c.nome} />)}</datalist>
      </div>
      )}
      {!bloqueio && (
      <div className="col-span-2">
        <label className="rotulo">Procedimentos</label>
        {procs.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {procs.map((p) => (
              <span key={p} className="chip inline-flex items-center gap-1.5 border border-linha bg-bege px-3 py-1 text-sm text-tinta">
                {p}
                <button type="button" onClick={() => mudarProcs(procs.filter((x) => x !== p))} className="text-suave hover:text-ameixa" aria-label={`Remover ${p}`}>
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
        <input
          className="campo"
          list="agenda-procs"
          value={novoProc}
          onChange={digitarProc}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              adicionarProc(novoProc);
            }
          }}
          onBlur={() => adicionarProc(novoProc)}
          placeholder={procs.length ? "Adicionar outro procedimento" : "Ex.: Limpeza de pele"}
        />
        <p className="mt-1 text-xs text-mudo">Escolha na lista ou digite e tecle Enter. Pode adicionar vários; a duração soma sozinha.</p>
        <datalist id="agenda-procs">{banco.configuracoes.procedimentos.map((p) => <option key={p.id} value={p.nome} />)}</datalist>
      </div>
      )}
      {!bloqueio && (
      <div className="col-span-2">
        <label className="rotulo">Valor (R$)</label>
        <input
          className="campo"
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          placeholder="0,00"
        />
        <p className="mt-1 text-xs text-mudo">Preenchido com a soma da tabela de procedimentos. Altere se houver desconto ou valor combinado.</p>
      </div>
      )}
      <div>
        <label className="rotulo">Data *</label>
        <input className="campo" type="date" value={f.data} onChange={set("data")} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="rotulo">Início *</label>
          <input className="campo" type="time" step={900} value={f.inicio} onChange={set("inicio")} />
        </div>
        <div>
          <label className="rotulo">Duração (min)</label>
          <input className="campo" type="number" min={5} step={5} value={f.duracaoMin} onChange={set("duracaoMin")} />
        </div>
      </div>
      {bloqueio && (
        <label className="col-span-2 -mt-2 flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="h-4 w-4 accent-ameixa"
            checked={diaInteiro}
            onChange={(e) =>
              setF((x) => (e.target.checked ? { ...x, inicio: expediente.inicio, duracaoMin: String(expediente.duracao) } : { ...x, inicio: "09:00", duracaoMin: "60" }))
            }
          />
          Dia inteiro (todo o expediente)
        </label>
      )}
      {!bloqueio && (
      <div className="col-span-2">
        <label className="rotulo">Situação</label>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(STATUS) as StatusAgendamento[]).map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => setF((x) => ({ ...x, status: s }))}
              className="chip border px-3 py-1"
              style={
                f.status === s
                  ? { color: STATUS[s].cor, background: STATUS[s].fundo, borderColor: STATUS[s].cor }
                  : { color: "#6B6862", background: "white", borderColor: "#EBE5DA" }
              }
            >
              {STATUS[s].rotulo}
            </button>
          ))}
        </div>
      </div>
      )}
      <div className="col-span-2">
        <label className="rotulo">Observações</label>
        <textarea className="campo min-h-[72px]" value={f.observacoes} onChange={set("observacoes")} />
      </div>
      {conflito && (
        <p className="col-span-2 rounded-xl bg-bege px-3 py-2 text-xs text-ouro-esc">
          Atenção: esse horário cruza com {conflito.clienteNome} ({conflito.inicio}–{hhmm(fim(conflito))}).
        </p>
      )}
      {erro && <p className="col-span-2 text-sm text-perigo">{erro}</p>}
      <div className="col-span-2 flex items-center justify-between">
        {agendamento ? (
          <button type="button" onClick={remover} className="btn text-perigo hover:bg-perigo/10">
            <Trash2 size={16} /> Excluir
          </button>
        ) : (
          <span />
        )}
        <button className="btn-primario" disabled={salvando}>{agendamento ? "Salvar alterações" : bloqueio ? "Bloquear horário" : "Agendar"}</button>
      </div>
    </form>
  );
}

/* ---------------- Cartão do evento ---------------- */

const ESTILO_BLOQUEIO = { rotulo: "Compromisso", cor: "#5F5B55", fundo: "#ECE8E1" };

function Evento({ a, compacto, onClick }: { a: Agendamento; compacto?: boolean; onClick: () => void }) {
  const s = a.tipo === "bloqueio" && a.status !== "cancelado" ? ESTILO_BLOQUEIO : STATUS[a.status];
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={`${a.inicio}–${hhmm(fim(a))} · ${a.clienteNome}${a.procedimento ? ` · ${a.procedimento}` : ""} (${s.rotulo})`}
      className={`block w-full overflow-hidden rounded-md border-l-[3px] px-2 text-left transition hover:brightness-95 ${compacto ? "py-1" : "h-full py-1.5"}`}
      style={{ background: s.fundo, borderColor: s.cor, color: s.cor }}
    >
      <div className={`truncate text-xs font-semibold ${a.status === "cancelado" ? "line-through" : ""}`}>
        <span className="font-medium opacity-80">{a.inicio}</span> · {a.clienteNome}
      </div>
      {a.procedimento && <div className="truncate text-[11px] opacity-80">{a.procedimento}</div>}
    </button>
  );
}

/* ---------------- Visão mensal ---------------- */

function VisaoMes({
  ref0,
  eventos,
  onDia,
  onNovo,
  onAbrir,
}: {
  ref0: string;
  eventos: Map<string, Agendamento[]>;
  onDia: (iso: string) => void;
  onNovo: (iso: string) => void;
  onAbrir: (a: Agendamento) => void;
}) {
  const hoje = hojeISO();
  const mes = ref0.slice(0, 7);
  const primeiro = inicioSemana(`${mes}-01`);
  const ultimoDoMes = paraISO(new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0));
  const semanas = Math.ceil((Math.round((paraData(ultimoDoMes).getTime() - paraData(primeiro).getTime()) / 864e5) + 1) / 7);
  const dias = Array.from({ length: semanas * 7 }, (_, i) => somarDias(primeiro, i));
  const MAX = 3;

  return (
    <div className="cartao overflow-hidden">
      <div className="grid grid-cols-7 border-b border-linha bg-bege/50">
        {DIAS_SEMANA.map((d) => (
          <div key={d} className="py-2.5 text-center text-xs font-semibold tracking-wider text-suave">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {dias.map((iso, i) => {
          const doMes = iso.startsWith(mes);
          const lista = eventos.get(iso) ?? [];
          const ehHoje = iso === hoje;
          return (
            <div
              key={iso}
              onClick={() => onDia(iso)}
              className={`group min-h-[128px] cursor-pointer border-linha p-2 transition-colors hover:bg-rosa-claro/40 ${i % 7 ? "border-l" : ""} ${i >= 7 ? "border-t" : ""} ${
                doMes ? "bg-white" : "bg-fundo"
              } ${ehHoje ? "bg-ameixa-claro/50" : ""}`}
            >
              <div className="mb-1.5 flex items-center justify-between">
                <span
                  className={`flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-sm ${
                    ehHoje ? "bg-ameixa font-semibold text-white" : doMes ? "text-tinta" : "text-mudo/60"
                  }`}
                >
                  {paraData(iso).getDate()}
                </span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onNovo(iso);
                  }}
                  className="rounded-full p-1 text-mudo opacity-0 transition hover:bg-white hover:text-ameixa group-hover:opacity-100"
                  aria-label="Novo agendamento neste dia"
                  title="Novo agendamento"
                >
                  <Plus size={15} />
                </button>
              </div>
              <div className="space-y-1">
                {lista.slice(0, MAX).map((a) => (
                  <Evento key={a.id} a={a} compacto onClick={() => onAbrir(a)} />
                ))}
                {lista.length > MAX && (
                  <div className="px-1 text-[11px] font-medium text-ouro-esc">+{lista.length - MAX} mais · ver horários</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Grade de horários (semana e dia) ---------------- */

/** Distribui eventos que se sobrepõem em colunas lado a lado. */
function emFaixas(lista: Agendamento[]) {
  const ordenados = [...lista].sort((a, b) => minutos(a.inicio) - minutos(b.inicio) || fim(b) - fim(a));
  const saida: { a: Agendamento; faixa: number; total: number }[] = [];
  let grupo: { a: Agendamento; faixa: number; total: number }[] = [];
  let fimGrupo = -1;
  const fecharGrupo = () => {
    const total = Math.max(0, ...grupo.map((g) => g.faixa + 1));
    grupo.forEach((g) => (g.total = total));
    saida.push(...grupo);
    grupo = [];
  };
  for (const a of ordenados) {
    if (minutos(a.inicio) >= fimGrupo && grupo.length) fecharGrupo();
    const ocupadas = grupo.filter((g) => fim(g.a) > minutos(a.inicio)).map((g) => g.faixa);
    let faixa = 0;
    while (ocupadas.includes(faixa)) faixa++;
    grupo.push({ a, faixa, total: 1 });
    fimGrupo = Math.max(fimGrupo, fim(a));
  }
  if (grupo.length) fecharGrupo();
  return saida;
}

function GradeHorarios({
  dias,
  eventos,
  onDia,
  onNovo,
  onAbrir,
}: {
  dias: string[];
  eventos: Map<string, Agendamento[]>;
  onDia?: (iso: string) => void;
  onNovo: (iso: string, inicio: string) => void;
  onAbrir: (a: Agendamento) => void;
}) {
  const hoje = hojeISO();
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  const rolagem = useRef<HTMLDivElement>(null);

  const doPeriodo = dias.flatMap((d) => eventos.get(d) ?? []);
  const inicioGrade = Math.min(ABERTURA, ...doPeriodo.map((a) => Math.floor(minutos(a.inicio) / 60) * 60));
  const fimGrade = Math.max(FECHAMENTO, ...doPeriodo.map((a) => Math.ceil(fim(a) / 60) * 60));
  const horas = Array.from({ length: (fimGrade - inicioGrade) / 60 }, (_, i) => inicioGrade + i * 60);
  const px = (min: number) => ((min - inicioGrade) / 60) * ALTURA_HORA;
  const minAgora = agora.getHours() * 60 + agora.getMinutes();

  // Ao abrir, rola até perto do horário atual (ou do primeiro atendimento).
  useEffect(() => {
    const alvo = dias.includes(hoje) ? minAgora - 60 : Math.min(...doPeriodo.map((a) => minutos(a.inicio)), ABERTURA);
    rolagem.current?.scrollTo({ top: Math.max(0, px(alvo)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dias.join()]);

  const clicarGrade = (iso: string) => (e: React.MouseEvent<HTMLDivElement>) => {
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const min = inicioGrade + Math.floor((y / ALTURA_HORA) * 2) * 30; // arredonda para meia hora
    onNovo(iso, hhmm(Math.min(min, 23 * 60 + 30)));
  };

  return (
    <div className="cartao overflow-hidden">
      <div className="grid border-b border-linha bg-bege/50" style={{ gridTemplateColumns: `64px repeat(${dias.length}, minmax(0,1fr))` }}>
        <div />
        {dias.map((iso) => {
          const d = paraData(iso);
          const ehHoje = iso === hoje;
          const qtd = (eventos.get(iso) ?? []).filter((a) => a.status !== "cancelado").length;
          return (
            <button
              key={iso}
              onClick={() => onDia?.(iso)}
              disabled={!onDia}
              className="flex flex-col items-center gap-0.5 border-l border-linha py-2 enabled:hover:bg-rosa-claro/50"
            >
              <span className="text-xs font-semibold tracking-wider text-suave">{DIAS_SEMANA[(d.getDay() + 6) % 7]}</span>
              <span className={`flex h-8 min-w-8 items-center justify-center rounded-full px-1 text-base ${ehHoje ? "bg-ameixa font-semibold text-white" : "text-tinta"}`}>
                {d.getDate()}
              </span>
              <span className="text-[11px] text-mudo">{qtd ? `${qtd} atendimento${qtd > 1 ? "s" : ""}` : "livre"}</span>
            </button>
          );
        })}
      </div>

      <div ref={rolagem} className="rolagem max-h-[calc(100vh-330px)] min-h-[420px] overflow-y-auto">
        <div className="relative grid" style={{ gridTemplateColumns: `64px repeat(${dias.length}, minmax(0,1fr))` }}>
          {/* Coluna de horas */}
          <div className="relative" style={{ height: horas.length * ALTURA_HORA }}>
            {horas.map((h) => (
              <div key={h} className="absolute right-2 -translate-y-1/2 text-[11px] text-mudo" style={{ top: px(h) }}>
                {h === inicioGrade ? "" : hhmm(h)}
              </div>
            ))}
          </div>

          {dias.map((iso) => {
            const ehHoje = iso === hoje;
            return (
              <div
                key={iso}
                onClick={clicarGrade(iso)}
                className={`relative cursor-cell border-l border-linha ${ehHoje ? "bg-ameixa-claro/30" : ""}`}
                style={{ height: horas.length * ALTURA_HORA }}
                title="Clique para agendar neste horário"
              >
                {horas.map((h) => (
                  <div key={h} className="pointer-events-none absolute inset-x-0 border-t border-linha" style={{ top: px(h) }}>
                    <div className="absolute inset-x-0 border-t border-dashed border-linha/70" style={{ top: ALTURA_HORA / 2 }} />
                  </div>
                ))}
                {/* Fora do expediente */}
                {inicioGrade < ABERTURA && <div className="pointer-events-none absolute inset-x-0 top-0 bg-bege/50" style={{ height: px(ABERTURA) }} />}
                {fimGrade > FECHAMENTO && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-bege/50" style={{ top: px(FECHAMENTO) }} />
                )}

                {emFaixas(eventos.get(iso) ?? []).map(({ a, faixa, total }) => {
                  const altura = Math.max(((fim(a) - minutos(a.inicio)) / 60) * ALTURA_HORA - 2, 22);
                  return (
                    <div
                      key={a.id}
                      className="absolute px-0.5"
                      style={{ top: px(minutos(a.inicio)) + 1, height: altura, left: `${(faixa / total) * 100}%`, width: `${100 / total}%` }}
                    >
                      <Evento a={a} onClick={() => onAbrir(a)} />
                    </div>
                  );
                })}

                {ehHoje && minAgora >= inicioGrade && minAgora <= fimGrade && (
                  <div className="pointer-events-none absolute inset-x-0 z-10" style={{ top: px(minAgora) }}>
                    <div className="absolute -left-1.5 -top-1.5 h-3 w-3 rounded-full bg-perigo" />
                    <div className="border-t-2 border-perigo" />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Painel lateral do dia ---------------- */

function ResumoDia({ iso, lista, onAbrir, onNovo }: { iso: string; lista: Agendamento[]; onAbrir: (a: Agendamento) => void; onNovo: (inicio: string) => void }) {
  const ativos = lista.filter((a) => a.status !== "cancelado").sort((a, b) => a.inicio.localeCompare(b.inicio));
  // Janelas livres dentro do expediente (mínimo de 30 min).
  const livres: [number, number][] = [];
  let cursor = ABERTURA;
  for (const a of ativos) {
    if (minutos(a.inicio) - cursor >= 30) livres.push([cursor, minutos(a.inicio)]);
    cursor = Math.max(cursor, fim(a));
  }
  if (FECHAMENTO - cursor >= 30) livres.push([cursor, FECHAMENTO]);
  const d = paraData(iso);

  return (
    <div className="cartao space-y-5 p-5">
      <div>
        <div className="text-xs font-medium uppercase tracking-wider text-suave">
          {d.toLocaleDateString("pt-BR", { weekday: "long" })}
        </div>
        <div className="font-serif text-2xl text-tinta">
          {d.getDate()} de {MESES[d.getMonth()].toLowerCase()}
        </div>
        <div className="mt-1 text-sm text-suave">
          {ativos.length ? `${ativos.length} atendimento${ativos.length > 1 ? "s" : ""} · ${ativos.filter((a) => a.status === "confirmado").length} confirmado(s)` : "Nenhum atendimento"}
        </div>
      </div>

      <div>
        <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-suave">Horários</div>
        {lista.length ? (
          <ul className="space-y-1.5">
            {[...lista].sort((a, b) => a.inicio.localeCompare(b.inicio)).map((a) => (
              <li key={a.id}>
                <button onClick={() => onAbrir(a)} className="flex w-full items-start gap-3 rounded-xl p-2 text-left hover:bg-bege">
                  <span className="w-[86px] shrink-0 text-xs font-medium text-tinta">
                    {a.inicio}–{hhmm(fim(a))}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm text-tinta ${a.status === "cancelado" ? "line-through opacity-60" : ""}`}>{a.clienteNome}</span>
                    {a.procedimento && <span className="block truncate text-xs text-suave">{a.procedimento}</span>}
                  </span>
                  <span className="chip shrink-0" style={{ color: STATUS[a.status].cor, background: STATUS[a.status].fundo }}>
                    {STATUS[a.status].rotulo}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <Vazio texto="Dia livre." />
        )}
      </div>

      <div>
        <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-suave">Horários livres</div>
        {livres.length ? (
          <div className="flex flex-wrap gap-2">
            {livres.map(([a, b]) => (
              <button key={a} onClick={() => onNovo(hhmm(a))} className="chip border border-linha bg-white px-3 py-1 text-texto hover:border-ouro hover:text-ouro-esc">
                <Clock size={12} /> {hhmm(a)}–{hhmm(b)}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-mudo">Agenda cheia no expediente.</p>
        )}
      </div>
    </div>
  );
}

/* ---------------- Página ---------------- */

/* ---------------- Resumo da semana e do mês ---------------- */

type ItemProc = { nome: string; qtd: number; valor: number; temPreco: boolean };
type ItemCliente = { nome: string; atendimentos: Agendamento[]; valor: number };

/** Faturamento projetado e clientes dos atendimentos (sem cancelados e sem compromissos) que passam no filtro. */
function resumir(banco: Banco, noPeriodo: (data: string) => boolean) {
  const precoDe = (nome: string) => precoProcedimento(banco, nome);
  const lista = banco.agendamentos
    .filter((a) => a.tipo !== "bloqueio" && a.status !== "cancelado" && noPeriodo(a.data))
    .sort((a, b) => a.data.localeCompare(b.data) || a.inicio.localeCompare(b.inicio));

  const porProc = new Map<string, ItemProc>();
  const porCliente = new Map<string, ItemCliente>();
  let total = 0;
  for (const a of lista) {
    let valorAtendimento = 0;
    for (const nome of separarProcedimentos(a.procedimento)) {
      const p = precoDe(nome);
      const chave = normalizar(p?.nome ?? nome);
      const item = porProc.get(chave) ?? { nome: p?.nome ?? nome, qtd: 0, valor: 0, temPreco: !!p };
      item.qtd += 1;
      item.valor += p?.preco ?? 0;
      porProc.set(chave, item);
      valorAtendimento += p?.preco ?? 0;
    }
    // Valor combinado no agendamento vale mais que a tabela; a diferença vira "ajuste".
    if (a.valor != null) valorAtendimento = a.valor;
    total += valorAtendimento;
    const chaveCliente = a.contatoId ?? normalizar(a.clienteNome);
    const cli = porCliente.get(chaveCliente) ?? { nome: a.clienteNome, atendimentos: [], valor: 0 };
    cli.atendimentos.push(a);
    cli.valor += valorAtendimento;
    porCliente.set(chaveCliente, cli);
  }
  const procs = [...porProc.values()].sort((a, b) => b.valor - a.valor || b.qtd - a.qtd);
  return {
    total,
    procs,
    ajuste: total - procs.reduce((s, p) => s + p.valor, 0),
    clientes: [...porCliente.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")),
    atendimentos: lista.length,
  };
}

function CartaoValor({ titulo, valor, icone, onClick }: { titulo: string; valor: string; icone: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="cartao p-5 text-left transition hover:border-ouro hover:shadow-md">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium uppercase tracking-wider text-suave">{titulo}</span>
        <span className="text-ouro">{icone}</span>
      </div>
      <div className="mt-2 font-serif text-[28px] leading-tight text-tinta">{valor}</div>
    </button>
  );
}

function ListaProcedimentos({ r }: { r: ReturnType<typeof resumir> }) {
  if (!r.procs.length) return <Vazio texto="Nenhum atendimento neste período." />;
  const semPreco = r.procs.filter((p) => !p.temPreco).reduce((s, p) => s + p.qtd, 0);
  return (
    <div>
      <ul className="divide-y divide-linha text-sm">
        {r.procs.map((p) => (
          <li key={p.nome} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0 truncate text-tinta">
              {p.nome} <span className="text-mudo">× {p.qtd}</span>
            </span>
            <span className={p.temPreco ? "text-tinta" : "text-mudo"}>{p.temPreco ? brl(p.valor) : "sem valor"}</span>
          </li>
        ))}
        {Math.abs(r.ajuste) >= 0.01 && (
          <li className="flex items-center justify-between gap-3 py-2 text-suave">
            <span>{r.ajuste < 0 ? "Descontos" : "Acréscimos"} nos valores combinados</span>
            <span>{r.ajuste < 0 ? "− " : "+ "}{brl(Math.abs(r.ajuste))}</span>
          </li>
        )}
        <li className="flex items-center justify-between gap-3 py-2 font-medium text-tinta">
          <span>Total</span>
          <span>{brl(r.total)}</span>
        </li>
      </ul>
      <p className="mt-3 text-xs text-mudo">
        {r.atendimentos} atendimento{r.atendimentos === 1 ? "" : "s"}, sem contar os cancelados. Valores da tabela de procedimentos, ou o valor combinado no agendamento.
        {semPreco > 0 && ` ${semPreco} procedimento${semPreco > 1 ? "s" : ""} fora da tabela, sem valor.`}
      </p>
    </div>
  );
}

function ListaClientes({ r }: { r: ReturnType<typeof resumir> }) {
  if (!r.clientes.length) return <Vazio texto="Nenhuma cliente neste período." />;
  const diaCurto = (iso: string) => paraData(iso).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" });
  return (
    <ul className="divide-y divide-linha text-sm">
      {r.clientes.map((c) => (
        <li key={c.nome + c.atendimentos[0].id} className="py-2.5">
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium text-tinta">{c.nome}</span>
            <span className="text-tinta">{brl(c.valor)}</span>
          </div>
          {c.atendimentos.map((a) => (
            <div key={a.id} className="mt-0.5 flex items-center gap-2 text-xs text-suave">
              <span className="h-2 w-2 shrink-0 rounded-sm" style={{ background: STATUS[a.status].cor }} title={STATUS[a.status].rotulo} />
              <span className="shrink-0">{diaCurto(a.data)} · {a.inicio}</span>
              {a.procedimento && <span className="min-w-0 truncate">· {a.procedimento}</span>}
            </div>
          ))}
        </li>
      ))}
    </ul>
  );
}

function ResumoPeriodo({ inicio, mes }: { inicio: string; mes: string }) {
  const fimSemana = somarDias(inicio, 6);
  const { banco } = useDados();
  const [aberto, setAberto] = useState<"semana" | "clientes" | "mes" | null>(null);
  const semana = useMemo(() => (banco ? resumir(banco, (d) => d >= inicio && d <= fimSemana) : null), [banco, inicio, fimSemana]);
  const doMes = useMemo(() => (banco ? resumir(banco, (d) => d.startsWith(mes)) : null), [banco, mes]);
  if (!semana || !doMes) return null;

  const [a, b] = [paraData(inicio), paraData(fimSemana)];
  const periodo = `${a.getDate()}/${a.getMonth() + 1} a ${b.getDate()}/${b.getMonth() + 1}`;
  const nomeMes = MESES[paraData(`${mes}-01`).getMonth()];

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <CartaoValor titulo={`Faturamento · semana ${periodo}`} valor={brl(semana.total)} icone={<Wallet size={18} />} onClick={() => setAberto("semana")} />
        <CartaoValor titulo="Clientes na semana" valor={String(semana.clientes.length)} icone={<Users size={18} />} onClick={() => setAberto("clientes")} />
        <CartaoValor titulo={`Faturamento · ${nomeMes}`} valor={brl(doMes.total)} icone={<CalendarDays size={18} />} onClick={() => setAberto("mes")} />
      </div>
      <Modal aberto={aberto === "semana"} onFechar={() => setAberto(null)} titulo={`Faturamento projetado · ${periodo}`}>
        <ListaProcedimentos r={semana} />
      </Modal>
      <Modal aberto={aberto === "clientes"} onFechar={() => setAberto(null)} titulo={`Clientes na semana · ${periodo}`}>
        <ListaClientes r={semana} />
      </Modal>
      <Modal aberto={aberto === "mes"} onFechar={() => setAberto(null)} titulo={`Faturamento projetado · ${nomeMes}`}>
        <ListaProcedimentos r={doMes} />
      </Modal>
    </>
  );
}


export default function Agenda() {
  const { banco, busca } = useDados();
  const [visao, setVisao] = useState<Visao>("semana");
  const [ref0, setRef] = useState(hojeISO);
  const [status, setStatus] = useState<"" | StatusAgendamento>("");
  const [mostrarCancelados, setMostrarCancelados] = useState(false);
  const [editando, setEditando] = useState<Agendamento | { data: string; inicio: string } | null>(null);

  const eventos = useMemo(() => {
    const mapa = new Map<string, Agendamento[]>();
    if (!banco) return mapa;
    const q = normalizar(busca);
    banco.agendamentos
      .filter((a) => (status ? a.status === status : mostrarCancelados || a.status !== "cancelado"))
      .filter((a) => !q || normalizar(`${a.clienteNome} ${a.procedimento} ${a.observacoes ?? ""}`).includes(q))
      .sort((a, b) => a.inicio.localeCompare(b.inicio))
      .forEach((a) => mapa.set(a.data, [...(mapa.get(a.data) ?? []), a]));
    return mapa;
  }, [banco, busca, status, mostrarCancelados]);

  if (!banco) return <Carregando />;

  const passo = (n: number) => {
    if (visao === "dia") return setRef(somarDias(ref0, n));
    if (visao === "semana") return setRef(somarDias(ref0, 7 * n));
    const d = paraData(ref0);
    setRef(paraISO(new Date(d.getFullYear(), d.getMonth() + n, 1)));
  };

  const d = paraData(ref0);
  const semana = Array.from({ length: 7 }, (_, i) => somarDias(inicioSemana(ref0), i));
  let titulo = `${MESES[d.getMonth()]} de ${d.getFullYear()}`;
  if (visao === "semana") {
    const [a, b] = [paraData(semana[0]), paraData(semana[6])];
    titulo =
      a.getMonth() === b.getMonth()
        ? `${a.getDate()} – ${b.getDate()} de ${MESES[b.getMonth()].toLowerCase()} de ${b.getFullYear()}`
        : `${a.getDate()} de ${MESES[a.getMonth()].toLowerCase().slice(0, 3)} – ${b.getDate()} de ${MESES[b.getMonth()].toLowerCase().slice(0, 3)} de ${b.getFullYear()}`;
  } else if (visao === "dia") {
    titulo = d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    titulo = titulo[0].toUpperCase() + titulo.slice(1);
  }

  const abrirDia = (iso: string) => {
    setRef(iso);
    setVisao("dia");
  };
  const novo = (data: string, inicio = "09:00") => setEditando({ data, inicio });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          <button onClick={() => passo(-1)} className="btn-linha px-3" aria-label="Anterior">
            <ChevronLeft size={18} />
          </button>
          <button onClick={() => passo(1)} className="btn-linha px-3" aria-label="Próximo">
            <ChevronRight size={18} />
          </button>
          <button onClick={() => setRef(hojeISO())} className="btn-linha">Hoje</button>
        </div>
        <h2 className="min-w-0 flex-1 truncate font-serif text-2xl text-tinta">{titulo}</h2>

        <select className="campo w-auto" value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="">Todas as situações</option>
          {(Object.keys(STATUS) as StatusAgendamento[]).map((s) => <option key={s} value={s}>{STATUS[s].rotulo}</option>)}
        </select>
        {!status && (
          <label className="flex cursor-pointer items-center gap-2 text-sm text-suave">
            <input type="checkbox" className="accent-ameixa" checked={mostrarCancelados} onChange={(e) => setMostrarCancelados(e.target.checked)} />
            Cancelados
          </label>
        )}
        <div className="flex overflow-hidden rounded-full border border-linha bg-white text-sm">
          {(
            [
              ["mes", "Mês"],
              ["semana", "Semana"],
              ["dia", "Dia"],
            ] as const
          ).map(([v, r]) => (
            <button key={v} onClick={() => setVisao(v)} className={`px-4 py-2 font-medium transition-colors ${visao === v ? "bg-ameixa text-white" : "text-suave hover:text-ameixa"}`}>
              {r}
            </button>
          ))}
        </div>
        <button onClick={() => novo(visao === "mes" && ref0.slice(0, 7) === hojeISO().slice(0, 7) ? hojeISO() : ref0)} className="btn-primario">
          <Plus size={16} /> Novo agendamento
        </button>
      </div>

      <ResumoPeriodo inicio={semana[0]} mes={ref0.slice(0, 7)} />

      {visao === "mes" && <VisaoMes ref0={ref0} eventos={eventos} onDia={abrirDia} onNovo={(iso) => novo(iso)} onAbrir={setEditando} />}
      {visao === "semana" && <GradeHorarios dias={semana} eventos={eventos} onDia={abrirDia} onNovo={novo} onAbrir={setEditando} />}
      {visao === "dia" && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <GradeHorarios dias={[ref0]} eventos={eventos} onNovo={novo} onAbrir={setEditando} />
          <ResumoDia iso={ref0} lista={eventos.get(ref0) ?? []} onAbrir={setEditando} onNovo={(inicio) => novo(ref0, inicio)} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-4 text-xs text-suave">
        {(Object.keys(STATUS) as StatusAgendamento[]).map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: STATUS[s].cor }} /> {STATUS[s].rotulo}
          </span>
        ))}
        <span className="text-mudo">· Clique num dia para ver os horários, ou num horário vazio para agendar.</span>
      </div>

      <Modal
        aberto={!!editando}
        onFechar={() => setEditando(null)}
        titulo={editando && "id" in editando ? "Editar agendamento" : "Novo agendamento"}
        largura={560}
      >
        {editando && (
          <AgendamentoForm
            key={"id" in editando ? editando.id : `${editando.data}-${editando.inicio}`}
            agendamento={"id" in editando ? editando : undefined}
            sugestao={"id" in editando ? undefined : editando}
            onSalvo={() => setEditando(null)}
          />
        )}
      </Modal>
    </div>
  );
}

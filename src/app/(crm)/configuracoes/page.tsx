"use client";
import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, LogOut, Plus, QrCode, RefreshCw, RotateCcw, Save, Trash2 } from "lucide-react";
import { useDados } from "@/lib/cliente";
import { Carregando } from "@/components/ui";
import type { ConfigAgenda, Configuracoes, EtapaFunil, HorarioDia, Procedimento } from "@/lib/types";

const ABAS = ["Clínica", "Assistente virtual", "Agenda", "Funil de vendas", "Procedimentos", "Sistema"] as const;
const NOMES_DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
// Segunda primeiro, domingo por último.
const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0];
type Aba = (typeof ABAS)[number];

export default function ConfiguracoesPage() {
  const { banco } = useDados();
  const [versao, setVersao] = useState(0);
  if (!banco) return <Carregando />;
  // O rascunho é criado uma vez por versão: o polling não sobrescreve edições em andamento.
  return <Editor key={versao} inicial={banco.configuracoes} onReset={() => setVersao((v) => v + 1)} />;
}

function Editor({ inicial, onReset }: { inicial: Configuracoes; onReset: () => void }) {
  const { banco, api } = useDados();
  const [aba, setAba] = useState<Aba>("Clínica");
  const [cfg, setCfg] = useState<Configuracoes>(() => structuredClone(inicial));
  const [salvo, setSalvo] = useState<"" | "salvando" | "ok">("");
  const [erro, setErro] = useState("");

  if (!banco) return <Carregando />;
  const alterado = JSON.stringify(cfg) !== JSON.stringify(banco.configuracoes);

  async function salvar() {
    setErro("");
    if (!cfg.etapas.length) return setErro("O funil precisa de pelo menos uma etapa.");
    if (!cfg.etapas.some((e) => e.tipo === "ganho")) return setErro("O funil precisa de uma etapa do tipo “ganho” para o Registrar aceite.");
    setSalvo("salvando");
    try {
      await api("/api/configuracoes", "PUT", cfg);
      setSalvo("ok");
      setTimeout(() => setSalvo(""), 2000);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao salvar");
      setSalvo("");
    }
  }

  const clinica = (k: keyof Configuracoes["clinica"]) => ({
    value: cfg.clinica[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setCfg({ ...cfg, clinica: { ...cfg.clinica, [k]: e.target.value } }),
  });
  const assist = <K extends keyof Configuracoes["assistente"]>(k: K, v: Configuracoes["assistente"][K]) => setCfg({ ...cfg, assistente: { ...cfg.assistente, [k]: v } });
  const setEtapa = (i: number, d: Partial<EtapaFunil>) => setCfg({ ...cfg, etapas: cfg.etapas.map((e, j) => (j === i ? { ...e, ...d } : e)) });
  const moverEtapa = (i: number, dir: -1 | 1) => {
    const e = [...cfg.etapas];
    const j = i + dir;
    if (j < 0 || j >= e.length) return;
    [e[i], e[j]] = [e[j], e[i]];
    setCfg({ ...cfg, etapas: e });
  };
  const setAgenda = (d: Partial<ConfigAgenda>) => setCfg({ ...cfg, agenda: { ...cfg.agenda, ...d } });
  const setDia = (i: number, d: Partial<HorarioDia>) => setAgenda({ semana: cfg.agenda.semana.map((h, j) => (j === i ? { ...h, ...d } : h)) });
  const setProc = (i: number, d: Partial<Procedimento>) => setCfg({ ...cfg, procedimentos: cfg.procedimentos.map((p, j) => (j === i ? { ...p, ...d } : p)) });

  return (
    <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
      <nav className="cartao h-fit p-2">
        {ABAS.map((a) => (
          <button key={a} onClick={() => setAba(a)} className={`block w-full rounded-xl px-3 py-2.5 text-left text-sm ${aba === a ? "bg-ameixa text-white" : "text-texto hover:bg-bege"}`}>
            {a}
          </button>
        ))}
      </nav>

      <div className="cartao p-6">
        {aba === "Clínica" && (
          <div className="grid max-w-3xl grid-cols-2 gap-4">
            <h2 className="col-span-2 font-serif text-xl">Dados da clínica</h2>
            <p className="col-span-2 -mt-2 text-sm text-suave">A IA usa estes dados para informar endereço, horário e contato.</p>
            <div className="col-span-2"><label className="rotulo">Nome</label><input className="campo" {...clinica("nome")} /></div>
            <div><label className="rotulo">Responsável</label><input className="campo" {...clinica("responsavel")} /></div>
            <div><label className="rotulo">Telefone / WhatsApp</label><input className="campo" {...clinica("telefone")} /></div>
            <div className="col-span-2"><label className="rotulo">Endereço</label><input className="campo" {...clinica("endereco")} /></div>
            <div><label className="rotulo">Horário de atendimento</label><input className="campo" {...clinica("horario")} /></div>
            <div><label className="rotulo">Instagram</label><input className="campo" {...clinica("instagram")} /></div>
          </div>
        )}

        {aba === "Assistente virtual" && (
          <div className="max-w-3xl space-y-4">
            <h2 className="font-serif text-xl">Assistente virtual</h2>
            <label className="flex items-center justify-between rounded-xl bg-bege p-4">
              <div>
                <div className="text-sm font-medium">Assistente ativa</div>
                <div className="text-xs text-suave">Quando desligada, nenhuma conversa recebe resposta automática.</div>
              </div>
              <input type="checkbox" className="h-5 w-5 accent-ameixa" checked={cfg.assistente.ativo} onChange={(e) => assist("ativo", e.target.checked)} />
            </label>
            <div><label className="rotulo">Nome exibido</label><input className="campo" value={cfg.assistente.nome} onChange={(e) => assist("nome", e.target.value)} /></div>
            <div>
              <label className="rotulo">Esperar antes de responder (segundos)</label>
              <input
                className="campo w-32"
                type="number"
                min={0}
                max={30}
                value={cfg.assistente.esperaRespostaSeg ?? 8}
                onChange={(e) => assist("esperaRespostaSeg", Math.min(30, Math.max(0, Math.round(Number(e.target.value) || 0))))}
              />
              <p className="mt-1 text-xs text-mudo">
                A IA espera a cliente parar de escrever (mostrando “digitando…” no WhatsApp) e responde tudo de uma vez. Cada mensagem nova reinicia a contagem. 0 = responde na hora.
              </p>
            </div>
            <div><label className="rotulo">Tom de voz</label><textarea className="campo min-h-16" value={cfg.assistente.tom} onChange={(e) => assist("tom", e.target.value)} /></div>
            <div><label className="rotulo">Mensagem de boas-vindas</label><textarea className="campo min-h-28" value={cfg.assistente.mensagemBoasVindas} onChange={(e) => assist("mensagemBoasVindas", e.target.value)} /></div>
            <div><label className="rotulo">Instruções adicionais</label><textarea className="campo min-h-20" value={cfg.assistente.instrucoesExtras} onChange={(e) => assist("instrucoesExtras", e.target.value)} /></div>
            <div>
              <label className="rotulo">Palavras que transferem para a equipe (separadas por vírgula)</label>
              <input
                className="campo"
                value={cfg.assistente.palavrasEscalacao.join(", ")}
                onChange={(e) => assist("palavrasEscalacao", e.target.value.split(",").map((s) => s.trim()).filter(Boolean))}
              />
              <p className="mt-1 text-xs text-mudo">Além delas, a IA transfere sozinha quando não tem segurança na resposta.</p>
            </div>
          </div>
        )}

        {aba === "Agenda" && cfg.agenda && (
          <div className="max-w-3xl space-y-4">
            <h2 className="font-serif text-xl">Agenda e horários</h2>
            <p className="-mt-2 text-sm text-suave">
              A IA consulta a agenda do CRM, oferece só horários livres dentro do expediente abaixo e marca a avaliação como “Agendado”. A equipe confirma na Agenda.
            </p>
            <label className="flex items-center justify-between rounded-xl bg-bege p-4">
              <div>
                <div className="text-sm font-medium">IA marca avaliações na agenda</div>
                <div className="text-xs text-suave">Desligado: a IA só anota o dia e o período e passa a conversa para a equipe marcar.</div>
              </div>
              <input type="checkbox" className="h-5 w-5 accent-ameixa" checked={cfg.agenda.iaAgenda} onChange={(e) => setAgenda({ iaAgenda: e.target.checked })} />
            </label>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <div>
                <label className="rotulo">Duração da avaliação (min)</label>
                <input className="campo" type="number" min={10} step={5} value={cfg.agenda.duracaoAvaliacaoMin} onChange={(e) => setAgenda({ duracaoAvaliacaoMin: Math.max(10, Number(e.target.value) || 30) })} />
              </div>
              <div>
                <label className="rotulo">Horários a cada (min)</label>
                <select className="campo" value={cfg.agenda.intervaloMin} onChange={(e) => setAgenda({ intervaloMin: Number(e.target.value) })}>
                  {[15, 20, 30, 45, 60].map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </div>
              <div>
                <label className="rotulo">Antecedência mínima (h)</label>
                <input className="campo" type="number" min={0} step={1} value={cfg.agenda.antecedenciaMin / 60} onChange={(e) => setAgenda({ antecedenciaMin: Math.max(0, Math.round((Number(e.target.value) || 0) * 60)) })} />
              </div>
              <div>
                <label className="rotulo">Oferecer até (dias)</label>
                <input className="campo" type="number" min={1} max={60} value={cfg.agenda.diasAFrente} onChange={(e) => setAgenda({ diasAFrente: Math.min(60, Math.max(1, Number(e.target.value) || 14)) })} />
              </div>
            </div>
            <div className="space-y-2">
              <div className="rotulo">Expediente</div>
              {ORDEM_DIAS.map((i) => {
                const h = cfg.agenda.semana[i];
                return (
                  <div key={i} className="flex flex-wrap items-center gap-2 rounded-xl border border-linha p-2">
                    <label className="flex w-32 items-center gap-2 text-sm">
                      <input type="checkbox" className="h-4 w-4 accent-ameixa" checked={h.aberto} onChange={(e) => setDia(i, { aberto: e.target.checked })} />
                      {NOMES_DIAS[i]}
                    </label>
                    {h.aberto ? (
                      <>
                        <input type="time" className="campo w-28" value={h.inicio} onChange={(e) => setDia(i, { inicio: e.target.value })} />
                        <span className="text-sm text-suave">às</span>
                        <input type="time" className="campo w-28" value={h.fim} onChange={(e) => setDia(i, { fim: e.target.value })} />
                        <span className="ml-2 text-sm text-suave">pausa</span>
                        <input type="time" className="campo w-28" value={h.pausaInicio ?? ""} onChange={(e) => setDia(i, { pausaInicio: e.target.value || undefined })} />
                        <span className="text-sm text-suave">às</span>
                        <input type="time" className="campo w-28" value={h.pausaFim ?? ""} onChange={(e) => setDia(i, { pausaFim: e.target.value || undefined })} />
                      </>
                    ) : (
                      <span className="text-sm text-mudo">Fechado</span>
                    )}
                  </div>
                );
              })}
              <p className="text-xs text-mudo">A pausa (ex.: almoço) é opcional. Agendamentos já existentes na Agenda, exceto os cancelados, bloqueiam o horário.</p>
            </div>
          </div>
        )}

        {aba === "Funil de vendas" && (
          <div className="max-w-3xl space-y-3">
            <h2 className="font-serif text-xl">Etapas do funil</h2>
            <p className="text-sm text-suave">A IA só avança leads entre etapas “aberta”. Ganho e perda são marcados pela equipe. Leads de etapas removidas voltam para a primeira.</p>
            {cfg.etapas.map((e, i) => (
              <div key={e.id} className="flex items-center gap-2 rounded-xl border border-linha p-2">
                <input type="color" value={e.cor} onChange={(ev) => setEtapa(i, { cor: ev.target.value })} className="h-9 w-9 cursor-pointer rounded-lg border-0 bg-transparent" />
                <input className="campo flex-1" value={e.nome} onChange={(ev) => setEtapa(i, { nome: ev.target.value })} />
                <select className="campo w-32" value={e.tipo} onChange={(ev) => setEtapa(i, { tipo: ev.target.value as EtapaFunil["tipo"] })}>
                  <option value="aberta">Aberta</option>
                  <option value="ganho">Ganho</option>
                  <option value="perdido">Perdido</option>
                </select>
                <button onClick={() => moverEtapa(i, -1)} className="rounded-full p-2 text-suave hover:bg-bege" title="Subir"><ArrowUp size={15} /></button>
                <button onClick={() => moverEtapa(i, 1)} className="rounded-full p-2 text-suave hover:bg-bege" title="Descer"><ArrowDown size={15} /></button>
                <button onClick={() => setCfg({ ...cfg, etapas: cfg.etapas.filter((_, j) => j !== i) })} className="rounded-full p-2 text-suave hover:bg-bege hover:text-perigo" title="Remover"><Trash2 size={15} /></button>
              </div>
            ))}
            <button className="btn-linha" onClick={() => setCfg({ ...cfg, etapas: [...cfg.etapas.filter((e) => e.tipo === "aberta"), { id: `etapa-${Date.now().toString(36)}`, nome: "Nova etapa", cor: "#B0894F", tipo: "aberta" }, ...cfg.etapas.filter((e) => e.tipo !== "aberta")] })}>
              <Plus size={16} /> Adicionar etapa
            </button>
          </div>
        )}

        {aba === "Procedimentos" && (
          <div className="space-y-3">
            <h2 className="font-serif text-xl">Procedimentos e valores</h2>
            <p className="text-sm text-suave">Catálogo usado pela IA, pelo funil e pelo financeiro. Valores “a partir de”.</p>
            <div className="grid grid-cols-[1fr_170px_120px_110px_40px] gap-2 px-2 text-xs font-medium text-suave">
              <span>Nome</span><span>Categoria</span><span>Preço (R$)</span><span>Duração (min)</span><span />
            </div>
            {cfg.procedimentos.map((p, i) => (
              <div key={p.id} className="grid grid-cols-[1fr_170px_120px_110px_40px] items-center gap-2">
                <input className="campo" value={p.nome} onChange={(e) => setProc(i, { nome: e.target.value })} />
                <select className="campo" value={p.categoria} onChange={(e) => setProc(i, { categoria: e.target.value as Procedimento["categoria"] })}>
                  <option>Pele</option><option>Sobrancelhas</option><option>Corpo e bem-estar</option>
                </select>
                <input className="campo" type="number" min={0} value={p.preco} onChange={(e) => setProc(i, { preco: Number(e.target.value) })} />
                <input className="campo" type="number" min={0} value={p.duracaoMin} onChange={(e) => setProc(i, { duracaoMin: Number(e.target.value) })} />
                <button onClick={() => setCfg({ ...cfg, procedimentos: cfg.procedimentos.filter((_, j) => j !== i) })} className="rounded-full p-2 text-suave hover:bg-bege hover:text-perigo" title="Remover"><Trash2 size={15} /></button>
              </div>
            ))}
            <button className="btn-linha" onClick={() => setCfg({ ...cfg, procedimentos: [...cfg.procedimentos, { id: `p-${Date.now().toString(36)}`, nome: "Novo procedimento", categoria: "Pele", preco: 0, duracaoMin: 60 }] })}>
              <Plus size={16} /> Adicionar procedimento
            </button>
          </div>
        )}

        {aba === "Sistema" && (
          <div className="max-w-3xl space-y-5">
            <h2 className="font-serif text-xl">Sistema e integrações</h2>
            <div className="rounded-xl border border-linha p-4">
              <div className="flex items-center gap-2 text-sm font-medium">
                <span className={`h-2.5 w-2.5 rounded-full ${banco.ia.conectada ? "bg-verde" : "bg-ouro"}`} />
                Inteligência artificial (Claude) · {banco.ia.conectada ? `conectada · ${banco.ia.modelo}` : "modo demonstração"}
              </div>
              <p className="mt-1 text-sm text-suave">
                {banco.ia.conectada
                  ? "As respostas são geradas pelo Claude com base na base de conhecimento e nos procedimentos cadastrados."
                  : "Sem chave configurada, a IA responde por palavras-chave. Para usar o Claude, crie o arquivo .env.local com ANTHROPIC_API_KEY=... e reinicie o servidor."}
              </p>
            </div>
            <WhatsAppCard />
            <div className="rounded-xl border border-perigo/30 bg-[#FBF3F1] p-4">
              <div className="text-sm font-medium text-perigo">Zerar o CRM</div>
              <p className="mt-1 text-sm text-suave">Apaga todos os contatos, conversas e lançamentos. A base de conhecimento e as configurações voltam ao padrão.</p>
              <button
                className="btn mt-3 border border-perigo/40 bg-white text-perigo hover:bg-perigo hover:text-white"
                onClick={async () => {
                  if (!confirm("Tem certeza? Contatos, conversas e lançamentos serão apagados definitivamente.")) return;
                  await api("/api/reset");
                  onReset();
                }}
              >
                <RotateCcw size={15} /> Zerar dados
              </button>
            </div>
          </div>
        )}

        {aba !== "Sistema" && (
          <div className="mt-6 flex items-center justify-end gap-3 border-t border-linha pt-4">
            {erro && <span className="text-sm text-perigo">{erro}</span>}
            {salvo === "ok" && <span className="text-sm text-verde">Configurações salvas.</span>}
            {alterado && <button className="btn-linha" onClick={() => setCfg(structuredClone(banco.configuracoes))}>Descartar</button>}
            <button className="btn-primario" onClick={salvar} disabled={!alterado || salvo === "salvando"}>
              <Save size={16} /> {salvo === "salvando" ? "Salvando…" : "Salvar alterações"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

interface StatusWhatsApp {
  configurado?: boolean;
  instancia?: string;
  estado?: "open" | "connecting" | "close" | "inexistente";
  numero?: string;
  nome?: string;
  qr?: string;
  codigo?: string;
  erro?: string;
}

/** Conexão do WhatsApp pela Evolution API: status, QR code para parear e desconexão. */
function WhatsAppCard() {
  const { api } = useDados();
  const [st, setSt] = useState<StatusWhatsApp | null>(null);
  const [pareando, setPareando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  const atualizar = useCallback(
    async (comQr: boolean) => {
      try {
        const r = await api<StatusWhatsApp>(`/api/whatsapp${comQr ? "?qr=1" : ""}`, "GET");
        setSt((ant) => ({ ...r, qr: r.qr ?? (comQr ? ant?.qr : undefined) }));
        if (r.estado === "open") setPareando(false);
      } catch (e) {
        setErro(e instanceof Error ? e.message : "Erro ao consultar o WhatsApp");
      }
    },
    [api],
  );

  // Consulta o status ao abrir a aba (fora do corpo do efeito, para não disparar setState síncrono).
  useEffect(() => {
    const t = setTimeout(() => void atualizar(false), 0);
    return () => clearTimeout(t);
  }, [atualizar]);

  // Enquanto o QR está na tela, renova a cada 5s (ele expira) e para quando conecta ou depois de 3 minutos.
  useEffect(() => {
    if (!pareando) return;
    const t = setInterval(() => void atualizar(true), 5000);
    const fim = setTimeout(() => setPareando(false), 180_000);
    return () => {
      clearInterval(t);
      clearTimeout(fim);
    };
  }, [pareando, atualizar]);

  async function conectar() {
    setErro("");
    setOcupado(true);
    try {
      const r = await api<StatusWhatsApp>("/api/whatsapp", "POST", { acao: "conectar" });
      setSt((ant) => ({ ...ant, ...r }));
      setPareando(r.estado !== "open");
      if (r.estado === "open") await atualizar(false);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao conectar");
    } finally {
      setOcupado(false);
    }
  }

  async function desconectar() {
    if (!confirm("Desconectar o WhatsApp? A IA deixa de receber e responder mensagens até conectar de novo.")) return;
    setErro("");
    setOcupado(true);
    try {
      await api("/api/whatsapp", "POST", { acao: "desconectar" });
      await atualizar(false);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao desconectar");
    } finally {
      setOcupado(false);
    }
  }

  const conectado = st?.estado === "open";
  const cor = conectado ? "bg-verde" : st?.configurado ? "bg-ouro" : "bg-mudo";
  const rotulo = !st
    ? "verificando…"
    : !st.configurado
      ? "não configurado"
      : conectado
        ? `conectado${st.numero ? ` · +${st.numero}` : ""}${st.nome ? ` (${st.nome})` : ""}`
        : pareando
          ? "aguardando leitura do QR code"
          : "desconectado";

  return (
    <div className="rounded-xl border border-linha p-4">
      <div className="flex items-center gap-2 text-sm font-medium">
        <span className={`h-2.5 w-2.5 rounded-full ${cor}`} /> WhatsApp (Evolution API) · {rotulo}
      </div>
      <p className="mt-1 text-sm text-suave">
        {!st?.configurado
          ? "Defina EVOLUTION_API_URL, EVOLUTION_API_KEY e EVOLUTION_WEBHOOK_TOKEN nas variáveis de ambiente. Enquanto isso, simule mensagens na Central de conversas."
          : conectado
            ? "As mensagens das clientes chegam na Central de conversas e a IA responde pelo WhatsApp. Se alguém responder pelo celular, a conversa passa para a equipe."
            : "Conecte o número da clínica lendo o QR code no celular: WhatsApp › Aparelhos conectados › Conectar um aparelho."}
      </p>

      {pareando && st?.qr && (
        <div className="mt-3 flex flex-col items-start gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- QR em data URL gerado pela Evolution */}
          <img src={st.qr} alt="QR code para conectar o WhatsApp" className="h-56 w-56 rounded-lg border border-linha bg-white p-2" />
          {st.codigo && <div className="text-sm">Ou use o código de pareamento: <strong className="tracking-widest">{st.codigo}</strong></div>}
        </div>
      )}

      {(erro || st?.erro) && st?.configurado !== false && <p className="mt-2 text-sm text-perigo">{erro || st?.erro}</p>}

      {st?.configurado && (
        <div className="mt-3 flex flex-wrap gap-2">
          {conectado ? (
            <button className="btn-linha" onClick={desconectar} disabled={ocupado}>
              <LogOut size={15} /> Desconectar
            </button>
          ) : (
            <button className="btn-primario" onClick={conectar} disabled={ocupado}>
              <QrCode size={15} /> {ocupado ? "Gerando QR code…" : pareando ? "Gerar novo QR code" : "Conectar WhatsApp"}
            </button>
          )}
          <button className="btn-linha" onClick={() => void atualizar(false)} disabled={ocupado}>
            <RefreshCw size={15} /> Atualizar status
          </button>
        </div>
      )}
    </div>
  );
}

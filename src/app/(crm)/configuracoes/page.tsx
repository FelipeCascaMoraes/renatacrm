"use client";
import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { useDados } from "@/lib/cliente";
import { Carregando } from "@/components/ui";
import type { Configuracoes, EtapaFunil, Procedimento } from "@/lib/types";

const ABAS = ["Clínica", "Assistente virtual", "Funil de vendas", "Procedimentos", "Sistema"] as const;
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
            <div className="rounded-xl border border-linha p-4">
              <div className="flex items-center gap-2 text-sm font-medium"><span className="h-2.5 w-2.5 rounded-full bg-mudo" /> WhatsApp · não conectado</div>
              <p className="mt-1 text-sm text-suave">Nesta versão local, as mensagens das clientes são simuladas na Central de conversas (“Simular cliente” e “Simular nova conversa”).</p>
            </div>
            <div className="rounded-xl border border-perigo/30 bg-[#FBF3F1] p-4">
              <div className="text-sm font-medium text-perigo">Restaurar dados de exemplo</div>
              <p className="mt-1 text-sm text-suave">Apaga todos os contatos, conversas, lançamentos, conteúdos e configurações e recria os dados de exemplo.</p>
              <button
                className="btn mt-3 border border-perigo/40 bg-white text-perigo hover:bg-perigo hover:text-white"
                onClick={async () => {
                  if (!confirm("Tem certeza? Todos os dados locais serão substituídos.")) return;
                  await api("/api/reset");
                  onReset();
                }}
              >
                <RotateCcw size={15} /> Restaurar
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

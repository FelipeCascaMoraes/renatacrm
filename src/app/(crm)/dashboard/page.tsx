"use client";
import Link from "next/link";
import { useMemo } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Bot, CalendarCheck, HandCoins, MessagesSquare, TrendingUp, UserPlus, Users, Wallet } from "lucide-react";
import { useDados } from "@/lib/cliente";
import { Avatar, Carregando, ChipStatus, Kpi, Vazio } from "@/components/ui";
import { brl, horaCurta } from "@/lib/formato";

// Paleta validada (CVD / contraste) derivada da marca
const COR_RECEITA = "#B8862E";
const COR_DESPESA = "#8A5590";
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const eixo = { fontSize: 12, fill: "#6B6862" };

export default function Dashboard() {
  const { banco } = useDados();

  const d = useMemo(() => {
    if (!banco) return null;
    const agora = new Date();
    const mesAtual = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}`;
    const ha30 = agora.getTime() - 30 * 864e5;
    const { contatos, conversas, transacoes, configuracoes } = banco;
    const etapas = configuracoes.etapas;
    const tipoEtapa = (id: string) => etapas.find((e) => e.id === id)?.tipo;

    const novos = contatos.filter((c) => new Date(c.criadoEm).getTime() >= ha30).length;
    const ganhos = contatos.filter((c) => tipoEtapa(c.etapaId) === "ganho").length;
    const perdidos = contatos.filter((c) => tipoEtapa(c.etapaId) === "perdido").length;
    const conversao = ganhos + perdidos ? Math.round((ganhos / (ganhos + perdidos)) * 100) : 0;
    const emAberto = contatos.filter((c) => tipoEtapa(c.etapaId) === "aberta");
    const pipeline = emAberto.reduce((s, c) => s + (c.valorEstimado ?? 0), 0);
    const agendadas = contatos.filter((c) => c.etapaId === "avaliacao-agendada").length;

    const ativas = conversas.filter((c) => c.status !== "encerrada");
    const comIA = conversas.filter((c) => c.status === "ia").length;
    const comEquipe = conversas.filter((c) => c.status === "equipe");
    const msgsIA = conversas.flatMap((c) => c.mensagens).filter((m) => m.autor === "ia").length;
    const msgsEquipe = conversas.flatMap((c) => c.mensagens).filter((m) => m.autor === "equipe").length;
    const automacao = msgsIA + msgsEquipe ? Math.round((msgsIA / (msgsIA + msgsEquipe)) * 100) : 0;

    const doMes = transacoes.filter((t) => t.data.startsWith(mesAtual));
    const receitaMes = doMes.filter((t) => t.tipo === "receita" && t.status === "pago").reduce((s, t) => s + t.valor, 0);
    const despesaMes = doMes.filter((t) => t.tipo === "despesa" && t.status === "pago").reduce((s, t) => s + t.valor, 0);
    const aReceber = transacoes.filter((t) => t.tipo === "receita" && t.status === "pendente").reduce((s, t) => s + t.valor, 0);

    const meses = Array.from({ length: 6 }, (_, i) => {
      const dt = new Date(agora.getFullYear(), agora.getMonth() - 5 + i, 1);
      const chave = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
      const doM = transacoes.filter((t) => t.data.startsWith(chave) && t.status === "pago");
      return {
        mes: MESES[dt.getMonth()],
        Receitas: doM.filter((t) => t.tipo === "receita").reduce((s, t) => s + t.valor, 0),
        Despesas: doM.filter((t) => t.tipo === "despesa").reduce((s, t) => s + t.valor, 0),
      };
    });

    const porEtapa = etapas.map((e) => ({ nome: e.nome, Leads: contatos.filter((c) => c.etapaId === e.id).length }));
    const origens = new Map<string, number>();
    contatos.forEach((c) => origens.set(c.origem, (origens.get(c.origem) ?? 0) + 1));
    const porOrigem = [...origens.entries()].map(([nome, Leads]) => ({ nome, Leads })).sort((a, b) => b.Leads - a.Leads);

    return {
      novos, conversao, pipeline, agendadas, ativas: ativas.length, comIA, comEquipe, automacao,
      receitaMes, despesaMes, aReceber, meses, porEtapa, porOrigem, total: contatos.length, emAberto: emAberto.length,
    };
  }, [banco]);

  if (!banco || !d) return <Carregando />;
  const nomeContato = (id: string) => banco.contatos.find((c) => c.id === id)?.nome ?? "Contato";
  const recentes = [...banco.contatos].sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)).slice(0, 5);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi titulo="Contatos" valor={String(d.total)} detalhe={`${d.novos} novos nos últimos 30 dias`} icone={<Users size={18} />} />
        <Kpi titulo="Conversas ativas" valor={String(d.ativas)} detalhe={`${d.comIA} com a IA · ${d.comEquipe.length} com a equipe`} icone={<MessagesSquare size={18} />} />
        <Kpi titulo="Respostas pela IA" valor={`${d.automacao}%`} detalhe="das mensagens enviadas às clientes" icone={<Bot size={18} />} />
        <Kpi titulo="Avaliações agendadas" valor={String(d.agendadas)} detalhe="leads na etapa de avaliação" icone={<CalendarCheck size={18} />} />
        <Kpi titulo="Faturamento do mês" valor={brl(d.receitaMes)} detalhe={`Despesas ${brl(d.despesaMes)}`} icone={<Wallet size={18} />} />
        <Kpi titulo="A receber" valor={brl(d.aReceber)} detalhe="receitas pendentes" icone={<HandCoins size={18} />} />
        <Kpi titulo="Em negociação" valor={brl(d.pipeline)} detalhe={`${d.emAberto} leads em aberto no funil`} icone={<TrendingUp size={18} />} />
        <Kpi titulo="Taxa de conversão" valor={`${d.conversao}%`} detalhe="fechados ÷ (fechados + perdidos)" icone={<UserPlus size={18} />} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="cartao p-5 xl:col-span-2">
          <h2 className="font-serif text-lg">Receitas e despesas · últimos 6 meses</h2>
          <p className="mb-4 text-xs text-mudo">Somente lançamentos pagos</p>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={d.meses} barGap={2} barCategoryGap="28%">
                <CartesianGrid vertical={false} stroke="#EBE5DA" />
                <XAxis dataKey="mes" tick={eixo} axisLine={false} tickLine={false} />
                <YAxis tick={eixo} axisLine={false} tickLine={false} width={80} tickFormatter={(v) => `R$ ${Number(v).toLocaleString("pt-BR")}`} />
                <Tooltip formatter={(v) => brl(Number(v))} cursor={{ fill: "#F3EEE5" }} contentStyle={{ borderRadius: 12, borderColor: "#EBE5DA", fontSize: 13 }} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 12, color: "#4A4842" }} />
                <Bar isAnimationActive={false} dataKey="Receitas" fill={COR_RECEITA} radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar isAnimationActive={false} dataKey="Despesas" fill={COR_DESPESA} radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="cartao flex flex-col p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-lg">Precisam de você</h2>
            <Link href="/conversas" className="text-xs font-medium text-ouro-esc hover:underline">Ver conversas</Link>
          </div>
          {d.comEquipe.length === 0 ? (
            <Vazio texto="Nenhuma conversa aguardando a equipe." />
          ) : (
            <ul className="space-y-2">
              {d.comEquipe.map((c) => (
                <li key={c.id}>
                  <Link href={`/conversas?c=${c.id}`} className="flex gap-3 rounded-xl p-2.5 hover:bg-bege">
                    <Avatar nome={nomeContato(c.contatoId)} tamanho={36} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">{nomeContato(c.contatoId)}</span>
                        <span className="text-xs text-mudo">{horaCurta(c.atualizadoEm)}</span>
                      </div>
                      <p className="line-clamp-2 text-xs text-suave">{c.motivoEscalacao ?? "Atendimento com a equipe"}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="cartao p-5">
          <h2 className="mb-4 font-serif text-lg">Leads por etapa do funil</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={d.porEtapa} layout="vertical" margin={{ left: 8, right: 16 }}>
                <XAxis type="number" hide allowDecimals={false} />
                <YAxis type="category" dataKey="nome" tick={eixo} axisLine={false} tickLine={false} width={150} interval={0} />
                <Tooltip cursor={{ fill: "#F3EEE5" }} contentStyle={{ borderRadius: 12, borderColor: "#EBE5DA", fontSize: 13 }} />
                <Bar isAnimationActive={false} dataKey="Leads" fill={COR_DESPESA} radius={[0, 4, 4, 0]} maxBarSize={18} label={{ position: "right", fontSize: 12, fill: "#4A4842" }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="cartao p-5">
          <h2 className="mb-4 font-serif text-lg">Origem dos contatos</h2>
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={d.porOrigem} layout="vertical" margin={{ left: 8, right: 16 }}>
                <XAxis type="number" hide allowDecimals={false} />
                <YAxis type="category" dataKey="nome" tick={eixo} axisLine={false} tickLine={false} width={90} />
                <Tooltip cursor={{ fill: "#F3EEE5" }} contentStyle={{ borderRadius: 12, borderColor: "#EBE5DA", fontSize: 13 }} />
                <Bar isAnimationActive={false} dataKey="Leads" fill={COR_RECEITA} radius={[0, 4, 4, 0]} maxBarSize={18} label={{ position: "right", fontSize: 12, fill: "#4A4842" }} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="cartao p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-lg">Últimos contatos</h2>
            <Link href="/contatos" className="text-xs font-medium text-ouro-esc hover:underline">Ver todos</Link>
          </div>
          <ul className="space-y-1">
            {recentes.map((c) => {
              const conversa = banco.conversas.find((v) => v.contatoId === c.id);
              return (
                <li key={c.id} className="flex items-center gap-3 rounded-xl p-2">
                  <Avatar nome={c.nome} tamanho={34} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{c.nome}</div>
                    <div className="truncate text-xs text-mudo">{c.procedimentoInteresse ?? c.origem}</div>
                  </div>
                  {conversa && <ChipStatus status={conversa.status} />}
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}

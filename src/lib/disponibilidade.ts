import type { Banco, ConfigAgenda } from "./types";

// Horários livres da agenda, calculados a partir do expediente (configuracoes.agenda)
// e dos agendamentos existentes. Datas em YYYY-MM-DD e horas em HH:MM, no horário de Brasília.

const FUSO_BRASILIA_MIN = -3 * 60; // sem horário de verão desde 2019

export const paraMinutos = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};
export const paraHHMM = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

const meioDia = (iso: string) => new Date(`${iso}T12:00:00Z`);
export const somarDias = (iso: string, n: number) => {
  const d = meioDia(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const diaDaSemana = (iso: string) => meioDia(iso).getUTCDay();

/** Data e minuto do dia atuais na clínica. */
export function agoraNaClinica(agora = new Date()) {
  const d = new Date(agora.getTime() + FUSO_BRASILIA_MIN * 60_000);
  return { data: d.toISOString().slice(0, 10), minutos: d.getUTCHours() * 60 + d.getUTCMinutes() };
}

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
/** "sábado, 19/12" */
export function dataPorExtenso(iso: string) {
  const [, m, d] = iso.split("-");
  return `${DIAS[diaDaSemana(iso)]}, ${d}/${m}`;
}

/** Faixas de atendimento do dia, em minutos, já sem a pausa. */
function faixasDoDia(cfg: ConfigAgenda, iso: string): [number, number][] {
  const h = cfg.semana[diaDaSemana(iso)];
  if (!h?.aberto || !/^\d\d:\d\d$/.test(h.inicio) || !/^\d\d:\d\d$/.test(h.fim)) return [];
  const ini = paraMinutos(h.inicio);
  const fim = paraMinutos(h.fim);
  if (fim <= ini) return [];
  if (h.pausaInicio && h.pausaFim && /^\d\d:\d\d$/.test(h.pausaInicio) && /^\d\d:\d\d$/.test(h.pausaFim)) {
    const pi = paraMinutos(h.pausaInicio);
    const pf = paraMinutos(h.pausaFim);
    if (pi > ini && pf < fim && pf > pi) return [[ini, pi], [pf, fim]];
  }
  return [[ini, fim]];
}

function ocupados(banco: Banco, iso: string, ignorarId?: string): [number, number][] {
  return banco.agendamentos
    .filter((a) => a.data === iso && a.status !== "cancelado" && a.id !== ignorarId)
    .map((a) => [paraMinutos(a.inicio), paraMinutos(a.inicio) + (a.duracaoMin || 30)]);
}

export type MotivoIndisponivel = "formato" | "passado" | "longe" | "fechado" | "fora-do-expediente" | "ocupado";

/** null quando o horário está livre; senão, o motivo. */
export function verificarHorario(banco: Banco, data: string, inicio: string, duracaoMin: number, agora = new Date(), ignorarId?: string): MotivoIndisponivel | null {
  if (!/^\d{4}-\d\d-\d\d$/.test(data) || !/^\d\d:\d\d$/.test(inicio) || Number.isNaN(meioDia(data).getTime())) return "formato";
  const cfg = banco.configuracoes.agenda;
  const hoje = agoraNaClinica(agora);
  const ini = paraMinutos(inicio);
  const fim = ini + duracaoMin;
  if (data < hoje.data || (data === hoje.data && ini < hoje.minutos + cfg.antecedenciaMin)) return "passado";
  if (data > somarDias(hoje.data, cfg.diasAFrente)) return "longe";
  const faixas = faixasDoDia(cfg, data);
  if (!faixas.length) return "fechado";
  if (!faixas.some(([a, b]) => ini >= a && fim <= b)) return "fora-do-expediente";
  if (ocupados(banco, data, ignorarId).some(([a, b]) => ini < b && fim > a)) return "ocupado";
  return null;
}

/** Horários de início livres num dia. */
export function horariosLivres(banco: Banco, data: string, duracaoMin: number, agora = new Date()): string[] {
  const cfg = banco.configuracoes.agenda;
  const passo = Math.max(5, cfg.intervaloMin || 30);
  const livres: string[] = [];
  for (const [a, b] of faixasDoDia(cfg, data)) {
    for (let t = a; t + duracaoMin <= b; t += passo) {
      if (!verificarHorario(banco, data, paraHHMM(t), duracaoMin, agora)) livres.push(paraHHMM(t));
    }
  }
  return livres;
}

/** Dias abertos a partir de hoje, com os horários livres de cada um. */
export function proximosHorarios(banco: Banco, duracaoMin: number, agora = new Date()) {
  const cfg = banco.configuracoes.agenda;
  const hoje = agoraNaClinica(agora).data;
  const dias: { data: string; horarios: string[] }[] = [];
  for (let i = 0; i <= cfg.diasAFrente; i++) {
    const data = somarDias(hoje, i);
    if (!faixasDoDia(cfg, data).length) continue;
    dias.push({ data, horarios: horariosLivres(banco, data, duracaoMin, agora) });
  }
  return dias;
}

/** Junta horários seguidos em faixas: ["08:00","08:30","09:00","14:00"] → "08:00 às 09:00, 14:00". */
function emFaixas(horarios: string[], passo: number) {
  const partes: string[] = [];
  let ini = 0;
  for (let i = 1; i <= horarios.length; i++) {
    if (i < horarios.length && paraMinutos(horarios[i]) - paraMinutos(horarios[i - 1]) === passo) continue;
    partes.push(i - 1 === ini ? horarios[ini] : `${horarios[ini]} às ${horarios[i - 1]}`);
    ini = i;
  }
  return partes.join(", ");
}

/** Texto para o prompt da IA com os horários livres dos próximos dias. */
export function resumoDisponibilidade(banco: Banco, duracaoMin: number, agora = new Date()) {
  const passo = Math.max(5, banco.configuracoes.agenda.intervaloMin || 30);
  const linhas = proximosHorarios(banco, duracaoMin, agora).map(
    (d) => `- ${dataPorExtenso(d.data)} (${d.data}): ${d.horarios.length ? emFaixas(d.horarios, passo) : "lotado"}`,
  );
  return linhas.length ? linhas.join("\n") : "- nenhum dia de atendimento nos próximos dias";
}

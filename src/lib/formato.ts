export const brl = (v: number) => (v ?? 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const iniciais = (nome: string) =>
  /\d/.test(nome[0] ?? "")
    ? ""
    : nome
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase())
        .join("");

export function horaCurta(iso: string) {
  const d = new Date(iso);
  const hoje = new Date();
  if (d.toDateString() === hoje.toDateString()) return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString("pt-BR");
}

export const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export const dataBR = (yyyyMmDd: string) => {
  const [a, m, d] = yyyyMmDd.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
};

export const hojeISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export const normalizar = (s: string) =>
  (s ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

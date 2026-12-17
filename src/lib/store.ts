import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { bancoInicial } from "./seed";
import type { Banco, Colecao } from "./types";

// Banco local em arquivo JSON (apenas para testes locais).
const ARQUIVO = path.join(process.cwd(), "data", "db.json");

let fila: Promise<unknown> = Promise.resolve();

async function ler(): Promise<Banco> {
  try {
    return JSON.parse(await fs.readFile(ARQUIVO, "utf8")) as Banco;
  } catch {
    const banco = bancoInicial();
    await gravar(banco);
    return banco;
  }
}

async function gravar(banco: Banco) {
  await fs.mkdir(path.dirname(ARQUIVO), { recursive: true });
  const tmp = `${ARQUIVO}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(banco, null, 2), "utf8");
  await fs.rename(tmp, ARQUIVO);
}

export async function lerBanco(): Promise<Banco> {
  await fila;
  return ler();
}

/** Executa uma alteração serializada (evita escritas concorrentes no arquivo). */
export function alterarBanco<T>(fn: (banco: Banco) => T | Promise<T>): Promise<T> {
  const tarefa = fila.then(async () => {
    const banco = await ler();
    const resultado = await fn(banco);
    await gravar(banco);
    return resultado;
  });
  fila = tarefa.catch(() => undefined);
  return tarefa;
}

export async function resetarBanco() {
  return alterarBanco((banco) => {
    Object.assign(banco, bancoInicial());
    return true;
  });
}

export const COLECOES: Colecao[] = ["contatos", "conversas", "transacoes", "conhecimento"];

export function novoId(prefixo = "") {
  return prefixo + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

import "server-only";
import { promises as fs } from "fs";
import path from "path";
import { agendaPadrao, bancoInicial } from "./seed";
import type { Banco, Colecao } from "./types";

// Persistência:
// - Com FIREBASE_SERVICE_ACCOUNT_BASE64 definido → Firestore (produção/Vercel).
// - Sem ele → arquivo JSON local em data/db.json (apenas para testes locais).
//   Na Vercel o sistema de arquivos é somente leitura, por isso o Firestore é obrigatório lá.

const CHAVES = ["contatos", "conversas", "transacoes", "conhecimento", "configuracoes", "agendamentos"] as const;
type Chave = (typeof CHAVES)[number];

// Coleções criadas depois da primeira versão: se ainda não existem no banco, começam vazias
// (sem isso, um banco antigo seria tratado como "vazio" e recriado do zero).
const OPCIONAIS: Partial<Record<Chave, () => unknown>> = { agendamentos: () => [] };

function completar(banco: Banco): Banco {
  const b = banco as unknown as Record<Chave, unknown>;
  for (const [k, padrao] of Object.entries(OPCIONAIS)) if (b[k as Chave] == null) b[k as Chave] = padrao();
  // Bancos criados antes da integração com a agenda.
  if (banco.configuracoes && !banco.configuracoes.agenda) banco.configuracoes.agenda = agendaPadrao();
  return banco;
}

interface Driver {
  ler(): Promise<Banco>;
  alterar<T>(fn: (banco: Banco) => T | Promise<T>): Promise<T>;
}

/* ---------------- Firestore ---------------- */

async function criarDriverFirestore(base64: string): Promise<Driver> {
  const { cert, getApps, initializeApp } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");

  const credenciais = JSON.parse(Buffer.from(base64, "base64").toString("utf8"));
  const app = getApps()[0] ?? initializeApp({ credential: cert(credenciais) });
  const db = getFirestore(app);
  const col = db.collection("crm");
  const refs = CHAVES.map((k) => col.doc(k));

  // Cada parte do banco fica num documento: crm/<chave> = { dados: ... }
  const montar = (snaps: FirebaseFirestore.DocumentSnapshot[]): Banco | null => {
    if (snaps.some((s, i) => !s.exists && !(CHAVES[i] in OPCIONAIS))) return null;
    const banco = {} as Record<Chave, unknown>;
    snaps.forEach((s, i) => (banco[CHAVES[i]] = s.exists ? s.get("dados") : undefined));
    return completar(banco as unknown as Banco);
  };

  const escrever = (t: FirebaseFirestore.Transaction, banco: Banco) => {
    CHAVES.forEach((k, i) => t.set(refs[i], { dados: JSON.parse(JSON.stringify(banco[k])) }));
  };

  const firestoreDriver: Driver = {
    async ler() {
      const banco = montar(await db.getAll(...refs));
      if (banco) return banco;
      // Primeira execução: popula com os dados iniciais.
      return firestoreDriver.alterar((b) => b);
    },
    alterar(fn) {
      return db.runTransaction(async (t) => {
        const banco = montar(await t.getAll(...refs)) ?? bancoInicial();
        const resultado = await fn(banco);
        escrever(t, banco);
        return resultado;
      });
    },
  };
  return firestoreDriver;
}

/* ---------------- Arquivo JSON local ---------------- */

function criarDriverArquivo(): Driver {
  const ARQUIVO = path.join(process.cwd(), "data", "db.json");
  let fila: Promise<unknown> = Promise.resolve();

  async function gravar(banco: Banco) {
    await fs.mkdir(path.dirname(ARQUIVO), { recursive: true });
    const tmp = `${ARQUIVO}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(banco, null, 2), "utf8");
    await fs.rename(tmp, ARQUIVO);
  }

  async function ler(): Promise<Banco> {
    try {
      return completar(JSON.parse(await fs.readFile(ARQUIVO, "utf8")) as Banco);
    } catch {
      const banco = bancoInicial();
      await gravar(banco);
      return banco;
    }
  }

  return {
    async ler() {
      await fila;
      return ler();
    },
    alterar(fn) {
      const tarefa = fila.then(async () => {
        const banco = await ler();
        const resultado = await fn(banco);
        await gravar(banco);
        return resultado;
      });
      fila = tarefa.catch(() => undefined);
      return tarefa;
    },
  };
}

/* ---------------- API pública ---------------- */

let driver: Promise<Driver> | null = null;

function obterDriver(): Promise<Driver> {
  if (!driver) {
    const base64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
    if (base64) {
      driver = criarDriverFirestore(base64);
    } else if (process.env.VERCEL) {
      driver = Promise.reject(
        new Error("FIREBASE_SERVICE_ACCOUNT_BASE64 não configurada na Vercel (o disco é somente leitura)."),
      );
    } else {
      driver = Promise.resolve(criarDriverArquivo());
    }
    driver.catch(() => (driver = null));
  }
  return driver;
}

export async function lerBanco(): Promise<Banco> {
  return (await obterDriver()).ler();
}

/** Executa uma alteração atômica no banco. */
export async function alterarBanco<T>(fn: (banco: Banco) => T | Promise<T>): Promise<T> {
  return (await obterDriver()).alterar(fn);
}

export async function resetarBanco() {
  return alterarBanco((banco) => {
    Object.assign(banco, bancoInicial());
    return true;
  });
}

export const COLECOES: Colecao[] = ["contatos", "conversas", "transacoes", "conhecimento", "agendamentos"];

export function novoId(prefixo = "") {
  return prefixo + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

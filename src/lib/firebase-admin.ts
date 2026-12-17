import "server-only";
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

let app: App | null | undefined;
let db: Firestore | undefined;

/** Retorna o app do Firebase Admin, ou null se as credenciais não estiverem configuradas. */
function obterApp(): App | null {
  if (app !== undefined) return app;
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  if (!b64) return (app = null);
  const conta = JSON.parse(Buffer.from(b64, "base64").toString("utf8"));
  app = getApps()[0] ?? initializeApp({ credential: cert(conta), projectId: conta.project_id });
  return app;
}

export const firebaseConfigurado = () => obterApp() !== null;

export function firestore(): Firestore {
  const a = obterApp();
  if (!a) throw new Error("Firebase não configurado");
  if (!db) {
    db = getFirestore(a);
    db.settings({ ignoreUndefinedProperties: true });
  }
  return db;
}

export function authAdmin() {
  const a = obterApp();
  if (!a) throw new Error("Firebase não configurado");
  return getAuth(a);
}

/**
 * Exige um usuário logado (token do Firebase no header Authorization).
 * Sem Firebase configurado (modo local), libera o acesso.
 * Retorna uma Response 401 quando o acesso é negado, ou null quando está liberado.
 */
export async function exigirLogin(request: Request): Promise<Response | null> {
  if (!firebaseConfigurado()) return null;
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ erro: "Faça login para continuar." }, { status: 401 });
  try {
    await authAdmin().verifyIdToken(token);
    return null;
  } catch {
    return Response.json({ erro: "Sessão expirada. Entre novamente." }, { status: 401 });
  }
}

import "server-only";
import { createRemoteJWKSet, jwtVerify } from "jose";

// Verificação do login no servidor.
//
// Não usamos firebase-admin/auth aqui: ele depende do jwks-rsa, que faz require() do
// pacote "jose" (só ESM) e quebra no runtime da Vercel com ERR_REQUIRE_ESM.
// Validamos o ID token do Firebase diretamente, como a documentação do Firebase orienta
// para bibliotecas JWT de terceiros: assinatura pelas chaves públicas do Google,
// emissor, público (projeto), expiração e "sub".

const CHAVES_GOOGLE = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"),
);

let projeto: string | null | undefined;

/** ID do projeto Firebase (da conta de serviço), ou null se o Firebase não estiver configurado. */
function projetoFirebase(): string | null {
  if (projeto !== undefined) return projeto;
  const b64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64;
  projeto = b64 ? (JSON.parse(Buffer.from(b64, "base64").toString("utf8")).project_id as string) : null;
  return projeto;
}

export const firebaseConfigurado = () => projetoFirebase() !== null;

/** Valida um ID token do Firebase Auth e retorna o uid do usuário. */
export async function verificarToken(token: string): Promise<string> {
  const id = projetoFirebase();
  if (!id) throw new Error("Firebase não configurado");
  const { payload } = await jwtVerify(token, CHAVES_GOOGLE, {
    issuer: `https://securetoken.google.com/${id}`,
    audience: id,
    algorithms: ["RS256"],
  });
  if (typeof payload.sub !== "string" || !payload.sub) throw new Error("Token sem usuário");
  return payload.sub;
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
    await verificarToken(token);
    return null;
  } catch {
    return Response.json({ erro: "Sessão expirada. Entre novamente." }, { status: 401 });
  }
}

import { exigirLogin } from "@/lib/firebase-admin";
import { lerBanco } from "@/lib/store";
import { temChaveAnthropic, MODELO } from "@/lib/agente";

export async function GET(request: Request) {
  const negado = await exigirLogin(request);
  if (negado) return negado;
  const banco = await lerBanco();
  return Response.json({ ...banco, ia: { conectada: temChaveAnthropic(), modelo: MODELO } });
}

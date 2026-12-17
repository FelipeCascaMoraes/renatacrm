import { lerBanco } from "@/lib/store";
import { temChaveAnthropic, MODELO } from "@/lib/agente";

export async function GET() {
  const banco = await lerBanco();
  return Response.json({ ...banco, ia: { conectada: temChaveAnthropic(), modelo: MODELO } });
}

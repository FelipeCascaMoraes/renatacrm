import { exigirLogin } from "@/lib/firebase-admin";
import { resetarBanco } from "@/lib/store";

export async function POST(request: Request) {
  const negado = await exigirLogin(request);
  if (negado) return negado;
  await resetarBanco();
  return Response.json({ ok: true });
}

import { resetarBanco } from "@/lib/store";

export async function POST() {
  await resetarBanco();
  return Response.json({ ok: true });
}

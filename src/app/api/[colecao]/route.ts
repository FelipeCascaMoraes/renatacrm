import { exigirLogin } from "@/lib/firebase-admin";
import { alterarBanco, COLECOES, novoId } from "@/lib/store";
import type { Colecao } from "@/lib/types";

export async function POST(request: Request, { params }: { params: Promise<{ colecao: string }> }) {
  const negado = await exigirLogin(request);
  if (negado) return negado;
  const { colecao } = await params;
  if (!COLECOES.includes(colecao as Colecao)) return Response.json({ erro: "Coleção inválida" }, { status: 404 });
  const corpo = await request.json();
  const agora = new Date().toISOString();
  const item = { ...corpo, id: novoId(colecao[0]), criadoEm: corpo.criadoEm ?? agora, atualizadoEm: agora };
  await alterarBanco((b) => {
    (b[colecao as Colecao] as unknown[]).unshift(item);
  });
  return Response.json(item, { status: 201 });
}

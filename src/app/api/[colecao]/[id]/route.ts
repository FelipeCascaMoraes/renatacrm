import { exigirLogin } from "@/lib/firebase-admin";
import { alterarBanco, COLECOES } from "@/lib/store";
import type { Colecao } from "@/lib/types";

type Ctx = { params: Promise<{ colecao: string; id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  const negado = await exigirLogin(request);
  if (negado) return negado;
  const { colecao, id } = await params;
  if (!COLECOES.includes(colecao as Colecao)) return Response.json({ erro: "Coleção inválida" }, { status: 404 });
  const corpo = await request.json();
  const item = await alterarBanco((b) => {
    const lista = b[colecao as Colecao] as Array<{ id: string }>;
    const atual = lista.find((x) => x.id === id);
    if (!atual) return null;
    Object.assign(atual, corpo, { id, atualizadoEm: new Date().toISOString() });
    return atual;
  });
  if (!item) return Response.json({ erro: "Não encontrado" }, { status: 404 });
  return Response.json(item);
}

export async function DELETE(request: Request, { params }: Ctx) {
  const negado = await exigirLogin(request);
  if (negado) return negado;
  const { colecao, id } = await params;
  if (!COLECOES.includes(colecao as Colecao)) return Response.json({ erro: "Coleção inválida" }, { status: 404 });
  await alterarBanco((b) => {
    const lista = b[colecao as Colecao] as Array<{ id: string; contatoId?: string }>;
    const i = lista.findIndex((x) => x.id === id);
    if (i >= 0) lista.splice(i, 1);
    // Ao excluir um contato, remove também as conversas dele.
    if (colecao === "contatos") b.conversas = b.conversas.filter((c) => c.contatoId !== id);
  });
  return Response.json({ ok: true });
}

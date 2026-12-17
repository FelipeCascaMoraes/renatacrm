import { exigirLogin } from "@/lib/firebase-admin";
import { alterarBanco } from "@/lib/store";
import type { Configuracoes } from "@/lib/types";

export async function PUT(request: Request) {
  const negado = await exigirLogin(request);
  if (negado) return negado;
  const corpo = (await request.json()) as Configuracoes;
  const salvo = await alterarBanco((b) => {
    const removidas = b.configuracoes.etapas.filter((e) => !corpo.etapas.some((n) => n.id === e.id));
    // Contatos de etapas removidas voltam para a primeira etapa.
    if (removidas.length && corpo.etapas.length) {
      for (const c of b.contatos) if (removidas.some((r) => r.id === c.etapaId)) c.etapaId = corpo.etapas[0].id;
    }
    b.configuracoes = corpo;
    return b.configuracoes;
  });
  return Response.json(salvo);
}

import { exigirLogin } from "@/lib/firebase-admin";
import { lerBanco } from "@/lib/store";
import { gerarResposta, resolverFotos } from "@/lib/agente";
import type { Conversa } from "@/lib/types";

/** Simulador: testa a IA com a base de conhecimento atual, sem salvar nada. */
export async function POST(request: Request) {
  const negado = await exigirLogin(request);
  if (negado) return negado;
  const { historico } = (await request.json()) as { historico: Array<{ autor: "cliente" | "ia"; texto: string }> };
  if (!historico?.length) return Response.json({ erro: "Envie ao menos uma mensagem" }, { status: 400 });
  const banco = await lerBanco();
  const agora = new Date().toISOString();
  const conversa: Conversa = {
    id: "simulador",
    contatoId: "simulador",
    canal: "whatsapp",
    status: "ia",
    naoLidas: 0,
    atualizadoEm: agora,
    mensagens: historico.map((m, i) => ({ id: String(i), autor: m.autor, texto: m.texto, criadoEm: agora })),
  };
  try {
    const decisao = await gerarResposta(banco, conversa);
    return Response.json({ ...decisao, fotos: resolverFotos(banco, decisao.fotosEnviar) });
  } catch (e) {
    return Response.json({ erro: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

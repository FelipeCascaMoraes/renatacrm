import { exigirLogin } from "@/lib/firebase-admin";
import { registrarMensagemRecebida, responderComIA } from "@/lib/atendimento";
import type { Contato } from "@/lib/types";

/** Simula a chegada de uma nova mensagem de WhatsApp de um número (novo ou existente). */
export async function POST(request: Request) {
  const negado = await exigirLogin(request);
  if (negado) return negado;
  const { nome, telefone, texto, origem } = (await request.json()) as {
    nome?: string;
    telefone: string;
    texto: string;
    origem?: Contato["origem"];
  };
  if (!telefone?.trim() || !texto?.trim()) return Response.json({ erro: "Telefone e mensagem são obrigatórios" }, { status: 400 });
  const r = await registrarMensagemRecebida({ nome, telefone, texto, origem });
  const conversaId = r!.conversaId;

  const ia = await responderComIA(conversaId);
  return Response.json({ conversaId, ia }, { status: 201 });
}

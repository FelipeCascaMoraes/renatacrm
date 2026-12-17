import { exigirLogin } from "@/lib/firebase-admin";
import { alterarBanco, novoId } from "@/lib/store";
import { criarMensagem, responderComIA } from "@/lib/atendimento";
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
  const digitos = (s: string) => s.replace(/\D/g, "");

  const conversaId = await alterarBanco((b) => {
    const agora = new Date().toISOString();
    let contato = b.contatos.find((c) => digitos(c.telefone) === digitos(telefone));
    if (!contato) {
      contato = {
        id: novoId("c"),
        nome: nome?.trim() || telefone.trim(),
        telefone: telefone.trim(),
        origem: origem ?? "WhatsApp",
        etapaId: b.configuracoes.etapas[0]?.id ?? "novo",
        tags: [],
        criadoEm: agora,
        atualizadoEm: agora,
      };
      b.contatos.unshift(contato);
    }
    let conversa = b.conversas.find((c) => c.contatoId === contato!.id && c.status !== "encerrada");
    if (!conversa) {
      conversa = { id: novoId("v"), contatoId: contato.id, canal: "whatsapp", status: "ia", naoLidas: 0, mensagens: [], atualizadoEm: agora };
      b.conversas.unshift(conversa);
    }
    conversa.mensagens.push(criarMensagem("cliente", texto.trim()));
    conversa.naoLidas += 1;
    conversa.atualizadoEm = agora;
    return conversa.id;
  });

  const ia = await responderComIA(conversaId);
  return Response.json({ conversaId, ia }, { status: 201 });
}

import { exigirLogin } from "@/lib/firebase-admin";
import { alterarBanco } from "@/lib/store";
import { criarMensagem, responderComIA } from "@/lib/atendimento";

/**
 * autor "cliente": simula uma mensagem recebida no WhatsApp (dispara a IA).
 * autor "equipe": mensagem enviada pela Renata/equipe (assume a conversa).
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const negado = await exigirLogin(request);
  if (negado) return negado;
  const { id } = await params;
  const { autor, texto } = (await request.json()) as { autor: "cliente" | "equipe"; texto: string };
  if (!texto?.trim() || !["cliente", "equipe"].includes(autor)) return Response.json({ erro: "Mensagem inválida" }, { status: 400 });

  const ok = await alterarBanco((b) => {
    const c = b.conversas.find((x) => x.id === id);
    if (!c) return false;
    c.mensagens.push(criarMensagem(autor, texto.trim()));
    c.atualizadoEm = new Date().toISOString();
    if (autor === "equipe") {
      if (c.status === "ia" || c.status === "encerrada") {
        c.mensagens.splice(c.mensagens.length - 1, 0, criarMensagem("sistema", "A equipe assumiu o atendimento."));
      }
      c.status = "equipe";
      c.naoLidas = 0;
    } else {
      if (c.status === "encerrada") c.status = "ia";
      c.naoLidas += 1;
    }
    return true;
  });
  if (!ok) return Response.json({ erro: "Conversa não encontrada" }, { status: 404 });

  const ia = autor === "cliente" ? await responderComIA(id) : {};
  return Response.json({ ok: true, ia });
}

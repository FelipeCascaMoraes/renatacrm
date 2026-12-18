import { del, put } from "@vercel/blob";
import { exigirLogin } from "@/lib/firebase-admin";
import { novoId } from "@/lib/store";

// Upload de fotos (base de conhecimento e foto de perfil) para o Vercel Blob (store público, para o
// WhatsApp conseguir baixar as imagens). As fotos chegam já reduzidas pelo navegador.

const TIPOS = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 3 * 1024 * 1024;

const semBlob = () =>
  Response.json({ erro: "Armazenamento de fotos não configurado (BLOB_READ_WRITE_TOKEN)." }, { status: 503 });

export async function POST(request: Request) {
  const negado = await exigirLogin(request);
  if (negado) return negado;
  if (!process.env.BLOB_READ_WRITE_TOKEN) return semBlob();

  const { nome, tipo, dados, pasta } = (await request.json()) as { nome?: string; tipo?: string; dados?: string; pasta?: string };
  const destino = pasta === "perfil" ? "perfil" : "conhecimento";
  if (!tipo || !TIPOS.has(tipo) || !dados) return Response.json({ erro: "Envie uma imagem JPG, PNG ou WEBP." }, { status: 400 });
  const bytes = Buffer.from(dados, "base64");
  if (bytes.length > MAX_BYTES) return Response.json({ erro: "Imagem muito grande (máx. 3 MB)." }, { status: 413 });

  const base = (nome ?? "foto").toLowerCase().normalize("NFD").replace(/[^a-z0-9.]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "foto";
  const ext = tipo === "image/png" ? "png" : tipo === "image/webp" ? "webp" : "jpg";
  const blob = await put(`${destino}/${novoId()}-${base.replace(/\.[a-z0-9]+$/, "")}.${ext}`, bytes, {
    access: "public",
    contentType: tipo,
  });
  return Response.json({ url: blob.url }, { status: 201 });
}

export async function DELETE(request: Request) {
  const negado = await exigirLogin(request);
  if (negado) return negado;
  if (!process.env.BLOB_READ_WRITE_TOKEN) return semBlob();
  const { urls } = (await request.json()) as { urls?: string[] };
  const validas = (urls ?? []).filter((u) => /^https:\/\/[a-z0-9.-]+\.blob\.vercel-storage\.com\//i.test(u));
  if (validas.length) await del(validas);
  return Response.json({ ok: true });
}

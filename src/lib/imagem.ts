"use client";

/** Reduz a imagem no navegador (lado maior até `ladoMax`) e converte para JPEG em base64. */
export async function prepararImagem(arquivo: File, ladoMax = 1600): Promise<{ tipo: string; dados: string }> {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, ladoMax / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error("Falha ao converter a imagem"))), "image/jpeg", 0.85));
  const buffer = new Uint8Array(await blob.arrayBuffer());
  let binario = "";
  for (let i = 0; i < buffer.length; i += 0x8000) binario += String.fromCharCode(...buffer.subarray(i, i + 0x8000));
  return { tipo: "image/jpeg", dados: btoa(binario) };
}

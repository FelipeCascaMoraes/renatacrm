"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Bot,
  Building2,
  Eraser,
  HelpCircle,
  ImagePlus,
  Images,
  Loader2,
  Pencil,
  Plus,
  ScrollText,
  Send,
  Sparkles,
  Tag,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { useDados } from "@/lib/cliente";
import { Carregando, Modal, Vazio } from "@/components/ui";
import { normalizar } from "@/lib/formato";
import type { CategoriaConhecimento, FotoConhecimento, ItemConhecimento } from "@/lib/types";

const CATEGORIAS: CategoriaConhecimento[] = ["Procedimentos", "Preços", "Políticas", "Clínica", "Perguntas frequentes"];

const ICONES: Record<CategoriaConhecimento, typeof BookOpen> = {
  Procedimentos: Sparkles,
  Preços: Tag,
  Políticas: ScrollText,
  Clínica: Building2,
  "Perguntas frequentes": HelpCircle,
};

/* ---------------- Fotos: redução no navegador e envio ---------------- */

const LADO_MAX = 1600;

/** Reduz a imagem para no máximo 1600px e converte para JPEG (fica leve para o WhatsApp). */
async function prepararImagem(arquivo: File): Promise<{ tipo: string; dados: string }> {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, LADO_MAX / Math.max(bitmap.width, bitmap.height));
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

interface FotoEditavel extends FotoConhecimento {
  chave: string;
  enviando?: boolean;
  previa?: string;
  erro?: string;
}

function AreaFotos({ fotos, setFotos }: { fotos: FotoEditavel[]; setFotos: React.Dispatch<React.SetStateAction<FotoEditavel[]>> }) {
  const { api } = useDados();
  const [arrastando, setArrastando] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const adicionar = useCallback(
    async (arquivos: File[]) => {
      const imagens = arquivos.filter((a) => a.type.startsWith("image/"));
      for (const arq of imagens) {
        const chave = Math.random().toString(36).slice(2);
        const previa = URL.createObjectURL(arq);
        setFotos((f) => [...f, { chave, url: "", previa, enviando: true }]);
        try {
          const { tipo, dados } = await prepararImagem(arq);
          const { url } = await api<{ url: string }>("/api/upload", "POST", { nome: arq.name, tipo, dados });
          setFotos((f) => f.map((x) => (x.chave === chave ? { ...x, url, enviando: false } : x)));
        } catch (e) {
          const erro = e instanceof Error ? e.message : "Falha no envio";
          setFotos((f) => f.map((x) => (x.chave === chave ? { ...x, enviando: false, erro } : x)));
        }
      }
    },
    [api, setFotos],
  );

  // Colar imagem com Ctrl+V enquanto o editor está aberto.
  useEffect(() => {
    const colar = (e: ClipboardEvent) => {
      const arquivos = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith("image/"));
      if (arquivos.length) {
        e.preventDefault();
        adicionar(arquivos);
      }
    };
    window.addEventListener("paste", colar);
    return () => window.removeEventListener("paste", colar);
  }, [adicionar]);

  return (
    <div>
      <label className="rotulo">Fotos</label>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastando(false);
          adicionar(Array.from(e.dataTransfer.files));
        }}
        onClick={() => input.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
          arrastando ? "border-ameixa bg-rosa-claro" : "border-rosa-linha bg-rosa-claro/50 hover:border-ouro hover:bg-rosa-claro"
        }`}
      >
        <UploadCloud size={26} className={arrastando ? "text-ameixa" : "text-ouro"} />
        <p className="text-sm font-medium text-tinta">{arrastando ? "Solte para anexar" : "Arraste as fotos aqui ou clique para escolher"}</p>
        <p className="text-xs text-mudo">JPG, PNG ou WEBP · também dá para colar com Ctrl+V</p>
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          hidden
          onChange={(e) => {
            adicionar(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </div>

      {fotos.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {fotos.map((f) => (
            <div key={f.chave} className="group overflow-hidden rounded-xl border border-linha bg-white">
              <div className="relative aspect-square bg-bege">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.previa || f.url} alt={f.legenda || "Foto"} className={`h-full w-full object-cover ${f.enviando ? "opacity-50" : ""}`} />
                {f.enviando && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <Loader2 size={22} className="animate-spin text-ameixa" />
                  </div>
                )}
                {f.erro && <div className="absolute inset-x-0 bottom-0 bg-perigo/90 px-2 py-1 text-[11px] text-white">{f.erro}</div>}
                <button
                  type="button"
                  onClick={() => setFotos((lista) => lista.filter((x) => x.chave !== f.chave))}
                  className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1 text-suave shadow-sm transition hover:text-perigo"
                  aria-label="Remover foto"
                >
                  <X size={14} />
                </button>
              </div>
              <input
                value={f.legenda ?? ""}
                onChange={(e) => setFotos((lista) => lista.map((x) => (x.chave === f.chave ? { ...x, legenda: e.target.value } : x)))}
                placeholder="Legenda (opcional)"
                className="w-full border-t border-linha px-2.5 py-1.5 text-xs outline-none placeholder:text-mudo focus:bg-rosa-claro/40"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------- Editor ---------------- */

function ItemForm({ item, onFechar }: { item?: ItemConhecimento; onFechar: () => void }) {
  const { criar, atualizar, api } = useDados();
  const [f, setF] = useState({
    titulo: item?.titulo ?? "",
    categoria: item?.categoria ?? ("Perguntas frequentes" as CategoriaConhecimento),
    conteudo: item?.conteudo ?? "",
    ativo: item?.ativo ?? true,
  });
  const originais = useRef(new Set((item?.fotos ?? []).map((x) => x.url)));
  const [fotos, setFotos] = useState<FotoEditavel[]>(() => (item?.fotos ?? []).map((x, i) => ({ ...x, chave: `o${i}` })));
  const [salvando, setSalvando] = useState(false);
  const salvo = useRef(false);
  const fotosRef = useRef(fotos);
  useEffect(() => {
    fotosRef.current = fotos;
  }, [fotos]);

  // Fechou sem salvar: apaga as fotos novas que já tinham subido.
  useEffect(
    () => () => {
      if (salvo.current) return;
      const novas = fotosRef.current.filter((x) => x.url && !originais.current.has(x.url)).map((x) => x.url);
      if (novas.length) api("/api/upload", "DELETE", { urls: novas }).catch(() => undefined);
    },
    [api],
  );

  const enviando = fotos.some((x) => x.enviando);

  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!f.titulo.trim() || !f.conteudo.trim() || enviando) return;
        setSalvando(true);
        try {
          const finais: FotoConhecimento[] = fotos.filter((x) => x.url && !x.erro).map(({ url, legenda }) => ({ url, ...(legenda?.trim() ? { legenda: legenda.trim() } : {}) }));
          const dados = { ...f, fotos: finais };
          if (item) await atualizar("conhecimento", item.id, dados);
          else await criar("conhecimento", dados);
          salvo.current = true;
          const removidas = [...originais.current].filter((u) => !finais.some((x) => x.url === u));
          if (removidas.length) api("/api/upload", "DELETE", { urls: removidas }).catch(() => undefined);
          onFechar();
        } finally {
          setSalvando(false);
        }
      }}
    >
      <div className="grid gap-4 sm:grid-cols-[1fr_220px]">
        <div>
          <label className="rotulo">Título *</label>
          <input className="campo" value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} placeholder="Ex.: Cuidados após a limpeza de pele" autoFocus />
        </div>
        <div>
          <label className="rotulo">Categoria</label>
          <select className="campo" value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value as CategoriaConhecimento })}>
            {CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label className="rotulo">Conteúdo *</label>
        <textarea
          className="campo min-h-44 leading-relaxed"
          value={f.conteudo}
          onChange={(e) => setF({ ...f, conteudo: e.target.value })}
          placeholder="Escreva como você explicaria para uma cliente. A IA usa só o que estiver aqui."
        />
      </div>
      <AreaFotos fotos={fotos} setFotos={setFotos} />
      <div className="flex items-center justify-between gap-3 border-t border-linha pt-4">
        <Interruptor ativo={f.ativo} onChange={(v) => setF({ ...f, ativo: v })} rotulo="A IA usa este conteúdo" />
        <div className="flex gap-2">
          <button type="button" className="btn-linha" onClick={onFechar}>Cancelar</button>
          <button className="btn-primario" disabled={salvando || enviando}>
            {salvando || enviando ? <Loader2 size={16} className="animate-spin" /> : null}
            {enviando ? "Enviando fotos…" : item ? "Salvar" : "Adicionar"}
          </button>
        </div>
      </div>
    </form>
  );
}

function Interruptor({ ativo, onChange, rotulo }: { ativo: boolean; onChange: (v: boolean) => void; rotulo?: string }) {
  return (
    <button type="button" role="switch" aria-checked={ativo} onClick={() => onChange(!ativo)} className="flex items-center gap-2 text-xs text-suave" title="A IA usa apenas conteúdos ativos">
      <span className={`relative h-5 w-9 rounded-full transition-colors ${ativo ? "bg-ameixa" : "bg-linha"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-sm transition-all ${ativo ? "left-[18px]" : "left-0.5"}`} />
      </span>
      {rotulo ?? (ativo ? "Ativo" : "Inativo")}
    </button>
  );
}

/* ---------------- Simulador ---------------- */

interface MsgSim {
  autor: "cliente" | "ia";
  texto: string;
  info?: string;
}

function Simulador() {
  const { banco, api } = useDados();
  const [msgs, setMsgs] = useState<MsgSim[]>([]);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const t = texto.trim();
    if (!t || pensando) return;
    const historico = [...msgs, { autor: "cliente" as const, texto: t }];
    setMsgs(historico);
    setTexto("");
    setPensando(true);
    try {
      const j = await api<{ resposta: string; escalar: boolean; motivoEscalacao: string; etapaSugeridaId: string; procedimentoInteresse: string; modo: string }>(
        "/api/ia/testar",
        "POST",
        { historico: historico.map(({ autor, texto }) => ({ autor, texto })) },
      );
      const etapa = banco?.configuracoes.etapas.find((x) => x.id === j.etapaSugeridaId)?.nome ?? j.etapaSugeridaId;
      const info = [j.escalar ? `⚠ Transferiria para a equipe: ${j.motivoEscalacao}` : null, `Etapa sugerida: ${etapa}`, j.procedimentoInteresse ? `Interesse: ${j.procedimentoInteresse}` : null, j.modo === "demonstracao" ? "modo demonstração" : null]
        .filter(Boolean)
        .join(" · ");
      setMsgs((m) => [...m, { autor: "ia", texto: j.resposta, info }]);
    } catch (err) {
      setMsgs((m) => [...m, { autor: "ia", texto: `Erro: ${err instanceof Error ? err.message : err}` }]);
    } finally {
      setPensando(false);
    }
  }

  const nome = banco?.configuracoes.assistente.nome || "IA";

  return (
    <div className="cartao flex h-[calc(100vh-92px-64px)] flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-rosa-linha bg-gradient-to-r from-rosa-claro to-rosa p-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-ameixa shadow-sm"><Bot size={18} /></span>
          <div>
            <h2 className="font-serif text-lg leading-tight">Testar a {nome}</h2>
            <p className="text-xs text-suave">Converse como uma cliente. Nada é salvo.</p>
          </div>
        </div>
        <button onClick={() => setMsgs([])} className="rounded-full p-2 text-suave hover:bg-white/70" title="Limpar conversa"><Eraser size={16} /></button>
      </div>
      <div className="rolagem flex-1 space-y-3 overflow-y-auto bg-fundo/60 p-4">
        {msgs.length === 0 && (
          <div className="space-y-2 pt-8 text-center">
            <p className="text-sm text-mudo">Experimente perguntar:</p>
            {["Quanto custa o botox?", "Reconstrução de sobrancelha dói?", "Quero marcar pra sábado de manhã"].map((s) => (
              <button key={s} onClick={() => setTexto(s)} className="mx-auto block rounded-full border border-linha bg-white px-3 py-1.5 text-xs text-texto hover:border-ouro">
                {s}
              </button>
            ))}
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`flex flex-col ${m.autor === "ia" ? "items-end" : "items-start"}`}>
            <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm ${m.autor === "ia" ? "rounded-tr-md bg-ameixa text-white" : "rounded-tl-md border border-linha bg-white"}`}>{m.texto}</div>
            {m.info && <span className="mt-1 max-w-[85%] text-right text-[11px] text-suave">{m.info}</span>}
          </div>
        ))}
        {pensando && <div className="text-right text-sm text-suave animate-pulse">digitando…</div>}
      </div>
      <form onSubmit={enviar} className="flex gap-2 border-t border-linha p-3">
        <input className="campo rounded-full" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Mensagem da cliente…" />
        <button className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-ameixa text-white disabled:opacity-50" disabled={!texto.trim() || pensando} aria-label="Enviar"><Send size={16} /></button>
      </form>
    </div>
  );
}

/* ---------------- Página ---------------- */

function CartaoConteudo({ k, onEditar, onVerFoto }: { k: ItemConhecimento; onEditar: () => void; onVerFoto: (url: string) => void }) {
  const { atualizar, excluir, api } = useDados();
  const Icone = ICONES[k.categoria] ?? BookOpen;
  const fotos = k.fotos ?? [];
  const capa = fotos[0];

  return (
    <article className={`cartao group flex flex-col overflow-hidden transition-shadow hover:shadow-[0_6px_24px_rgba(74,43,76,0.08)] ${k.ativo ? "" : "opacity-60"}`}>
      {capa ? (
        <button onClick={() => onVerFoto(capa.url)} className="relative aspect-[16/9] w-full overflow-hidden bg-bege" title="Ver foto">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={capa.url} alt={capa.legenda || k.titulo} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
          {fotos.length > 1 && (
            <span className="chip absolute bottom-2 right-2 bg-white/90 text-tinta shadow-sm"><Images size={12} /> {fotos.length}</span>
          )}
        </button>
      ) : (
        <div className="flex h-16 items-center bg-gradient-to-r from-rosa-claro via-rosa-claro to-rosa px-5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-ameixa"><Icone size={17} /></span>
        </div>
      )}
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="chip bg-rosa-claro text-ameixa"><Icone size={12} /> {k.categoria}</span>
          <Interruptor ativo={k.ativo} onChange={(v) => atualizar("conhecimento", k.id, { ativo: v })} />
        </div>
        <h3 className="mt-3 font-serif text-lg leading-snug text-tinta">{k.titulo}</h3>
        <p className="mt-1.5 line-clamp-4 flex-1 whitespace-pre-wrap text-sm leading-relaxed text-texto">{k.conteudo}</p>
        {fotos.length > 1 && (
          <div className="mt-3 flex gap-1.5">
            {fotos.slice(1, 5).map((f) => (
              <button key={f.url} onClick={() => onVerFoto(f.url)} className="h-10 w-10 overflow-hidden rounded-lg border border-linha">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.url} alt={f.legenda || ""} className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        <div className="mt-4 flex items-center justify-between border-t border-linha pt-3">
          <button onClick={onEditar} className="flex items-center gap-1.5 text-xs font-medium text-suave hover:text-ameixa">
            <ImagePlus size={14} /> {fotos.length ? `${fotos.length} foto${fotos.length > 1 ? "s" : ""}` : "Adicionar fotos"}
          </button>
          <div className="flex gap-1">
            <button onClick={onEditar} className="rounded-full p-2 text-suave hover:bg-rosa-claro hover:text-ameixa" title="Editar"><Pencil size={15} /></button>
            <button
              onClick={async () => {
                if (!confirm(`Excluir "${k.titulo}"?`)) return;
                await excluir("conhecimento", k.id);
                if (fotos.length) api("/api/upload", "DELETE", { urls: fotos.map((f) => f.url) }).catch(() => undefined);
              }}
              className="rounded-full p-2 text-suave hover:bg-rosa-claro hover:text-perigo"
              title="Excluir"
            >
              <Trash2 size={15} />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

export default function BaseConhecimento() {
  const { banco, busca } = useDados();
  const [categoria, setCategoria] = useState<"" | CategoriaConhecimento>("");
  const [editando, setEditando] = useState<ItemConhecimento | "novo" | null>(null);
  const [fotoAberta, setFotoAberta] = useState<string | null>(null);
  const fechar = useCallback(() => setEditando(null), []);
  if (!banco) return <Carregando />;

  const q = normalizar(busca);
  const todos = banco.conhecimento;
  const itens = todos.filter((k) => (!categoria || k.categoria === categoria) && (!q || normalizar(`${k.titulo} ${k.conteudo}`).includes(q)));
  const ativos = todos.filter((k) => k.ativo).length;
  const totalFotos = todos.reduce((s, k) => s + (k.fotos?.length ?? 0), 0);
  const contagem = (c: CategoriaConhecimento) => todos.filter((k) => k.categoria === c).length;

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { rotulo: "Conteúdos ativos", valor: `${ativos} de ${todos.length}`, icone: BookOpen },
            { rotulo: "Procedimentos", valor: String(contagem("Procedimentos")), icone: Sparkles },
            { rotulo: "Fotos anexadas", valor: String(totalFotos), icone: Images },
          ].map((s) => (
            <div key={s.rotulo} className="cartao flex items-center gap-3 p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-rosa-claro text-ameixa"><s.icone size={18} /></span>
              <div>
                <div className="text-xs text-suave">{s.rotulo}</div>
                <div className="font-serif text-xl leading-tight text-tinta">{s.valor}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["", ...CATEGORIAS] as const).map((c) => {
            const Icone = c ? ICONES[c] : BookOpen;
            const ativo = categoria === c;
            return (
              <button
                key={c || "todas"}
                onClick={() => setCategoria(c)}
                className={`chip px-3 py-1.5 text-[13px] transition-colors ${ativo ? "bg-ameixa text-white" : "border border-linha bg-white text-texto hover:border-ouro"}`}
              >
                <Icone size={13} />
                {c || "Todas"}
                <span className={`ml-0.5 rounded-full px-1.5 text-[11px] ${ativo ? "bg-white/20" : "bg-bege text-suave"}`}>{c ? contagem(c) : todos.length}</span>
              </button>
            );
          })}
          <button className="btn-primario ml-auto" onClick={() => setEditando("novo")}><Plus size={16} /> Novo conteúdo</button>
        </div>

        {itens.length === 0 ? (
          <div className="cartao"><Vazio texto="Nenhum conteúdo encontrado." /></div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
            {itens.map((k) => (
              <CartaoConteudo key={k.id} k={k} onEditar={() => setEditando(k)} onVerFoto={setFotoAberta} />
            ))}
          </div>
        )}
      </div>

      <div className="xl:sticky xl:top-0 xl:self-start">
        <Simulador />
      </div>

      <Modal aberto={editando !== null} onFechar={fechar} titulo={editando === "novo" ? "Novo conteúdo" : "Editar conteúdo"} largura={760}>
        {editando !== null && <ItemForm item={editando === "novo" ? undefined : editando} onFechar={fechar} />}
      </Modal>

      {fotoAberta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-tinta/80 p-6" onClick={() => setFotoAberta(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fotoAberta} alt="Foto" className="max-h-full max-w-full rounded-2xl shadow-2xl" />
          <button className="absolute right-5 top-5 rounded-full bg-white/90 p-2 text-tinta" aria-label="Fechar"><X size={18} /></button>
        </div>
      )}
    </div>
  );
}

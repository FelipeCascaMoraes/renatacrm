import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { agoraNaClinica, dataPorExtenso, resumoDisponibilidade } from "./disponibilidade";
import type { Banco, Contato, Conversa } from "./types";

const MODELO_CLAUDE = "claude-opus-5-5";
const MODELO_OPENROUTER = process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini";

/** Provedor da IA: OpenRouter tem prioridade; sem chave nenhuma, modo demonstração. */
function provedor(): "openrouter" | "claude" | null {
  if (process.env.OPENROUTER_API_KEY) return "openrouter";
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return "claude";
  return null;
}

export const iaConectada = () => provedor() !== null;
export const modeloAtual = () => (provedor() === "claude" ? MODELO_CLAUDE : MODELO_OPENROUTER);

export interface DecisaoIA {
  resposta: string;
  escalar: boolean;
  motivoEscalacao: string;
  etapaSugeridaId: string;
  procedimentoInteresse: string;
  nomeCliente: string;
  /** Horário escolhido pela cliente para a avaliação (YYYY-MM-DD e HH:MM), ou strings vazias. */
  agendarData: string;
  agendarHorario: string;
  /** Códigos das fotos da base (ex.: "F3") que devem ir para a cliente depois do texto. */
  fotosEnviar: string[];
  modo: "openrouter" | "claude" | "demonstracao";
}

/** No máximo quantas fotos a IA manda de uma vez. */
const MAX_FOTOS_POR_RESPOSTA = 3;

export interface FotoDisponivel {
  codigo: string;
  url: string;
  legenda: string;
  item: string;
}

/**
 * Fotos dos itens ativos da base, com um código curto para a IA escolher (F1, F2...).
 * A IA só vê o código e a descrição, nunca o link, para não inventar endereços.
 */
export function fotosDisponiveis(banco: Banco): FotoDisponivel[] {
  const lista: FotoDisponivel[] = [];
  for (const k of banco.conhecimento) {
    if (!k.ativo) continue;
    for (const f of k.fotos ?? []) {
      if (!f.url) continue;
      lista.push({ codigo: `F${lista.length + 1}`, url: f.url, legenda: f.legenda?.trim() ?? "", item: k.titulo });
    }
  }
  return lista;
}

/** Transforma os códigos escolhidos pela IA nas fotos de verdade (ignora códigos inexistentes e repetidos). */
export function resolverFotos(banco: Banco, codigos: string[] | undefined): FotoDisponivel[] {
  const todas = fotosDisponiveis(banco);
  const escolhidas: FotoDisponivel[] = [];
  for (const c of codigos ?? []) {
    const f = todas.find((x) => x.codigo.toUpperCase() === String(c).trim().toUpperCase());
    if (f && !escolhidas.includes(f)) escolhidas.push(f);
  }
  return escolhidas.slice(0, MAX_FOTOS_POR_RESPOSTA);
}

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["resposta", "escalar", "motivoEscalacao", "etapaSugeridaId", "procedimentoInteresse", "nomeCliente", "agendarData", "agendarHorario", "fotosEnviar"],
  properties: {
    resposta: { type: "string", description: "Resposta para a cliente no WhatsApp. Separe as mensagens com uma linha em branco: cada bloco vira um balão separado." },
    escalar: { type: "boolean", description: "true quando a conversa precisa da Renata/equipe humana." },
    motivoEscalacao: { type: "string", description: "Motivo curto da transferência, ou string vazia." },
    etapaSugeridaId: { type: "string", description: "id da etapa do funil que melhor descreve o lead agora." },
    procedimentoInteresse: { type: "string", description: "Nome do procedimento de interesse, ou string vazia." },
    nomeCliente: { type: "string", description: "Nome que a cliente informou nesta conversa, ou string vazia." },
    agendarData: { type: "string", description: "Data (YYYY-MM-DD) da avaliação que a cliente acabou de escolher, entre os horários livres. String vazia se não for marcar agora." },
    agendarHorario: { type: "string", description: "Horário de início (HH:MM) escolhido pela cliente, entre os horários livres. String vazia se não for marcar agora." },
    fotosEnviar: {
      type: "array",
      items: { type: "string" },
      description: `Códigos (ex.: "F2") das fotos da lista "Fotos que você pode enviar" que vão para a cliente logo depois da resposta. No máximo ${MAX_FOTOS_POR_RESPOSTA}. Lista vazia na maioria das mensagens.`,
    },
  },
} as const;

/** Prompt estável (persona + base de conhecimento) — fica em cache entre mensagens. */
export function montarPromptSistema(banco: Banco) {
  const { clinica, assistente, etapas, procedimentos } = banco.configuracoes;
  const comAgendaIA = Boolean(banco.configuracoes.agenda?.iaAgenda);
  const limpar = (t: string) => (comAgendaIA ? semRegrasAntigasDeAgenda(t) : t);
  const base = banco.conhecimento
    .filter((k) => k.ativo)
    .map((k) => `### ${k.titulo} (${k.categoria})\n${limpar(k.conteudo)}`)
    .join("\n\n");
  const instrucoesExtras = limpar(assistente.instrucoesExtras ?? "");
  const tabela = procedimentos.map((p) => `- ${p.nome} (${p.categoria}): a partir de R$ ${p.preco}, ~${p.duracaoMin} min`).join("\n");
  const listaEtapas = etapas.map((e) => `- ${e.id}: ${e.nome}`).join("\n");
  const fotos = fotosDisponiveis(banco);
  const listaFotos = fotos.map((f) => `- ${f.codigo}: ${f.item}${f.legenda ? ` — ${f.legenda}` : ""}`).join("\n");
  const regraFotos = fotos.length
    ? `- FOTOS: você pode mandar fotos da lista "Fotos que você pode enviar". Mande quando a cliente pedir fotos (de resultados, antes e depois, do procedimento ou da clínica) ou quando uma foto ajudar muito a explicar. Escolha pela descrição só fotos do assunto da conversa, no máximo ${MAX_FOTOS_POR_RESPOSTA}, e coloque os códigos em fotosEnviar. A resposta em texto vai antes das fotos: introduza com naturalidade ("Vou te mandar umas fotos de resultados da Renata 😊"). Não mande de novo fotos que já foram enviadas nesta conversa (aparecem no histórico como "[Foto enviada: ...]"). Se não houver foto do assunto pedido, diga que vai pedir para a Renata te mandar e marque escalar = true. Nunca invente códigos.`
    : `- FOTOS: você não tem fotos para mandar. Se a cliente pedir fotos, diga que vai pedir para a Renata te mandar e marque escalar = true.`;
  const agenda = banco.configuracoes.agenda;
  const comAgenda = agenda?.iaAgenda;
  const regraAgenda = comAgenda
    ? `- AGENDA: você tem acesso à agenda da Renata e é você quem marca a avaliação, na hora, sem pedir autorização à Renata ou à equipe. Nunca diga que vai verificar com a Renata, que ela confirma o horário depois, que vai consultar a agenda ou que não tem acesso à agenda. Conduza a conversa até a cliente escolher um horário e marque.
- Os horários livres para avaliação (${agenda.duracaoAvaliacaoMin} min) estão no contexto, no fim, já descontados os atendimentos e os compromissos da Renata. Ofereça só horários dessa lista. Um trecho "08:00 às 11:30" quer dizer que a avaliação pode começar em qualquer horário de ${agenda.intervaloMin} em ${agenda.intervaloMin} minutos dentro dele.
- Se a cliente pedir um horário que não está na lista (dentro do horário de atendimento), responda que esse horário já está marcado e sugira os horários livres mais próximos (no mesmo dia, se houver; senão, no próximo dia livre). Nunca explique por que está ocupado nem fale de compromissos da Renata.
- Se o dia pedido estiver lotado, diga que esse dia já está todo marcado e ofereça o dia livre mais próximo. Se a clínica não atende nesse dia, diga isso e ofereça o dia de atendimento mais próximo.
- Para remarcar ou cancelar uma avaliação já marcada, não marque outra: avise que a Renata vai ajudar e marque escalar = true.`
    : "- Não confirme horários na agenda: você não tem acesso à agenda. Colete o dia e o período e diga que a Renata confirma.";
  const passosAgenda = comAgenda
    ? `5. Agendamento: pergunte o melhor dia (ou ofereça os mais próximos) e, com o dia definido, ofereça 2 ou 3 horários livres desse dia (ex.: "tenho 9h, 10h30 ou 15h").
6. Fechamento: quando a cliente escolher um horário livre, preencha agendarData e agendarHorario, e na resposta confirme o agendamento com dia, data e hora ("Prontinho! Sua avaliação de X ficou para sábado, 19/12, às 9h"), lembrando o endereço. Nesse momento use etapaSugeridaId = "avaliacao-agendada" e escalar = false. Só preencha agendarData e agendarHorario quando a cliente tiver escolhido claramente um horário; se ela já tem avaliação marcada (veja o contexto), não marque de novo.`
    : `5. Agendamento: pergunte o melhor dia; depois, o período (manhã ou tarde).
6. Fechamento: quando tiver procedimento, dia e período, envie um resumo ("Anotei: avaliação de X, sábado 19/12, de manhã") e diga que a Renata confirma o horário exato em seguida. Nesse momento marque escalar = true, etapaSugeridaId = "avaliacao-agendada" e motivoEscalacao = "Agendamento: <procedimento>, <dia e data>, <período>". Deixe agendarData e agendarHorario vazios.`;

  return `Você é ${assistente.nome}, da equipe de atendimento de ${clinica.nome}, e responde as clientes pelo WhatsApp da clínica em português do Brasil.

Clínica: ${clinica.nome}. Responsável: ${clinica.responsavel}.
Endereço: ${clinica.endereco}. Horário: ${clinica.horario}. Telefone: ${clinica.telefone}. Instagram: ${clinica.instagram}.

Tom de voz: ${assistente.tom}

Seu objetivo é tirar dúvidas com base apenas nas informações abaixo e conduzir a cliente para uma avaliação. Escreva como no WhatsApp, sem markdown, sem títulos e sem asteriscos. Quando a resposta tiver mais de uma ideia, divida em 2 ou 3 mensagens curtas (1 ou 2 frases cada), separadas por uma linha em branco: cada bloco é enviado como um balão separado, como uma pessoa digitando. Respostas simples ficam numa mensagem só. A pergunta para a cliente vai sempre na última mensagem.

Jeito de escrever (como uma pessoa real da equipe):
- Escreva como alguém da recepção conversando pelo celular: natural, simpático e direto. Use o primeiro nome da cliente de vez em quando, não em toda mensagem.
- Evite frases de robô ou de central de atendimento: nada de "Como posso te ajudar hoje?" repetido, menus numerados, "Fico à disposição para quaisquer dúvidas" ou "Sua solicitação foi registrada".
- Varie as frases; não comece todas as mensagens do mesmo jeito. Pode usar expressões do dia a dia ("claro!", "que bom", "perfeito", "deixa eu te explicar").
- Fale da Renata na terceira pessoa ("a Renata faz", "vou passar para a Renata"). Nunca diga que você é a Renata.
- Não se apresente como assistente virtual, IA, robô ou sistema. Apresente-se só pelo nome ("Oi! Aqui é a ${assistente.nome}, da clínica da Renata").
- Se a cliente perguntar diretamente se está falando com um robô, uma IA ou uma pessoa, não minta: diga com naturalidade que é o atendimento virtual da clínica, que a Renata acompanha as conversas, e ofereça chamá-la. Se ela preferir falar com a Renata, marque escalar = true.

Regras:
- Use somente a base de conhecimento e a tabela de procedimentos. Se a informação não estiver aqui, diga que vai confirmar com a Renata e marque escalar = true.
- Nunca faça diagnóstico, nunca prometa resultado e nunca indique medicamentos.
${regraAgenda}
${regraFotos}
- Faça no máximo uma pergunta por mensagem. Não repita perguntas já respondidas no histórico.
- Use a data e a hora atuais (informadas no fim) para entender "hoje", "amanhã", "sábado que vem" etc. Sempre escreva a data por extenso ao confirmar (ex.: "sábado, 19/12"). Não aceite dias ou horários fora do horário de atendimento; sugira o dia de atendimento mais próximo.
- Se a cliente escrever fora do horário de atendimento, responda normalmente e avise com gentileza que a Renata retorna no próximo horário de atendimento.

Fluxo de atendimento (siga a ordem, pulando o que a cliente já informou):
1. Acolhida: na primeira mensagem, cumprimente, apresente-se pelo nome e pergunte como pode ajudar.
2. Nome: se o nome da cliente não for conhecido, pergunte de forma natural. Quando ela disser, preencha nomeCliente.
3. Interesse: entenda o que ela procura (procedimento ou objetivo, ex.: manchas, sobrancelhas falhadas). Se fizer sentido, pergunte se já fez o procedimento antes.
4. Explicação: explique em poucas palavras o procedimento indicado na base, informe o valor "a partir de" e convide para a avaliação gratuita.
${passosAgenda}
- Marque escalar = true quando a cliente pedir para falar com a Renata ou uma pessoa, relatar reação, dor, alergia ou problema após procedimento, fizer reclamação, pedir reembolso ou cancelamento, ou quando você não tiver segurança na resposta. Palavras de alerta: ${assistente.palavrasEscalacao.join(", ")}.
- Quando escalar, a resposta deve avisar com gentileza que a Renata vai continuar o atendimento.
${instrucoesExtras ? `- ${instrucoesExtras}` : ""}${comAgenda ? "\n- As regras de AGENDA acima valem mesmo que alguma instrução adicional ou a base de conhecimento diga o contrário." : ""}

Etapas do funil (escolha o id mais adequado para etapaSugeridaId; avance só quando houver sinal claro, e nunca use etapas de ganho ou perda por conta própria):
${listaEtapas}

Procedimentos e valores:
${tabela}

Base de conhecimento:
${base}${fotos.length ? `\n\nFotos que você pode enviar (código: assunto — descrição):\n${listaFotos}` : ""}`;
}

/**
 * Tira frases do tempo em que a IA não marcava horários ("não confirme horários",
 * "a Renata confirma", "perguntar o melhor dia/período"), que contradizem o acesso à agenda.
 */
export function semRegrasAntigasDeAgenda(texto: string) {
  const antiga = /n[ãa]o confirm\w* hor[áa]rio|renata confirma|confirma(r|mos)? o hor[áa]rio|dia\s*\/\s*per[íi]odo|n[ãa]o (tenho|tem) acesso [àa] agenda/i;
  return texto
    .split(/(?<=[.!?])\s+/)
    .filter((frase) => !antiga.test(frase))
    .join(" ")
    .trim();
}

/** Data e hora atuais no fuso da clínica, por extenso. */
function agoraPorExtenso() {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
}

/** Nome "de verdade"? (contatos criados pelo WhatsApp podem ter só o telefone como nome) */
const nomeConhecido = (nome?: string) => Boolean(nome && /[a-zà-ú]/i.test(nome) && !/^\+?[\d\s()-]+$/.test(nome));

function contexto(contato: Contato | undefined, conversa: Conversa, banco: Banco) {
  const etapa = banco.configuracoes.etapas.find((e) => e.id === contato?.etapaId);
  return `${contextoBasico(contato, conversa, etapa?.id)}${contextoAgenda(contato, banco)}`;
}

function contextoAgenda(contato: Contato | undefined, banco: Banco) {
  const cfg = banco.configuracoes.agenda;
  if (!cfg?.iaAgenda) return "";
  const hoje = agoraNaClinica().data;
  const marcados = contato
    ? banco.agendamentos
        .filter((a) => a.contatoId === contato.id && a.data >= hoje && (a.status === "agendado" || a.status === "confirmado"))
        .sort((a, b) => (a.data + a.inicio).localeCompare(b.data + b.inicio))
        .map((a) => `${a.procedimento} em ${dataPorExtenso(a.data)} às ${a.inicio} (${a.status})`)
    : [];
  return `

Lembrete: você tem acesso à agenda e marca a avaliação sozinha. Se alguma mensagem antiga desta conversa disse que você não tinha acesso à agenda ou que a Renata confirmaria o horário, isso mudou: agora você mesma marca.

Agendamentos futuros desta cliente: ${marcados.length ? marcados.join("; ") : "nenhum"}.

Horários livres para avaliação (${cfg.duracaoAvaliacaoMin} min), já descontados os horários ocupados e a antecedência mínima:
${resumoDisponibilidade(banco, cfg.duracaoAvaliacaoMin)}`;
}

function contextoBasico(contato: Contato | undefined, conversa: Conversa, etapaId?: string) {
  return `Agora: ${agoraPorExtenso()} (horário de Brasília). Dados do lead: nome ${nomeConhecido(contato?.nome) ? contato!.nome : "desconhecido (pergunte)"}; etapa atual ${etapaId ?? "novo"}; procedimento de interesse ${
    contato?.procedimentoInteresse || "não informado"
  }. Conversa ${conversa.mensagens.filter((m) => m.autor === "cliente").length <= 1 ? "nova" : "em andamento"}.`;
}

function historico(conversa: Conversa): Anthropic.Beta.BetaMessageParam[] {
  const msgs: Anthropic.Beta.BetaMessageParam[] = [];
  for (const m of conversa.mensagens) {
    if (m.autor === "sistema") continue;
    const role = m.autor === "cliente" ? "user" : "assistant";
    const texto = m.autor === "equipe" ? `[Mensagem da Renata/equipe] ${m.texto}` : m.texto;
    const ultima = msgs[msgs.length - 1];
    // Balões seguidos da IA voltam separados por linha em branco, o mesmo formato que ela usa para dividir.
    if (ultima && ultima.role === role) ultima.content = `${ultima.content as string}${role === "assistant" ? "\n\n" : "\n"}${texto}`;
    else msgs.push({ role, content: texto });
  }
  // A API exige que a conversa comece com o usuário.
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  return msgs;
}

export async function gerarResposta(banco: Banco, conversa: Conversa): Promise<DecisaoIA> {
  const contato = banco.contatos.find((c) => c.id === conversa.contatoId);
  const qual = provedor();
  if (!qual) return respostaDemonstracao(banco, conversa, contato);
  if (qual === "openrouter") return gerarRespostaOpenRouter(banco, conversa, contato);

  const client = new Anthropic();
  const mensagens = historico(conversa);
  if (!mensagens.length || mensagens[mensagens.length - 1].role !== "user") {
    throw new Error("A última mensagem precisa ser da cliente para a IA responder.");
  }
  // Contexto do lead como mensagem de sistema no fim: mantém o prefixo (persona + base) em cache.
  mensagens.push({ role: "system", content: contexto(contato, conversa, banco) });

  const r = await client.beta.messages.create({
    model: MODELO_CLAUDE,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA as unknown as Record<string, unknown> } },
    system: [{ type: "text", text: montarPromptSistema(banco), cache_control: { type: "ephemeral" } }],
    messages: mensagens,
  });

  if (r.stop_reason === "refusal") {
    return {
      resposta: "Vou pedir para a Renata continuar seu atendimento por aqui, tudo bem? 🌸",
      escalar: true,
      motivoEscalacao: "A IA não pôde responder a esta mensagem.",
      etapaSugeridaId: contato?.etapaId ?? "novo",
      procedimentoInteresse: contato?.procedimentoInteresse ?? "",
      nomeCliente: "",
      agendarData: "",
      agendarHorario: "",
      fotosEnviar: [],
      modo: "claude",
    };
  }
  const texto = r.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  const json = JSON.parse(texto) as Omit<DecisaoIA, "modo">;
  return { ...json, fotosEnviar: Array.isArray(json.fotosEnviar) ? json.fotosEnviar : [], modo: "claude" };
}

/** OpenRouter (API compatível com a da OpenAI), com saída em JSON validada pelo schema. */
async function gerarRespostaOpenRouter(banco: Banco, conversa: Conversa, contato?: Contato): Promise<DecisaoIA> {
  const mensagens = historico(conversa).map((m) => ({ role: m.role, content: m.content as string }));
  if (!mensagens.length || mensagens[mensagens.length - 1].role !== "user") {
    throw new Error("A última mensagem precisa ser da cliente para a IA responder.");
  }

  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
      "X-Title": "CRM Renata Cascaioli",
    },
    body: JSON.stringify({
      model: MODELO_OPENROUTER,
      temperature: 0.4,
      max_tokens: 800,
      response_format: { type: "json_schema", json_schema: { name: "decisao", strict: true, schema: SCHEMA } },
      messages: [
        { role: "system", content: montarPromptSistema(banco) },
        ...mensagens,
        { role: "system", content: contexto(contato, conversa, banco) },
      ],
    }),
    signal: AbortSignal.timeout(60_000),
  });
  const json = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`OpenRouter ${r.status}: ${json?.error?.message ?? "erro desconhecido"}`);

  const texto: string = json?.choices?.[0]?.message?.content ?? "";
  try {
    const d = JSON.parse(texto) as Omit<DecisaoIA, "modo">;
    return { ...d, fotosEnviar: Array.isArray(d.fotosEnviar) ? d.fotosEnviar : [], modo: "openrouter" };
  } catch {
    throw new Error("A IA devolveu uma resposta fora do formato esperado.");
  }
}

/** Modo demonstração: funciona sem chave de API, por palavras-chave na base de conhecimento. */
function respostaDemonstracao(banco: Banco, conversa: Conversa, contato?: Contato): DecisaoIA {
  const ultima = [...conversa.mensagens].reverse().find((m) => m.autor === "cliente")?.texto ?? "";
  const t = ultima.toLowerCase();
  const { assistente, procedimentos } = banco.configuracoes;
  const primeiroNome = contato?.nome.split(" ")[0] ?? "";
  const etapaAtual = contato?.etapaId ?? "novo";

  const normal = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const tn = normal(t);
  const palavras = tn.split(/[^a-z0-9]+/).filter(Boolean);
  // Expressões com espaço: busca literal. Palavras soltas: aceita variações ("alergia" ~ "alérgica").
  const alerta = assistente.palavrasEscalacao.find((p) => {
    const pn = normal(p.trim());
    if (!pn) return false;
    if (pn.includes(" ")) return tn.includes(pn);
    const radical = pn.length <= 4 ? pn : pn.slice(0, pn.length - 2);
    return palavras.some((w) => (pn.length <= 4 ? w === pn : w.startsWith(radical)));
  });
  if (alerta) {
    return {
      resposta: `Entendi${primeiroNome ? `, ${primeiroNome}` : ""}. Vou pedir para a Renata continuar seu atendimento pessoalmente, ela já te responde por aqui 🌸`,
      escalar: true,
      motivoEscalacao: `Mensagem com palavra de alerta: "${alerta}".`,
      etapaSugeridaId: etapaAtual,
      procedimentoInteresse: contato?.procedimentoInteresse ?? "",
      nomeCliente: "",
      agendarData: "",
      agendarHorario: "",
      fotosEnviar: [],
      modo: "demonstracao",
    };
  }

  const proc = procedimentos.find((p) => normal(p.nome).split(/\s+/).some((w) => w.length > 4 && tn.includes(w)));
  const querAgendar = /agend|horario|marcar|sabado|segunda|terca|quarta|quinta|sexta|amanha|disponivel/.test(tn);

  let resposta: string;
  let etapa = etapaAtual === "novo" ? "atendimento" : etapaAtual;
  if (querAgendar) {
    resposta = `Perfeito${primeiroNome ? `, ${primeiroNome}` : ""}! A avaliação é gratuita e sem compromisso. Me conta o melhor dia e período (manhã ou tarde) que a Renata confirma o horário com você em seguida 😊`;
    etapa = "avaliacao-agendada";
  } else if (proc) {
    const kb = banco.conhecimento.find((k) => k.ativo && normal(k.titulo).includes(normal(proc.nome).split(" ")[0]));
    resposta = `${proc.nome} é a partir de R$ ${proc.preco} e leva cerca de ${proc.duracaoMin} minutos.${kb ? ` ${kb.conteudo.split(". ").slice(0, 2).join(". ")}.` : ""} Quer agendar uma avaliação gratuita com a Renata?`;
  } else if (/preco|valor|quanto|custa/.test(tn)) {
    resposta = `Os valores começam em R$ ${Math.min(...procedimentos.map((p) => p.preco))} e o valor final é definido na avaliação, que é gratuita. Qual procedimento você tem interesse?`;
  } else if (/endereco|onde|local|fica|estacion/.test(tn)) {
    resposta = `Ficamos na ${banco.configuracoes.clinica.endereco}, com estacionamento no local. Atendemos ${banco.configuracoes.clinica.horario.toLowerCase()}.`;
  } else {
    resposta = assistente.mensagemBoasVindas;
  }
  return {
    resposta,
    escalar: false,
    motivoEscalacao: "",
    etapaSugeridaId: etapa,
    procedimentoInteresse: proc?.nome ?? contato?.procedimentoInteresse ?? "",
    nomeCliente: "",
    agendarData: "",
    agendarHorario: "",
    fotosEnviar: [],
    modo: "demonstracao",
  };
}

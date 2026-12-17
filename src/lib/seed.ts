import type { Banco, Contato, Conversa, Transacao, ItemConhecimento, Configuracoes } from "./types";

const dia = 24 * 60 * 60 * 1000;
const agora = () => Date.now();
const iso = (msAtras: number) => new Date(agora() - msAtras).toISOString();
const data = (diasAtras: number) => new Date(agora() - diasAtras * dia).toISOString().slice(0, 10);

export const ETAPAS_PADRAO: Configuracoes["etapas"] = [
  { id: "novo", nome: "Novo lead", cor: "#8E7CC3", tipo: "aberta" },
  { id: "atendimento", nome: "Em atendimento", cor: "#6FA8DC", tipo: "aberta" },
  { id: "avaliacao-agendada", nome: "Avaliação agendada", cor: "#E6B35A", tipo: "aberta" },
  { id: "avaliacao-realizada", nome: "Avaliação realizada", cor: "#B0894F", tipo: "aberta" },
  { id: "orcamento", nome: "Orçamento enviado", cor: "#C27BA0", tipo: "aberta" },
  { id: "fechado", nome: "Fechado", cor: "#1FA855", tipo: "ganho" },
  { id: "perdido", nome: "Perdido", cor: "#9A958C", tipo: "perdido" },
];

export const PROCEDIMENTOS_PADRAO: Configuracoes["procedimentos"] = [
  { id: "limpeza", nome: "Limpeza de Pele Profunda", categoria: "Pele", preco: 140, duracaoMin: 90 },
  { id: "microagulhamento", nome: "Microagulhamento", categoria: "Pele", preco: 250, duracaoMin: 60 },
  { id: "botox", nome: "Linhas de Expressão (toxina botulínica)", categoria: "Pele", preco: 950, duracaoMin: 45 },
  { id: "detox", nome: "Detox Facial", categoria: "Pele", preco: 90, duracaoMin: 50 },
  { id: "hidragloss", nome: "Hidragloss Labial", categoria: "Pele", preco: 120, duracaoMin: 40 },
  { id: "depilacao-linha", nome: "Depilação Facial com Linha", categoria: "Pele", preco: 60, duracaoMin: 30 },
  { id: "design", nome: "Design de Sobrancelhas", categoria: "Sobrancelhas", preco: 40, duracaoMin: 30 },
  { id: "design-coloracao", nome: "Design com Coloração", categoria: "Sobrancelhas", preco: 60, duracaoMin: 45 },
  { id: "reconstrucao", nome: "Reconstrução de Sobrancelhas", categoria: "Sobrancelhas", preco: 120, duracaoMin: 60 },
  { id: "massagem", nome: "Massagem Relaxante", categoria: "Corpo e bem-estar", preco: 120, duracaoMin: 60 },
];

export function configuracoesPadrao(): Configuracoes {
  return {
    clinica: {
      nome: "Renata Cascaioli · Estética e Sobrancelhas",
      responsavel: "Renata Cascaioli",
      telefone: "(11) 95323-0526",
      endereco: "Rua Breno Acioli, 20 – Galeria do Lago, Sala 05 – Jardim do Lago, Jundiaí/SP",
      horario: "Segunda a sábado, das 8h às 19h, somente com horário marcado",
      instagram: "@renatacascaioli",
    },
    assistente: {
      nome: "Assistente virtual",
      ativo: true,
      tom: "Acolhedor, elegante e próximo. Frases curtas, sem exageros, no máximo um emoji por mensagem.",
      mensagemBoasVindas:
        "Olá! Aqui é a assistente virtual da Renata Cascaioli 🌸 Como posso te ajudar hoje?\n\n1. Agendar uma avaliação\n2. Conhecer os procedimentos e valores\n3. Falar com a Renata",
      instrucoesExtras:
        "Sempre convide para a avaliação gratuita. Nunca prometa resultados nem faça diagnósticos. Não confirme horários: colete o melhor dia e período e avise que a Renata confirma.",
      palavrasEscalacao: ["reclamação", "alergia", "reação", "dor", "cancelar", "reembolso", "falar com a renata", "humano", "atendente"],
    },
    etapas: ETAPAS_PADRAO,
    procedimentos: PROCEDIMENTOS_PADRAO,
  };
}

function conhecimentoPadrao(): ItemConhecimento[] {
  const t = iso(3 * dia);
  return [
    {
      id: "kb-sobre",
      titulo: "Sobre a Renata",
      categoria: "Clínica",
      conteudo:
        "Renata Cascaioli é farmacêutica esteta, graduada em Farmácia e pós-graduada em Estética Avançada, com cursos de limpeza de pele, microagulhamento e design de sobrancelhas. Trabalha com resultados naturais: \"beleza com verdade\".",
      ativo: true,
      atualizadoEm: t,
    },
    {
      id: "kb-local",
      titulo: "Endereço, horário e estacionamento",
      categoria: "Clínica",
      conteudo:
        "Rua Breno Acioli, 20 – Galeria do Lago, Sala 05 – Jardim do Lago, Jundiaí/SP. Estacionamento no local. Atendimento de segunda a sábado, das 8h às 19h, somente com horário marcado.",
      ativo: true,
      atualizadoEm: t,
    },
    {
      id: "kb-avaliacao",
      titulo: "Avaliação gratuita",
      categoria: "Políticas",
      conteudo:
        "A avaliação é gratuita e sem compromisso. Nela a Renata analisa a pele ou as sobrancelhas e indica o melhor protocolo. Para agendar, perguntar nome, procedimento de interesse e melhor dia/período.",
      ativo: true,
      atualizadoEm: t,
    },
    {
      id: "kb-precos",
      titulo: "Tabela de valores (a partir de)",
      categoria: "Preços",
      conteudo:
        "Limpeza de Pele Profunda R$ 140 · Microagulhamento R$ 250 · Linhas de Expressão (toxina botulínica) R$ 950 · Detox Facial R$ 90 · Hidragloss Labial R$ 120 · Depilação Facial com Linha R$ 60 · Design de Sobrancelhas R$ 40 · Design com Coloração R$ 60 · Reconstrução de Sobrancelhas R$ 120 · Massagem Relaxante R$ 120. Valores são \"a partir de\" e o valor final é definido na avaliação.",
      ativo: true,
      atualizadoEm: t,
    },
    {
      id: "kb-pagamento",
      titulo: "Formas de pagamento",
      categoria: "Políticas",
      conteudo: "Aceitamos Pix, dinheiro e cartões de débito e crédito. Parcelamento no cartão de crédito para procedimentos acima de R$ 250 (consultar condições).",
      ativo: true,
      atualizadoEm: t,
    },
    {
      id: "kb-limpeza",
      titulo: "Limpeza de Pele Profunda",
      categoria: "Procedimentos",
      conteudo:
        "Remove cravos, milium e oleosidade, deixando a pele renovada. Duração aproximada de 1h30. Indicada a cada 30 a 45 dias. Evitar sol intenso nas 48h seguintes.",
      ativo: true,
      atualizadoEm: t,
    },
    {
      id: "kb-micro",
      titulo: "Microagulhamento",
      categoria: "Procedimentos",
      conteudo:
        "Estimula colágeno e trata manchas, cicatrizes de acne, poros dilatados e textura. Normalmente são indicadas de 3 a 4 sessões com intervalo de 30 dias. A pele fica avermelhada por 24 a 48h.",
      ativo: true,
      atualizadoEm: t,
    },
    {
      id: "kb-botox",
      titulo: "Linhas de expressão (toxina botulínica)",
      categoria: "Procedimentos",
      conteudo:
        "Suaviza linhas de expressão da testa, glabela e pés de galinha com resultado natural. O efeito começa entre 3 e 7 dias e dura em média de 4 a 6 meses. Retorno em 15 dias para avaliação. Exige avaliação prévia.",
      ativo: true,
      atualizadoEm: t,
    },
    {
      id: "kb-sobrancelha",
      titulo: "Sobrancelhas: design, coloração e reconstrução",
      categoria: "Procedimentos",
      conteudo:
        "Design respeita o formato do rosto. Coloração com RefectoCil cobre fios brancos e dá definição. A reconstrução estimula o crescimento dos fios para preencher falhas e costuma exigir algumas sessões.",
      ativo: true,
      atualizadoEm: t,
    },
    {
      id: "kb-cancelamento",
      titulo: "Remarcação e cancelamento",
      categoria: "Políticas",
      conteudo: "Pedimos aviso de remarcação ou cancelamento com pelo menos 24h de antecedência. Atrasos acima de 15 minutos podem exigir remarcação.",
      ativo: true,
      atualizadoEm: t,
    },
  ];
}

const pessoas: Array<[string, string, Contato["origem"], string, string, number]> = [
  // nome, telefone, origem, etapa, procedimento, dias atrás
  ["Juliana Mendes", "(11) 98123-4410", "Instagram", "novo", "Limpeza de Pele Profunda", 0],
  ["Carla Ribeiro", "(11) 97754-2201", "Google", "atendimento", "Microagulhamento", 1],
  ["Patrícia Alves", "(11) 99612-7783", "Indicação", "avaliacao-agendada", "Linhas de Expressão (toxina botulínica)", 2],
  ["Fernanda Costa", "(11) 98870-1123", "Instagram", "avaliacao-realizada", "Design com Coloração", 4],
  ["Mariana Lopes", "(11) 97401-5566", "Site", "orcamento", "Microagulhamento", 6],
  ["Beatriz Santos", "(11) 99033-8890", "WhatsApp", "fechado", "Limpeza de Pele Profunda", 9],
  ["Aline Ferreira", "(11) 98555-3321", "Instagram", "fechado", "Linhas de Expressão (toxina botulínica)", 12],
  ["Renata Prado", "(11) 97222-6614", "Google", "perdido", "Massagem Relaxante", 15],
  ["Camila Rocha", "(11) 99877-0045", "Indicação", "atendimento", "Reconstrução de Sobrancelhas", 1],
  ["Larissa Gomes", "(11) 98444-7712", "Facebook", "novo", "Hidragloss Labial", 0],
  ["Vanessa Martins", "(11) 97333-1209", "Instagram", "fechado", "Design de Sobrancelhas", 20],
  ["Tatiane Souza", "(11) 99210-4478", "Site", "orcamento", "Linhas de Expressão (toxina botulínica)", 3],
];

function contatosPadrao(procs: Configuracoes["procedimentos"]): Contato[] {
  return pessoas.map(([nome, telefone, origem, etapaId, proc, d], i) => ({
    id: `c${i + 1}`,
    nome,
    telefone,
    email: `${nome.split(" ")[0].toLowerCase()}@exemplo.com`,
    origem,
    etapaId,
    procedimentoInteresse: proc,
    valorEstimado: procs.find((p) => p.nome === proc)?.preco,
    tags: i % 3 === 0 ? ["primeira vez"] : i % 3 === 1 ? ["retorno"] : [],
    observacoes: "",
    criadoEm: iso(d * dia + i * 3600_000),
    atualizadoEm: iso(Math.max(0, d - 1) * dia),
  }));
}

function msg(autor: Conversa["mensagens"][number]["autor"], texto: string, minutosAtras: number) {
  return { id: Math.random().toString(36).slice(2, 10), autor, texto, criadoEm: iso(minutosAtras * 60_000) };
}

function conversasPadrao(): Conversa[] {
  return [
    {
      id: "v1",
      contatoId: "c1",
      canal: "whatsapp",
      status: "ia",
      naoLidas: 1,
      mensagens: [
        msg("cliente", "Oi! Vi vocês no Instagram, quanto custa a limpeza de pele?", 42),
        msg("ia", "Olá, Juliana! Que bom ter você por aqui 🌸 A Limpeza de Pele Profunda é a partir de R$ 140 e dura cerca de 1h30. Ela remove cravos, milium e oleosidade. Quer agendar uma avaliação gratuita com a Renata?", 41),
        msg("cliente", "Quero sim! Tem horário sábado?", 5),
      ],
      atualizadoEm: iso(5 * 60_000),
    },
    {
      id: "v2",
      contatoId: "c2",
      canal: "whatsapp",
      status: "equipe",
      naoLidas: 0,
      motivoEscalacao: "Cliente pediu para falar diretamente com a Renata.",
      mensagens: [
        msg("cliente", "Boa tarde, queria saber sobre microagulhamento para cicatriz de acne", 300),
        msg("ia", "Boa tarde, Carla! O microagulhamento estimula colágeno e é ótimo para cicatrizes de acne. Normalmente são indicadas de 3 a 4 sessões, a partir de R$ 250 cada. Posso agendar sua avaliação gratuita?", 299),
        msg("cliente", "Prefiro falar com a Renata antes, pode ser?", 290),
        msg("sistema", "Conversa transferida para a equipe: cliente pediu para falar diretamente com a Renata.", 290),
        msg("equipe", "Oi Carla, aqui é a Renata! Claro, me conta um pouquinho da sua pele 😊", 120),
      ],
      atualizadoEm: iso(120 * 60_000),
    },
    {
      id: "v3",
      contatoId: "c9",
      canal: "whatsapp",
      status: "ia",
      naoLidas: 0,
      mensagens: [
        msg("cliente", "Oi, minhas sobrancelhas têm muitas falhas, vocês fazem reconstrução?", 1500),
        msg("ia", "Oi, Camila! Fazemos sim 🌿 A Reconstrução de Sobrancelhas estimula o crescimento dos fios para preencher as falhas, a partir de R$ 120. Qual o melhor dia e período para sua avaliação gratuita?", 1499),
      ],
      atualizadoEm: iso(1499 * 60_000),
    },
    {
      id: "v4",
      contatoId: "c10",
      canal: "whatsapp",
      status: "pausada",
      naoLidas: 0,
      mensagens: [msg("cliente", "Oi, o hidragloss dura quanto tempo?", 3000), msg("ia", "Olá, Larissa! O Hidragloss Labial hidrata e dá viço aos lábios. Vou confirmar com a Renata a durabilidade para te passar certinho, tudo bem?", 2999)],
      atualizadoEm: iso(2999 * 60_000),
    },
    {
      id: "v5",
      contatoId: "c6",
      canal: "whatsapp",
      status: "encerrada",
      naoLidas: 0,
      mensagens: [msg("cliente", "Amei o resultado da limpeza, obrigada!", 9000), msg("equipe", "Eu que agradeço, Beatriz! Te espero no próximo mês 💛", 8990)],
      atualizadoEm: iso(8990 * 60_000),
    },
  ];
}

function transacoesPadrao(): Transacao[] {
  const t: Transacao[] = [];
  let n = 1;
  const receitas: Array<[string, number, number, Transacao["formaPagamento"], string?]> = [
    ["Limpeza de Pele Profunda", 140, 9, "Pix", "c6"],
    ["Linhas de Expressão (toxina botulínica)", 950, 12, "Cartão de crédito", "c7"],
    ["Design de Sobrancelhas", 40, 20, "Dinheiro", "c11"],
    ["Microagulhamento", 250, 35, "Pix"],
    ["Design com Coloração", 60, 40, "Cartão de débito"],
    ["Limpeza de Pele Profunda", 140, 48, "Pix"],
    ["Linhas de Expressão (toxina botulínica)", 950, 70, "Cartão de crédito"],
    ["Massagem Relaxante", 120, 80, "Pix"],
    ["Reconstrução de Sobrancelhas", 120, 95, "Pix"],
    ["Microagulhamento", 250, 110, "Cartão de crédito"],
    ["Limpeza de Pele Profunda", 140, 130, "Dinheiro"],
    ["Linhas de Expressão (toxina botulínica)", 950, 150, "Pix"],
    ["Detox Facial", 90, 160, "Pix"],
  ];
  for (const [desc, valor, d, forma, contatoId] of receitas) {
    t.push({ id: `t${n++}`, tipo: "receita", descricao: desc, categoria: "Procedimento", valor, data: data(d), status: "pago", formaPagamento: forma, contatoId });
  }
  t.push({ id: `t${n++}`, tipo: "receita", descricao: "Microagulhamento (sessão 2 de 3)", categoria: "Procedimento", valor: 250, data: data(-5), status: "pendente", formaPagamento: "Pix", contatoId: "c5" });
  const despesas: Array<[string, string, number, number]> = [
    ["Aluguel da sala", "Aluguel", 1800, 15],
    ["Produtos e insumos", "Insumos", 620, 18],
    ["Anúncios Instagram", "Marketing", 300, 22],
    ["Aluguel da sala", "Aluguel", 1800, 46],
    ["Produtos e insumos", "Insumos", 480, 52],
    ["Aluguel da sala", "Aluguel", 1800, 76],
  ];
  for (const [desc, cat, valor, d] of despesas) {
    t.push({ id: `t${n++}`, tipo: "despesa", descricao: desc, categoria: cat, valor, data: data(d), status: "pago", formaPagamento: "Pix" });
  }
  t.push({ id: `t${n++}`, tipo: "despesa", descricao: "Aluguel da sala", categoria: "Aluguel", valor: 1800, data: data(-10), status: "pendente", formaPagamento: "Boleto" });
  return t;
}

export function bancoInicial(): Banco {
  const configuracoes = configuracoesPadrao();
  return {
    contatos: contatosPadrao(configuracoes.procedimentos),
    conversas: conversasPadrao(),
    transacoes: transacoesPadrao(),
    agendamentos: [],
    conhecimento: conhecimentoPadrao(),
    configuracoes,
  };
}

import type { Banco, ItemConhecimento, Configuracoes } from "./types";

const dia = 24 * 60 * 60 * 1000;
const iso = (msAtras: number) => new Date(Date.now() - msAtras).toISOString();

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

/** Segunda a sábado, das 8h às 19h (igual ao horário da clínica). */
export function agendaPadrao(): Configuracoes["agenda"] {
  const util = { aberto: true, inicio: "08:00", fim: "19:00" };
  return {
    iaAgenda: true,
    duracaoAvaliacaoMin: 30,
    intervaloMin: 30,
    antecedenciaMin: 120,
    diasAFrente: 14,
    semana: [{ aberto: false, inicio: "08:00", fim: "19:00" }, util, util, util, util, util, util].map((d) => ({ ...d })),
  };
}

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
        "Sempre convide para a avaliação gratuita. Nunca prometa resultados nem faça diagnósticos.",
      palavrasEscalacao: ["reclamação", "alergia", "reação", "dor", "cancelar", "reembolso", "falar com a renata", "humano", "atendente"],
    },
    etapas: ETAPAS_PADRAO,
    procedimentos: PROCEDIMENTOS_PADRAO,
    agenda: agendaPadrao(),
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
        "A avaliação é gratuita e sem compromisso. Nela a Renata analisa a pele ou as sobrancelhas e indica o melhor protocolo. Para agendar, perguntar nome e procedimento de interesse e oferecer os horários livres da agenda.",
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

/**
 * Estado inicial do CRM: sem contatos, conversas ou lançamentos.
 * Vem preenchido apenas o que é informação real da clínica (configurações e base de conhecimento).
 */
export function bancoInicial(): Banco {
  return {
    contatos: [],
    conversas: [],
    transacoes: [],
    agendamentos: [],
    conhecimento: conhecimentoPadrao(),
    configuracoes: configuracoesPadrao(),
  };
}

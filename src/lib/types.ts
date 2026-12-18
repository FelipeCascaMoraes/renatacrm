export type Origem = "Instagram" | "Google" | "Indicação" | "Site" | "WhatsApp" | "Facebook" | "Outro";

export interface Contato {
  id: string;
  nome: string;
  telefone: string;
  email?: string;
  origem: Origem;
  etapaId: string;
  procedimentoInteresse?: string;
  valorEstimado?: number;
  tags: string[];
  observacoes?: string;
  aniversario?: string;
  /** Número exato usado pelo WhatsApp (ex.: 5511999999999), gravado quando a cliente escreve. */
  whatsapp?: string;
  criadoEm: string;
  atualizadoEm: string;
}

export type StatusConversa = "ia" | "equipe" | "pausada" | "encerrada";
export type AutorMensagem = "cliente" | "ia" | "equipe" | "sistema";

export interface Mensagem {
  id: string;
  autor: AutorMensagem;
  texto: string;
  criadoEm: string;
  /** id da mensagem no WhatsApp (wamid), quando veio ou foi enviada pela API. */
  waId?: string;
  /** Foto enviada junto (ex.: foto da base de conhecimento mandada pela IA). */
  midia?: { url: string; legenda?: string };
}

export interface Conversa {
  id: string;
  contatoId: string;
  canal: "whatsapp";
  status: StatusConversa;
  naoLidas: number;
  motivoEscalacao?: string;
  mensagens: Mensagem[];
  atualizadoEm: string;
}

export interface Transacao {
  id: string;
  tipo: "receita" | "despesa";
  descricao: string;
  categoria: string;
  valor: number;
  data: string; // YYYY-MM-DD
  status: "pago" | "pendente";
  formaPagamento: "Pix" | "Cartão de crédito" | "Cartão de débito" | "Dinheiro" | "Boleto";
  contatoId?: string;
}

export type CategoriaConhecimento = "Procedimentos" | "Preços" | "Políticas" | "Clínica" | "Perguntas frequentes";

export interface ItemConhecimento {
  id: string;
  titulo: string;
  categoria: CategoriaConhecimento;
  conteudo: string;
  /** Fotos anexadas (ex.: antes e depois, ambiente, resultado). */
  fotos?: FotoConhecimento[];
  ativo: boolean;
  atualizadoEm: string;
}

export interface EtapaFunil {
  id: string;
  nome: string;
  cor: string;
  tipo: "aberta" | "ganho" | "perdido";
}

export interface Procedimento {
  id: string;
  nome: string;
  categoria: "Pele" | "Sobrancelhas" | "Corpo e bem-estar";
  preco: number;
  duracaoMin: number;
  /** Valor combinado do atendimento (R$). Vazio = soma dos preços da tabela de procedimentos. */
  valor?: number | null;
}

export interface Configuracoes {
  clinica: {
    nome: string;
    responsavel: string;
    telefone: string;
    endereco: string;
    horario: string;
    instagram: string;
  };
  assistente: {
    nome: string;
    ativo: boolean;
    tom: string;
    mensagemBoasVindas: string;
    instrucoesExtras: string;
    palavrasEscalacao: string[];
    /**
     * Segundos que a IA espera depois da última mensagem da cliente antes de responder
     * (junta mensagens mandadas em sequência numa resposta só). Padrão: 8.
     */
    esperaRespostaSeg?: number;
  };
  etapas: EtapaFunil[];
  procedimentos: Procedimento[];
  agenda: ConfigAgenda;
}

/** Expediente de um dia da semana. Horários em HH:MM; a pausa (ex.: almoço) é opcional. */
export interface HorarioDia {
  aberto: boolean;
  inicio: string;
  fim: string;
  pausaInicio?: string;
  pausaFim?: string;
}

/** Regras que a IA usa para consultar horários livres e marcar avaliações. */
export interface ConfigAgenda {
  /** true: a IA marca o horário direto na agenda; false: só anota o pedido e a equipe marca. */
  iaAgenda: boolean;
  duracaoAvaliacaoMin: number;
  /** De quanto em quanto tempo os horários começam (ex.: 30 → 08:00, 08:30...). */
  intervaloMin: number;
  /** Antecedência mínima para marcar, em minutos. */
  antecedenciaMin: number;
  /** Quantos dias à frente a IA pode oferecer. */
  diasAFrente: number;
  /** Índice 0 = domingo ... 6 = sábado. */
  semana: HorarioDia[];
}

export type StatusAgendamento = "agendado" | "confirmado" | "concluido" | "cancelado";

/** "bloqueio": compromisso da Renata (fora da clínica, pessoal etc.); ocupa a agenda sem cliente. */
export type TipoAgendamento = "atendimento" | "bloqueio";

export interface Agendamento {
  id: string;
  tipo?: TipoAgendamento;
  contatoId?: string;
  clienteNome: string;
  procedimento: string;
  data: string; // YYYY-MM-DD
  inicio: string; // HH:MM
  duracaoMin: number;
  /** Valor combinado do atendimento (R$). Vazio = soma dos preços da tabela de procedimentos. */
  valor?: number | null;
  status: StatusAgendamento;
  observacoes?: string;
  criadoEm: string;
  atualizadoEm: string;
}

export interface Banco {
  contatos: Contato[];
  agendamentos: Agendamento[];
  conversas: Conversa[];
  transacoes: Transacao[];
  conhecimento: ItemConhecimento[];
  configuracoes: Configuracoes;
}

export type Colecao = "contatos" | "conversas" | "transacoes" | "conhecimento" | "agendamentos";

export interface FotoConhecimento {
  url: string;
  legenda?: string;
}

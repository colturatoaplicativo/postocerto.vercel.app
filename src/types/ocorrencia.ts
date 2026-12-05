import { Timestamp } from 'firebase/firestore';

export enum TipoOcorrencia {
  RPO = 'R.P.O',
  RO = 'R.O',
}

export enum Criticidade {
  BAIXA = 'Baixa',
  MEDIA = 'Média',
  ALTA = 'Alta',
  CRITICA = 'Crítica',
}

export enum StatusOcorrencia {
  ABERTA = 'Aberta',
  EM_TRATATIVA = 'Em Tratativa',
  AGUARDANDO_TERCEIRO = 'Aguardando Terceiro',
  CONCLUIDA = 'Concluída',
}

export enum VinculoPessoa {
  FUNCIONARIO = 'Funcionário',
  VISITANTE = 'Visitante',
  MOTORISTA = 'Motorista',
  TERCEIRO = 'Terceiro',
}

export interface PessoaEnvolvida {
  id: string;
  nome: string;
  documentoOuFuncao: string;
  vinculo: VinculoPessoa;
}

export interface VeiculoEnvolvido {
  id: string;
  placa: string;
  modelo: string;
  cor: string;
  transportadora: string;
}

export type TipoMidia = 'foto' | 'video';

export interface MidiaAnexada {
  id: string;
  url: string;
  storagePath: string;
  tipo: TipoMidia;
  nomeArquivo: string;
  legenda: string;
}

export interface PendingMediaFile {
  id: string;
  file: File;
  previewUrl: string;
  tipo: TipoMidia;
  nomeArquivo: string;
  legenda: string;
}

export interface Ocorrencia {
  id: string;
  userId: string;
  protocolo: string;
  tipo: TipoOcorrencia;
  categoria: string;
  criticidade: Criticidade;
  status: StatusOcorrencia;
  dataHoraFato: string;
  dataHoraRegistro: string;
  local: string;
  turno: string;
  responsavel: string;
  oQueAconteceu: string;
  possivelRisco: string;
  oQueFoiFeito: string;
  desfechoPendencias: string;
  envolvidosPessoas: PessoaEnvolvida[];
  envolvidosVeiculos: VeiculoEnvolvido[];
  midias: MidiaAnexada[];
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface OcorrenciaFormData {
  protocolo: string;
  tipo: TipoOcorrencia;
  categoria: string;
  criticidade: Criticidade;
  status: StatusOcorrencia;
  dataHoraFato: string;
  dataHoraRegistro: string;
  local: string;
  turno: string;
  responsavel: string;
  oQueAconteceu: string;
  possivelRisco: string;
  oQueFoiFeito: string;
  desfechoPendencias: string;
  envolvidosPessoas: PessoaEnvolvida[];
  envolvidosVeiculos: VeiculoEnvolvido[];
  midias: MidiaAnexada[];
}

export const BLUEPRINT_LIMITS = {
  userIdMax: 128,
  protocoloMin: 5,
  protocoloMax: 40,
  categoriaMax: 120,
  localMax: 160,
  turnoMax: 60,
  responsavelMax: 120,
  oQueAconteceuMax: 5000,
  possivelRiscoMax: 3000,
  oQueFoiFeitoMax: 5000,
  desfechoPendenciasMax: 3000,
  pessoasMax: 30,
  veiculosMax: 20,
  midiasMax: 30,
  legendaMax: 300,
  nomeArquivoMax: 255,
  pessoaNomeMax: 120,
  pessoaDocMax: 120,
  veiculoPlacaMax: 20,
  veiculoModeloMax: 80,
  veiculoCorMax: 40,
  veiculoTransportadoraMax: 120,
} as const;

export const BLUEPRINT_PATTERNS = {
  userId: /^[a-zA-Z0-9_-]+$/,
  protocolo: /^(RPO|RO)-[0-9]{4}-[0-9]{3,6}$/,
} as const;

export const TURNOS_PADRAO = [
  'Diurno (06h–18h)',
  'Noturno (18h–06h)',
  '1º Turno (06h–14h)',
  '2º Turno (14h–22h)',
  '3º Turno (22h–06h)',
  'Administrativo',
];

export const CATEGORIAS_RPO = [
  'Iluminação / Ponto Cego',
  'Portão / Trava / Cerca',
  'Risco Operacional / Condição Insegura',
  'CFTV / Controle de Acesso',
  'Equipamento de Segurança / Combate a Incêndio',
  'Pátio / Sinalização Viária',
  'Outros (Preventivo)',
];

export const CATEGORIAS_RO = [
  'Divergência / Balança / Lacre',
  'Incidente / Avaria / Colisão',
  'Acesso / Conduta / Apoio Externo',
  'Extravio / Furto / Tentativa de Invasão',
  'Emergência Médica / Acidente',
  'Irregularidade Documental / Carga',
  'Outros (Ocorrência)',
];

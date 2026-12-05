import { Timestamp } from 'firebase/firestore';

export type ChecklistStatus = 'em_andamento' | 'finalizado';
export type TurnoRondaTipo = 'Diurno' | 'Noturno';
export type ConferenciaStatus = 'OK' | 'Atencao' | 'Critico';

export interface ConferenciaItem {
  status: ConferenciaStatus;
  observacao: string;
  fotoUrl: string;
  storagePath: string;
}

export interface ConferenciaInicial {
  pneus: ConferenciaItem;
  iluminacao: ConferenciaItem;
  freios: ConferenciaItem;
  oleoAgua: ConferenciaItem;
  documentacao: ConferenciaItem;
}

export interface ChecklistFoto {
  id: string;
  url: string;
  storagePath: string;
  nomeArquivo: string;
  legenda: string;
}

export interface PendingChecklistFoto {
  id: string;
  file: File;
  previewUrl: string;
  nomeArquivo: string;
  legenda: string;
}

export interface ChecklistOcorrenciaItem {
  id: string;
  hora: string;
  observacao: string;
  fotos: ChecklistFoto[];
}

export interface ChecklistRonda {
  id: string;
  userId: string;
  status: ChecklistStatus;
  data: string; // YYYY-MM-DD
  turno: {
    tipo: TurnoRondaTipo;
    horaInicio: string; // HH:mm
    horaTermino: string; // HH:mm
  };
  postoTrabalho: string;
  condutor: {
    nome: string;
  };
  veiculo: {
    placa: string;
    kmInicial: number;
    kmFinal: number | null;
    totalUtilizado: number | null;
  };
  conferenciaInicial: ConferenciaInicial;
  ocorrencias: ChecklistOcorrenciaItem[];
  createdAt?: Timestamp | Date | null;
  updatedAt?: Timestamp | Date | null;
}

export interface ChecklistFormHeader {
  data: string;
  turnoTipo: TurnoRondaTipo;
  horaInicio: string;
  horaTermino: string;
  postoTrabalho: string;
  condutorNome: string;
  placa: string;
  kmInicial: string;
  kmFinal: string;
  conferenciaInicial: ConferenciaInicial;
}

export const CHECKLIST_LIMITS = {
  postoMax: 160,
  condutorMax: 120,
  placaMax: 20,
  kmMax: 9999999,
  conferenciaObsMax: 500,
  ocorrenciaObsMax: 3000,
  ocorrenciasMax: 50,
  fotosPorOcorrenciaMax: 15,
  legendaMax: 300,
  nomeArquivoMax: 255,
} as const;

export const POSTOS_SUGERIDOS = [
  'Portaria Principal / Perímetro Industrial',
  'Portaria de Cargas / Balança',
  'Ronda Perimetral Externa e Galpões',
  'Pátio Logístico e Estacionamento',
  'Guarita Sul / Acesso Administrativo',
];

export const CONFERENCIA_LABELS: Record<keyof ConferenciaInicial, string> = {
  pneus: 'Pneus',
  iluminacao: 'Iluminação',
  freios: 'Freios',
  oleoAgua: 'Nível de óleo / água',
  documentacao: 'Documentação',
};

export const CONFERENCIA_DESCRIPTIONS: Record<keyof ConferenciaInicial, string> = {
  pneus: 'Calibragem aparente, desgaste/sulcos, estado geral e estepe',
  iluminacao: 'Faróis baixo/alto, lanternas, setas, luz de freio, ré e giroflex/sinalização',
  freios: 'Resposta do pedal, ruídos anormais e freio de estacionamento',
  oleoAgua: 'Óleo do motor, líquido de arrefecimento/água e limpador de para-brisa, sem vazamentos',
  documentacao: 'CRLV/documento do veículo em dia, ficha de controle e itens obrigatórios',
};

export function createDefaultConferencia(): ConferenciaInicial {
  const emptyItem = (): ConferenciaItem => ({
    status: 'OK',
    observacao: '',
    fotoUrl: '',
    storagePath: '',
  });
  return {
    pneus: emptyItem(),
    iluminacao: emptyItem(),
    freios: emptyItem(),
    oleoAgua: emptyItem(),
    documentacao: emptyItem(),
  };
}

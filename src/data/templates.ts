import { TipoOcorrencia } from '../types/ocorrencia';

export interface QuickTemplate {
  id: string;
  label: string;
  categoriaSugerida: string;
  oQueAconteceu: string;
  possivelRisco?: string;
  oQueFoiFeito: string;
  desfechoPendencias: string;
}

export const RPO_TEMPLATES: QuickTemplate[] = [
  {
    id: 'rpo-iluminacao',
    label: 'Iluminação / Ponto Cego',
    categoriaSugerida: 'Iluminação / Ponto Cego',
    oQueAconteceu:
      'Durante ronda preventiva no local supracitado, constatou-se falha na iluminação perimetral/refletor, reduzindo a visibilidade e afetando o monitoramento por câmeras.',
    possivelRisco:
      'Ponto cego na vigilância e maior vulnerabilidade a acessos indevidos ou quedas.',
    oQueFoiFeito:
      'Registradas fotos e vídeo da área, reforçada a vigilância/ronda no setor e comunicado à supervisão e manutenção.',
    desfechoPendencias:
      'Substituição de lâmpadas/refletores e conferência do circuito.',
  },
  {
    id: 'rpo-portao',
    label: 'Portão / Trava / Cerca',
    categoriaSugerida: 'Portão / Trava / Cerca',
    oQueAconteceu:
      'Durante inspeção preventiva, verificou-se folga, desalinhamento ou falha de travamento em portão/cancela/cerca do perímetro.',
    possivelRisco:
      'Comprometimento do bloqueio físico e risco de passagem não autorizada.',
    oQueFoiFeito:
      'Realizado registro fotográfico/vídeo, aplicado travamento provisório/reforço de ronda e notificada a supervisão.',
    desfechoPendencias:
      'Reparo mecânico/estrutural pela manutenção ou serralheria.',
  },
  {
    id: 'rpo-risco-operacional',
    label: 'Risco Operacional / Condição Insegura',
    categoriaSugerida: 'Risco Operacional / Condição Insegura',
    oQueAconteceu:
      'Identificada condição insegura no fluxo/área operacional (ex: obstrução de rota, vazamento, piso escorregadio ou movimentação atípica).',
    possivelRisco:
      'Risco de acidente operacional, avaria ou incidente no turno.',
    oQueFoiFeito:
      'Sinalizado/isolado o ponto de atenção, registradas imagens e avisados os responsáveis do setor e supervisão.',
    desfechoPendencias:
      'Correção definitiva pela área responsável e acompanhamento no próximo turno.',
  },
];

export const RO_TEMPLATES: QuickTemplate[] = [
  {
    id: 'ro-balanca-lacre',
    label: 'Divergência / Balança / Lacre',
    categoriaSugerida: 'Divergência / Balança / Lacre',
    oQueAconteceu:
      'No horário indicado, durante conferência/pesagem ou verificação de lacre e documentação, constatou-se divergência nos dados/peso ou irregularidade no lacre.',
    oQueFoiFeito:
      'Interrompida a liberação de forma segura, direcionado o veículo/envolvido para área de espera, registradas fotos/vídeos das evidências e acionada a supervisão e setor responsável.',
    desfechoPendencias:
      'Aguardando conferência, auditoria ou liberação formal da supervisão/operação.',
  },
  {
    id: 'ro-incidente-avaria',
    label: 'Incidente / Avaria / Colisão',
    categoriaSugerida: 'Incidente / Avaria / Colisão',
    oQueAconteceu:
      'No horário indicado, ocorreu incidente/avaria envolvendo estrutura, equipamento ou veículo no local informado, conforme detalhes registrados.',
    oQueFoiFeito:
      'Isolada e sinalizada a área, avaliada a segurança imediata, capturadas fotos e vídeos dos danos e comunicadas a supervisão e áreas envolvidas.',
    desfechoPendencias:
      'Situação contida no local, aguardando apuração/reparo e definição das próximas providências.',
  },
  {
    id: 'ro-acesso-conduta',
    label: 'Acesso / Conduta / Apoio Externo',
    categoriaSugerida: 'Acesso / Conduta / Apoio Externo',
    oQueAconteceu:
      'No horário indicado, verificou-se ocorrência de acesso não autorizado, descumprimento de norma interna, conflito ou necessidade de apoio externo.',
    oQueFoiFeito:
      'Realizada abordagem/contenção dentro dos procedimentos, registradas evidências em foto/vídeo, comunicada a supervisão e, quando necessário, acionado apoio.',
    desfechoPendencias:
      'Ocorrência registrada e encaminhada para tratativa da supervisão/responsáveis.',
  },
];

export function getTemplatesForTipo(tipo: TipoOcorrencia): QuickTemplate[] {
  return tipo === TipoOcorrencia.RPO ? RPO_TEMPLATES : RO_TEMPLATES;
}

/**
 * Insere texto-base sem apagar conteúdo já preenchido manualmente pelo operador.
 * Se o campo estiver vazio, preenche diretamente.
 * Se já houver texto manual e não contiver o modelo, anexa abaixo separado por linha em branco.
 */
export function mergeTemplateText(currentValue: string, templateText: string): string {
  const trimmedCurrent = currentValue.trim();
  if (!trimmedCurrent) {
    return templateText;
  }
  if (trimmedCurrent.includes(templateText)) {
    return currentValue;
  }
  return `${trimmedCurrent}\n\n${templateText}`;
}

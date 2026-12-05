import React, { useState } from 'react';
import { Download, Share2, X, FileText, Copy, Check } from 'lucide-react';
import { Ocorrencia, TipoOcorrencia } from '../types/ocorrencia';
import { triggerPdfDownload, shareOcorrenciaPdf } from '../services/pdfService';

interface PdfActionModalProps {
  blob: Blob;
  fileName: string;
  ocorrencia: Pick<Ocorrencia, 'protocolo' | 'tipo' | 'local' | 'criticidade' | 'responsavel' | 'dataHoraFato' | 'oQueAconteceu' | 'oQueFoiFeito'>;
  onClose: () => void;
}

export const PdfActionModal: React.FC<PdfActionModalProps> = ({
  blob,
  fileName,
  ocorrencia,
  onClose,
}) => {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleDownload = () => {
    triggerPdfDownload(blob, fileName);
    setStatusMessage(`Arquivo ${fileName} baixado para o dispositivo.`);
  };

  const handleShare = async () => {
    const result = await shareOcorrenciaPdf(blob, fileName, ocorrencia);
    if (result === 'shared') {
      setStatusMessage('Compartilhamento acionado com sucesso.');
    } else {
      setStatusMessage(
        'Seu navegador não suporta compartilhamento direto de arquivos PDF. O download do arquivo foi iniciado para você enviar manualmente.',
      );
    }
  };

  const handleCopySummary = async () => {
    const titulo =
      ocorrencia.tipo === TipoOcorrencia.RPO
        ? 'Relatório Preventivo de Ocorrências - R.P.O'
        : 'Relatório de Ocorrências - R.O';
    const text = [
      `*${titulo}*`,
      `Protocolo: ${ocorrencia.protocolo}`,
      `Local: ${ocorrencia.local || 'Não informado'}`,
      `Criticidade: ${ocorrencia.criticidade}`,
      `Responsável: ${ocorrencia.responsavel || 'Não informado'}`,
      `Data/Hora do Fato: ${ocorrencia.dataHoraFato || 'Não informado'}`,
      '',
      `Relato: ${ocorrencia.oQueAconteceu}`,
      `Providências: ${ocorrencia.oQueFoiFeito}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setStatusMessage('Não foi possível copiar o resumo para a área de transferência.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-modal-title"
    >
      <div className="w-full max-w-md rounded-xl bg-[#131B2E] border border-slate-700 p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 id="pdf-modal-title" className="text-lg font-bold text-slate-50">
                PDF Pronto para Envio
              </h2>
              <p className="text-xs font-mono text-slate-400">{fileName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de PDF"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-300 leading-relaxed">
          O relatório completo com cabeçalho, envolvidos, relato e evidências foi gerado.
          Baixe o PDF ou acione o compartilhamento nativo para enviar por WhatsApp, e-mail ou
          outros aplicativos.
        </p>

        {statusMessage && (
          <div className="rounded-lg bg-sky-500/10 border border-sky-500/30 p-3 text-xs text-sky-200">
            {statusMessage}
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleShare}
            className="w-full py-3 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Share2 className="w-4 h-4" />
            Compartilhar PDF (WhatsApp, E-mail...)
          </button>

          <button
            type="button"
            onClick={handleDownload}
            className="w-full py-2.5 px-4 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-slate-100 font-medium text-sm flex items-center justify-center gap-2 transition-colors"
          >
            <Download className="w-4 h-4" />
            Baixar Arquivo PDF
          </button>

          <button
            type="button"
            onClick={handleCopySummary}
            className="w-full py-2.5 px-4 rounded-lg bg-transparent hover:bg-slate-800/70 border border-slate-800 text-slate-300 font-medium text-sm flex items-center justify-center gap-2 transition-colors"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            {copied ? 'Resumo copiado!' : 'Copiar texto resumido para mensagem'}
          </button>
        </div>
      </div>
    </div>
  );
};

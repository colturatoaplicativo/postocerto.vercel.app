import React, { useState } from 'react';
import {
  ArrowLeft,
  Edit3,
  FileDown,
  Trash2,
  Maximize2,
  X,
  Image as ImageIcon,
  Film,
  AlertTriangle,
} from 'lucide-react';
import {
  Criticidade,
  MidiaAnexada,
  Ocorrencia,
  StatusOcorrencia,
  TipoOcorrencia,
} from '../types/ocorrencia';
import {
  deleteOcorrenciaAndMedia,
  removeMediaFromExistingOcorrencia,
} from '../services/ocorrenciaService';
import { generateOcorrenciaPdfBlob } from '../services/pdfService';
import { PdfActionModal } from './PdfActionModal';

interface OcorrenciaDetailProps {
  ocorrencia: Ocorrencia;
  onBack: () => void;
  onEdit: (ocorrencia: Ocorrencia) => void;
  onDeleted: () => void;
}

function formatDateTimeBr(isoLocal: string): string {
  if (!isoLocal) return '—';
  const [d, t] = isoLocal.split('T');
  if (!d) return isoLocal;
  const [y, m, day] = d.split('-');
  if (!y || !m || !day) return isoLocal;
  return `${day}/${m}/${y}${t ? ` ${t.slice(0, 5)}` : ''}`;
}

function criticidadeTextColor(crit: Criticidade): string {
  switch (crit) {
    case Criticidade.CRITICA:
      return 'text-rose-400';
    case Criticidade.ALTA:
      return 'text-orange-400';
    case Criticidade.MEDIA:
      return 'text-amber-400';
    case Criticidade.BAIXA:
      return 'text-emerald-400';
  }
}

function statusTextColor(status: StatusOcorrencia): string {
  switch (status) {
    case StatusOcorrencia.CONCLUIDA:
      return 'text-emerald-400';
    case StatusOcorrencia.EM_TRATATIVA:
      return 'text-sky-400';
    case StatusOcorrencia.AGUARDANDO_TERCEIRO:
      return 'text-amber-400';
    case StatusOcorrencia.ABERTA:
      return 'text-rose-300';
  }
}

export const OcorrenciaDetail: React.FC<OcorrenciaDetailProps> = ({
  ocorrencia,
  onBack,
  onEdit,
  onDeleted,
}) => {
  const [deletingOcc, setDeletingOcc] = useState(false);
  const [confirmDeleteOcc, setConfirmDeleteOcc] = useState(false);
  const [mediaToDelete, setMediaToDelete] = useState<MidiaAnexada | null>(null);
  const [deletingMedia, setDeletingMedia] = useState(false);
  const [previewMedia, setPreviewMedia] = useState<MidiaAnexada | null>(null);
  const [pdfModal, setPdfModal] = useState<{ blob: Blob; fileName: string } | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isRPO = ocorrencia.tipo === TipoOcorrencia.RPO;

  const handleGeneratePdf = async () => {
    setErrorMsg(null);
    setGeneratingPdf(true);
    try {
      const { blob, fileName } = await generateOcorrenciaPdfBlob({ ocorrencia });
      setPdfModal({ blob, fileName });
    } catch (err) {
      setErrorMsg((err as Error)?.message || 'Não foi possível gerar o PDF.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleConfirmDeleteOcorrencia = async () => {
    setDeletingOcc(true);
    setErrorMsg(null);
    try {
      await deleteOcorrenciaAndMedia(ocorrencia);
      onDeleted();
    } catch (err) {
      setErrorMsg((err as Error)?.message || 'Erro ao excluir a ocorrência.');
      setDeletingOcc(false);
      setConfirmDeleteOcc(false);
    }
  };

  const handleConfirmDeleteMedia = async () => {
    if (!mediaToDelete) return;
    setDeletingMedia(true);
    setErrorMsg(null);
    try {
      await removeMediaFromExistingOcorrencia(ocorrencia, mediaToDelete);
      setMediaToDelete(null);
    } catch (err) {
      setErrorMsg((err as Error)?.message || 'Erro ao excluir mídia do armazenamento.');
    } finally {
      setDeletingMedia(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Barra Superior */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Voltar ao histórico"
            className="p-2.5 rounded-lg bg-[#131B2E] hover:bg-slate-800 border border-slate-700 text-slate-200 transition-colors shrink-0 mt-0.5"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-mono font-semibold text-sky-400 tabular-nums">
                {ocorrencia.protocolo}
              </span>
              <span aria-hidden="true">·</span>
              <span className={isRPO ? 'text-amber-300 font-medium' : 'text-rose-300 font-medium'}>
                {ocorrencia.tipo}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-medium ${criticidadeTextColor(ocorrencia.criticidade)}`}>
                Criticidade {ocorrencia.criticidade}
              </span>
              <span aria-hidden="true">·</span>
              <span className={`font-medium ${statusTextColor(ocorrencia.status)}`}>
                {ocorrencia.status}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-50">
              {isRPO
                ? 'Relatório Preventivo de Ocorrências - R.P.O'
                : 'Relatório de Ocorrências - R.O'}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleGeneratePdf}
            disabled={generatingPdf}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            {generatingPdf ? 'Gerando PDF...' : 'Gerar e Compartilhar PDF'}
          </button>

          <button
            type="button"
            onClick={() => onEdit(ocorrencia)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#131B2E] hover:bg-slate-800 border border-slate-700 text-slate-100 font-medium text-sm transition-colors whitespace-nowrap"
          >
            <Edit3 className="w-4 h-4" />
            Editar
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteOcc(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-200 font-medium text-sm transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            Excluir
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/40 p-4 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Metadados do Cabeçalho */}
      <section className="rounded-xl bg-[#131B2E] border border-slate-800 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <div>
          <span className="block text-xs text-slate-400">Local / Setor / Posto</span>
          <p className="text-sm font-medium text-slate-100 mt-1">{ocorrencia.local || '—'}</p>
        </div>
        <div>
          <span className="block text-xs text-slate-400">Categoria</span>
          <p className="text-sm font-medium text-slate-100 mt-1">{ocorrencia.categoria || '—'}</p>
        </div>
        <div>
          <span className="block text-xs text-slate-400">Responsável pelo Registro</span>
          <p className="text-sm font-medium text-slate-100 mt-1">
            {ocorrencia.responsavel || '—'}
          </p>
        </div>
        <div>
          <span className="block text-xs text-slate-400">Data e Hora do Fato</span>
          <p className="text-sm font-mono tabular-nums text-slate-100 mt-1">
            {formatDateTimeBr(ocorrencia.dataHoraFato)}
          </p>
        </div>
        <div>
          <span className="block text-xs text-slate-400">Data e Hora do Registro</span>
          <p className="text-sm font-mono tabular-nums text-slate-100 mt-1">
            {formatDateTimeBr(ocorrencia.dataHoraRegistro)}
          </p>
        </div>
        <div>
          <span className="block text-xs text-slate-400">Turno</span>
          <p className="text-sm font-medium text-slate-100 mt-1">{ocorrencia.turno || '—'}</p>
        </div>
      </section>

      {/* Relato e Providências */}
      <section className="space-y-5 border-t border-slate-800 pt-6">
        <h2 className="text-base font-semibold text-slate-100">Relato Operacional e Ações</h2>

        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold text-slate-400">
            {isRPO ? 'O que foi constatado' : 'O que aconteceu'}
          </h3>
          <div className="rounded-xl bg-[#131B2E] border border-slate-800 p-4 text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
            {ocorrencia.oQueAconteceu}
          </div>
        </div>

        {isRPO && (
          <div className="space-y-1.5">
            <h3 className="text-xs font-semibold text-slate-400">Possível risco envolvido</h3>
            <div className="rounded-xl bg-[#131B2E] border border-slate-800 p-4 text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
              {ocorrencia.possivelRisco || 'Não informado.'}
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold text-slate-400">
            O que foi feito (Providências adotadas)
          </h3>
          <div className="rounded-xl bg-[#131B2E] border border-slate-800 p-4 text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
            {ocorrencia.oQueFoiFeito}
          </div>
        </div>

        <div className="space-y-1.5">
          <h3 className="text-xs font-semibold text-slate-400">
            {isRPO ? 'Pendência / Recomendação' : 'Desfecho / Pendências'}
          </h3>
          <div className="rounded-xl bg-[#131B2E] border border-slate-800 p-4 text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
            {ocorrencia.desfechoPendencias || 'Sem pendências registradas.'}
          </div>
        </div>
      </section>

      {/* Pessoas e Veículos Envolvidos */}
      <section className="space-y-4 border-t border-slate-800 pt-6">
        <h2 className="text-base font-semibold text-slate-100">Pessoas e Veículos Envolvidos</h2>

        {ocorrencia.envolvidosPessoas.length === 0 &&
        ocorrencia.envolvidosVeiculos.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhuma pessoa ou veículo vinculado.</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {ocorrencia.envolvidosPessoas.length > 0 && (
              <div className="rounded-xl bg-[#131B2E] border border-slate-800 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 text-xs font-semibold text-slate-300">
                  Pessoas ({ocorrencia.envolvidosPessoas.length})
                </div>
                <div className="divide-y divide-slate-800/80">
                  {ocorrencia.envolvidosPessoas.map((p) => (
                    <div key={p.id} className="px-4 py-3 text-sm">
                      <p className="font-medium text-slate-100">{p.nome}</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {p.vinculo}
                        {p.documentoOuFuncao ? ` · ${p.documentoOuFuncao}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {ocorrencia.envolvidosVeiculos.length > 0 && (
              <div className="rounded-xl bg-[#131B2E] border border-slate-800 overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-800 text-xs font-semibold text-slate-300">
                  Veículos ({ocorrencia.envolvidosVeiculos.length})
                </div>
                <div className="divide-y divide-slate-800/80">
                  {ocorrencia.envolvidosVeiculos.map((v) => (
                    <div key={v.id} className="px-4 py-3 text-sm">
                      <p className="font-mono font-semibold text-slate-100">{v.placa}</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {[v.modelo, v.cor, v.transportadora].filter(Boolean).join(' · ') ||
                          'Sem detalhes adicionais'}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Fotos e Vídeos */}
      <section className="space-y-4 border-t border-slate-800 pt-6">
        <h2 className="text-base font-semibold text-slate-100">
          Fotos e Vídeos Anexados ({ocorrencia.midias.length})
        </h2>

        {ocorrencia.midias.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhuma mídia anexada a este registro.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {ocorrencia.midias.map((m) => (
              <div
                key={m.id}
                className="rounded-xl bg-[#131B2E] border border-slate-800 overflow-hidden flex flex-col"
              >
                <div className="relative aspect-video bg-black flex items-center justify-center">
                  {m.tipo === 'foto' ? (
                    <img
                      src={m.url}
                      alt={m.legenda || m.nomeArquivo}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <video
                      src={m.url}
                      controls
                      preload="metadata"
                      className="w-full h-full object-contain"
                    />
                  )}
                  <div className="absolute top-2 right-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewMedia(m)}
                      aria-label="Ampliar mídia"
                      className="p-2 rounded-lg bg-slate-950/85 hover:bg-slate-900 border border-slate-700 text-slate-100"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaToDelete(m)}
                      aria-label="Excluir mídia"
                      className="p-2 rounded-lg bg-rose-950/90 hover:bg-rose-900 border border-rose-700/70 text-rose-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400 font-mono truncate">
                    {m.tipo === 'foto' ? (
                      <ImageIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    ) : (
                      <Film className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                    <span className="truncate">{m.nomeArquivo}</span>
                  </div>
                  <p className="text-xs text-slate-200">
                    {m.legenda || 'Sem legenda'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Lightbox de Mídia */}
      {previewMedia && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl flex items-center justify-between pb-3 text-slate-200">
            <div className="truncate pr-4">
              <p className="text-sm font-semibold truncate">{previewMedia.nomeArquivo}</p>
              {previewMedia.legenda && (
                <p className="text-xs text-slate-400 truncate">{previewMedia.legenda}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPreviewMedia(null)}
              aria-label="Fechar visualização"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="w-full max-w-4xl max-h-[82vh] flex items-center justify-center bg-black rounded-xl border border-slate-800 overflow-hidden">
            {previewMedia.tipo === 'foto' ? (
              <img
                src={previewMedia.url}
                alt={previewMedia.legenda || previewMedia.nomeArquivo}
                referrerPolicy="no-referrer"
                className="max-h-[80vh] w-auto object-contain"
              />
            ) : (
              <video
                src={previewMedia.url}
                controls
                autoPlay
                className="max-h-[80vh] w-full object-contain"
              />
            )}
          </div>
        </div>
      )}

      {/* Confirmação de Exclusão de Ocorrência */}
      {confirmDeleteOcc && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl bg-[#131B2E] border border-slate-700 p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-lg font-bold text-slate-50">
                Excluir {ocorrencia.protocolo}?
              </h2>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Esta ação removerá permanentemente o registro e todas as fotos/vídeos anexados no
              Firebase Storage.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={deletingOcc}
                onClick={() => setConfirmDeleteOcc(false)}
                className="px-4 py-2 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingOcc}
                onClick={handleConfirmDeleteOcorrencia}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold disabled:opacity-50"
              >
                {deletingOcc ? 'Excluindo...' : 'Confirmar Exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmação de Exclusão de Mídia Individual */}
      {mediaToDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl bg-[#131B2E] border border-slate-700 p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-50">Excluir arquivo anexado?</h2>
            <p className="text-sm text-slate-300">
              O arquivo <span className="font-mono text-slate-100">{mediaToDelete.nomeArquivo}</span>{' '}
              será removido desta ocorrência e excluído do Firebase Storage.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={deletingMedia}
                onClick={() => setMediaToDelete(null)}
                className="px-4 py-2 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingMedia}
                onClick={handleConfirmDeleteMedia}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold disabled:opacity-50"
              >
                {deletingMedia ? 'Excluindo...' : 'Excluir Mídia'}
              </button>
            </div>
          </div>
        </div>
      )}

      {pdfModal && (
        <PdfActionModal
          blob={pdfModal.blob}
          fileName={pdfModal.fileName}
          ocorrencia={ocorrencia}
          onClose={() => setPdfModal(null)}
        />
      )}
    </div>
  );
};

import React, { useRef, useState } from 'react';
import {
  Camera,
  Video,
  FolderOpen,
  Trash2,
  Maximize2,
  X,
  Film,
  Image as ImageIcon,
  AlertCircle,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  MidiaAnexada,
  PendingMediaFile,
  TipoMidia,
} from '../types/ocorrencia';

interface MediaManagerProps {
  savedMidias: MidiaAnexada[];
  pendingFiles: PendingMediaFile[];
  onAddFiles: (files: PendingMediaFile[]) => void;
  onUpdatePendingLegenda: (id: string, legenda: string) => void;
  onRemovePending: (id: string) => void;
  onUpdateSavedLegenda: (id: string, legenda: string) => void;
  onRemoveSaved: (media: MidiaAnexada) => void;
  disabled?: boolean;
}

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

export const MediaManager: React.FC<MediaManagerProps> = ({
  savedMidias,
  pendingFiles,
  onAddFiles,
  onUpdatePendingLegenda,
  onRemovePending,
  onUpdateSavedLegenda,
  onRemoveSaved,
  disabled = false,
}) => {
  const photoCamRef = useRef<HTMLInputElement>(null);
  const videoCamRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<{
    url: string;
    tipo: TipoMidia;
    nomeArquivo: string;
    legenda: string;
  } | null>(null);

  const totalCount = savedMidias.length + pendingFiles.length;

  const handleFilesSelected = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setMediaError(null);

    const remainingSlots = BLUEPRINT_LIMITS.midiasMax - totalCount;
    if (remainingSlots <= 0) {
      setMediaError(`Limite máximo de ${BLUEPRINT_LIMITS.midiasMax} mídias por ocorrência atingido.`);
      return;
    }

    const added: PendingMediaFile[] = [];
    const errors: string[] = [];

    Array.from(fileList)
      .slice(0, remainingSlots)
      .forEach((file) => {
        const isVideo = file.type.startsWith('video/');
        const isImage = file.type.startsWith('image/');
        if (!isImage && !isVideo) {
          errors.push(`"${file.name}" não é uma foto ou vídeo válido.`);
          return;
        }
        if (file.size > MAX_FILE_SIZE_BYTES) {
          errors.push(`"${file.name}" excede o limite de 50 MB.`);
          return;
        }
        added.push({
          id: `media_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl: URL.createObjectURL(file),
          tipo: isVideo ? 'video' : 'foto',
          nomeArquivo: file.name,
          legenda: '',
        });
      });

    if (fileList.length > remainingSlots) {
      errors.push(`Apenas ${remainingSlots} arquivo(s) foram adicionados devido ao limite máximo.`);
    }

    if (errors.length > 0) {
      setMediaError(errors.join(' '));
    }
    if (added.length > 0) {
      onAddFiles(added);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Fotos e Vídeos ({totalCount}/{BLUEPRINT_LIMITS.midiasMax})
          </h3>
          <p className="text-xs text-slate-400">
            Capture diretamente da câmera ou anexe da galeria. Até 50 MB por arquivo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={photoCamRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={videoCamRef}
            type="file"
            accept="video/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={galleryRef}
            type="file"
            accept="image/*,video/*"
            multiple
            className="hidden"
            onChange={(e) => {
              handleFilesSelected(e.target.files);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            disabled={disabled}
            onClick={() => photoCamRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Camera className="w-4 h-4 text-sky-400" />
            Foto (Câmera)
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => videoCamRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Video className="w-4 h-4 text-amber-400" />
            Vídeo (Câmera)
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => galleryRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <FolderOpen className="w-4 h-4" />
            Galeria / Arquivos
          </button>
        </div>
      </div>

      {mediaError && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 flex items-start gap-2 text-xs text-rose-200">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{mediaError}</span>
        </div>
      )}

      {totalCount === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#090D16]/60 py-8 px-4 text-center text-sm text-slate-400">
          Nenhuma foto ou vídeo anexado até o momento.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {savedMidias.map((m) => (
            <div
              key={m.id}
              className="rounded-xl bg-[#090D16] border border-slate-800 overflow-hidden flex flex-col"
            >
              <div className="relative aspect-video bg-black flex items-center justify-center group">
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
                    onClick={() =>
                      setPreviewItem({
                        url: m.url,
                        tipo: m.tipo,
                        nomeArquivo: m.nomeArquivo,
                        legenda: m.legenda,
                      })
                    }
                    aria-label="Ampliar mídia"
                    className="p-2 rounded-lg bg-slate-950/85 hover:bg-slate-900 border border-slate-700 text-slate-100 transition-colors"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onRemoveSaved(m)}
                    aria-label="Excluir mídia salva"
                    className="p-2 rounded-lg bg-rose-950/90 hover:bg-rose-900 border border-rose-700/70 text-rose-200 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5 truncate font-mono">
                    {m.tipo === 'foto' ? (
                      <ImageIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    ) : (
                      <Film className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                    <span className="truncate">{m.nomeArquivo}</span>
                  </span>
                  <span className="text-emerald-400 shrink-0">Salvo</span>
                </div>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.legendaMax}
                  disabled={disabled}
                  value={m.legenda}
                  onChange={(e) => onUpdateSavedLegenda(m.id, e.target.value)}
                  placeholder="Legenda opcional (ex: Refletor portão 2)"
                  className="w-full px-2.5 py-1.5 rounded-md bg-[#131B2E] border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>
          ))}

          {pendingFiles.map((p) => (
            <div
              key={p.id}
              className="rounded-xl bg-[#090D16] border border-sky-500/40 overflow-hidden flex flex-col"
            >
              <div className="relative aspect-video bg-black flex items-center justify-center">
                {p.tipo === 'foto' ? (
                  <img
                    src={p.previewUrl}
                    alt={p.legenda || p.nomeArquivo}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <video
                    src={p.previewUrl}
                    controls
                    preload="metadata"
                    className="w-full h-full object-contain"
                  />
                )}
                <div className="absolute top-2 right-2 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewItem({
                        url: p.previewUrl,
                        tipo: p.tipo,
                        nomeArquivo: p.nomeArquivo,
                        legenda: p.legenda,
                      })
                    }
                    aria-label="Ampliar mídia pendente"
                    className="p-2 rounded-lg bg-slate-950/85 hover:bg-slate-900 border border-slate-700 text-slate-100 transition-colors"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onRemovePending(p.id)}
                    aria-label="Remover mídia antes de salvar"
                    className="p-2 rounded-lg bg-rose-950/90 hover:bg-rose-900 border border-rose-700/70 text-rose-200 transition-colors disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span className="inline-flex items-center gap-1.5 truncate font-mono">
                    {p.tipo === 'foto' ? (
                      <ImageIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    ) : (
                      <Film className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    )}
                    <span className="truncate">{p.nomeArquivo}</span>
                  </span>
                  <span className="text-sky-400 shrink-0">Pendente envio</span>
                </div>
                <input
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.legendaMax}
                  disabled={disabled}
                  value={p.legenda}
                  onChange={(e) => onUpdatePendingLegenda(p.id, e.target.value)}
                  placeholder="Legenda opcional (ex: Detalhe do lacre)"
                  className="w-full px-2.5 py-1.5 rounded-md bg-[#131B2E] border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl flex items-center justify-between pb-3 text-slate-200">
            <div className="truncate pr-4">
              <p className="text-sm font-semibold truncate">{previewItem.nomeArquivo}</p>
              {previewItem.legenda && (
                <p className="text-xs text-slate-400 truncate">{previewItem.legenda}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPreviewItem(null)}
              aria-label="Fechar pré-visualização"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="w-full max-w-4xl max-h-[82vh] flex items-center justify-center bg-black rounded-xl border border-slate-800 overflow-hidden">
            {previewItem.tipo === 'foto' ? (
              <img
                src={previewItem.url}
                alt={previewItem.legenda || previewItem.nomeArquivo}
                referrerPolicy="no-referrer"
                className="max-h-[80vh] w-auto object-contain"
              />
            ) : (
              <video
                src={previewItem.url}
                controls
                autoPlay
                className="max-h-[80vh] w-full object-contain"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

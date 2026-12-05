import React, { useEffect, useRef, useState } from 'react';
import {
  Car,
  Clock,
  Camera,
  FolderOpen,
  Plus,
  Save,
  CheckCircle2,
  Send,
  Trash2,
  Edit3,
  Lock,
  AlertCircle,
  AlertTriangle,
  Maximize2,
  X,
  Copy,
  Check,
  Download,
  Share2,
  History,
  FileText,
  ClipboardCheck,
  CheckCheck,
} from 'lucide-react';
import {
  CHECKLIST_LIMITS,
  ChecklistFormHeader,
  ChecklistFoto,
  ChecklistOcorrenciaItem,
  ChecklistRonda,
  CONFERENCIA_DESCRIPTIONS,
  CONFERENCIA_LABELS,
  ConferenciaInicial,
  createDefaultConferencia,
  PendingChecklistFoto,
  POSTOS_SUGERIDOS,
  TurnoRondaTipo,
} from '../types/checklist';
import {
  createChecklistRonda,
  deleteChecklistAndMedia,
  deleteChecklistStorageFile,
  finalizeChecklistRonda,
  getCurrentTimeInput,
  getTodayDateInput,
  preGenerateChecklistId,
  saveChecklistOcorrenciasList,
  updateChecklistHeader,
  uploadChecklistPhoto,
  uploadConferenciaPhoto,
} from '../services/checklistService';
import {
  buildChecklistShareSummary,
  generateChecklistPdfBlob,
  shareChecklistPackage,
} from '../services/checklistPdfService';

interface ChecklistRondaViewProps {
  userId: string;
  defaultCondutor: string;
  checklists: ChecklistRonda[];
  loading: boolean;
}

function buildEmptyHeader(defaultCondutor: string): ChecklistFormHeader {
  const hour = new Date().getHours();
  const isDay = hour >= 6 && hour < 18;
  return {
    data: getTodayDateInput(),
    turnoTipo: isDay ? 'Diurno' : 'Noturno',
    horaInicio: isDay ? '06:00' : '18:00',
    horaTermino: isDay ? '18:00' : '06:00',
    postoTrabalho: POSTOS_SUGERIDOS[0],
    condutorNome: defaultCondutor,
    placa: '',
    kmInicial: '',
    kmFinal: '',
    conferenciaInicial: createDefaultConferencia(),
  };
}

function checklistToHeader(c: ChecklistRonda): ChecklistFormHeader {
  return {
    data: c.data,
    turnoTipo: c.turno.tipo,
    horaInicio: c.turno.horaInicio,
    horaTermino: c.turno.horaTermino,
    postoTrabalho: c.postoTrabalho,
    condutorNome: c.condutor.nome,
    placa: c.veiculo.placa,
    kmInicial: String(c.veiculo.kmInicial),
    kmFinal: c.veiculo.kmFinal !== null ? String(c.veiculo.kmFinal) : '',
    conferenciaInicial: c.conferenciaInicial
      ? JSON.parse(JSON.stringify(c.conferenciaInicial))
      : createDefaultConferencia(),
  };
}

function formatBrDate(isoDate: string): string {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

function formatChecklistError(err: unknown, fallback: string): string {
  const msg = (err as Error)?.message;
  if (!msg) return fallback;
  if (msg.startsWith('{') && msg.includes('"error"')) {
    try {
      const parsed = JSON.parse(msg) as { error?: string };
      if (parsed.error?.toLowerCase().includes('permission')) {
        return 'Permissão negada ao gravar no Firestore. Verifique se o turno ainda está em andamento e se os campos obrigatórios estão válidos.';
      }
      return parsed.error || fallback;
    } catch {
      return fallback;
    }
  }
  return msg;
}

export const ChecklistRondaView: React.FC<ChecklistRondaViewProps> = ({
  userId,
  defaultCondutor,
  checklists,
  loading,
}) => {
  const [tab, setTab] = useState<'ativo' | 'historico'>('ativo');

  // Checklist ativo selecionado (pode ser um em andamento, um finalizado em visualização, ou null para novo)
  const [activeChecklistId, setActiveChecklistId] = useState<string | null>(null);
  const [draftChecklistId, setDraftChecklistId] = useState<string>(() => preGenerateChecklistId());
  const [header, setHeader] = useState<ChecklistFormHeader>(() =>
    buildEmptyHeader(defaultCondutor),
  );
  const [ocorrenciasTurno, setOcorrenciasTurno] = useState<ChecklistOcorrenciaItem[]>([]);

  // Composer de ocorrência contínua do turno
  const [editingOccId, setEditingOccId] = useState<string | null>(null);
  const [occHora, setOccHora] = useState<string>(() => getCurrentTimeInput());
  const [occObservacao, setOccObservacao] = useState('');
  const [occSavedFotos, setOccSavedFotos] = useState<ChecklistFoto[]>([]);
  const [occPendingFotos, setOccPendingFotos] = useState<PendingChecklistFoto[]>([]);
  const [occRemovedStoragePaths, setOccRemovedStoragePaths] = useState<string[]>([]);

  const [savingHeader, setSavingHeader] = useState(false);
  const [savingOcc, setSavingOcc] = useState(false);
  const [uploadingConfKey, setUploadingConfKey] = useState<string | null>(null);
  const [finalizing, setFinalizing] = useState(false);
  const [confirmFinalizeModal, setConfirmFinalizeModal] = useState(false);
  const [finalizeTargetChecklist, setFinalizeTargetChecklist] = useState<ChecklistRonda | null>(null);
  const [deletingChecklist, setDeletingChecklist] = useState<ChecklistRonda | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [previewFoto, setPreviewFoto] = useState<{ url: string; title: string } | null>(null);

  const [shareModal, setShareModal] = useState<{
    checklist: ChecklistRonda;
    blob: Blob;
    fileName: string;
  } | null>(null);
  const [generatingShare, setGeneratingShare] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const photoCamRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const activeChecklist = activeChecklistId
    ? checklists.find((c) => c.id === activeChecklistId) || null
    : null;

  const isLocked = activeChecklist?.status === 'finalizado';

  // Auto-seleciona o último checklist em andamento ao carregar pela primeira vez
  const autoSelectedRef = useRef(false);
  useEffect(() => {
    if (!autoSelectedRef.current && !loading && checklists.length > 0 && !activeChecklistId) {
      const inProgress = checklists.find((c) => c.status === 'em_andamento');
      if (inProgress) {
        setActiveChecklistId(inProgress.id);
        setHeader(checklistToHeader(inProgress));
        setOcorrenciasTurno(inProgress.ocorrencias);
      }
      autoSelectedRef.current = true;
    }
  }, [loading, checklists, activeChecklistId]);

  // Sincroniza ocorrências em tempo real quando o checklist ativo é atualizado no Firestore
  useEffect(() => {
    if (activeChecklist) {
      setOcorrenciasTurno(activeChecklist.ocorrencias);
      if (activeChecklist.status === 'finalizado') {
        setHeader(checklistToHeader(activeChecklist));
      }
    }
  }, [activeChecklist]);

  const startFreshChecklist = () => {
    setActiveChecklistId(null);
    setDraftChecklistId(preGenerateChecklistId());
    setHeader(buildEmptyHeader(defaultCondutor));
    setOcorrenciasTurno([]);
    resetOccComposer();
    setErrorMsg(null);
    setSuccessMsg(null);
    setTab('ativo');
  };

  const openExistingChecklist = (c: ChecklistRonda) => {
    setActiveChecklistId(c.id);
    setHeader(checklistToHeader(c));
    setOcorrenciasTurno(c.ocorrencias);
    resetOccComposer();
    setErrorMsg(null);
    setSuccessMsg(null);
    setTab('ativo');
  };

  const resetOccComposer = () => {
    occPendingFotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setEditingOccId(null);
    setOccHora(getCurrentTimeInput());
    setOccObservacao('');
    setOccSavedFotos([]);
    setOccPendingFotos([]);
    setOccRemovedStoragePaths([]);
  };

  const handleTurnoChange = (tipo: TurnoRondaTipo) => {
    setHeader((prev) => ({
      ...prev,
      turnoTipo: tipo,
      horaInicio: tipo === 'Diurno' ? '06:00' : '18:00',
      horaTermino: tipo === 'Diurno' ? '18:00' : '06:00',
    }));
  };

  // Cálculo automático de quilometragem utilizada
  const kmIniNum = header.kmInicial.trim() === '' ? 0 : Number(header.kmInicial);
  const kmFimNum = Number(header.kmFinal);
  const kmHasValues =
    header.kmFinal.trim() !== '' &&
    !Number.isNaN(kmIniNum) &&
    !Number.isNaN(kmFimNum);
  const kmInvalidOrder = kmHasValues && kmFimNum < kmIniNum;
  const computedTotalKm =
    kmHasValues && !kmInvalidOrder ? Number((kmFimNum - kmIniNum).toFixed(2)) : null;

  const handleSaveHeader = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSavingHeader(true);
    try {
      if (!activeChecklistId) {
        const created = await createChecklistRonda(header, ocorrenciasTurno, draftChecklistId);
        setActiveChecklistId(created.id);
        setSuccessMsg('Turno iniciado e salvo na nuvem! Agora você pode lançar ocorrências ao longo do plantão.');
      } else {
        await updateChecklistHeader(activeChecklistId, header, ocorrenciasTurno);
        setSuccessMsg('Dados do turno e veículo atualizados na nuvem.');
      }
    } catch (err) {
      setErrorMsg(formatChecklistError(err, 'Erro ao salvar dados do turno.'));
    } finally {
      setSavingHeader(false);
    }
  };

  const handleMarkAllConferenciaOk = () => {
    if (isLocked) return;
    setHeader((prev) => {
      const updated = { ...prev.conferenciaInicial };
      (Object.keys(updated) as Array<keyof ConferenciaInicial>).forEach((key) => {
        updated[key] = { ...updated[key], status: 'OK' };
      });
      return { ...prev, conferenciaInicial: updated };
    });
    setSuccessMsg('Todos os itens da conferência inicial foram marcados como OK.');
  };

  const handleConferenciaPhotoUpload = async (
    key: keyof ConferenciaInicial,
    file: File | undefined,
  ) => {
    if (!file) return;
    setErrorMsg(null);
    setUploadingConfKey(key);
    try {
      const targetChecklistId = activeChecklistId || draftChecklistId;
      const oldPath = header.conferenciaInicial[key].storagePath;
      const { url, storagePath } = await uploadConferenciaPhoto(
        userId,
        targetChecklistId,
        key,
        file,
      );
      if (oldPath) {
        void deleteChecklistStorageFile(oldPath);
      }
      setHeader((prev) => ({
        ...prev,
        conferenciaInicial: {
          ...prev.conferenciaInicial,
          [key]: {
            ...prev.conferenciaInicial[key],
            fotoUrl: url,
            storagePath,
          },
        },
      }));
    } catch (err) {
      setErrorMsg((err as Error)?.message || 'Erro ao enviar foto da inspeção.');
    } finally {
      setUploadingConfKey(null);
    }
  };

  const handleSelectOccFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    const currentTotal = occSavedFotos.length + occPendingFotos.length;
    const remaining = CHECKLIST_LIMITS.fotosPorOcorrenciaMax - currentTotal;
    if (remaining <= 0) {
      setErrorMsg(
        `Máximo de ${CHECKLIST_LIMITS.fotosPorOcorrenciaMax} fotos por apontamento atingido.`,
      );
      return;
    }

    const added: PendingChecklistFoto[] = [];
    Array.from(fileList)
      .slice(0, remaining)
      .forEach((file) => {
        if (!file.type.startsWith('image/')) return;
        if (file.size > 50 * 1024 * 1024) return;
        added.push({
          id: `cf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          file,
          previewUrl: URL.createObjectURL(file),
          nomeArquivo: file.name,
          legenda: '',
        });
      });

    if (added.length > 0) {
      setOccPendingFotos((prev) => [...prev, ...added]);
    }
  };

  const handleSaveTurnoOcorrencia = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!/^[0-9]{2}:[0-9]{2}$/.test(occHora)) {
      setErrorMsg('Informe um horário válido (HH:MM) para a ocorrência do turno.');
      return;
    }
    if (!occObservacao.trim()) {
      setErrorMsg('Descreva a observação da ocorrência antes de adicionar.');
      return;
    }

    setSavingOcc(true);
    try {
      const targetId = activeChecklistId || draftChecklistId;

      const uploadedFotos: ChecklistFoto[] = [];
      for (const pending of occPendingFotos) {
        const up = await uploadChecklistPhoto(userId, targetId, pending);
        uploadedFotos.push(up);
      }

      const finalFotos = [...occSavedFotos, ...uploadedFotos];
      const newEntry: ChecklistOcorrenciaItem = {
        id: editingOccId || `oc_${Date.now()}`,
        hora: occHora,
        observacao: occObservacao.trim().slice(0, CHECKLIST_LIMITS.ocorrenciaObsMax),
        fotos: finalFotos,
      };

      const nextList = editingOccId
        ? ocorrenciasTurno.map((o) => (o.id === editingOccId ? newEntry : o))
        : [...ocorrenciasTurno, newEntry];

      if (!activeChecklistId) {
        const created = await createChecklistRonda(header, nextList, draftChecklistId);
        setActiveChecklistId(created.id);
      } else {
        await saveChecklistOcorrenciasList(activeChecklistId, nextList);
      }
      setOcorrenciasTurno(nextList);

      if (occRemovedStoragePaths.length > 0) {
        await Promise.allSettled(
          occRemovedStoragePaths.map((p) => deleteChecklistStorageFile(p)),
        );
      }

      resetOccComposer();
      setSuccessMsg(
        editingOccId
          ? 'Apontamento atualizado e salvo no Firestore.'
          : 'Ocorrência lançada e salva no checklist em andamento.',
      );
    } catch (err) {
      setErrorMsg(formatChecklistError(err, 'Erro ao salvar ocorrência do turno.'));
    } finally {
      setSavingOcc(false);
    }
  };

  const handleEditTurnoOcorrencia = (item: ChecklistOcorrenciaItem) => {
    setEditingOccId(item.id);
    setOccHora(item.hora);
    setOccObservacao(item.observacao);
    setOccSavedFotos(item.fotos.map((f) => ({ ...f })));
    setOccPendingFotos([]);
    setOccRemovedStoragePaths([]);
  };

  const handleDeleteTurnoOcorrencia = async (item: ChecklistOcorrenciaItem) => {
    if (!activeChecklistId || isLocked) return;
    setErrorMsg(null);
    try {
      const nextList = ocorrenciasTurno.filter((o) => o.id !== item.id);
      await saveChecklistOcorrenciasList(activeChecklistId, nextList);
      setOcorrenciasTurno(nextList);
      if (item.fotos.length > 0) {
        await Promise.allSettled(
          item.fotos.map((f) => deleteChecklistStorageFile(f.storagePath)),
        );
      }
      if (editingOccId === item.id) {
        resetOccComposer();
      }
      setSuccessMsg('Apontamento removido do checklist.');
    } catch (err) {
      setErrorMsg(formatChecklistError(err, 'Erro ao remover apontamento.'));
    }
  };

  const handleOpenFinalizeModal = (targetFromHistory?: ChecklistRonda) => {
    setErrorMsg(null);
    if (targetFromHistory) {
      setActiveChecklistId(targetFromHistory.id);
      setHeader(checklistToHeader(targetFromHistory));
      setOcorrenciasTurno(targetFromHistory.ocorrencias);
      setFinalizeTargetChecklist(targetFromHistory);
      setConfirmFinalizeModal(true);
      return;
    }
    if (kmInvalidOrder) {
      setErrorMsg('O Km final não pode ser menor que o Km inicial.');
      return;
    }
    setFinalizeTargetChecklist(null);
    setConfirmFinalizeModal(true);
  };

  const handleConfirmFinalize = async () => {
    if (kmInvalidOrder) {
      setErrorMsg('O Km final não pode ser menor que o Km inicial.');
      setConfirmFinalizeModal(false);
      return;
    }
    setFinalizing(true);
    setErrorMsg(null);
    try {
      const targetId = finalizeTargetChecklist?.id || activeChecklistId;
      const targetOcorrencias = finalizeTargetChecklist?.ocorrencias || ocorrenciasTurno;
      if (!targetId) {
        const created = await createChecklistRonda(
          header,
          targetOcorrencias,
          draftChecklistId,
          'finalizado',
        );
        setActiveChecklistId(created.id);
      } else {
        await finalizeChecklistRonda(targetId, header, targetOcorrencias);
      }
      setConfirmFinalizeModal(false);
      setFinalizeTargetChecklist(null);
      setSuccessMsg(
        computedTotalKm !== null
          ? `Checklist finalizado com sucesso! Total utilizado: ${computedTotalKm} km.`
          : 'Checklist finalizado com sucesso!',
      );
    } catch (err) {
      setErrorMsg(formatChecklistError(err, 'Não foi possível finalizar o turno.'));
      setConfirmFinalizeModal(false);
    } finally {
      setFinalizing(false);
    }
  };

  const buildPreviewChecklistForShare = (): ChecklistRonda => {
    if (activeChecklist) {
      return {
        ...activeChecklist,
        data: header.data,
        turno: {
          tipo: header.turnoTipo,
          horaInicio: header.horaInicio,
          horaTermino: header.horaTermino,
        },
        postoTrabalho: header.postoTrabalho,
        condutor: { nome: header.condutorNome },
        veiculo: {
          placa: header.placa.toUpperCase(),
          kmInicial: Number(header.kmInicial) || 0,
          kmFinal: header.kmFinal.trim() !== '' ? Number(header.kmFinal) : null,
          totalUtilizado: computedTotalKm,
        },
        conferenciaInicial: header.conferenciaInicial,
        ocorrencias: ocorrenciasTurno,
      };
    }

    return {
      id: draftChecklistId,
      userId,
      status: 'em_andamento',
      data: header.data,
      turno: {
        tipo: header.turnoTipo,
        horaInicio: header.horaInicio,
        horaTermino: header.horaTermino,
      },
      postoTrabalho: header.postoTrabalho || 'Não informado',
      condutor: { nome: header.condutorNome || defaultCondutor },
      veiculo: {
        placa: (header.placa || 'SEM-PLACA').toUpperCase(),
        kmInicial: Number(header.kmInicial) || 0,
        kmFinal: header.kmFinal.trim() !== '' ? Number(header.kmFinal) : null,
        totalUtilizado: computedTotalKm,
      },
      conferenciaInicial: header.conferenciaInicial,
      ocorrencias: ocorrenciasTurno,
    };
  };

  const handleOpenSendChecklist = async (targetChecklist?: ChecklistRonda) => {
    setErrorMsg(null);
    setShareFeedback(null);
    setGeneratingShare(true);
    try {
      const source = targetChecklist || buildPreviewChecklistForShare();
      const { blob, fileName } = await generateChecklistPdfBlob(source);
      setShareModal({ checklist: source, blob, fileName });
    } catch (err) {
      setErrorMsg((err as Error)?.message || 'Erro ao preparar o relatório do checklist.');
    } finally {
      setGeneratingShare(false);
    }
  };

  const handleDeleteChecklistFromHistory = async () => {
    if (!deletingChecklist) return;
    try {
      await deleteChecklistAndMedia(deletingChecklist);
      if (activeChecklistId === deletingChecklist.id) {
        startFreshChecklist();
      }
      setDeletingChecklist(null);
    } catch (err) {
      setErrorMsg((err as Error)?.message || 'Erro ao excluir checklist.');
      setDeletingChecklist(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Cabeçalho Principal da Tela */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-50">
            Checklist do Veículo de Ronda
          </h1>
          <p className="text-sm text-slate-400">
            Controle de turno, quilometragem e lançamento contínuo de ocorrências da ronda em
            tempo real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#131B2E] border border-slate-800">
            <button
              type="button"
              onClick={() => setTab('ativo')}
              className={`px-3.5 py-2 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                tab === 'ativo'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Plantão / Formulário
            </button>
            <button
              type="button"
              onClick={() => setTab('historico')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                tab === 'historico'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Histórico ({checklists.length})
            </button>
          </div>

          <button
            type="button"
            onClick={startFreshChecklist}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#131B2E] hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-sky-400" />
            Novo Turno
          </button>

          {tab === 'ativo' && !isLocked && (
            <button
              type="button"
              disabled={finalizing}
              onClick={() => handleOpenFinalizeModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              Finalizar Checklist
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/40 p-4 flex items-start gap-3 text-sm text-rose-200">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/40 p-4 flex items-start gap-3 text-sm text-emerald-200">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {tab === 'ativo' ? (
        <div className="space-y-8">
          {/* Faixa de status do turno */}
          {activeChecklist && (
            <div
              className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
                isLocked
                  ? 'bg-emerald-500/10 border-emerald-500/30'
                  : 'bg-sky-500/10 border-sky-500/30'
              }`}
            >
              <div className="flex items-center gap-2.5 text-sm">
                {isLocked ? (
                  <Lock className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 text-sky-400 shrink-0" />
                )}
                <span className="font-semibold text-slate-100">
                  {isLocked
                    ? `Turno Finalizado (${formatBrDate(activeChecklist.data)})`
                    : `Turno em Andamento salvo na nuvem (${formatBrDate(activeChecklist.data)})`}
                </span>
              </div>
              <span className="text-xs font-mono text-slate-300 tabular-nums">
                {ocorrenciasTurno.length} ocorrência(s) lançada(s)
              </span>
            </div>
          )}

          {/* 1. Cabeçalho, Turno e Posto de Trabalho */}
          <section className="rounded-xl bg-[#131B2E] border border-slate-800 p-5 space-y-5">
            <h2 className="text-base font-semibold text-slate-100">
              1. Cabeçalho, Turno e Posto de Trabalho
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="chk-data" className="block text-xs font-medium text-slate-300">
                  Data
                </label>
                <input
                  id="chk-data"
                  type="date"
                  disabled={isLocked}
                  value={header.data}
                  onChange={(e) => setHeader((prev) => ({ ...prev, data: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 text-sm font-mono tabular-nums focus:outline-none focus:border-sky-400 disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-300">
                  Condutor Interno (Turno)
                </span>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#090D16] border border-slate-700">
                  {(['Diurno', 'Noturno'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={isLocked}
                      onClick={() => handleTurnoChange(t)}
                      className={`py-2 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors ${
                        header.turnoTipo === t
                          ? 'bg-sky-500 text-slate-950 font-semibold'
                          : 'text-slate-300 hover:text-white'
                      } disabled:opacity-60`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="chk-inicio" className="block text-xs font-medium text-slate-300">
                  Hora de Início
                </label>
                <input
                  id="chk-inicio"
                  type="time"
                  disabled={isLocked}
                  value={header.horaInicio}
                  onChange={(e) =>
                    setHeader((prev) => ({ ...prev, horaInicio: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 text-sm font-mono tabular-nums focus:outline-none focus:border-sky-400 disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="chk-termino" className="block text-xs font-medium text-slate-300">
                  Hora de Término
                </label>
                <input
                  id="chk-termino"
                  type="time"
                  disabled={isLocked}
                  value={header.horaTermino}
                  onChange={(e) =>
                    setHeader((prev) => ({ ...prev, horaTermino: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 text-sm font-mono tabular-nums focus:outline-none focus:border-sky-400 disabled:opacity-60"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="chk-posto" className="block text-xs font-medium text-slate-300">
                Posto de Trabalho *
              </label>
              <input
                id="chk-posto"
                type="text"
                disabled={isLocked}
                maxLength={CHECKLIST_LIMITS.postoMax}
                value={header.postoTrabalho}
                onChange={(e) =>
                  setHeader((prev) => ({ ...prev, postoTrabalho: e.target.value }))
                }
                placeholder="Informe ou selecione o posto de trabalho"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 placeholder:text-slate-500 text-sm focus:outline-none focus:border-sky-400 disabled:opacity-60"
              />
              {!isLocked && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span className="text-xs text-slate-400 mr-1">Sugestões:</span>
                  {POSTOS_SUGERIDOS.map((posto) => (
                    <button
                      key={posto}
                      type="button"
                      onClick={() =>
                        setHeader((prev) => ({ ...prev, postoTrabalho: posto }))
                      }
                      className={`px-2.5 py-1 rounded-md text-xs border transition-colors ${
                        header.postoTrabalho === posto
                          ? 'bg-sky-500/15 border-sky-400 text-sky-300'
                          : 'bg-[#090D16] border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {posto}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* 2. Dados do Veículo e Quilometragem */}
          <section className="rounded-xl bg-[#131B2E] border border-slate-800 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Car className="w-4 h-4 text-sky-400" />
                <h2 className="text-base font-semibold text-slate-100">
                  2. Dados do Veículo e Quilometragem
                </h2>
              </div>
              {!isLocked && (
                <button
                  type="button"
                  disabled={savingHeader}
                  onClick={handleSaveHeader}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap"
                >
                  <Save className="w-4 h-4" />
                  {savingHeader
                    ? 'Salvando...'
                    : activeChecklistId
                      ? 'Salvar Dados do Turno'
                      : 'Iniciar Turno na Nuvem'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
              <div className="space-y-1.5 lg:col-span-2">
                <label htmlFor="chk-condutor" className="block text-xs font-medium text-slate-300">
                  Nome do Condutor / Responsável *
                </label>
                <input
                  id="chk-condutor"
                  type="text"
                  disabled={isLocked}
                  maxLength={CHECKLIST_LIMITS.condutorMax}
                  value={header.condutorNome}
                  onChange={(e) =>
                    setHeader((prev) => ({ ...prev, condutorNome: e.target.value }))
                  }
                  placeholder="Nome completo do condutor"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-sky-400 disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="chk-placa" className="block text-xs font-medium text-slate-300">
                  Placa do Veículo *
                </label>
                <input
                  id="chk-placa"
                  type="text"
                  disabled={isLocked}
                  maxLength={CHECKLIST_LIMITS.placaMax}
                  value={header.placa}
                  onChange={(e) =>
                    setHeader((prev) => ({ ...prev, placa: e.target.value.toUpperCase() }))
                  }
                  placeholder="ABC-1D23"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 font-mono uppercase text-slate-100 text-sm focus:outline-none focus:border-sky-400 disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="chk-kmini" className="block text-xs font-medium text-slate-300">
                  Km inicial *
                </label>
                <input
                  id="chk-kmini"
                  type="number"
                  min={0}
                  max={CHECKLIST_LIMITS.kmMax}
                  disabled={isLocked}
                  value={header.kmInicial}
                  onChange={(e) =>
                    setHeader((prev) => ({ ...prev, kmInicial: e.target.value }))
                  }
                  placeholder="45210"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 font-mono tabular-nums text-slate-100 text-sm focus:outline-none focus:border-sky-400 disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="chk-kmfim" className="block text-xs font-medium text-slate-300">
                  Km final (encerramento)
                </label>
                <input
                  id="chk-kmfim"
                  type="number"
                  min={0}
                  max={CHECKLIST_LIMITS.kmMax}
                  disabled={isLocked}
                  value={header.kmFinal}
                  onChange={(e) =>
                    setHeader((prev) => ({ ...prev, kmFinal: e.target.value }))
                  }
                  placeholder="45268"
                  className={`w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border font-mono tabular-nums text-slate-100 text-sm focus:outline-none disabled:opacity-60 ${
                    kmInvalidOrder
                      ? 'border-rose-500 focus:border-rose-400'
                      : 'border-slate-700 focus:border-sky-400'
                  }`}
                />
              </div>
            </div>

            {kmInvalidOrder && (
              <div className="rounded-lg bg-rose-500/10 border border-rose-500/40 px-3.5 py-2.5 text-xs text-rose-200">
                Atenção: o Km final ({kmFimNum}) não pode ser menor que o Km inicial ({kmIniNum}).
              </div>
            )}

            {/* Destaque do Total Utilizado */}
            <div className="rounded-xl bg-[#090D16] border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <span className="text-xs font-semibold text-slate-400">
                  Total Utilizado no Turno (Km final − Km inicial)
                </span>
                <p className="text-xs text-slate-500">
                  Calculado automaticamente com base nas leituras do hodômetro ao encerrar o turno.
                </p>
              </div>
              <div className="font-mono text-2xl font-bold tabular-nums text-sky-400">
                {computedTotalKm !== null ? `${computedTotalKm} km` : '— km'}
              </div>
            </div>
          </section>

          {/* 3. Conferência Rápida do Veículo (Antes de Iniciar) */}
          <section className="rounded-xl bg-[#131B2E] border border-slate-800 p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-sky-400 shrink-0" />
                  <h2 className="text-base font-semibold text-slate-100">
                    3. Conferência Rápida do Veículo (Antes de Iniciar)
                  </h2>
                </div>
                <p className="text-xs text-slate-400">
                  Inspeção inicial objetiva antes da ronda. Itens com irregularidade podem receber
                  observação escrita e foto comprobatória.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {(() => {
                  const keys = Object.keys(CONFERENCIA_LABELS) as Array<keyof ConferenciaInicial>;
                  const irregularCount = keys.filter(
                    (k) => header.conferenciaInicial[k].status !== 'OK',
                  ).length;
                  return (
                    <span
                      className={`font-mono text-xs font-semibold px-2.5 py-1.5 rounded-md border tabular-nums ${
                        irregularCount === 0
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                          : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                      }`}
                    >
                      {irregularCount === 0
                        ? `${keys.length}/${keys.length} OK`
                        : `${irregularCount} Atenção / Irregular`}
                    </span>
                  );
                })()}

                {!isLocked && (
                  <button
                    type="button"
                    onClick={handleMarkAllConferenciaOk}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-semibold text-xs transition-colors whitespace-nowrap"
                  >
                    <CheckCheck className="w-4 h-4" />
                    Marcar Todos Como OK
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {(Object.keys(CONFERENCIA_LABELS) as Array<keyof ConferenciaInicial>).map((key) => {
                const item = header.conferenciaInicial[key];
                const isIrregular = item.status !== 'OK';
                return (
                  <div
                    key={key}
                    className={`rounded-lg bg-[#090D16] border p-3.5 space-y-3 transition-colors ${
                      isIrregular ? 'border-amber-500/50' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <span className="block text-sm font-semibold text-slate-100">
                          {CONFERENCIA_LABELS[key]}
                        </span>
                        <p className="text-xs text-slate-400 leading-snug">
                          {CONFERENCIA_DESCRIPTIONS[key]}
                        </p>
                      </div>

                      <div className="inline-flex items-center gap-1 p-0.5 rounded-md bg-[#131B2E] border border-slate-800 shrink-0">
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() =>
                            setHeader((prev) => ({
                              ...prev,
                              conferenciaInicial: {
                                ...prev.conferenciaInicial,
                                [key]: { ...prev.conferenciaInicial[key], status: 'OK' },
                              },
                            }))
                          }
                          className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors ${
                            item.status === 'OK'
                              ? 'bg-emerald-500 text-slate-950 font-semibold'
                              : 'text-slate-400 hover:text-slate-200'
                          } disabled:opacity-60`}
                        >
                          OK
                        </button>
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() =>
                            setHeader((prev) => ({
                              ...prev,
                              conferenciaInicial: {
                                ...prev.conferenciaInicial,
                                [key]: { ...prev.conferenciaInicial[key], status: 'Atencao' },
                              },
                            }))
                          }
                          className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                            isIrregular
                              ? 'bg-amber-400 text-slate-950 font-semibold'
                              : 'text-slate-400 hover:text-slate-200'
                          } disabled:opacity-60`}
                        >
                          Atenção / Irregular
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <input
                        type="text"
                        disabled={isLocked}
                        maxLength={CHECKLIST_LIMITS.conferenciaObsMax}
                        value={item.observacao}
                        onChange={(e) =>
                          setHeader((prev) => ({
                            ...prev,
                            conferenciaInicial: {
                              ...prev.conferenciaInicial,
                              [key]: {
                                ...prev.conferenciaInicial[key],
                                observacao: e.target.value,
                              },
                            },
                          }))
                        }
                        placeholder={
                          isIrregular
                            ? 'Descreva a irregularidade encontrada...'
                            : 'Observação opcional...'
                        }
                        className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-md bg-[#131B2E] border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400 disabled:opacity-60"
                      />
                      {!isLocked && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#131B2E] hover:bg-slate-800 border border-slate-700 text-xs text-slate-200">
                            <Camera className="w-3.5 h-3.5 text-sky-400" />
                            <span>{uploadingConfKey === key ? '...' : 'Câmera'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              className="hidden"
                              onChange={(e) => {
                                void handleConferenciaPhotoUpload(key, e.target.files?.[0]);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#131B2E] hover:bg-slate-800 border border-slate-700 text-xs text-slate-200">
                            <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                            <span>Galeria</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                void handleConferenciaPhotoUpload(key, e.target.files?.[0]);
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                      )}
                    </div>

                    {item.fotoUrl && (
                      <div className="flex items-center justify-between gap-2 text-xs text-sky-300 pt-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewFoto({
                              url: item.fotoUrl,
                              title: CONFERENCIA_LABELS[key],
                            })
                          }
                          className="underline hover:text-sky-200 truncate"
                        >
                          Ver foto da inspeção
                        </button>
                        {!isLocked && (
                          <button
                            type="button"
                            onClick={() => {
                              const oldPath = item.storagePath;
                              setHeader((prev) => ({
                                ...prev,
                                conferenciaInicial: {
                                  ...prev.conferenciaInicial,
                                  [key]: {
                                    ...prev.conferenciaInicial[key],
                                    fotoUrl: '',
                                    storagePath: '',
                                  },
                                },
                              }));
                              if (oldPath) void deleteChecklistStorageFile(oldPath);
                            }}
                            className="text-rose-400 hover:text-rose-300"
                          >
                            Remover foto
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {!isLocked && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
                <p className="text-xs text-slate-400">
                  Após revisar os dados do veículo e a conferência inicial, salve o turno na nuvem
                  para iniciar os registros da ronda.
                </p>
                <button
                  type="button"
                  disabled={savingHeader}
                  onClick={handleSaveHeader}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap"
                >
                  <Save className="w-4 h-4" />
                  {savingHeader
                    ? 'Salvando...'
                    : activeChecklistId
                      ? 'Salvar Conferência e Dados'
                      : 'Iniciar Turno na Nuvem'}
                </button>
              </div>
            )}
          </section>

          {/* 4. Lançamento Contínuo de Ocorrências Durante o Turno */}
          <section className="rounded-xl bg-[#131B2E] border border-slate-800 p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  4. OCORRÊNCIA — Lançamento Contínuo Durante o Turno
                </h2>
                <p className="text-xs text-slate-400">
                  Cada apontamento é salvo imediatamente no checklist na nuvem para não perder dados
                  ao longo do plantão.
                </p>
              </div>
              <span className="font-mono text-xs text-slate-300 tabular-nums">
                {ocorrenciasTurno.length}/{CHECKLIST_LIMITS.ocorrenciasMax} registros
              </span>
            </div>

            {!isLocked && (
              <div className="rounded-xl bg-[#090D16] border border-slate-800 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-sky-400">
                    {editingOccId
                      ? 'Editando apontamento do turno'
                      : 'Novo apontamento de ocorrência no turno'}
                  </span>
                  {editingOccId && (
                    <button
                      type="button"
                      onClick={resetOccComposer}
                      className="text-xs text-slate-400 hover:text-slate-200 underline"
                    >
                      Cancelar edição
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="occ-hora" className="block text-xs text-slate-300">
                      Horário do registro
                    </label>
                    <input
                      id="occ-hora"
                      type="time"
                      value={occHora}
                      onChange={(e) => setOccHora(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#131B2E] border border-slate-700 font-mono tabular-nums text-sm text-slate-100 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <div className="sm:col-span-3 space-y-1">
                    <div className="flex items-center justify-between">
                      <label htmlFor="occ-obs" className="block text-xs text-slate-300">
                        Observação escrita *
                      </label>
                      <span className="text-xs font-mono text-slate-500 tabular-nums">
                        {occObservacao.length}/{CHECKLIST_LIMITS.ocorrenciaObsMax}
                      </span>
                    </div>
                    <textarea
                      id="occ-obs"
                      rows={3}
                      maxLength={CHECKLIST_LIMITS.ocorrenciaObsMax}
                      value={occObservacao}
                      onChange={(e) => setOccObservacao(e.target.value)}
                      placeholder="Ex: Portão lateral do galpão 02 encontrado destravado durante ronda perimetral..."
                      className="w-full px-3 py-2.5 rounded-lg bg-[#131B2E] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                  </div>
                </div>

                {/* Fotos do apontamento */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={photoCamRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        handleSelectOccFiles(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <input
                      ref={galleryRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        handleSelectOccFiles(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => photoCamRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#131B2E] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-100"
                    >
                      <Camera className="w-3.5 h-3.5 text-sky-400" />
                      Foto (Câmera)
                    </button>
                    <button
                      type="button"
                      onClick={() => galleryRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#131B2E] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-100"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
                      Galeria
                    </button>
                  </div>

                  {(occSavedFotos.length > 0 || occPendingFotos.length > 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {occSavedFotos.map((f) => (
                        <div
                          key={f.id}
                          className="rounded-lg bg-[#131B2E] border border-slate-700 overflow-hidden"
                        >
                          <div className="relative aspect-video bg-black">
                            <img
                              src={f.url}
                              alt={f.legenda || f.nomeArquivo}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                setOccRemovedStoragePaths((prev) => [...prev, f.storagePath]);
                                setOccSavedFotos((prev) => prev.filter((item) => item.id !== f.id));
                              }}
                              aria-label="Remover foto salva"
                              className="absolute top-1.5 right-1.5 p-1.5 rounded-md bg-rose-950/90 text-rose-200 border border-rose-700/70"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="p-2">
                            <input
                              type="text"
                              maxLength={CHECKLIST_LIMITS.legendaMax}
                              value={f.legenda}
                              onChange={(e) =>
                                setOccSavedFotos((prev) =>
                                  prev.map((item) =>
                                    item.id === f.id ? { ...item, legenda: e.target.value } : item,
                                  ),
                                )
                              }
                              placeholder="Legenda opcional..."
                              className="w-full px-2 py-1 rounded bg-[#090D16] border border-slate-700 text-xs text-slate-100"
                            />
                          </div>
                        </div>
                      ))}

                      {occPendingFotos.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-lg bg-[#131B2E] border border-sky-500/40 overflow-hidden"
                        >
                          <div className="relative aspect-video bg-black">
                            <img
                              src={p.previewUrl}
                              alt={p.legenda || p.nomeArquivo}
                              className="w-full h-full object-cover"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                URL.revokeObjectURL(p.previewUrl);
                                setOccPendingFotos((prev) =>
                                  prev.filter((item) => item.id !== p.id),
                                );
                              }}
                              aria-label="Remover foto pendente"
                              className="absolute top-1.5 right-1.5 p-1.5 rounded-md bg-rose-950/90 text-rose-200 border border-rose-700/70"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="p-2">
                            <input
                              type="text"
                              maxLength={CHECKLIST_LIMITS.legendaMax}
                              value={p.legenda}
                              onChange={(e) =>
                                setOccPendingFotos((prev) =>
                                  prev.map((item) =>
                                    item.id === p.id ? { ...item, legenda: e.target.value } : item,
                                  ),
                                )
                              }
                              placeholder="Legenda opcional..."
                              className="w-full px-2 py-1 rounded bg-[#090D16] border border-slate-700 text-xs text-slate-100"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingOcc}
                    onClick={handleSaveTurnoOcorrencia}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs sm:text-sm transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    {savingOcc
                      ? 'Salvando no turno...'
                      : editingOccId
                        ? 'Salvar Edição do Apontamento'
                        : 'Adicionar Ocorrência ao Turno'}
                  </button>
                </div>
              </div>
            )}

            {/* Lista de ocorrências já lançadas no turno */}
            {ocorrenciasTurno.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-800 py-6 px-4 text-center text-sm text-slate-400">
                Nenhuma ocorrência lançada neste turno ainda.
              </div>
            ) : (
              <div className="divide-y divide-slate-800 rounded-xl bg-[#090D16] border border-slate-800">
                {ocorrenciasTurno.map((item, idx) => (
                  <div key={item.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs text-slate-400">
                          <span className="font-mono font-semibold text-sky-400 tabular-nums">
                            #{idx + 1} · {item.hora}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{item.fotos.length} foto(s)</span>
                        </div>
                        <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
                          {item.observacao}
                        </p>
                      </div>

                      {!isLocked && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleEditTurnoOcorrencia(item)}
                            aria-label="Editar apontamento"
                            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTurnoOcorrencia(item)}
                            aria-label="Excluir apontamento"
                            className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {item.fotos.length > 0 && (
                      <div className="flex flex-wrap gap-2.5 pt-1">
                        {item.fotos.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() =>
                              setPreviewFoto({
                                url: f.url,
                                title: f.legenda || f.nomeArquivo,
                              })
                            }
                            className="group relative w-28 h-20 rounded-lg overflow-hidden border border-slate-700 bg-black text-left"
                          >
                            <img
                              src={f.url}
                              alt={f.legenda || f.nomeArquivo}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                            <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                              <Maximize2 className="w-4 h-4" />
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 5. Finalizar Turno e Enviar Checklist */}
          <section className="rounded-xl bg-[#131B2E] border border-slate-800 p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h2 className="text-sm font-semibold text-slate-100">
                5. Encerramento e Envio do Checklist
              </h2>
              <p className="text-xs text-slate-400">
                {isLocked
                  ? `Checklist finalizado${activeChecklist?.veiculo.totalUtilizado !== null && activeChecklist?.veiculo.totalUtilizado !== undefined ? ` · Total utilizado: ${activeChecklist.veiculo.totalUtilizado} km.` : '.'}`
                  : 'Você pode finalizar o checklist a qualquer momento; se informar o Km final, o total utilizado será calculado automaticamente.'}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                disabled={generatingShare}
                onClick={() => handleOpenSendChecklist()}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-sky-500/40 text-sky-300 font-semibold text-sm transition-colors whitespace-nowrap"
              >
                <Send className="w-4 h-4" />
                {generatingShare ? 'Preparando...' : 'Enviar Checklist'}
              </button>

              {!isLocked && (
                <button
                  type="button"
                  disabled={finalizing}
                  onClick={() => handleOpenFinalizeModal()}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Finalizar Turno
                </button>
              )}
            </div>
          </section>
        </div>
      ) : (
        /* Aba Histórico de Checklists */
        <div className="rounded-xl bg-[#131B2E] border border-slate-800 overflow-hidden">
          {loading ? (
            <div className="p-6 text-sm text-slate-400">Carregando checklists salvos...</div>
          ) : checklists.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-3">
              <FileText className="w-9 h-9 text-slate-500 mx-auto" />
              <p className="text-sm font-medium text-slate-200">
                Nenhum checklist de veículo registrado ainda
              </p>
              <button
                type="button"
                onClick={startFreshChecklist}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm"
              >
                Iniciar Primeiro Checklist
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-800">
              {checklists.map((c) => (
                <div
                  key={c.id}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-800/30"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-sky-400 tabular-nums">
                        {formatBrDate(c.data)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-slate-100">
                        {c.veiculo.placa}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-300">
                        Turno {c.turno.tipo} ({c.turno.horaInicio}–{c.turno.horaTermino})
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          c.status === 'finalizado'
                            ? 'text-emerald-400 font-semibold'
                            : 'text-amber-300 font-semibold'
                        }
                      >
                        {c.status === 'finalizado' ? 'Finalizado' : 'Em andamento'}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-slate-100 truncate">
                      {c.postoTrabalho} · Condutor: {c.condutor.nome}
                    </p>
                    <p className="text-xs font-mono text-slate-400 tabular-nums">
                      Km Inicial: {c.veiculo.kmInicial} · Km Final:{' '}
                      {c.veiculo.kmFinal ?? '—'} · Total:{' '}
                      {c.veiculo.totalUtilizado !== null
                        ? `${c.veiculo.totalUtilizado} km`
                        : '—'}{' '}
                      · {c.ocorrencias.length} ocorrência(s)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openExistingChecklist(c)}
                      className="px-3.5 py-2 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-xs font-medium text-slate-100"
                    >
                      {c.status === 'em_andamento' ? 'Continuar Turno' : 'Visualizar'}
                    </button>
                    {c.status === 'em_andamento' && (
                      <button
                        type="button"
                        disabled={finalizing}
                        onClick={() => handleOpenFinalizeModal(c)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-semibold text-emerald-300"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Finalizar
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={generatingShare}
                      onClick={() => handleOpenSendChecklist(c)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-xs font-semibold text-sky-300"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Enviar Checklist
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingChecklist(c)}
                      aria-label="Excluir checklist"
                      className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal de Confirmação para Finalizar Turno */}
      {confirmFinalizeModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl bg-[#131B2E] border border-slate-700 p-6 space-y-4">
            <h2 className="text-lg font-bold text-slate-50">Finalizar Checklist do Turno</h2>
            <div className="rounded-lg bg-[#090D16] border border-slate-800 p-4 space-y-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-400">Placa:</span>
                {header.placa.trim().length >= 3 ? (
                  <span className="font-mono font-semibold text-slate-100">{header.placa}</span>
                ) : (
                  <input
                    type="text"
                    maxLength={CHECKLIST_LIMITS.placaMax}
                    value={header.placa}
                    onChange={(e) =>
                      setHeader((prev) => ({ ...prev, placa: e.target.value.toUpperCase() }))
                    }
                    placeholder="Opcional (ex: ABC-1D23)"
                    className="w-44 px-2.5 py-1.5 rounded-md bg-[#131B2E] border border-slate-700 font-mono uppercase text-xs text-slate-100 focus:outline-none focus:border-sky-400"
                  />
                )}
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Km Inicial:</span>
                <span className="font-mono tabular-nums text-slate-100">
                  {header.kmInicial.trim() !== '' ? `${header.kmInicial} km` : '0 km'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="modal-km-final" className="text-slate-400">
                  Km Final (opcional):
                </label>
                <input
                  id="modal-km-final"
                  type="number"
                  min={0}
                  max={CHECKLIST_LIMITS.kmMax}
                  value={header.kmFinal}
                  onChange={(e) =>
                    setHeader((prev) => ({ ...prev, kmFinal: e.target.value }))
                  }
                  placeholder="Opcional"
                  className={`w-36 px-2.5 py-1.5 rounded-md bg-[#131B2E] border font-mono tabular-nums text-xs text-slate-100 text-right focus:outline-none ${
                    kmInvalidOrder
                      ? 'border-rose-500 focus:border-rose-400'
                      : 'border-slate-700 focus:border-sky-400'
                  }`}
                />
              </div>
              {kmInvalidOrder && (
                <p className="text-xs text-rose-300">
                  O Km final não pode ser menor que o Km inicial.
                </p>
              )}
              <div className="flex justify-between border-t border-slate-800 pt-2">
                <span className="text-slate-300 font-semibold">Total Utilizado:</span>
                <span className="font-mono font-bold tabular-nums text-emerald-400">
                  {computedTotalKm !== null ? `${computedTotalKm} km` : 'Não informado'}
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-400">
              Após finalizar, o checklist será concluído, travado para edições e ficará disponível
              no histórico para envio em PDF.
            </p>
            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                disabled={finalizing}
                onClick={() => {
                  setConfirmFinalizeModal(false);
                  setFinalizeTargetChecklist(null);
                }}
                className="px-4 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-slate-200 text-sm font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={finalizing || kmInvalidOrder}
                onClick={handleConfirmFinalize}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold disabled:opacity-50"
              >
                {finalizing ? 'Finalizando...' : 'Confirmar e Finalizar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Enviar Checklist (PDF + Compartilhamento) */}
      {shareModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl bg-[#131B2E] border border-slate-700 p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-50">Enviar Checklist</h2>
                <p className="text-xs font-mono text-slate-400 mt-0.5">{shareModal.fileName}</p>
              </div>
              <button
                type="button"
                onClick={() => setShareModal(null)}
                aria-label="Fechar janela"
                className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {shareFeedback && (
              <div className="rounded-lg bg-sky-500/10 border border-sky-500/30 p-3 text-xs text-sky-200">
                {shareFeedback}
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={async () => {
                  const res = await shareChecklistPackage(
                    shareModal.checklist,
                    shareModal.blob,
                    shareModal.fileName,
                  );
                  setShareFeedback(
                    res === 'shared'
                      ? 'Compartilhamento acionado.'
                      : 'PDF baixado para o dispositivo para envio manual.',
                  );
                }}
                className="w-full py-3 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2"
              >
                <Share2 className="w-4 h-4" />
                Compartilhar PDF (WhatsApp, E-mail...)
              </button>

              <button
                type="button"
                onClick={() => {
                  const url = URL.createObjectURL(shareModal.blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = shareModal.fileName;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                  setShareFeedback(`Arquivo ${shareModal.fileName} baixado.`);
                }}
                className="w-full py-2.5 px-4 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-slate-100 font-medium text-sm flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Baixar PDF do Turno
              </button>

              <button
                type="button"
                onClick={async () => {
                  const text = buildChecklistShareSummary(shareModal.checklist);
                  await navigator.clipboard.writeText(text);
                  setCopiedSummary(true);
                  setTimeout(() => setCopiedSummary(false), 2500);
                }}
                className="w-full py-2.5 px-4 rounded-lg bg-transparent hover:bg-slate-800/70 border border-slate-800 text-slate-300 font-medium text-sm flex items-center justify-center gap-2"
              >
                {copiedSummary ? (
                  <Check className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                {copiedSummary ? 'Resumo copiado!' : 'Copiar resumo completo do turno'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Excluir Checklist */}
      {deletingChecklist && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl bg-[#131B2E] border border-slate-700 p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-lg font-bold text-slate-50">Excluir checklist do turno?</h2>
            </div>
            <p className="text-sm text-slate-300">
              O registro de {formatBrDate(deletingChecklist.data)} ({deletingChecklist.veiculo.placa})
              e todas as fotos vinculadas serão removidos permanentemente.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeletingChecklist(null)}
                className="px-4 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-slate-200 text-sm font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteChecklistFromHistory}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold"
              >
                Confirmar Exclusão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox de Foto */}
      {previewFoto && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-4xl flex items-center justify-between pb-3 text-slate-200">
            <p className="text-sm font-semibold truncate">{previewFoto.title}</p>
            <button
              type="button"
              onClick={() => setPreviewFoto(null)}
              aria-label="Fechar foto"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="w-full max-w-4xl max-h-[82vh] flex items-center justify-center bg-black rounded-xl border border-slate-800 overflow-hidden">
            <img
              src={previewFoto.url}
              alt={previewFoto.title}
              referrerPolicy="no-referrer"
              className="max-h-[80vh] w-auto object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import {
  Save,
  FileDown,
  Trash2,
  Eraser,
  Zap,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  UserPlus,
  Truck,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  BLUEPRINT_PATTERNS,
  CATEGORIAS_RO,
  CATEGORIAS_RPO,
  Criticidade,
  MidiaAnexada,
  Ocorrencia,
  OcorrenciaFormData,
  PendingMediaFile,
  PessoaEnvolvida,
  StatusOcorrencia,
  TipoOcorrencia,
  TURNOS_PADRAO,
  VeiculoEnvolvido,
  VinculoPessoa,
} from '../types/ocorrencia';
import { getTemplatesForTipo, mergeTemplateText, QuickTemplate } from '../data/templates';
import {
  createOcorrenciaWithMedia,
  formatDateTimeLocalInput,
  generateNextProtocolo,
  updateOcorrenciaWithMedia,
} from '../services/ocorrenciaService';
import { generateOcorrenciaPdfBlob } from '../services/pdfService';
import { MediaManager } from './MediaManager';
import { PdfActionModal } from './PdfActionModal';

interface OcorrenciaFormProps {
  existingOcorrencias: Ocorrencia[];
  editingOcorrencia: Ocorrencia | null;
  defaultResponsavel: string;
  onCancel: () => void;
  onSaved: (saved: Ocorrencia) => void;
}

export const OcorrenciaForm: React.FC<OcorrenciaFormProps> = ({
  existingOcorrencias,
  editingOcorrencia,
  defaultResponsavel,
  onCancel,
  onSaved,
}) => {
  const isEditing = Boolean(editingOcorrencia);

  const buildInitialForm = (): OcorrenciaFormData => {
    if (editingOcorrencia) {
      return {
        protocolo: editingOcorrencia.protocolo,
        tipo: editingOcorrencia.tipo,
        categoria: editingOcorrencia.categoria,
        criticidade: editingOcorrencia.criticidade,
        status: editingOcorrencia.status,
        dataHoraFato: editingOcorrencia.dataHoraFato,
        dataHoraRegistro: editingOcorrencia.dataHoraRegistro,
        local: editingOcorrencia.local,
        turno: editingOcorrencia.turno,
        responsavel: editingOcorrencia.responsavel,
        oQueAconteceu: editingOcorrencia.oQueAconteceu,
        possivelRisco: editingOcorrencia.possivelRisco,
        oQueFoiFeito: editingOcorrencia.oQueFoiFeito,
        desfechoPendencias: editingOcorrencia.desfechoPendencias,
        envolvidosPessoas: editingOcorrencia.envolvidosPessoas.map((p) => ({ ...p })),
        envolvidosVeiculos: editingOcorrencia.envolvidosVeiculos.map((v) => ({ ...v })),
        midias: editingOcorrencia.midias.map((m) => ({ ...m })),
      };
    }

    const nowStr = formatDateTimeLocalInput();
    const hour = new Date().getHours();
    const autoTurno = hour >= 6 && hour < 18 ? TURNOS_PADRAO[0] : TURNOS_PADRAO[1];

    return {
      protocolo: generateNextProtocolo(existingOcorrencias, TipoOcorrencia.RPO),
      tipo: TipoOcorrencia.RPO,
      categoria: CATEGORIAS_RPO[0],
      criticidade: Criticidade.MEDIA,
      status: StatusOcorrencia.ABERTA,
      dataHoraFato: nowStr,
      dataHoraRegistro: nowStr,
      local: '',
      turno: autoTurno,
      responsavel: defaultResponsavel,
      oQueAconteceu: '',
      possivelRisco: '',
      oQueFoiFeito: '',
      desfechoPendencias: '',
      envolvidosPessoas: [],
      envolvidosVeiculos: [],
      midias: [],
    };
  };

  const [form, setForm] = useState<OcorrenciaFormData>(buildInitialForm);
  const [pendingFiles, setPendingFiles] = useState<PendingMediaFile[]>([]);
  const [removedMidias, setRemovedMidias] = useState<MidiaAnexada[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);
  const [pdfModal, setPdfModal] = useState<{ blob: Blob; fileName: string } | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  // Atualiza protocolo automático ao alternar entre R.P.O e R.O em novo registro
  const handleTipoChange = (newTipo: TipoOcorrencia) => {
    setForm((prev) => {
      const nextCategories = newTipo === TipoOcorrencia.RPO ? CATEGORIAS_RPO : CATEGORIAS_RO;
      const nextProtocolo = isEditing
        ? prev.protocolo.replace(/^(RPO|RO)-/, newTipo === TipoOcorrencia.RPO ? 'RPO-' : 'RO-')
        : generateNextProtocolo(existingOcorrencias, newTipo);

      return {
        ...prev,
        tipo: newTipo,
        protocolo: nextProtocolo,
        categoria: nextCategories.includes(prev.categoria) ? prev.categoria : nextCategories[0],
      };
    });
    setTemplateNotice(null);
  };

  // Libera objectURLs ao desmontar
  useEffect(() => {
    return () => {
      pendingFiles.forEach((f) => URL.revokeObjectURL(f.previewUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleApplyTemplate = (tpl: QuickTemplate) => {
    setForm((prev) => {
      const hadManualText =
        prev.oQueAconteceu.trim().length > 0 ||
        prev.oQueFoiFeito.trim().length > 0 ||
        prev.desfechoPendencias.trim().length > 0 ||
        (prev.tipo === TipoOcorrencia.RPO && prev.possivelRisco.trim().length > 0);

      setTemplateNotice(
        hadManualText
          ? `Modelo "${tpl.label}" inserido preservando o texto já digitado.`
          : `Modelo "${tpl.label}" preenchido nos campos descritivos.`,
      );

      return {
        ...prev,
        categoria: tpl.categoriaSugerida,
        oQueAconteceu: mergeTemplateText(prev.oQueAconteceu, tpl.oQueAconteceu),
        possivelRisco:
          prev.tipo === TipoOcorrencia.RPO && tpl.possivelRisco
            ? mergeTemplateText(prev.possivelRisco, tpl.possivelRisco)
            : prev.possivelRisco,
        oQueFoiFeito: mergeTemplateText(prev.oQueFoiFeito, tpl.oQueFoiFeito),
        desfechoPendencias: mergeTemplateText(prev.desfechoPendencias, tpl.desfechoPendencias),
      };
    });
  };

  const handleClearNarrativeFields = () => {
    setForm((prev) => ({
      ...prev,
      oQueAconteceu: '',
      possivelRisco: '',
      oQueFoiFeito: '',
      desfechoPendencias: '',
    }));
    setTemplateNotice('Campos descritivos limpos.');
  };

  const handleAddPessoa = () => {
    if (form.envolvidosPessoas.length >= BLUEPRINT_LIMITS.pessoasMax) return;
    const nova: PessoaEnvolvida = {
      id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      nome: '',
      documentoOuFuncao: '',
      vinculo: VinculoPessoa.FUNCIONARIO,
    };
    setForm((prev) => ({ ...prev, envolvidosPessoas: [...prev.envolvidosPessoas, nova] }));
  };

  const handleUpdatePessoa = (id: string, patch: Partial<PessoaEnvolvida>) => {
    setForm((prev) => ({
      ...prev,
      envolvidosPessoas: prev.envolvidosPessoas.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const handleRemovePessoa = (id: string) => {
    setForm((prev) => ({
      ...prev,
      envolvidosPessoas: prev.envolvidosPessoas.filter((p) => p.id !== id),
    }));
  };

  const handleAddVeiculo = () => {
    if (form.envolvidosVeiculos.length >= BLUEPRINT_LIMITS.veiculosMax) return;
    const novo: VeiculoEnvolvido = {
      id: `v_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      placa: '',
      modelo: '',
      cor: '',
      transportadora: '',
    };
    setForm((prev) => ({ ...prev, envolvidosVeiculos: [...prev.envolvidosVeiculos, novo] }));
  };

  const handleUpdateVeiculo = (id: string, patch: Partial<VeiculoEnvolvido>) => {
    setForm((prev) => ({
      ...prev,
      envolvidosVeiculos: prev.envolvidosVeiculos.map((v) => (v.id === id ? { ...v, ...patch } : v)),
    }));
  };

  const handleRemoveVeiculo = (id: string) => {
    setForm((prev) => ({
      ...prev,
      envolvidosVeiculos: prev.envolvidosVeiculos.filter((v) => v.id !== id),
    }));
  };

  const validateBeforeSubmit = (): string | null => {
    if (!BLUEPRINT_PATTERNS.protocolo.test(form.protocolo.trim().toUpperCase())) {
      return 'Protocolo inválido. Use o padrão RPO-AAAA-NNN ou RO-AAAA-NNN (ex: RPO-2026-001).';
    }
    if (!form.dataHoraFato || !form.dataHoraRegistro) {
      return 'Informe a data/hora do fato e a data/hora do registro.';
    }
    if (!form.local.trim()) {
      return 'Informe o Local / Setor / Posto da ocorrência.';
    }
    if (!form.responsavel.trim()) {
      return 'Informe o responsável pelo registro.';
    }
    if (!form.oQueAconteceu.trim()) {
      return form.tipo === TipoOcorrencia.RPO
        ? 'Descreva o que foi constatado.'
        : 'Descreva o que aconteceu.';
    }
    if (!form.oQueFoiFeito.trim()) {
      return 'Descreva as providências adotadas (o que foi feito).';
    }
    const invalidPessoa = form.envolvidosPessoas.some(
      (p) => (p.documentoOuFuncao.trim() && !p.nome.trim()),
    );
    if (invalidPessoa) {
      return 'Preencha o nome de todas as pessoas adicionadas ou remova linhas vazias.';
    }
    const invalidVeiculo = form.envolvidosVeiculos.some(
      (v) => (v.modelo.trim() || v.cor.trim() || v.transportadora.trim()) && !v.placa.trim(),
    );
    if (invalidVeiculo) {
      return 'Informe a placa de todos os veículos adicionados ou remova linhas vazias.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const validationError = validateBeforeSubmit();
    if (validationError) {
      setErrorMsg(validationError);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSaving(true);
    try {
      const progressCb = (idx: number, total: number, pct: number) => {
        setUploadStatus(`Enviando mídia ${idx + 1} de ${total} (${pct}%)...`);
      };

      const saved = editingOcorrencia
        ? await updateOcorrenciaWithMedia(
            editingOcorrencia.id,
            form,
            pendingFiles,
            removedMidias,
            progressCb,
          )
        : await createOcorrenciaWithMedia(form, pendingFiles, progressCb);

      onSaved(saved);
    } catch (err) {
      setErrorMsg((err as Error)?.message || 'Não foi possível salvar a ocorrência.');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
      setUploadStatus(null);
    }
  };

  const handleGeneratePdf = async () => {
    setErrorMsg(null);
    setGeneratingPdf(true);
    try {
      const { blob, fileName } = await generateOcorrenciaPdfBlob({
        ocorrencia: {
          userId: editingOcorrencia?.userId || '',
          ...form,
        },
        pendingFiles,
      });
      setPdfModal({ blob, fileName });
    } catch (err) {
      setErrorMsg((err as Error)?.message || 'Falha ao gerar PDF da ocorrência.');
    } finally {
      setGeneratingPdf(false);
    }
  };

  const isRPO = form.tipo === TipoOcorrencia.RPO;
  const templates = getTemplatesForTipo(form.tipo);
  const categorias = isRPO ? CATEGORIAS_RPO : CATEGORIAS_RO;

  return (
    <form onSubmit={handleSubmit} className="space-y-8 pb-12">
      {/* Cabeçalho da Tela de Formulário */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Voltar ao histórico"
            className="p-2.5 rounded-lg bg-[#131B2E] hover:bg-slate-800 border border-slate-700 text-slate-200 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-50">
              {isEditing ? `Editar ${form.protocolo}` : 'Nova Ocorrência Operacional'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400">
              {isRPO
                ? 'Relatório Preventivo de Ocorrências (R.P.O)'
                : 'Relatório de Ocorrências (R.O)'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-xs text-slate-400">Protocolo</span>
          <input
            type="text"
            aria-label="Número do protocolo"
            value={form.protocolo}
            maxLength={BLUEPRINT_LIMITS.protocoloMax}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, protocolo: e.target.value.toUpperCase() }))
            }
            className="w-36 px-3 py-1.5 rounded-lg bg-[#090D16] border border-slate-700 font-mono text-sm font-semibold text-sky-400 tabular-nums text-center focus:outline-none focus:border-sky-400"
          />
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/40 p-4 flex items-start gap-3 text-sm text-rose-200">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Seletor de Tipo (R.P.O vs R.O) */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-200">Tipo de Registro</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => handleTipoChange(TipoOcorrencia.RPO)}
            className={`text-left p-4 rounded-xl border transition-colors ${
              isRPO
                ? 'bg-amber-500/12 border-amber-400 text-slate-50'
                : 'bg-[#131B2E] border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-bold text-base">
                R.P.O — Relatório Preventivo
              </span>
              <span
                className={`text-xs font-mono font-semibold ${
                  isRPO ? 'text-amber-300' : 'text-slate-500'
                }`}
              >
                PREVENTIVO
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Rondas, falhas de iluminação, portões, travas, cercas e condições inseguras antes de
              virar incidente.
            </p>
          </button>

          <button
            type="button"
            onClick={() => handleTipoChange(TipoOcorrencia.RO)}
            className={`text-left p-4 rounded-xl border transition-colors ${
              !isRPO
                ? 'bg-rose-500/12 border-rose-400 text-slate-50'
                : 'bg-[#131B2E] border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display font-bold text-base">
                R.O — Relatório de Ocorrência
              </span>
              <span
                className={`text-xs font-mono font-semibold ${
                  !isRPO ? 'text-rose-300' : 'text-slate-500'
                }`}
              >
                OCORRÊNCIA
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Divergência de balança/lacre, colisões, avarias, acesso não autorizado ou eventos que
              exigem tratativa.
            </p>
          </button>
        </div>
      </section>

      {/* Botões de Preenchimento Rápido */}
      <section className="rounded-xl bg-[#131B2E] border border-slate-800 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Preenchimento Rápido ({form.tipo})
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Insere textos-base sem apagar o que já foi digitado manualmente
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => handleApplyTemplate(tpl)}
              className="px-3.5 py-2.5 rounded-lg bg-[#090D16] hover:bg-sky-500/15 border border-slate-700 hover:border-sky-400 text-slate-100 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              {tpl.label}
            </button>
          ))}

          <button
            type="button"
            onClick={handleClearNarrativeFields}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-200 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
          >
            <Eraser className="w-3.5 h-3.5" />
            Limpar Campos de Texto
          </button>
        </div>

        {templateNotice && (
          <div className="flex items-center gap-2 text-xs text-emerald-300 pt-1">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{templateNotice}</span>
          </div>
        )}
      </section>

      {/* Dados Gerais e Classificação */}
      <section className="space-y-4 border-t border-slate-800 pt-6">
        <h2 className="text-base font-semibold text-slate-100">
          Cabeçalho e Classificação
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="occ-fato" className="block text-xs font-medium text-slate-300">
              Data e Hora do Fato *
            </label>
            <input
              id="occ-fato"
              type="datetime-local"
              required
              value={form.dataHoraFato}
              onChange={(e) => setForm((prev) => ({ ...prev, dataHoraFato: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 text-sm font-mono tabular-nums focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="occ-registro" className="block text-xs font-medium text-slate-300">
              Data e Hora do Registro *
            </label>
            <input
              id="occ-registro"
              type="datetime-local"
              required
              value={form.dataHoraRegistro}
              onChange={(e) => setForm((prev) => ({ ...prev, dataHoraRegistro: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 text-sm font-mono tabular-nums focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="occ-turno" className="block text-xs font-medium text-slate-300">
              Turno *
            </label>
            <select
              id="occ-turno"
              value={form.turno}
              onChange={(e) => setForm((prev) => ({ ...prev, turno: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-sky-400"
            >
              {TURNOS_PADRAO.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5 sm:col-span-2 lg:col-span-2">
            <label htmlFor="occ-local" className="block text-xs font-medium text-slate-300">
              Local / Setor / Posto *
            </label>
            <input
              id="occ-local"
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.localMax}
              value={form.local}
              onChange={(e) => setForm((prev) => ({ ...prev, local: e.target.value }))}
              placeholder="Ex: Portaria Principal, Balança 02, Pátio de Manobras Sul"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 placeholder:text-slate-500 text-sm focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="occ-resp" className="block text-xs font-medium text-slate-300">
              Responsável pelo Registro *
            </label>
            <input
              id="occ-resp"
              type="text"
              required
              maxLength={BLUEPRINT_LIMITS.responsavelMax}
              value={form.responsavel}
              onChange={(e) => setForm((prev) => ({ ...prev, responsavel: e.target.value }))}
              placeholder="Nome do vigilante / porteiro / operador"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 placeholder:text-slate-500 text-sm focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="occ-cat" className="block text-xs font-medium text-slate-300">
              Categoria *
            </label>
            <select
              id="occ-cat"
              value={form.categoria}
              onChange={(e) => setForm((prev) => ({ ...prev, categoria: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-sky-400"
            >
              {categorias.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="occ-crit" className="block text-xs font-medium text-slate-300">
              Criticidade *
            </label>
            <select
              id="occ-crit"
              value={form.criticidade}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, criticidade: e.target.value as Criticidade }))
              }
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-sky-400"
            >
              {Object.values(Criticidade).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="occ-status" className="block text-xs font-medium text-slate-300">
              Status *
            </label>
            <select
              id="occ-status"
              value={form.status}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, status: e.target.value as StatusOcorrencia }))
              }
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-sky-400"
            >
              {Object.values(StatusOcorrencia).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Relato e Ações */}
      <section className="space-y-4 border-t border-slate-800 pt-6">
        <h2 className="text-base font-semibold text-slate-100">Relato e Ações</h2>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="occ-oque" className="block text-xs font-medium text-slate-200">
              {isRPO ? 'O que foi constatado *' : 'O que aconteceu *'}
            </label>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {form.oQueAconteceu.length}/{BLUEPRINT_LIMITS.oQueAconteceuMax}
            </span>
          </div>
          <textarea
            id="occ-oque"
            required
            rows={4}
            maxLength={BLUEPRINT_LIMITS.oQueAconteceuMax}
            value={form.oQueAconteceu}
            onChange={(e) => setForm((prev) => ({ ...prev, oQueAconteceu: e.target.value }))}
            placeholder={
              isRPO
                ? 'Descreva a condição identificada durante a ronda ou inspeção preventiva...'
                : 'Descreva objetivamente os fatos ocorridos...'
            }
            className="w-full px-3.5 py-3 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 placeholder:text-slate-500 text-sm leading-relaxed focus:outline-none focus:border-sky-400"
          />
        </div>

        {isRPO && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="occ-risco" className="block text-xs font-medium text-slate-200">
                Possível risco envolvido
              </label>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {form.possivelRisco.length}/{BLUEPRINT_LIMITS.possivelRiscoMax}
              </span>
            </div>
            <textarea
              id="occ-risco"
              rows={3}
              maxLength={BLUEPRINT_LIMITS.possivelRiscoMax}
              value={form.possivelRisco}
              onChange={(e) => setForm((prev) => ({ ...prev, possivelRisco: e.target.value }))}
              placeholder="Descreva os possíveis riscos caso a condição não seja corrigida..."
              className="w-full px-3.5 py-3 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 placeholder:text-slate-500 text-sm leading-relaxed focus:outline-none focus:border-sky-400"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="occ-feito" className="block text-xs font-medium text-slate-200">
              O que foi feito (Providências adotadas) *
            </label>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {form.oQueFoiFeito.length}/{BLUEPRINT_LIMITS.oQueFoiFeitoMax}
            </span>
          </div>
          <textarea
            id="occ-feito"
            required
            rows={4}
            maxLength={BLUEPRINT_LIMITS.oQueFoiFeitoMax}
            value={form.oQueFoiFeito}
            onChange={(e) => setForm((prev) => ({ ...prev, oQueFoiFeito: e.target.value }))}
            placeholder="Descreva as medidas imediatas tomadas, contatos realizados e contenções..."
            className="w-full px-3.5 py-3 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 placeholder:text-slate-500 text-sm leading-relaxed focus:outline-none focus:border-sky-400"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="occ-desfecho" className="block text-xs font-medium text-slate-200">
              {isRPO ? 'Pendência / Recomendação' : 'Desfecho / Pendências'}
            </label>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {form.desfechoPendencias.length}/{BLUEPRINT_LIMITS.desfechoPendenciasMax}
            </span>
          </div>
          <textarea
            id="occ-desfecho"
            rows={3}
            maxLength={BLUEPRINT_LIMITS.desfechoPendenciasMax}
            value={form.desfechoPendencias}
            onChange={(e) => setForm((prev) => ({ ...prev, desfechoPendencias: e.target.value }))}
            placeholder="Informe o desfecho atual, responsáveis acionados ou pendências para o próximo turno..."
            className="w-full px-3.5 py-3 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 placeholder:text-slate-500 text-sm leading-relaxed focus:outline-none focus:border-sky-400"
          />
        </div>
      </section>

      {/* Envolvidos: Pessoas e Veículos */}
      <section className="space-y-6 border-t border-slate-800 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Envolvidos</h2>
            <p className="text-xs text-slate-400">
              Adicione pessoas (funcionários, visitantes, motoristas, terceiros) e veículos.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddPessoa}
              disabled={form.envolvidosPessoas.length >= BLUEPRINT_LIMITS.pessoasMax}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#131B2E] hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4 text-sky-400" />
              Adicionar Pessoa
            </button>
            <button
              type="button"
              onClick={handleAddVeiculo}
              disabled={form.envolvidosVeiculos.length >= BLUEPRINT_LIMITS.veiculosMax}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#131B2E] hover:bg-slate-800 border border-slate-700 text-slate-100 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Truck className="w-4 h-4 text-amber-400" />
              Adicionar Veículo
            </button>
          </div>
        </div>

        {/* Lista de Pessoas */}
        {form.envolvidosPessoas.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-300">
              Pessoas ({form.envolvidosPessoas.length})
            </h3>
            <div className="space-y-2.5">
              {form.envolvidosPessoas.map((p) => (
                <div
                  key={p.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3 rounded-xl bg-[#131B2E] border border-slate-800 items-center"
                >
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.pessoaNomeMax}
                    value={p.nome}
                    onChange={(e) => handleUpdatePessoa(p.id, { nome: e.target.value })}
                    placeholder="Nome completo *"
                    className="sm:col-span-4 px-3 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.pessoaDocMax}
                    value={p.documentoOuFuncao}
                    onChange={(e) =>
                      handleUpdatePessoa(p.id, { documentoOuFuncao: e.target.value })
                    }
                    placeholder="Documento / CPF / Função"
                    className="sm:col-span-4 px-3 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <select
                    value={p.vinculo}
                    onChange={(e) =>
                      handleUpdatePessoa(p.id, { vinculo: e.target.value as VinculoPessoa })
                    }
                    className="sm:col-span-3 px-3 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-sm text-slate-100 focus:outline-none focus:border-sky-400"
                  >
                    {Object.values(VinculoPessoa).map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemovePessoa(p.id)}
                      aria-label="Remover pessoa"
                      className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/15 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Lista de Veículos */}
        {form.envolvidosVeiculos.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-300">
              Veículos ({form.envolvidosVeiculos.length})
            </h3>
            <div className="space-y-2.5">
              {form.envolvidosVeiculos.map((v) => (
                <div
                  key={v.id}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3 rounded-xl bg-[#131B2E] border border-slate-800 items-center"
                >
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.veiculoPlacaMax}
                    value={v.placa}
                    onChange={(e) =>
                      handleUpdateVeiculo(v.id, { placa: e.target.value.toUpperCase() })
                    }
                    placeholder="Placa (ex: ABC1D23) *"
                    className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-sm font-mono uppercase text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.veiculoModeloMax}
                    value={v.modelo}
                    onChange={(e) => handleUpdateVeiculo(v.id, { modelo: e.target.value })}
                    placeholder="Modelo (ex: Volvo FH / Carreta)"
                    className="sm:col-span-3 px-3 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.veiculoCorMax}
                    value={v.cor}
                    onChange={(e) => handleUpdateVeiculo(v.id, { cor: e.target.value })}
                    placeholder="Cor"
                    className="sm:col-span-2 px-3 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.veiculoTransportadoraMax}
                    value={v.transportadora}
                    onChange={(e) =>
                      handleUpdateVeiculo(v.id, { transportadora: e.target.value })
                    }
                    placeholder="Transportadora / Empresa"
                    className="sm:col-span-4 px-3 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveVeiculo(v.id)}
                      aria-label="Remover veículo"
                      className="p-2 rounded-lg text-rose-400 hover:bg-rose-500/15 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Fotos e Vídeos */}
      <section className="border-t border-slate-800 pt-6">
        <MediaManager
          savedMidias={form.midias}
          pendingFiles={pendingFiles}
          disabled={saving}
          onAddFiles={(files) => setPendingFiles((prev) => [...prev, ...files])}
          onUpdatePendingLegenda={(id, legenda) =>
            setPendingFiles((prev) => prev.map((p) => (p.id === id ? { ...p, legenda } : p)))
          }
          onRemovePending={(id) => {
            setPendingFiles((prev) => {
              const target = prev.find((p) => p.id === id);
              if (target) URL.revokeObjectURL(target.previewUrl);
              return prev.filter((p) => p.id !== id);
            });
          }}
          onUpdateSavedLegenda={(id, legenda) =>
            setForm((prev) => ({
              ...prev,
              midias: prev.midias.map((m) => (m.id === id ? { ...m, legenda } : m)),
            }))
          }
          onRemoveSaved={(media) => {
            setRemovedMidias((prev) => [...prev, media]);
            setForm((prev) => ({
              ...prev,
              midias: prev.midias.filter((m) => m.id !== media.id),
            }));
          }}
        />
      </section>

      {/* Ações Finais */}
      <section className="border-t border-slate-800 pt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="text-xs text-slate-400">
          {uploadStatus ? (
            <span className="text-sky-300 font-medium">{uploadStatus}</span>
          ) : (
            <span>Os registros e anexos ficam vinculados com segurança à sua conta.</span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="px-4 py-3 rounded-lg bg-[#131B2E] hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-sm transition-colors whitespace-nowrap"
          >
            Cancelar
          </button>

          <button
            type="button"
            disabled={saving || generatingPdf}
            onClick={handleGeneratePdf}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#131B2E] hover:bg-slate-800 border border-sky-500/40 text-sky-300 font-semibold text-sm transition-colors whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            {generatingPdf ? 'Gerando PDF...' : 'Gerar e Compartilhar PDF'}
          </button>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            {saving
              ? 'Salvando...'
              : isEditing
                ? 'Salvar Alterações'
                : 'Salvar Ocorrência'}
          </button>
        </div>
      </section>

      {pdfModal && (
        <PdfActionModal
          blob={pdfModal.blob}
          fileName={pdfModal.fileName}
          ocorrencia={{
            protocolo: form.protocolo,
            tipo: form.tipo,
            local: form.local,
            criticidade: form.criticidade,
            responsavel: form.responsavel,
            dataHoraFato: form.dataHoraFato,
            oQueAconteceu: form.oQueAconteceu,
            oQueFoiFeito: form.oQueFoiFeito,
          }}
          onClose={() => setPdfModal(null)}
        />
      )}
    </form>
  );
};

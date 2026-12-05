import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  FileDown,
  Eye,
  Edit3,
  Trash2,
  X,
  AlertTriangle,
  ClipboardList,
} from 'lucide-react';
import {
  Criticidade,
  Ocorrencia,
  StatusOcorrencia,
  TipoOcorrencia,
} from '../types/ocorrencia';
import { deleteOcorrenciaAndMedia } from '../services/ocorrenciaService';
import { generateOcorrenciaPdfBlob } from '../services/pdfService';
import { PdfActionModal } from './PdfActionModal';

interface OcorrenciaHistoryProps {
  ocorrencias: Ocorrencia[];
  loading: boolean;
  onCreateNew: () => void;
  onView: (occ: Ocorrencia) => void;
  onEdit: (occ: Ocorrencia) => void;
}

function formatShortDateTime(isoLocal: string): string {
  if (!isoLocal) return '—';
  const [d, t] = isoLocal.split('T');
  if (!d) return isoLocal;
  const [y, m, day] = d.split('-');
  if (!y || !m || !day) return isoLocal;
  return `${day}/${m}/${y} ${t ? t.slice(0, 5) : ''}`;
}

function criticidadeColor(c: Criticidade): string {
  switch (c) {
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

function statusColor(s: StatusOcorrencia): string {
  switch (s) {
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

export const OcorrenciaHistory: React.FC<OcorrenciaHistoryProps> = ({
  ocorrencias,
  loading,
  onCreateNew,
  onView,
  onEdit,
}) => {
  const [keyword, setKeyword] = useState('');
  const [tipoFilter, setTipoFilter] = useState<'TODOS' | TipoOcorrencia>('TODOS');
  const [criticidadeFilter, setCriticidadeFilter] = useState<'TODAS' | Criticidade>('TODAS');
  const [statusFilter, setStatusFilter] = useState<'TODOS' | StatusOcorrencia>('TODOS');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [occToDelete, setOccToDelete] = useState<Ocorrencia | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pdfState, setPdfState] = useState<{
    blob: Blob;
    fileName: string;
    ocorrencia: Ocorrencia;
  } | null>(null);
  const [pdfLoadingId, setPdfLoadingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const stats = useMemo(() => {
    let rpo = 0;
    let ro = 0;
    let abertasOuCriticas = 0;
    for (const o of ocorrencias) {
      if (o.tipo === TipoOcorrencia.RPO) rpo++;
      else ro++;
      if (o.status !== StatusOcorrencia.CONCLUIDA || o.criticidade === Criticidade.CRITICA) {
        abertasOuCriticas++;
      }
    }
    return {
      total: ocorrencias.length,
      rpo,
      ro,
      abertasOuCriticas,
    };
  }, [ocorrencias]);

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return ocorrencias.filter((o) => {
      if (tipoFilter !== 'TODOS' && o.tipo !== tipoFilter) return false;
      if (criticidadeFilter !== 'TODAS' && o.criticidade !== criticidadeFilter) return false;
      if (statusFilter !== 'TODOS' && o.status !== statusFilter) return false;

      const fatoDate = (o.dataHoraFato || '').slice(0, 10);
      if (dateFrom && fatoDate && fatoDate < dateFrom) return false;
      if (dateTo && fatoDate && fatoDate > dateTo) return false;

      if (q) {
        const haystack = [
          o.protocolo,
          o.local,
          o.categoria,
          o.responsavel,
          o.oQueAconteceu,
          o.oQueFoiFeito,
          o.desfechoPendencias,
          ...o.envolvidosPessoas.map((p) => `${p.nome} ${p.documentoOuFuncao}`),
          ...o.envolvidosVeiculos.map((v) => `${v.placa} ${v.modelo} ${v.transportadora}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [ocorrencias, keyword, tipoFilter, criticidadeFilter, statusFilter, dateFrom, dateTo]);

  const hasActiveFilters =
    keyword.trim().length > 0 ||
    tipoFilter !== 'TODOS' ||
    criticidadeFilter !== 'TODAS' ||
    statusFilter !== 'TODOS' ||
    dateFrom !== '' ||
    dateTo !== '';

  const clearFilters = () => {
    setKeyword('');
    setTipoFilter('TODOS');
    setCriticidadeFilter('TODAS');
    setStatusFilter('TODOS');
    setDateFrom('');
    setDateTo('');
  };

  const handleQuickPdf = async (occ: Ocorrencia) => {
    setActionError(null);
    setPdfLoadingId(occ.id);
    try {
      const { blob, fileName } = await generateOcorrenciaPdfBlob({ ocorrencia: occ });
      setPdfState({ blob, fileName, ocorrencia: occ });
    } catch (err) {
      setActionError((err as Error)?.message || 'Erro ao gerar PDF.');
    } finally {
      setPdfLoadingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!occToDelete) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteOcorrenciaAndMedia(occToDelete);
      setOccToDelete(null);
    } catch (err) {
      setActionError((err as Error)?.message || 'Erro ao excluir ocorrência.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Cabeçalho da Página */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-50">
            Histórico de Ocorrências
          </h1>
          <p className="text-sm text-slate-400">
            Consulte, filtre, edite e exporte seus registros operacionais de R.P.O e R.O.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nova Ocorrência
        </button>
      </div>

      {/* Faixa de KPIs (superfície plana única, numerais tabulares) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl bg-[#131B2E] border border-slate-800 p-4">
          <span className="text-xs text-slate-400">Total Registrado</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-50 mt-1">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl bg-[#131B2E] border border-slate-800 p-4">
          <span className="text-xs text-slate-400">Preventivos (R.P.O)</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-300 mt-1">
            {stats.rpo}
          </p>
        </div>
        <div className="rounded-xl bg-[#131B2E] border border-slate-800 p-4">
          <span className="text-xs text-slate-400">Ocorrências (R.O)</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-rose-300 mt-1">
            {stats.ro}
          </p>
        </div>
        <div className="rounded-xl bg-[#131B2E] border border-slate-800 p-4">
          <span className="text-xs text-slate-400">Em Aberto / Críticas</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-sky-400 mt-1">
            {stats.abertasOuCriticas}
          </p>
        </div>
      </div>

      {/* Barra de Busca e Filtros */}
      <div className="rounded-xl bg-[#131B2E] border border-slate-800 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Buscar por protocolo, local, placa, pessoa ou palavra-chave..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-[#090D16] border border-slate-700 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#090D16] border border-slate-700 shrink-0">
            {(['TODOS', TipoOcorrencia.RPO, TipoOcorrencia.RO] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTipoFilter(t)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  tipoFilter === t
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {t === 'TODOS' ? 'Todos' : t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div className="space-y-1">
            <label className="block text-xs text-slate-400">Criticidade</label>
            <select
              value={criticidadeFilter}
              onChange={(e) =>
                setCriticidadeFilter(e.target.value as 'TODAS' | Criticidade)
              }
              className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-xs sm:text-sm text-slate-100 focus:outline-none focus:border-sky-400"
            >
              <option value="TODAS">Todas</option>
              {Object.values(Criticidade).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs text-slate-400">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'TODOS' | StatusOcorrencia)}
              className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-xs sm:text-sm text-slate-100 focus:outline-none focus:border-sky-400"
            >
              <option value="TODOS">Todos</option>
              {Object.values(StatusOcorrencia).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs text-slate-400">Data Inicial (Fato)</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-xs sm:text-sm font-mono text-slate-100 focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs text-slate-400">Data Final (Fato)</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-xs sm:text-sm font-mono text-slate-100 focus:outline-none focus:border-sky-400"
            />
          </div>

          <div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs sm:text-sm font-medium transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                Limpar filtros
              </button>
            )}
          </div>
        </div>
      </div>

      {actionError && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/40 p-4 text-sm text-rose-200">
          {actionError}
        </div>
      )}

      {/* Estados de Carregamento, Vazio ou Lista */}
      {loading ? (
        <div className="rounded-xl bg-[#131B2E] border border-slate-800 divide-y divide-slate-800">
          {[1, 2, 3].map((row) => (
            <div key={row} className="p-4 flex items-center justify-between gap-4 animate-pulse">
              <div className="space-y-2 flex-1">
                <div className="h-4 w-48 bg-slate-800 rounded" />
                <div className="h-3 w-72 bg-slate-800/80 rounded" />
              </div>
              <div className="h-8 w-28 bg-slate-800 rounded" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl bg-[#131B2E] border border-slate-800 py-14 px-6 text-center space-y-4">
          <ClipboardList className="w-10 h-10 text-slate-500 mx-auto" />
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-semibold text-slate-100">
              {ocorrencias.length === 0
                ? 'Nenhuma ocorrência registrada ainda'
                : 'Nenhum registro corresponde aos filtros aplicados'}
            </h2>
            <p className="text-sm text-slate-400">
              {ocorrencias.length === 0
                ? 'Inicie um novo R.P.O ou R.O utilizando os botões de preenchimento rápido.'
                : 'Ajuste a busca por palavra-chave, data ou status para visualizar outros registros.'}
            </p>
          </div>
          {ocorrencias.length === 0 ? (
            <button
              type="button"
              onClick={onCreateNew}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              Registrar Primeira Ocorrência
            </button>
          ) : (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-slate-200 text-sm font-medium hover:bg-slate-800"
            >
              Limpar filtros
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-[#131B2E] border border-slate-800 overflow-hidden">
          {/* Tabela Desktop */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-xs font-semibold text-slate-400 bg-[#0D1322]">
                  <th className="py-3 px-4">Protocolo / Tipo</th>
                  <th className="py-3 px-4">Local e Categoria</th>
                  <th className="py-3 px-4">Data do Fato</th>
                  <th className="py-3 px-4">Criticidade / Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-sm">
                {filtered.map((occ) => (
                  <tr
                    key={occ.id}
                    className="hover:bg-slate-800/35 transition-colors"
                  >
                    <td className="py-3.5 px-4 align-top">
                      <button
                        type="button"
                        onClick={() => onView(occ)}
                        className="text-left group"
                      >
                        <div className="font-mono font-semibold text-sky-400 group-hover:underline tabular-nums">
                          {occ.protocolo}
                        </div>
                        <div
                          className={`text-xs font-medium mt-0.5 ${
                            occ.tipo === TipoOcorrencia.RPO
                              ? 'text-amber-300'
                              : 'text-rose-300'
                          }`}
                        >
                          {occ.tipo}
                        </div>
                      </button>
                    </td>

                    <td className="py-3.5 px-4 align-top max-w-xs">
                      <p className="font-medium text-slate-100 truncate">{occ.local}</p>
                      <p className="text-xs text-slate-400 truncate mt-0.5">
                        {occ.categoria} · {occ.responsavel}
                        {occ.midias.length > 0 ? ` · ${occ.midias.length} mídia(s)` : ''}
                      </p>
                    </td>

                    <td className="py-3.5 px-4 align-top font-mono text-xs text-slate-300 tabular-nums whitespace-nowrap">
                      {formatShortDateTime(occ.dataHoraFato)}
                    </td>

                    <td className="py-3.5 px-4 align-top">
                      <div className={`text-xs font-semibold ${criticidadeColor(occ.criticidade)}`}>
                        {occ.criticidade}
                      </div>
                      <div className={`text-xs mt-0.5 ${statusColor(occ.status)}`}>
                        {occ.status}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 align-top text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onView(occ)}
                          title="Abrir registro"
                          aria-label={`Abrir ${occ.protocolo}`}
                          className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEdit(occ)}
                          title="Editar registro"
                          aria-label={`Editar ${occ.protocolo}`}
                          className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={pdfLoadingId === occ.id}
                          onClick={() => handleQuickPdf(occ)}
                          title="Gerar e Compartilhar PDF"
                          aria-label={`Gerar e Compartilhar PDF ${occ.protocolo}`}
                          className="p-2 rounded-lg text-sky-400 hover:text-sky-300 hover:bg-sky-500/10 transition-colors disabled:opacity-50"
                        >
                          <FileDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setOccToDelete(occ)}
                          title="Excluir registro"
                          aria-label={`Excluir ${occ.protocolo}`}
                          className="p-2 rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Lista Mobile */}
          <div className="md:hidden divide-y divide-slate-800">
            {filtered.map((occ) => (
              <div key={occ.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-sky-400 tabular-nums">
                        {occ.protocolo}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          occ.tipo === TipoOcorrencia.RPO ? 'text-amber-300' : 'text-rose-300'
                        }
                      >
                        {occ.tipo}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={criticidadeColor(occ.criticidade)}>{occ.criticidade}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-100 mt-1">{occ.local}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {occ.categoria} · {formatShortDateTime(occ.dataHoraFato)} ·{' '}
                      <span className={statusColor(occ.status)}>{occ.status}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onView(occ)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-xs font-medium text-slate-200"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Abrir
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(occ)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] border border-slate-700 text-xs font-medium text-slate-200"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    disabled={pdfLoadingId === occ.id}
                    onClick={() => handleQuickPdf(occ)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500/15 border border-sky-500/30 text-xs font-semibold text-sky-300"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    {pdfLoadingId === occ.id ? 'Gerando...' : 'PDF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOccToDelete(occ)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs font-medium text-rose-300 ml-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal de Exclusão */}
      {occToDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl bg-[#131B2E] border border-slate-700 p-6 space-y-4">
            <div className="flex items-center gap-3 text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-lg font-bold text-slate-50">
                Excluir {occToDelete.protocolo}?
              </h2>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed">
              Esta ação excluirá o registro e todas as mídias vinculadas no Firebase Storage.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setOccToDelete(null)}
                className="px-4 py-2 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold disabled:opacity-50"
              >
                {deleting ? 'Excluindo...' : 'Confirmar Exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}

      {pdfState && (
        <PdfActionModal
          blob={pdfState.blob}
          fileName={pdfState.fileName}
          ocorrencia={pdfState.ocorrencia}
          onClose={() => setPdfState(null)}
        />
      )}
    </div>
  );
};

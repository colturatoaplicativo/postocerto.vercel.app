import React, { useState } from 'react';
import {
  Bell,
  BellRing,
  CheckCheck,
  Eye,
  Trash2,
  ShieldAlert,
  Smartphone,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import {
  AlertaSupervisao,
  deleteAlerta,
  FcmTokenRecord,
  markAlertaAsLido,
  markAllAlertasAsLido,
  removeFcmDeviceToken,
} from '../services/alertaService';
import {
  PushSetupResult,
  registerSwAndRequestPush,
  showImmediateBrowserNotification,
} from '../lib/messaging';

interface AlertasSupervisaoPanelProps {
  userId: string;
  alertas: AlertaSupervisao[];
  fcmTokens: FcmTokenRecord[];
  onOpenOcorrencia: (ocorrenciaId: string) => void;
}

function formatTimestamp(ts?: Timestamp | Date | null): string {
  if (!ts) return 'Agora';
  const date = ts instanceof Timestamp ? ts.toDate() : ts instanceof Date ? ts : null;
  if (!date) return 'Agora';
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AlertasSupervisaoPanel: React.FC<AlertasSupervisaoPanelProps> = ({
  userId,
  alertas,
  fcmTokens,
  onOpenOcorrencia,
}) => {
  const [setupLoading, setSetupLoading] = useState(false);
  const [setupFeedback, setSetupFeedback] = useState<PushSetupResult | null>(null);
  const [testNotice, setTestNotice] = useState<string | null>(null);

  const browserPermission: NotificationPermission | 'unsupported' =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';

  const unreadCount = alertas.filter((a) => !a.lido).length;

  const handleActivatePush = async () => {
    setSetupLoading(true);
    setTestNotice(null);
    try {
      const result = await registerSwAndRequestPush(userId);
      setSetupFeedback(result);
    } finally {
      setSetupLoading(false);
    }
  };

  const handleTestNotification = async () => {
    setTestNotice(null);
    const ok = await showImmediateBrowserNotification({
      title: 'Teste de Alerta Crítico — Supervisão',
      body: 'Notificações imediatas de ocorrências com criticidade Crítica estão ativas neste navegador.',
      tag: 'sentinellog-teste-supervisao',
    });

    if (ok) {
      setTestNotice('Notificação de teste disparada no navegador.');
    } else {
      setTestNotice(
        'Ative primeiro a permissão de notificações do navegador para testar o disparo.',
      );
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-50">
            Alertas de Supervisão & FCM
          </h1>
          <p className="text-sm text-slate-400">
            Avisos imediatos no navegador e via Firebase Cloud Messaging para ocorrências de
            criticidade Crítica.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => markAllAlertasAsLido(alertas)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#131B2E] hover:bg-slate-800 border border-slate-700 text-slate-100 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <CheckCheck className="w-4 h-4 text-emerald-400" />
            Marcar todos como ciente ({unreadCount})
          </button>
        )}
      </div>

      {/* Configuração de Notificações Push (FCM + Navegador) */}
      <section className="rounded-xl bg-[#131B2E] border border-slate-800 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-sky-400" />
              <h2 className="text-base font-semibold text-slate-100">
                Recebimento de Push no Navegador / Dispositivo
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-slate-400">
              Permissão atual:{' '}
              <span
                className={`font-semibold ${
                  browserPermission === 'granted'
                    ? 'text-emerald-400'
                    : browserPermission === 'denied'
                      ? 'text-rose-400'
                      : 'text-amber-300'
                }`}
              >
                {browserPermission === 'granted'
                  ? 'Concedida'
                  : browserPermission === 'denied'
                    ? 'Bloqueada'
                    : browserPermission === 'unsupported'
                      ? 'Não suportada'
                      : 'Pendente de ativação'}
              </span>{' '}
              · Dispositivos FCM registrados:{' '}
              <span className="font-mono tabular-nums text-slate-200">{fcmTokens.length}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={setupLoading || browserPermission === 'unsupported'}
              onClick={handleActivatePush}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap"
            >
              <Bell className="w-4 h-4" />
              {setupLoading ? 'Configurando...' : 'Ativar Notificações Push (FCM)'}
            </button>

            <button
              type="button"
              onClick={handleTestNotification}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-slate-200 text-sm font-medium transition-colors whitespace-nowrap"
            >
              Testar Aviso no Navegador
            </button>
          </div>
        </div>

        {setupFeedback && (
          <div
            className={`rounded-lg p-3.5 text-xs sm:text-sm flex items-start gap-2.5 border ${
              setupFeedback.permission === 'granted'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
            }`}
          >
            {setupFeedback.permission === 'granted' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <p>{setupFeedback.message}</p>
              {setupFeedback.fcmToken && (
                <p className="font-mono text-xs text-slate-300 break-all">
                  Token FCM: {setupFeedback.fcmToken}
                </p>
              )}
            </div>
          </div>
        )}

        {testNotice && (
          <div className="rounded-lg bg-sky-500/10 border border-sky-500/30 p-3 text-xs text-sky-200">
            {testNotice}
          </div>
        )}

        {fcmTokens.length > 0 && (
          <div className="border-t border-slate-800 pt-3 space-y-2">
            <h3 className="text-xs font-semibold text-slate-300">
              Dispositivos inscritos para Push FCM
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {fcmTokens.map((tk) => (
                <div
                  key={tk.id}
                  className="flex items-center justify-between gap-3 rounded-lg bg-[#090D16] border border-slate-800 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-100">
                      <Smartphone className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span className="truncate">{tk.dispositivo}</span>
                    </div>
                    <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">
                      {tk.token}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFcmDeviceToken(tk.id)}
                    aria-label="Remover dispositivo FCM"
                    className="p-1.5 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Fila de Alertas Críticos */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-slate-100">
          Histórico de Alertas Críticos ({alertas.length})
        </h2>

        {alertas.length === 0 ? (
          <div className="rounded-xl bg-[#131B2E] border border-slate-800 py-12 px-6 text-center space-y-2">
            <ShieldAlert className="w-9 h-9 text-slate-500 mx-auto" />
            <p className="text-sm font-medium text-slate-200">
              Nenhum alerta crítico disparado até o momento
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Sempre que uma nova ocorrência for registrada com criticidade{' '}
              <strong className="text-rose-300">Crítica</strong>, um alerta imediato será criado
              aqui e notificado no navegador.
            </p>
          </div>
        ) : (
          <div className="rounded-xl bg-[#131B2E] border border-slate-800 divide-y divide-slate-800">
            {alertas.map((alerta) => (
              <div
                key={alerta.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  !alerta.lido ? 'bg-rose-500/[0.06]' : ''
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-rose-400">
                      CRÍTICA
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono font-semibold text-sky-400 tabular-nums">
                      {alerta.protocolo}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-400">{alerta.tipo}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {formatTimestamp(alerta.createdAt)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={alerta.lido ? 'text-emerald-400' : 'text-amber-300 font-semibold'}>
                      {alerta.lido ? 'Ciente' : 'Aguardando ciência'}
                    </span>
                  </div>

                  <p className="text-sm font-semibold text-slate-100">
                    {alerta.local} — {alerta.categoria}
                  </p>
                  <p className="text-xs text-slate-300 line-clamp-2">{alerta.resumo}</p>
                  <p className="text-xs text-slate-400">
                    Registrado por {alerta.responsavel} · Canal: {alerta.canal}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (!alerta.lido) void markAlertaAsLido(alerta.id);
                      onOpenOcorrencia(alerta.ocorrenciaId);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-xs transition-colors whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Abrir Ocorrência
                  </button>

                  {!alerta.lido && (
                    <button
                      type="button"
                      onClick={() => markAlertaAsLido(alerta.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      <CheckCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Ciente
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => deleteAlerta(alerta.id)}
                    aria-label="Excluir alerta"
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  Shield,
  ClipboardList,
  PlusCircle,
  Car,
  Bell,
  ShieldAlert,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase';
import {
  showImmediateBrowserNotification,
  subscribeForegroundFcmMessages,
} from './lib/messaging';
import { Ocorrencia } from './types/ocorrencia';
import { ChecklistRonda } from './types/checklist';
import { subscribeOcorrencias } from './services/ocorrenciaService';
import { subscribeChecklists } from './services/checklistService';
import {
  AlertaSupervisao,
  FcmTokenRecord,
  markAlertaAsLido,
  subscribeAlertas,
  subscribeFcmTokens,
} from './services/alertaService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { OcorrenciaHistory } from './components/OcorrenciaHistory';
import { OcorrenciaForm } from './components/OcorrenciaForm';
import { OcorrenciaDetail } from './components/OcorrenciaDetail';
import { AlertasSupervisaoPanel } from './components/AlertasSupervisaoPanel';
import { ChecklistRondaView } from './components/ChecklistRondaView';

type ActiveView = 'historico' | 'formulario' | 'detalhe' | 'alertas' | 'checklist';

function SentinelApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([]);
  const [checklists, setChecklists] = useState<ChecklistRonda[]>([]);
  const [alertas, setAlertas] = useState<AlertaSupervisao[]>([]);
  const [fcmTokens, setFcmTokens] = useState<FcmTokenRecord[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [loadingChecklists, setLoadingChecklists] = useState(true);
  const [firestoreError, setFirestoreError] = useState<Error | null>(null);

  const [view, setView] = useState<ActiveView>('historico');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingOcc, setEditingOcc] = useState<Ocorrencia | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const initializedAlertIdsRef = useRef(false);
  const knownAlertIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const uid = user?.uid;
  const emailVerified = Boolean(user?.emailVerified);

  useEffect(() => {
    if (!authReady || !uid || !emailVerified) {
      setOcorrencias([]);
      setChecklists([]);
      setAlertas([]);
      setFcmTokens([]);
      initializedAlertIdsRef.current = false;
      knownAlertIdsRef.current = new Set();
      setLoadingDocs(false);
      setLoadingChecklists(false);
      return;
    }

    setLoadingDocs(true);
    setLoadingChecklists(true);

    const unsubOcc = subscribeOcorrencias(
      uid,
      (items) => {
        setOcorrencias(items);
        setLoadingDocs(false);
      },
      (err) => {
        setFirestoreError(err);
        setLoadingDocs(false);
      },
    );

    const unsubChecklists = subscribeChecklists(
      uid,
      (items) => {
        setChecklists(items);
        setLoadingChecklists(false);
      },
      (err) => {
        setFirestoreError(err);
        setLoadingChecklists(false);
      },
    );

    const unsubAlertas = subscribeAlertas(
      uid,
      (items) => {
        if (!initializedAlertIdsRef.current) {
          items.forEach((a) => knownAlertIdsRef.current.add(a.id));
          initializedAlertIdsRef.current = true;
        } else {
          items.forEach((a) => {
            if (!knownAlertIdsRef.current.has(a.id)) {
              knownAlertIdsRef.current.add(a.id);
              if (!a.lido) {
                void showImmediateBrowserNotification({
                  title: `ALERTA CRÍTICO · ${a.protocolo}`,
                  body: `${a.local} — ${a.resumo}`,
                  tag: a.protocolo,
                });
              }
            }
          });
        }
        setAlertas(items);
      },
      (err) => setFirestoreError(err),
    );

    const unsubTokens = subscribeFcmTokens(
      uid,
      (items) => setFcmTokens(items),
      (err) => setFirestoreError(err),
    );

    let unsubForegroundFcm: (() => void) | undefined;
    void subscribeForegroundFcmMessages((payload) => {
      const title = payload.notification?.title || 'Alerta Crítico de Supervisão';
      const body =
        payload.notification?.body ||
        'Nova ocorrência de criticidade Crítica registrada.';
      void showImmediateBrowserNotification({ title, body });
    }).then((unsub) => {
      unsubForegroundFcm = unsub;
    });

    return () => {
      unsubOcc();
      unsubChecklists();
      unsubAlertas();
      unsubTokens();
      unsubForegroundFcm?.();
    };
  }, [authReady, uid, emailVerified]);

  if (firestoreError) {
    throw firestoreError;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#090D16] text-slate-300 flex items-center justify-center p-6">
        <div className="text-sm font-medium">Verificando sessão operacional...</div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  if (!user.emailVerified) {
    return (
      <AuthScreen
        unverifiedUser={user}
        onVerifiedRefresh={async () => {
          await user.reload();
          setUser(auth.currentUser ? { ...auth.currentUser } as User : null);
          if (auth.currentUser?.emailVerified) {
            await auth.currentUser.getIdToken(true);
          }
        }}
      />
    );
  }

  const selectedOcorrencia = selectedId
    ? ocorrencias.find((o) => o.id === selectedId) || null
    : null;

  const operatorName = user.displayName || user.email?.split('@')[0] || 'Operador';

  const openNewForm = () => {
    setEditingOcc(null);
    setSelectedId(null);
    setView('formulario');
    setMobileMenuOpen(false);
  };

  const openEditForm = (occ: Ocorrencia) => {
    setEditingOcc(occ);
    setSelectedId(occ.id);
    setView('formulario');
    setMobileMenuOpen(false);
  };

  const openDetail = (occ: Ocorrencia) => {
    setSelectedId(occ.id);
    setEditingOcc(null);
    setView('detalhe');
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col md:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden md:flex md:w-64 lg:w-68 shrink-0 flex-col justify-between bg-[#0D1322] border-r border-slate-800/90 p-5 sticky top-0 h-screen">
        <div className="space-y-8">
          <div className="flex items-center gap-2.5 px-1">
            <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Shield className="w-5 h-5" />
            </div>
            <span className="font-display font-bold text-lg text-slate-50 whitespace-nowrap">
              Posto Certo
            </span>
          </div>

          <nav className="space-y-1.5" aria-label="Navegação principal">
            <button
              type="button"
              onClick={() => {
                setView('historico');
                setEditingOcc(null);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                view === 'historico' || view === 'detalhe'
                  ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
              }`}
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              Histórico de Ocorrências
            </button>

            <button
              type="button"
              onClick={openNewForm}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                view === 'formulario' && !editingOcc
                  ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
              }`}
            >
              <PlusCircle className="w-4 h-4 shrink-0" />
              Nova Ocorrência
            </button>

            <button
              type="button"
              onClick={() => {
                setView('checklist');
                setEditingOcc(null);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                view === 'checklist'
                  ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-3 min-w-0">
                <Car className="w-4 h-4 shrink-0" />
                <span className="truncate">Checklist Veículo Ronda</span>
              </span>
              {checklists.some((c) => c.status === 'em_andamento') && (
                <span className="font-mono text-[11px] font-semibold text-amber-300 shrink-0">
                  Ativo
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setView('alertas');
                setEditingOcc(null);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                view === 'alertas'
                  ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                  : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
              }`}
            >
              <span className="inline-flex items-center gap-3">
                <Bell className="w-4 h-4 shrink-0" />
                Alertas & Push
              </span>
              {alertas.filter((a) => !a.lido).length > 0 && (
                <span className="font-mono text-xs font-bold text-rose-400 tabular-nums">
                  {alertas.filter((a) => !a.lido).length}
                </span>
              )}
            </button>
          </nav>
        </div>

        <div className="border-t border-slate-800 pt-4 space-y-3">
          <div className="px-1">
            <p className="text-sm font-medium text-slate-100 truncate">{operatorName}</p>
            <p className="text-xs text-slate-400 truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white text-xs font-medium transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Encerrar Sessão
          </button>
        </div>
      </aside>

      {/* Cabeçalho Mobile Compacto (<= 15% altura) */}
      <header className="md:hidden sticky top-0 z-30 bg-[#0D1322]/95 backdrop-blur-xs border-b border-slate-800 px-4 py-3 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setView('historico')}
          className="flex items-center gap-2 text-slate-50 font-display font-bold text-base whitespace-nowrap shrink-0"
        >
          <Shield className="w-5 h-5 text-sky-400" />
          Posto Certo
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openNewForm}
            className="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-semibold text-xs whitespace-nowrap"
          >
            + Nova
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Abrir menu"
            className="p-2 rounded-lg bg-[#131B2E] border border-slate-700 text-slate-200"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Drawer Mobile */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#0D1322] border-b border-slate-800 px-4 py-3 space-y-2">
          <div className="pb-2 border-b border-slate-800">
            <p className="text-sm font-medium text-slate-100">{operatorName}</p>
            <p className="text-xs text-slate-400">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setView('historico');
              setMobileMenuOpen(false);
            }}
            className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-slate-800"
          >
            Histórico de Ocorrências
          </button>
          <button
            type="button"
            onClick={openNewForm}
            className="w-full text-left px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-slate-800"
          >
            Nova Ocorrência
          </button>
          <button
            type="button"
            onClick={() => {
              setView('checklist');
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-slate-800"
          >
            <span>Checklist do Veículo de Ronda</span>
            {checklists.some((c) => c.status === 'em_andamento') && (
              <span className="font-mono text-xs font-semibold text-amber-300">Ativo</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setView('alertas');
              setMobileMenuOpen(false);
            }}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-slate-800"
          >
            <span>Alertas & Push (FCM)</span>
            {alertas.filter((a) => !a.lido).length > 0 && (
              <span className="font-mono text-xs font-bold text-rose-400 tabular-nums">
                {alertas.filter((a) => !a.lido).length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full text-left px-3 py-2 rounded-lg text-sm text-rose-300 hover:bg-rose-500/10"
          >
            Encerrar Sessão
          </button>
        </div>
      )}

      {/* Área Principal */}
      <main className="flex-1 min-w-0">
        <div className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
          {alertas.some((a) => !a.lido) && view !== 'alertas' && (
            (() => {
              const latestUnread = alertas.find((a) => !a.lido);
              if (!latestUnread) return null;
              return (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-500/12 border border-rose-500/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-rose-300">
                        ALERTA CRÍTICO PARA SUPERVISÃO · {latestUnread.protocolo}
                      </p>
                      <p className="text-sm text-slate-100 font-medium truncate">
                        {latestUnread.local} — {latestUnread.categoria}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        void markAlertaAsLido(latestUnread.id);
                        setSelectedId(latestUnread.ocorrenciaId);
                        setView('detalhe');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 font-semibold text-xs whitespace-nowrap"
                    >
                      Abrir Ocorrência
                    </button>
                    <button
                      type="button"
                      onClick={() => markAlertaAsLido(latestUnread.id)}
                      className="px-3 py-2 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium whitespace-nowrap"
                    >
                      Ciente
                    </button>
                  </div>
                </div>
              );
            })()
          )}
          {view === 'historico' && (
            <OcorrenciaHistory
              ocorrencias={ocorrencias}
              loading={loadingDocs}
              onCreateNew={openNewForm}
              onView={openDetail}
              onEdit={openEditForm}
            />
          )}

          {view === 'formulario' && (
            <OcorrenciaForm
              existingOcorrencias={ocorrencias}
              editingOcorrencia={editingOcc}
              defaultResponsavel={operatorName}
              onCancel={() => {
                if (editingOcc) {
                  setView('detalhe');
                } else {
                  setView('historico');
                }
              }}
              onSaved={(saved) => {
                setSelectedId(saved.id);
                setEditingOcc(null);
                setView('detalhe');
              }}
            />
          )}

          {view === 'detalhe' && selectedOcorrencia && (
            <OcorrenciaDetail
              ocorrencia={selectedOcorrencia}
              onBack={() => {
                setSelectedId(null);
                setView('historico');
              }}
              onEdit={openEditForm}
              onDeleted={() => {
                setSelectedId(null);
                setView('historico');
              }}
            />
          )}

          {view === 'detalhe' && !selectedOcorrencia && (
            <OcorrenciaHistory
              ocorrencias={ocorrencias}
              loading={loadingDocs}
              onCreateNew={openNewForm}
              onView={openDetail}
              onEdit={openEditForm}
            />
          )}

          {view === 'alertas' && (
            <AlertasSupervisaoPanel
              userId={user.uid}
              alertas={alertas}
              fcmTokens={fcmTokens}
              onOpenOcorrencia={(ocorrenciaId) => {
                setSelectedId(ocorrenciaId);
                setView('detalhe');
              }}
            />
          )}

          {view === 'checklist' && (
            <ChecklistRondaView
              userId={user.uid}
              defaultCondutor={operatorName}
              checklists={checklists}
              loading={loadingChecklists}
            />
          )}
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SentinelApp />
    </ErrorBoundary>
  );
}

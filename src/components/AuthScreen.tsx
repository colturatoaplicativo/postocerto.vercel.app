import React, { useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Shield,
  Mail,
  Lock,
  UserCheck,
  ArrowRight,
  KeyRound,
  AlertCircle,
  CheckCircle2,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { auth } from '../lib/firebase';

type AuthMode = 'login' | 'register' | 'reset';

interface AuthScreenProps {
  unverifiedUser?: User | null;
  onVerifiedRefresh?: () => Promise<void>;
}

function mapAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos. Verifique os dados informados.';
    case 'auth/email-already-in-use':
      return 'Este e-mail já está cadastrado. Faça login ou redefina sua senha.';
    case 'auth/weak-password':
      return 'A senha deve conter no mínimo 6 caracteres.';
    case 'auth/invalid-email':
      return 'Informe um endereço de e-mail válido.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns minutos antes de tentar novamente.';
    case 'auth/operation-not-allowed':
      return 'O provedor E-mail/Senha ainda não foi ativado no Firebase Console (Authentication > Sign-in method > Email/Password). Você pode ativá-lo no console ou entrar com Google abaixo.';
    case 'auth/popup-closed-by-user':
      return 'Janela de autenticação fechada antes da conclusão.';
    default:
      return (error as Error)?.message || 'Não foi possível autenticar. Tente novamente.';
  }
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  unverifiedUser,
  onVerifiedRefresh,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [nome, setNome] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!nome.trim()) {
      setErrorMsg('Informe o nome completo do operador.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('As senhas digitadas não coincidem.');
      return;
    }

    setLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: nome.trim() });
      await sendEmailVerification(cred.user);
      setSuccessMsg(
        'Cadastro realizado. Enviamos um link de verificação para o seu e-mail para liberar a gravação de ocorrências.',
      );
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!email.trim()) {
      setErrorMsg('Informe o e-mail cadastrado para receber o link de redefinição.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSuccessMsg(
        'E-mail de redefinição enviado! Verifique sua caixa de entrada e spam.',
      );
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedUser) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      await sendEmailVerification(unverifiedUser);
      setSuccessMsg(`Novo e-mail de verificação enviado para ${unverifiedUser.email}.`);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!onVerifiedRefresh) return;
    setErrorMsg(null);
    setLoading(true);
    try {
      await onVerifiedRefresh();
      if (!auth.currentUser?.emailVerified) {
        setErrorMsg(
          'O e-mail ainda consta como não verificado. Clique no link enviado à sua caixa de entrada e tente novamente.',
        );
      }
    } finally {
      setLoading(false);
    }
  };

  if (unverifiedUser) {
    return (
      <div className="min-h-screen bg-[#090D16] text-slate-100 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md rounded-xl bg-[#131B2E] border border-slate-800 p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-50">Verificação de E-mail</h1>
              <p className="text-xs text-slate-400">Segurança de acesso operacional</p>
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            Sua conta <strong className="text-slate-100">{unverifiedUser.email}</strong> precisa
            confirmar o endereço de e-mail antes de acessar ou gravar ocorrências no banco de dados.
          </p>

          {errorMsg && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 flex items-start gap-2.5 text-sm text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-3 flex items-start gap-2.5 text-sm text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleCheckVerified}
              disabled={loading}
              className="w-full py-3 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Já confirmei meu e-mail
            </button>

            <button
              type="button"
              onClick={handleResendVerification}
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0B101B] hover:bg-slate-800 border border-slate-700 text-slate-200 font-medium text-sm transition-colors"
            >
              Reenviar link de verificação
            </button>

            <button
              type="button"
              onClick={() => signOut(auth)}
              className="w-full py-2.5 px-4 rounded-lg text-slate-400 hover:text-slate-200 font-medium text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Sair e entrar com outra conta
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col lg:flex-row">
      {/* Coluna esquerda informativa — leitura confortável em turnos diurnos e noturnos */}
      <div className="lg:w-[44%] bg-[#0D1322] border-b lg:border-b-0 lg:border-r border-slate-800/80 p-6 sm:p-10 lg:p-14 flex flex-col justify-between">
        <div className="space-y-8">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
              <Shield className="w-5 h-5" />
            </div>
            <span className="font-display text-xl font-bold tracking-tight text-slate-50">
              Posto Certo
            </span>
          </div>

          <div className="space-y-4 max-w-md">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-50 leading-tight">
              Registro Operacional de Segurança, Portaria e Pátio
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Interface de alto contraste calibrada para turnos diurnos e noturnos.
              Registre relatórios preventivos (R.P.O) e ocorrências (R.O) com preenchimento
              rápido, anexos de câmera e exportação imediata em PDF.
            </p>
          </div>

          <div className="border-t border-slate-800 pt-6 space-y-3 text-sm text-slate-300 max-w-md">
            <div className="flex items-start gap-3">
              <span className="font-mono text-xs text-sky-400 pt-0.5 tabular-nums">01</span>
              <span>Acesso autenticado com persistência de sessão e registros isolados por operador.</span>
            </div>
            <div className="flex items-start gap-3">
              <span className="font-mono text-xs text-sky-400 pt-0.5 tabular-nums">02</span>
              <span>Modelos operacionais para iluminação, portões, balança, lacres e incidentes.</span>
            </div>
            <div className="flex items-start gap-3">
              <span className="font-mono text-xs text-sky-400 pt-0.5 tabular-nums">03</span>
              <span>Evidências fotográficas e vídeos armazenados em nuvem com PDF pronto para envio.</span>
            </div>
          </div>
        </div>

        <p className="hidden lg:block text-xs text-slate-500 pt-8">
          Acesso restrito a operadores autenticados.
        </p>
      </div>

      {/* Coluna direita — Formulário de Autenticação */}
      <div className="flex-1 flex items-center justify-center p-5 sm:p-10">
        <div className="w-full max-w-md rounded-xl bg-[#131B2E] border border-slate-800 p-6 sm:p-8 space-y-6">
          {/* Seletor de Modo */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#090D16] border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`py-2 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`py-2 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Cadastrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`py-2 px-3 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'reset'
                  ? 'bg-sky-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Redefinir
            </button>
          </div>

          <div className="space-y-1">
            <h2 className="text-xl font-bold text-slate-50">
              {mode === 'login' && 'Acessar livro de ocorrências'}
              {mode === 'register' && 'Criar conta de operador'}
              {mode === 'reset' && 'Redefinir senha de acesso'}
            </h2>
            <p className="text-sm text-slate-400">
              {mode === 'login' && 'Entre com suas credenciais para visualizar e registrar ocorrências.'}
              {mode === 'register' && 'Cadastre seu e-mail corporativo ou operacional.'}
              {mode === 'reset' && 'Enviaremos um link seguro para redefinição de senha.'}
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/40 p-3.5 flex items-start gap-2.5 text-sm text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/40 p-3.5 flex items-start gap-2.5 text-sm text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-sm font-medium text-slate-200">
                  E-mail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operador@empresa.com.br"
                    className="w-full pl-10 pr-4 py-3 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-400 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="login-password" className="block text-sm font-medium text-slate-200">
                  Senha
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-3 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-400 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {loading ? 'Autenticando...' : 'Entrar no Sistema'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reg-nome" className="block text-sm font-medium text-slate-200">
                  Nome completo do operador
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-nome"
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Ex: Marcos Silva"
                    className="w-full pl-10 pr-4 py-3 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-400 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="block text-sm font-medium text-slate-200">
                  E-mail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operador@empresa.com.br"
                    className="w-full pl-10 pr-4 py-3 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-400 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="reg-pass" className="block text-sm font-medium text-slate-200">
                    Senha (mín. 6)
                  </label>
                  <input
                    id="reg-pass"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-3 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-400 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="reg-confirm" className="block text-sm font-medium text-slate-200">
                    Confirmar senha
                  </label>
                  <input
                    id="reg-confirm"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-3 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-400 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {loading ? 'Criando conta...' : 'Cadastrar Operador'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={handleReset} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="reset-email" className="block text-sm font-medium text-slate-200">
                  E-mail cadastrado
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reset-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="operador@empresa.com.br"
                    className="w-full pl-10 pr-4 py-3 rounded-lg bg-[#090D16] border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400 focus:ring-1 focus:ring-sky-400 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <KeyRound className="w-4 h-4" />
                {loading ? 'Enviando...' : 'Enviar link de redefinição'}
              </button>
            </form>
          )}

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-800" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-[#131B2E] px-3 text-slate-400">ou continue com</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-lg bg-[#090D16] hover:bg-slate-800 border border-slate-700 text-slate-100 font-medium text-sm flex items-center justify-center gap-2.5 transition-colors"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 10.2v3.9h5.4c-.2 1.2-1.5 3.6-5.4 3.6-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"
              />
            </svg>
            Entrar com Google
          </button>
        </div>
      </div>
    </div>
  );
};

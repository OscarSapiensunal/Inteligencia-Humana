import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Account } from '@/domain/types';
import type { SignInResult, SignUpInput } from '@/domain/ports';
import { useRepositories } from './RepositoriesContext';

/** Datos de Google de alguien que entra por primera vez y aún no acepta el tratamiento de datos. */
export type PendingSignUp = Extract<SignInResult, { status: 'needs-sign-up' }>;

interface SessionState {
  account: Account | null;
  loading: boolean;
  sessionError: string | undefined;
  retrySession(): void;
  pendingSignUp: PendingSignUp | null;
  signInWithGoogle(credential: string): Promise<SignInResult>;
  /** Solo si el adaptador lo ofrece (desarrollo). */
  emailSignIn: ((email: string) => Promise<SignInResult>) | null;
  completeSignUp(input: Omit<SignUpInput, 'signUpToken'>): Promise<Account>;
  /** Solo con datos de ejemplo. */
  demoSignIn: (() => Promise<Account>) | null;
  logout(): Promise<void>;
  /** Reemplaza la cuenta en memoria tras editar perfil o rol. */
  setAccount(a: Account): void;
}

const Ctx = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const { auth } = useRepositories();
  const [account, setAccount] = useState<Account | null>(null);
  const [pendingSignUp, setPending] = useState<PendingSignUp | null>(null);
  const [loading, setLoading] = useState(true);

  const [sessionError, setSessionError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const retrySession = useCallback(() => {
    setLoading(true); setSessionError(undefined); setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let alive = true;
    auth.currentAccount()
      .then((a) => { if (alive) setAccount(a); })
      .catch((error: Error) => { if (alive) setSessionError(error.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [auth, attempt]);

  useEffect(() => auth.onSessionExpired?.(() => {
    setAccount(null);
    setPending(null);
    setSessionError(undefined);
  }), [auth]);

  const applySignIn = useCallback((r: SignInResult) => {
    if (r.status === 'signed-in') { setAccount(r.account); setPending(null); } else setPending(r);
    return r;
  }, []);

  const signInWithGoogle = useCallback(
    async (credential: string) => applySignIn(await auth.signInWithGoogle(credential)), [auth, applySignIn]);

  const emailSignIn = useMemo(() => {
    const fn = auth.emailSignIn?.bind(auth);
    return fn ? async (email: string) => applySignIn(await fn(email)) : null;
  }, [auth, applySignIn]);

  const completeSignUp = useCallback(async (input: Omit<SignUpInput, 'signUpToken'>) => {
    if (!pendingSignUp) throw new Error('Vuelve a ingresar para crear tu cuenta.');
    const a = await auth.completeSignUp({ ...input, signUpToken: pendingSignUp.signUpToken });
    setAccount(a); setPending(null);
    return a;
  }, [auth, pendingSignUp]);

  const demoSignIn = useMemo(() => {
    const fn = auth.demoSignIn?.bind(auth);
    return fn ? async () => { const a = await fn(); setAccount(a); return a; } : null;
  }, [auth]);

  const logout = useCallback(async () => { await auth.logout(); setAccount(null); setPending(null); }, [auth]);

  const value = useMemo(() => ({
    account, loading, sessionError, retrySession, pendingSignUp, signInWithGoogle, emailSignIn, completeSignUp, demoSignIn, logout, setAccount,
  }), [account, loading, sessionError, retrySession, pendingSignUp, signInWithGoogle, emailSignIn, completeSignUp, demoSignIn, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionState {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession debe usarse dentro de <SessionProvider>.');
  return s;
}

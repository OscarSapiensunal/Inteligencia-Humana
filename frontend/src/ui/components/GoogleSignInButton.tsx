import { useEffect, useRef } from 'react';
import { useRepositories } from '@/application/RepositoriesContext';
import s from './GoogleSignInButton.module.css';

/**
 * Botón oficial de Google (las pautas de marca piden no imitarlo).
 * Si Google no está configurado, no dibuja nada: la página decide qué mostrar.
 */
export function GoogleSignInButton({ onCredential, onError }: {
  onCredential(credential: string): void;
  onError(message: string): void;
}) {
  const { identity } = useRepositories();
  const ref = useRef<HTMLDivElement>(null);
  const handlers = useRef({ onCredential, onError });
  handlers.current = { onCredential, onError };

  useEffect(() => {
    const el = ref.current;
    if (!el || !identity.enabled) return;
    let cleanup: (() => void) | undefined;
    let alive = true;
    void identity.mountButton(el,
      (c) => handlers.current.onCredential(c),
      (m) => handlers.current.onError(m),
    ).then((fn) => { if (alive) cleanup = fn; else fn(); });
    return () => { alive = false; cleanup?.(); };
  }, [identity]);

  if (!identity.enabled) return null;
  return <div ref={ref} className={s.slot} />;
}

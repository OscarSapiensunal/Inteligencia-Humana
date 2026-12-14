import { useEffect, useRef } from 'react';
import { googleEnabled, webIdentity } from '~/data/google.web';

export function GoogleButton({ onCredential, onError, pending }: {
  onCredential(credential: string): void; onError(error: string): void; pending: boolean;
}) {
  const element = useRef<HTMLDivElement>(null);
  const callbacks = useRef({ onCredential, onError, pending });
  useEffect(() => { callbacks.current = { onCredential, onError, pending }; }, [onCredential, onError, pending]);
  useEffect(() => {
    if (!googleEnabled || !element.current) return;
    const button = element.current;
    let disposed = false;
    let cleanup: (() => void) | undefined;
    void webIdentity.mountButton(button,
      (credential) => { if (!disposed && !callbacks.current.pending) callbacks.current.onCredential(credential); },
      (error) => { if (!disposed) callbacks.current.onError(error); },
    ).then((remove) => { if (disposed) remove(); else cleanup = remove; });
    return () => { disposed = true; cleanup?.(); button.replaceChildren(); };
  }, []);
  return googleEnabled ? <div ref={element} /> : null;
}

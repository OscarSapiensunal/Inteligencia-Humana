import { useCallback, useEffect, useRef, useState } from 'react';

export interface AsyncState<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload(): void;
}

/** Ejecuta una carga cuando cambian las dependencias y descarta respuestas viejas. */
export function useAsync<T>(load: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<Error>();
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let active = true;
    const update = async () => {
      await Promise.resolve();
      if (!active) return;
      setLoading(true);
      try {
        const result = await load();
        if (active) { setData(result); setError(undefined); }
      } catch (error) {
        if (active) setError(error as Error);
      } finally {
        if (active) setLoading(false);
      }
    };
    void update();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload };
}

export type ActionResult<R> = { ok: true; value: R } | { ok: false; error: string };

/** Para acciones (botones): expone estado de envío y el último error. */
export function useAction<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  const [pending, setPending] = useState(false);
  const running = useRef(false);
  const [error, setError] = useState<string>();
  const run = useCallback(async (...args: A): Promise<ActionResult<R>> => {
    if (running.current) return { ok: false, error: 'La acción ya está en curso.' };
    running.current = true;
    setPending(true); setError(undefined);
    try { return { ok: true, value: await fn(...args) }; }
    catch (e) {
      const message = (e as Error).message;
      setError(message);
      return { ok: false, error: message };
    }
    finally { running.current = false; setPending(false); }
  }, [fn]);
  return { run, pending, error, clearError: () => setError(undefined) };
}

/** Ejecuta `fn` cuando el navegador queda libre. Devuelve una función para cancelarlo. */
export function whenIdle(fn: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(fn, { timeout: 2000 });
    return () => window.cancelIdleCallback(id);
  }
  // Safari no tiene requestIdleCallback: un retraso corto basta para no competir con el primer render.
  const id = window.setTimeout(fn, 200);
  return () => window.clearTimeout(id);
}

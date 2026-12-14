import { DomainError } from '@/domain/rules';

export type Tokens = { access: string; refresh: string };
export type TokenStorage = {
  load(): Promise<Tokens | null>;
  save(value: Tokens | null): Promise<void>;
};

const camel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const snake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
function mapKeys(value: unknown, fn: (k: string) => string): unknown {
  if (Array.isArray(value)) return value.map((v) => mapKeys(v, fn));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [fn(k), mapKeys(v, fn)]));
  }
  return value;
}

export function createHttpClient(url: string, storage: TokenStorage) {
  const expired = new Set<() => void>();
  const base = url.replace(/\/+$/, '');
  let tokens: Tokens | null = null;
  let writes = Promise.resolve();
  let refreshTask: Promise<boolean> | null = null;
  const init = storage.load().then((stored) => { tokens = stored; }).catch(() => {});
  const set = (value: Tokens | null) => {
    tokens = value;
    writes = writes.catch(() => {}).then(() => storage.save(value));
    return writes;
  };

  const send = async (path: string, method: string, token?: string, body?: unknown) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      return await fetch(base + path, {
        method, signal: controller.signal,
        headers: {
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(mapKeys(body, snake)),
      });
    } catch {
      throw new DomainError('NETWORK', 'No se pudo conectar con el servidor. Verifica tu conexión e inténtalo de nuevo.');
    } finally { clearTimeout(timer); }
  };

  const refresh = (previous: Tokens) => {
    if (tokens !== previous) return Promise.resolve(tokens?.refresh === previous.refresh);
    if (!refreshTask) {
      refreshTask = (async () => {
        const res = await send('/auth/token/refresh/', 'POST', undefined, { refresh: previous.refresh });
        if (tokens !== previous) return false;
        if (res.status === 401 || res.status === 400) {
          const clearing = set(null);
          expired.forEach(listener => listener());
          await clearing;
          return false;
        }
        if (!res.ok) throw new DomainError('SESSION_CHECK', 'No se pudo renovar la sesión. Inténtalo de nuevo.');
        const renewed = await res.json() as { access: string; refresh?: string };
        if (tokens !== previous) return false;
        await set({ access: renewed.access, refresh: renewed.refresh ?? previous.refresh });
        return true;
      })().finally(() => { refreshTask = null; });
    }
    return refreshTask;
  };

  async function request<T>(method: string, path: string, body?: unknown, authenticated = true, file = false): Promise<T> {
    await init;
    const previous = authenticated ? tokens : null;
    let res = await send(path, method, previous?.access, body);
    if (res.status === 401 && previous && await refresh(previous)) {
      res = await send(path, method, tokens?.access, body);
    }
    if (res.status === 204) return undefined as T;
    if (file && res.ok) return await res.blob() as T;
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const missing = res.status === 404 && (!data?.code || data.code === 'ERROR');
      throw new DomainError(missing ? 'NOT_FOUND' : data?.code ?? `HTTP_${res.status}`,
        typeof data?.detail === 'string' ? data.detail : res.status >= 500 ? 'El servidor tuvo un problema. Intenta de nuevo en un momento.' : 'No pudimos completar la acción. Intenta de nuevo.');
    }
    return mapKeys(data, camel) as T;
  }

  return {
    onSessionExpired(listener: () => void) {
      expired.add(listener);
      return () => { expired.delete(listener); };
    },
    hasSession: async () => { await init; return !!tokens; },
    setSession: set,
    blob: (path: string) => request<Blob>('GET', path, undefined, true, true),
    get: <T,>(path: string) => request<T>('GET', path),
    post: <T,>(path: string, body?: unknown) => request<T>('POST', path, body),
    publicPost: <T,>(path: string, body: unknown) => request<T>('POST', path, body, false),
    patch: <T,>(path: string, body: unknown) => request<T>('PATCH', path, body),
    put: <T,>(path: string, body: unknown) => request<T>('PUT', path, body),
  };
}

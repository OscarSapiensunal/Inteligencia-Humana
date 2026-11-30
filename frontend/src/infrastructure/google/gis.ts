/**
 * Carga perezosa de Google Identity Services (https://accounts.google.com/gsi/client).
 * Tipos mínimos escritos a mano para no sumar dependencias.
 */
export const UNAL_DOMAIN = 'unal.edu.co';

export interface TokenResponse { access_token?: string; expires_in?: number; error?: string; error_description?: string; scope?: string }
interface TokenClient { requestAccessToken(o?: { prompt?: '' | 'consent' | 'select_account'; login_hint?: string }): void }

export interface Gis {
  accounts: {
    id: {
      initialize(o: {
        client_id: string;
        callback(r: { credential: string }): void;
        hd?: string;
        ux_mode?: 'popup' | 'redirect';
        auto_select?: boolean;
        cancel_on_tap_outside?: boolean;
        context?: 'signin' | 'signup' | 'use';
      }): void;
      renderButton(el: HTMLElement, o: Record<string, unknown>): void;
      disableAutoSelect(): void;
    };
    oauth2: {
      initTokenClient(o: {
        client_id: string;
        scope: string;
        hosted_domain?: string;
        login_hint?: string;
        callback(r: TokenResponse): void;
        error_callback?(e: { type: string; message?: string }): void;
      }): TokenClient;
      revoke(token: string, done?: () => void): void;
    };
  };
}

declare global { interface Window { google?: Gis } }

let loading: Promise<Gis> | null = null;

export function loadGis(): Promise<Gis> {
  if (window.google?.accounts) return Promise.resolve(window.google);
  loading ??= new Promise<Gis>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => (window.google?.accounts ? resolve(window.google) : reject(new Error('Google no respondió.')));
    script.onerror = () => { loading = null; reject(new Error('No pudimos cargar Google. Revisa tu conexión.')); };
    document.head.appendChild(script);
  });
  return loading;
}

/** Lee el contenido de un JWT sin verificar la firma (eso lo hace el backend). */
export function decodeJwtPayload<T>(jwt: string): T {
  const part = jwt.split('.')[1];
  if (!part) throw new Error('Token mal formado.');
  const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes)) as T;
}

export interface GoogleIdClaims {
  email: string;
  email_verified?: boolean;
  hd?: string;
  name?: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
  exp: number;
}

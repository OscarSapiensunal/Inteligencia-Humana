/**
 * Google Calendar desde el navegador con el permiso mínimo (calendar.events).
 * Crea el evento en el calendario de quien hace clic e invita a los demás participantes;
 * el id es el mismo para todos, así que si el otro ya lo tiene no se duplica.
 *
 * En producción conviene que el backend lo haga solo al agendar (ver README):
 * este adaptador es lo que funciona hoy sin servidor.
 */
import type { CalendarEvent } from '@/domain/calendar';
import type { CalendarPort, CalendarSyncResult } from '@/domain/ports';
import { DomainError } from '@/domain/rules';
import { createOffCalendar } from '../calendar/offCalendar';
import { UNAL_DOMAIN, loadGis, type TokenResponse } from './gis';

const SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const API = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const SYNCED_KEY = 'ih-calendar-synced-v1';
const TZ = 'America/Bogota';

interface GEvent { id: string; status?: string; htmlLink?: string; hangoutLink?: string; organizer?: { self?: boolean } }

function readSynced(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(SYNCED_KEY) ?? '{}') as Record<string, string>; } catch { return {}; }
}
function writeSynced(m: Record<string, string>) {
  try { localStorage.setItem(SYNCED_KEY, JSON.stringify(m)); } catch { /* noop */ }
}

export function createGoogleCalendar(clientId: string | undefined): CalendarPort {
  if (!clientId) return createOffCalendar();

  let token: { value: string; expiresAt: number } | null = null;
  // Precarga para que el clic abra la ventana de permisos sin esperar la red.
  void loadGis().catch(() => {});

  const hasToken = () => !!token && token.expiresAt > Date.now() + 30_000;

  /** Con `silent` nunca abre la ventana de Google: sin permiso vigente, falla. */
  const requestToken = async (loginHint?: string, silent = false): Promise<string> => {
    if (hasToken()) return token!.value;
    if (silent) throw new DomainError('CALENDAR_NEEDS_CONSENT', 'Vuelve a conectar Google Calendar para sincronizar.');
    const gis = await loadGis();
    return new Promise<string>((resolve, reject) => {
      const client = gis.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: SCOPE,
        hosted_domain: UNAL_DOMAIN,
        login_hint: loginHint,
        callback: (r: TokenResponse) => {
          if (!r.access_token) {
            reject(new DomainError('CALENDAR_DENIED', 'Sin permiso de Google Calendar no podemos agregar la tutoría.'));
            return;
          }
          token = { value: r.access_token, expiresAt: Date.now() + (r.expires_in ?? 3600) * 1000 };
          resolve(r.access_token);
        },
        error_callback: (e) => reject(new DomainError('CALENDAR_DENIED',
          e.type === 'popup_closed' ? 'Cerraste la ventana de Google antes de dar permiso.'
            : e.type === 'popup_failed_to_open' ? 'El navegador bloqueó la ventana de Google. Permite ventanas emergentes para este sitio.'
              : 'Google no dio permiso para tu calendario.')),
      });
      client.requestAccessToken({ prompt: '', login_hint: loginHint });
    });
  };

  const call = async <T,>(method: string, url: string, body?: unknown): Promise<{ status: number; data: T | null }> => {
    const res = await fetch(url, {
      method,
      headers: { Authorization: `Bearer ${token!.value}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) token = null;
    const data = res.status === 204 ? null : ((await res.json().catch(() => null)) as T | null);
    return { status: res.status, data };
  };

  const toBody = (e: CalendarEvent) => ({
    id: e.id,
    summary: e.title,
    description: e.description,
    location: e.location,
    start: { dateTime: new Date(e.startsAt).toISOString(), timeZone: TZ },
    end: { dateTime: new Date(e.endsAt).toISOString(), timeZone: TZ },
    attendees: e.attendees.map((email) => ({ email })),
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 60 }, { method: 'popup', minutes: 1440 }] },
    status: 'confirmed',
    source: { title: 'Inteligencia Humana', url: window.location.origin + import.meta.env.BASE_URL },
    ...(e.virtual ? {
      conferenceData: { createRequest: { requestId: e.id, conferenceSolutionKey: { type: 'hangoutsMeet' } } },
    } : {}),
  });

  const remember = (sessionId: string, link?: string) => {
    if (!link) return;
    writeSynced({ ...readSynced(), [sessionId]: link });
  };

  const failed = (status: number): never => {
    if (status === 401 || status === 403) {
      throw new DomainError('CALENDAR_DENIED', 'Google rechazó el acceso a tu calendario. Vuelve a intentarlo y acepta el permiso.');
    }
    throw new DomainError('CALENDAR_ERROR', 'Google Calendar no respondió. Intenta de nuevo en un momento.');
  };

  return {
    enabled: true,

    hasAccess: () => hasToken(),

    async connect(loginHint) {
      await requestToken(loginHint);
    },

    async addEvent(e, loginHint, opts): Promise<CalendarSyncResult> {
      await requestToken(loginHint, opts?.silent);
      const q = '?sendUpdates=all&conferenceDataVersion=1';
      const created = await call<GEvent>('POST', API + q, toBody(e));
      if (created.status === 200 && created.data) {
        remember(e.sessionId, created.data.htmlLink);
        return { status: 'created', link: created.data.htmlLink, meetLink: created.data.hangoutLink };
      }
      if (created.status !== 409) return failed(created.status);

      // Ya existe ese id en tu calendario: te invitaron, o lo creaste antes.
      const existing = await call<GEvent>('GET', `${API}/${e.id}`);
      if (existing.status !== 200 || !existing.data) return failed(existing.status);
      const ev = existing.data;
      if (ev.organizer?.self) {
        // Eres quien lo creó: se actualiza (nuevos inscritos, o revivir uno borrado).
        const updated = await call<GEvent>('PUT', `${API}/${e.id}${q}`, toBody(e));
        if (updated.status !== 200 || !updated.data) return failed(updated.status);
        remember(e.sessionId, updated.data.htmlLink);
        return { status: 'updated', link: updated.data.htmlLink, meetLink: updated.data.hangoutLink };
      }
      remember(e.sessionId, ev.htmlLink);
      return { status: 'already-there', link: ev.htmlLink, meetLink: ev.hangoutLink };
    },

    async removeEvent(e, loginHint, opts) {
      const synced = readSynced();
      if (!synced[e.sessionId]) return false;
      if (opts?.silent && !hasToken()) return false;
      await requestToken(loginHint, opts?.silent);
      const r = await call('DELETE', `${API}/${e.id}?sendUpdates=all`);
      if (r.status === 204 || r.status === 410 || r.status === 404) {
        delete synced[e.sessionId]; writeSynced(synced);
        return true;
      }
      return false;
    },

    syncedLink: (sessionId) => readSynced()[sessionId] ?? null,
  };
}

import { calendarEventId, planAgendaSync, sessionToEvent, syncSummary } from '@/domain/calendar';
import type { CalendarEvent } from '@/domain/calendar';
import type { SessionView } from '@/domain/types';
import { DomainError } from '@/domain/rules';
import { calendarToken, invalidateCalendarToken } from './google';
import { appStorage } from './storage';

const api = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const updates = '?sendUpdates=all&conferenceDataVersion=1';
const appUrl = process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/+$/, '');
type GoogleEvent = { htmlLink?: string; hangoutLink?: string; organizer?: { self?: boolean } };

function body(e: CalendarEvent) {
  return {
    id: e.id, summary: e.title, description: e.description, location: e.location,
    start: { dateTime: new Date(e.startsAt).toISOString(), timeZone: 'America/Bogota' },
    end: { dateTime: new Date(e.endsAt).toISOString(), timeZone: 'America/Bogota' },
    attendees: e.attendees.map((email) => ({ email })),
    reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 60 }, { method: 'popup', minutes: 1440 }] },
    status: 'confirmed',
    ...(appUrl ? { source: { title: 'Inteligencia Humana', url: appUrl } } : {}),
    ...(e.virtual ? { conferenceData: { createRequest: { requestId: e.id, conferenceSolutionKey: { type: 'hangoutsMeet' } } } } : {}),
  };
}

const key = (email: string, id: string) => `ih-calendar:${email}:${id}`;
export async function calendarLink(email: string, id: string) {
  const raw = await appStorage.getItem(key(email, id));
  if (!raw) return null;
  return raw.startsWith('{') ? (JSON.parse(raw) as CalendarMark).link : raw;
}

async function call(email: string, token: string, path: string, method: string, event?: CalendarEvent) {
  const response = await fetch(api + path, {
    method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: event ? JSON.stringify(body(event)) : undefined,
  });
  const warning = credentialKey(email);
  if (response.status === 401 || response.status === 403) {
    await appStorage.setItem(warning, '1').catch(() => {});
    await invalidateCalendarToken(token).catch(() => {});
    throw new DomainError('CALENDAR_DENIED', 'Google rechazó el permiso. Vuelve a sincronizar para autorizar el acceso.');
  }
  if (response.ok) await appStorage.removeItem(warning).catch(() => {});
  return response;
}

const credentialKey = (email: string) => 'ih-calendar-denied:' + email.trim().toLowerCase();
export const calendarDenied = (email: string) => appStorage.getItem(credentialKey(email));

function check(response: Response) {
  if (response.ok) return;
  throw new DomainError('CALENDAR_ERROR', 'Google Calendar no pudo completar la acción. Intenta de nuevo.');
}

type CalendarMark = { link: string; startsAt: string };

export function calendarAccountUrl(link: string, email: string) {
  const url = new URL(link);
  url.searchParams.set('authuser', email);
  return url.toString();
}

export async function syncCalendar(e: CalendarEvent, email: string) {
  return writeEvent(e, email, await calendarToken(email));
}

async function writeEvent(e: CalendarEvent, email: string, token: string) {
  let response = await call(email, token, updates, 'POST', e);
  if (response.status === 409) {
    response = await call(email, token, `/${e.id}`, 'GET');
    check(response);
    const existing: GoogleEvent = await response.clone().json();
    if (existing.organizer?.self) response = await call(email, token, `/${e.id}${updates}`, 'PUT', e);
  }
  check(response);
  const event: GoogleEvent = await response.json();
  if (event.htmlLink) await appStorage.setItem(key(email, e.sessionId), JSON.stringify({ link: event.htmlLink, startsAt: e.startsAt }));
  return event;
}

export async function removeCalendar(e: CalendarEvent, email: string) {
  await deleteEvent(e.sessionId, email, await calendarToken(email));
}

async function deleteEvent(sessionId: string, email: string, token: string) {
  const response = await call(email, token, `/${calendarEventId(sessionId)}?sendUpdates=all`, 'DELETE');
  if (response.status !== 404 && response.status !== 410) check(response);
  await appStorage.removeItem(key(email, sessionId));
}

export async function syncAgenda(agenda: SessionView[], email: string) {
  const prefix = key(email, '');
  const keys = (await appStorage.getAllKeys()).filter(k => k.startsWith(prefix));
  const marks = await appStorage.multiGet(keys);
  const starts = new Map(marks.flatMap(([id, value]) => value
    ? [[id.slice(prefix.length), value.startsWith('{') ? (JSON.parse(value) as CalendarMark).startsAt : null] as const]
    : []));
  const plan = planAgendaSync(agenda, id => starts.has(id), id => starts.get(id) ?? null, [...starts.keys()], Date.now());
  const counts = { created: 0, updated: 0, removed: 0, orphaned: 0, errors: 0 };
  if (!plan.create.length && !plan.update.length && !plan.remove.length && !plan.orphans.length) return syncSummary(counts, true);
  const token = await calendarToken(email);
  for (const session of plan.create) {
    await writeEvent(sessionToEvent(session, appUrl || 'inteligencia-humana:/'), email, token);
    counts.created++;
  }
  for (const session of plan.update) {
    await writeEvent(sessionToEvent(session, appUrl || 'inteligencia-humana:/'), email, token);
    counts.updated++;
  }
  for (const session of plan.remove) {
    await deleteEvent(session.id, email, token);
    counts.removed++;
  }
  for (const id of plan.orphans) {
    await deleteEvent(id, email, token);
    counts.orphaned++;
  }
  return syncSummary(counts, true);
}

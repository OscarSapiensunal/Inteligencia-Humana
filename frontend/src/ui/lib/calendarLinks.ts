/**
 * Alternativas que no necesitan permisos: abrir Google Calendar con el evento
 * prellenado o descargar un .ics (Outlook, Apple Calendar…).
 */
import type { CalendarEvent } from '@/domain/calendar';

const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function googleTemplateUrl(e: CalendarEvent): string {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${stamp(e.startsAt)}/${stamp(e.endsAt)}`,
    details: e.description,
    ctz: 'America/Bogota',
  });
  if (e.location) p.set('location', e.location);
  if (e.attendees.length) p.set('add', e.attendees.join(','));
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

const escapeIcs = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');

/** RFC 5545 pide líneas de máximo 75 octetos; se pliegan con CRLF + espacio. */
function fold(line: string): string {
  const out: string[] = [];
  let cur = '';
  for (const ch of line) {
    if (new TextEncoder().encode(cur + ch).length > 74) { out.push(cur); cur = ' '; }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n');
}

export function icsFile(e: CalendarEvent): Blob {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Inteligencia Humana//Tutorias UNAL//ES', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.id}@inteligencia-humana`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(e.startsAt)}`,
    `DTEND:${stamp(e.endsAt)}`,
    `SUMMARY:${escapeIcs(e.title)}`,
    `DESCRIPTION:${escapeIcs(e.description)}`,
    ...(e.location ? [`LOCATION:${escapeIcs(e.location)}`] : []),
    ...e.attendees.map((a) => `ATTENDEE;ROLE=REQ-PARTICIPANT:mailto:${a}`),
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Tutoría en 1 hora', 'TRIGGER:-PT1H', 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return new Blob([lines.map(fold).join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' });
}

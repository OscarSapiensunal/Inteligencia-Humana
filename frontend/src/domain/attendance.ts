/**
 * HU-21 (confirmación de asistencia) y RF-34 (bloqueo por inasistencias repetidas).
 * Mismas reglas y valores que backend/tutoring/attendance.py:
 * - Cada parte responde por la otra, una sola vez, desde el inicio hasta 48 h después del fin.
 * - Si nadie responde no pasa nada.
 * - Una inasistencia cuenta si alguien dijo "no asistió" y nadie en esa tutoría dijo "sí asistió" de esa persona.
 * - Con 3 inasistencias en 30 días no se pueden agendar tutorías nuevas hasta que la más antigua cumpla 30 días.
 */
import type { AttendanceStanding, ID, ISODateTime } from './types.ts';

export const ATTENDANCE_WINDOW_HOURS = 48;
export const ABSENCE_LIMIT = 3;
export const ABSENCE_PERIOD_DAYS = 30;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export function attendanceClosesAt(endsAt: ISODateTime): ISODateTime {
  return new Date(Date.parse(endsAt) + ATTENDANCE_WINDOW_HOURS * HOUR).toISOString();
}

export type AttendanceWindow = 'before' | 'open' | 'closed';

/** Si ya se puede responder por la asistencia. `closesAt` viene del servidor; si falta, se calcula igual que allá. */
export function attendanceWindow(post: { startsAt: ISODateTime; endsAt: ISODateTime }, closesAt: ISODateTime | undefined,
  now: Date): AttendanceWindow {
  const t = now.getTime();
  if (t < Date.parse(post.startsAt)) return 'before';
  return t > Date.parse(closesAt ?? attendanceClosesAt(post.endsAt)) ? 'closed' : 'open';
}

/** Un "asistió / no asistió" guardado, con la hora de inicio de su tutoría. */
export interface AttendanceRecord {
  sessionId: ID;
  attendeeId: ID;
  attended: boolean;
  sessionStartsAt: ISODateTime;
}

/** Inicio de cada tutoría desde `since` en la que la persona cuenta como ausente, de la más reciente a la más antigua. */
export function absenceStarts(records: AttendanceRecord[], accountId: ID, since: Date): ISODateTime[] {
  const aboutThem = records.filter((r) => r.attendeeId === accountId && Date.parse(r.sessionStartsAt) >= since.getTime());
  const seen = new Set(aboutThem.filter((r) => r.attended).map((r) => r.sessionId));
  const absent = new Map<ID, ISODateTime>();
  for (const r of aboutThem) if (!r.attended && !seen.has(r.sessionId)) absent.set(r.sessionId, r.sessionStartsAt);
  return [...absent.values()].sort((a, b) => Date.parse(b) - Date.parse(a));
}

export function standingFrom(records: AttendanceRecord[], accountId: ID, now: Date): AttendanceStanding {
  const starts = absenceStarts(records, accountId, new Date(now.getTime() - ABSENCE_PERIOD_DAYS * DAY));
  const third = starts[ABSENCE_LIMIT - 1];
  return {
    absences: starts.length,
    limit: ABSENCE_LIMIT,
    periodDays: ABSENCE_PERIOD_DAYS,
    // El bloqueo termina cuando la más antigua de esas inasistencias sale del periodo.
    blockedUntil: third ? new Date(Date.parse(third) + ABSENCE_PERIOD_DAYS * DAY).toISOString() : null,
  };
}

/** Aviso para la persona: bloqueada, a una inasistencia del bloqueo, o nada. */
export function standingNotice(s: AttendanceStanding, formatWhen: (iso: ISODateTime) => string):
  { tone: 'error' | 'info'; text: string } | null {
  if (s.blockedUntil) {
    return {
      tone: 'error',
      text: `Tienes ${s.absences} inasistencias en los últimos ${s.periodDays} días. Podrás agendar tutorías nuevas desde el ${formatWhen(s.blockedUntil)}. Las que ya tienes agendadas siguen igual.`,
    };
  }
  if (s.absences === s.limit - 1) {
    return {
      tone: 'info',
      text: `Llevas ${s.absences} ${s.absences === 1 ? 'inasistencia' : 'inasistencias'} en los últimos ${s.periodDays} días. Con ${s.limit} no podrás agendar tutorías nuevas por un tiempo.`,
    };
  }
  return null;
}

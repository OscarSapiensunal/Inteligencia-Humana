/** Agenda, cancelación y asistencia (HU-21) de tutorías en el adaptador en memoria. */
import type { SessionRepository } from '@/domain/ports';
import type { SessionView } from '@/domain/types';
import { DomainError } from '@/domain/rules';
import { attendanceClosesAt, attendanceWindow } from '@/domain/attendance';
import type { MockContext } from './mockContext';

const firstName = (name: string) => name.split(/\s+/)[0] ?? name;

export function createSessionsMock(ctx: MockContext): SessionRepository {
  const { db, save, delay, account, toPublic, viewPost, getPost, seedAccountIds, reviews, attendance } = ctx;

  return {
    async mine(accountId) {
      const views: SessionView[] = db.sessions
        .filter((s) => s.participants.some((p) => p.accountId === accountId))
        .map((s) => {
          const me = s.participants.find((p) => p.accountId === accountId)!;
          const records = attendance().filter((r) => r.sessionId === s.id);
          const counterparts = s.participants
            .filter((p) => p.accountId !== accountId && (me.role === 'LEARNER' ? p.role === 'TUTOR' : true))
            .map((p) => {
              const a = account(p.accountId);
              // Las cuentas de ejemplo tienen correos inventados que podrían ser de personas reales:
              // nunca se exponen, así Google Calendar no les manda invitaciones.
              // El teléfono solo en tutorías programadas, igual que el backend.
              const phone = s.status === 'SCHEDULED' ? { phone: a.phone ?? '' } : {};
              const attended = records.find((r) => r.reporterId === accountId && r.attendeeId === p.accountId)?.attended ?? null;
              return { ...toPublic(a), institutionalEmail: seedAccountIds.has(a.id) ? '' : a.institutionalEmail, ...phone, attended };
            });
          const mine = reviews().find((r) => r.sessionId === s.id && r.reviewerId === accountId);
          const myReview = mine ? { id: mine.id, rating: mine.rating, comment: mine.comment, status: mine.status, createdAt: mine.createdAt } : null;
          const aboutMe = records.filter((r) => r.attendeeId === accountId).map((r) => r.attended);
          const post = getPost(s.postId);
          return {
            ...s, post: viewPost(post), counterparts, myRole: me.role, myReview,
            myAttendance: aboutMe.length ? aboutMe.some(Boolean) : null,
            attendanceClosesAt: attendanceClosesAt(post.endsAt),
          };
        })
        .sort((a, b) => a.post.startsAt.localeCompare(b.post.startsAt));
      return delay(views);
    },
    async cancel(accountId, sessionId) {
      const s = db.sessions.find((x) => x.id === sessionId);
      if (!s || !s.participants.some((p) => p.accountId === accountId)) {
        throw new DomainError('FORBIDDEN', 'No participas en esta tutoría.');
      }
      s.status = 'CANCELLED'; save();
      return delay(undefined);
    },
    async reportAttendance(accountId, sessionId, attendeeId, attended) {
      // Mismas reglas que backend/tutoring/attendance.py.
      const s = db.sessions.find((x) => x.id === sessionId);
      const me = s?.participants.find((p) => p.accountId === accountId);
      if (!s || !me) throw new DomainError('FORBIDDEN', 'No participas en esta tutoría.');
      if (s.status === 'CANCELLED') throw new DomainError('STATE', 'Esta tutoría fue cancelada.');
      const other = s.participants.find((p) => p.accountId === attendeeId);
      if (!other || other.role === me.role) throw new DomainError('INVALID', 'Solo puedes responder por la otra parte de la tutoría.');
      const window = attendanceWindow(getPost(s.postId), undefined, new Date());
      if (window === 'before') throw new DomainError('TOO_EARLY', 'Podrás responder cuando empiece la tutoría.');
      if (window === 'closed') throw new DomainError('WINDOW_CLOSED', 'Ya pasó el plazo: se puede responder hasta 48 horas después de la tutoría.');
      if (attendance().some((r) => r.sessionId === sessionId && r.reporterId === accountId && r.attendeeId === attendeeId)) {
        throw new DomainError('DUPLICATE', `Ya respondiste si ${firstName(account(attendeeId).fullName)} asistió.`);
      }
      attendance().push({ sessionId, reporterId: accountId, attendeeId, attended, createdAt: ctx.now() });
      save();
      return delay(undefined);
    },
    async attendanceStanding(accountId) {
      return delay(ctx.standing(accountId));
    },
  };
}

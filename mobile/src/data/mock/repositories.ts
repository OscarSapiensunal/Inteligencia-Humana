import { summarizeRatings } from '@/domain/reputation';
import { standingFrom, standingNotice, type AttendanceRecord } from '@/domain/attendance';
import type { Account, AttendanceStanding, ID, Post, PostView, PublicAccount, TutorReputation } from '@/domain/types';
import { DomainError } from '@/domain/rules';
import type { MockContext } from '@/infrastructure/mock/mockContext';
import { createPaymentsMock, createWaitlistMock } from '@/infrastructure/mock/extras';
import { createAuthMock } from '@/infrastructure/mock/auth';
import { createPostsMock } from '@/infrastructure/mock/posts';
import { createSessionsMock } from '@/infrastructure/mock/sessions';
import { createProfilesMock } from '@/infrastructure/mock/profiles';
import { createNotificationsMock, createReviewsMock } from '@/infrastructure/mock/reviews';
import type { MobileRepositories } from '~/application/MobileRepositories';
import { DEMO_EMAIL, buildSeed, type MockDb, type StoredAccount, type StoredAttendance, type StoredReview } from '@/infrastructure/mock/seed';

const LATENCY_MS = 140;
const SEED_ACCOUNT_IDS = new Set(buildSeed().accounts.map((a) => a.id));

export function createMockRepositories(db: MockDb, persist: (value: string) => void): MobileRepositories {
  const seedAccountIds = SEED_ACCOUNT_IDS;
  const save = () => persist(JSON.stringify(db));
  const delay = <T,>(value: T): Promise<T> => {
    const snapshot: T = value === undefined ? value : JSON.parse(JSON.stringify(value));
    return new Promise((resolve) => setTimeout(() => resolve(snapshot), LATENCY_MS));
  };
  const nextId = (prefix: string) => `${prefix}-${++db.seq}`;
  const now = () => new Date().toISOString();

  const stored = (id: ID): StoredAccount => {
    const a = db.accounts.find((x) => x.id === id);
    if (!a) throw new DomainError('NOT_FOUND', 'No encontramos esa cuenta.');
    return a;
  };
  /** Tutorías realizadas como tutor: sesiones realizadas en las que la persona es TUTOR (igual que el backend). */
  const completedAsTutor = (id: ID): number => db.sessions.filter((s) =>
    s.status === 'COMPLETED' && s.participants.some((p) => p.accountId === id && p.role === 'TUTOR')).length;
  const reviews = (): StoredReview[] => (db.reviews ??= []);
  const attendance = (): StoredAttendance[] => (db.attendance ??= []);
  const standing = (accountId: ID): AttendanceStanding => {
    const startsOf = new Map(db.sessions.map((s) => [s.id, db.posts.find((p) => p.id === s.postId)?.startsAt]));
    const records: AttendanceRecord[] = attendance().flatMap((r) => {
      const sessionStartsAt = startsOf.get(r.sessionId);
      return sessionStartsAt ? [{
        sessionId: r.sessionId, attendeeId: r.attendeeId, attended: r.attended, sessionStartsAt,
        markedAt: r.createdAt, appealStatus: r.appeal?.status ?? null,
      }] : [];
    });
    return standingFrom(records, accountId, new Date());
  };
  const assertCanSchedule = (accountId: ID, who?: string) => {
    const s = standing(accountId);
    if (s.blockedUntil && who) throw new DomainError('ABSENCE_BLOCK', `${who} no puede agendar tutorías nuevas por ahora. Elige a otra persona.`);
    const when = (iso: string) => new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
    if (s.blockedUntil) throw new DomainError('ABSENCE_BLOCK', standingNotice(s, when)!.text);
  };
  /** Promedio y cantidad de reseñas visibles; sin reseñas el promedio es null, nunca 0 (igual que el backend). */
  const ratingOf = (id: ID): { ratingAvg: number | null; ratingCount: number } =>
    summarizeRatings(reviews().filter((r) => r.tutorId === id));
  const withReputation = (a: StoredAccount): Account => ({ ...a, completedTutorings: completedAsTutor(a.id), ...ratingOf(a.id) });
  const account = (id: ID): Account => withReputation(stored(id));
  const toPublic = (a: StoredAccount): PublicAccount => ({
    id: a.id, fullName: a.fullName, faculty: a.faculty, hasTutorProfile: !!a.tutorProfile?.active,
  });
  const toReputed = (a: StoredAccount): PublicAccount & TutorReputation => ({
    ...toPublic(a), completedTutorings: completedAsTutor(a.id), ...ratingOf(a.id),
  });

  const viewPost = (p: Post): PostView => {
    const subject = db.subjects.find((s) => s.id === p.subjectId)!;
    const category = db.categories.find((c) => c.id === subject.categoryId)!;
    const rs = db.responses.filter((r) => r.postId === p.id && r.status !== 'WITHDRAWN');
    return {
      ...p,
      author: toPublic(account(p.authorId)),
      subject,
      category,
      responseCount: rs.length,
      acceptedCount: rs.filter((r) => r.status === 'ACCEPTED').length,
    };
  };

  const getPost = (id: ID): Post => {
    const p = db.posts.find((x) => x.id === id);
    if (!p) throw new DomainError('NOT_FOUND', 'Esta publicación ya no existe.');
    return p;
  };

  const ctx: MockContext = {
    db, seedAccountIds, save, delay, nextId, now, reviews, attendance, standing, assertCanSchedule,
    stored, account, withReputation, toPublic, toReputed, viewPost, getPost,
  };
  const auth = createAuthMock(ctx);
  return {
    auth: {
      ...auth,
      async demoSignIn() {
        const result = await auth.emailSignIn!(DEMO_EMAIL);
        if (result.status !== 'signed-in') throw new Error('No se encontró la cuenta de ejemplo.');
        return result.account;
      },
    },
    catalog: { categories: () => delay(db.categories), subjects: () => delay(db.subjects) },
    posts: createPostsMock(ctx),
    sessions: createSessionsMock(ctx),
    profiles: createProfilesMock(ctx),
    notifications: createNotificationsMock(ctx),
    reviews: createReviewsMock(ctx),
    payments: createPaymentsMock(ctx),
    waitlist: createWaitlistMock(ctx),
  };
}

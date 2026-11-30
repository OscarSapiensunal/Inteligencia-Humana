/**
 * Implementación en memoria de los puertos. Sirve para desarrollar el front
 * sin depender del backend y como especificación ejecutable de lo que
 * esperamos de la API de Django. Persiste en localStorage solo por comodidad.
 */
import type {
  Account, ID, Post, PostFilters, PostResponseView, PostView, PublicAccount,
  SessionView, TutoringSession,
} from '@/domain/types';
import type { DataRepositories, SignInResult, SignUpInput } from '@/domain/ports';
import { DomainError, canRespond, isInstitutionalEmail, overlaps, toDate, validatePostDraft, type PostDraft } from '@/domain/rules';
import { matchesSearch } from '@/domain/search';
import { decodeJwtPayload, type GoogleIdClaims } from '@/infrastructure/google/gis';
import { DEMO_EMAIL, buildSeed, type MockDb } from './seed';

const STORAGE_KEY = 'ih-mock-db-v1';
const LATENCY_MS = 220;
const SEED_ACCOUNT_IDS = new Set(buildSeed().accounts.map((a) => a.id));

function load(): MockDb {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as MockDb;
  } catch { /* almacenamiento no disponible: seguimos en memoria */ }
  return buildSeed();
}

export function resetMockDb(): void {
  try { localStorage.removeItem(STORAGE_KEY); } catch { /* noop */ }
}

export function createMockRepositories(): DataRepositories {
  const db = load();
  /** Primeras veces con Google pendientes de consentimiento (solo en memoria). */
  const pendingSignUps = new Map<string, { fullName: string; email: string }>();

  const save = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(db)); } catch { /* noop */ }
  };
  const delay = <T,>(value: T): Promise<T> =>
    new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), LATENCY_MS));
  const nextId = (prefix: string) => `${prefix}-${++db.seq}`;
  const now = () => new Date().toISOString();

  const account = (id: ID): Account => {
    const a = db.accounts.find((x) => x.id === id);
    if (!a) throw new DomainError('NOT_FOUND', 'No encontramos esa cuenta.');
    return a;
  };
  const toPublic = (a: Account): PublicAccount => ({
    id: a.id, fullName: a.fullName, faculty: a.faculty, hasTutorProfile: !!a.tutorProfile?.active,
  });

  const refreshExpired = () => {
    const t = Date.now();
    db.posts.forEach((p) => {
      if (p.status === 'OPEN' && new Date(p.startsAt).getTime() < t) p.status = 'EXPIRED';
    });
  };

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

  /** BR-10: ¿la persona ya tiene una tutoría programada en esa franja? */
  const assertFree = (accountId: ID, slot: Post, whoLabel: string) => {
    const busy = db.sessions.some((s) => {
      if (s.status !== 'SCHEDULED') return false;
      if (!s.participants.some((pp) => pp.accountId === accountId)) return false;
      const other = getPost(s.postId);
      return other.id !== slot.id && overlaps(other, slot);
    });
    if (busy) {
      throw new DomainError('SCHEDULE_CONFLICT', `${whoLabel} ya tiene una tutoría programada que se cruza con este horario.`);
    }
  };

  const sessionFor = (post: Post): TutoringSession => {
    let s = db.sessions.find((x) => x.postId === post.id && x.status === 'SCHEDULED');
    if (!s) {
      s = {
        id: nextId('ts'), postId: post.id, status: 'SCHEDULED', createdAt: now(),
        placeOrLink: post.modality === 'IN_PERSON' ? post.place : 'Enlace por definir',
        participants: [],
      };
      db.sessions.push(s);
    }
    return s;
  };

  return {
    auth: {
      async currentAccount() {
        return delay(db.currentAccountId ? account(db.currentAccountId) : null);
      },
      /**
       * El mock confía en el contenido del ID token sin verificar la firma de Google.
       * El backend real DEBE verificarlo (google-auth: id_token.verify_oauth2_token) y revisar `hd`.
       */
      async signInWithGoogle(credential): Promise<SignInResult> {
        let claims: GoogleIdClaims;
        try { claims = decodeJwtPayload<GoogleIdClaims>(credential); } catch {
          throw new DomainError('BAD_TOKEN', 'Google no devolvió una sesión válida. Intenta de nuevo.');
        }
        const email = claims.email.trim().toLowerCase();
        if (claims.hd !== 'unal.edu.co' || !isInstitutionalEmail(email)) {
          throw new DomainError('EMAIL_DOMAIN', `${email} no es una cuenta de la Nacional. Ingresa con tu correo @unal.edu.co.`);
        }
        const found = db.accounts.find((x) => x.institutionalEmail === email);
        if (found) {
          db.currentAccountId = found.id; save();
          return delay({ status: 'signed-in', account: found });
        }
        const signUpToken = nextId('signup');
        const fullName = claims.name ?? [claims.given_name, claims.family_name].filter(Boolean).join(' ');
        pendingSignUps.set(signUpToken, { fullName, email });
        return delay({ status: 'needs-sign-up', signUpToken, fullName, institutionalEmail: email });
      },
      async completeSignUp(input: SignUpInput) {
        const pending = pendingSignUps.get(input.signUpToken);
        if (!pending) throw new DomainError('SIGN_UP_EXPIRED', 'Vuelve a ingresar con Google para crear tu cuenta.');
        if (!input.consent) {
          throw new DomainError('CONSENT', 'Necesitamos tu autorización de tratamiento de datos para crear la cuenta.');
        }
        if (db.accounts.some((a) => a.institutionalEmail === pending.email)) {
          throw new DomainError('EMAIL_TAKEN', 'Ya existe una cuenta con ese correo. Ingresa con Google.');
        }
        const a: Account = {
          id: nextId('a'), fullName: input.fullName.trim() || pending.fullName, institutionalEmail: pending.email,
          faculty: input.faculty, activeRole: 'LEARNER', interestCategoryIds: input.interestCategoryIds,
          createdAt: now(),
        };
        db.accounts.push(a);
        pendingSignUps.delete(input.signUpToken);
        db.currentAccountId = a.id; save();
        return delay(a);
      },
      async demoSignIn() {
        const a = db.accounts.find((x) => x.institutionalEmail === DEMO_EMAIL)!;
        db.currentAccountId = a.id; save();
        return delay(a);
      },
      async logout() {
        db.currentAccountId = null; save();
        return delay(undefined);
      },
    },

    catalog: {
      categories: async () => delay(db.categories),
      subjects: async () => delay(db.subjects),
    },

    posts: {
      async list(filters: PostFilters = {}) {
        refreshExpired();
        const result = db.posts
          .filter((p) => (filters.authorId ? p.authorId === filters.authorId && p.status !== 'CANCELLED' : p.status === 'OPEN'))
          .map(viewPost)
          .filter((p) =>
            (!filters.type || p.type === filters.type) &&
            (!filters.categoryId || p.category.id === filters.categoryId) &&
            (!filters.subjectId || p.subjectId === filters.subjectId) &&
            (!filters.modality || p.modality === filters.modality) &&
            matchesSearch(filters.text, p.title, p.description, p.subject.name, p.category.name, p.author.fullName))
          .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
        return delay(result);
      },
      async get(id) {
        refreshExpired();
        return delay(viewPost(getPost(id)));
      },
      async create(authorId, draft: PostDraft) {
        const author = account(authorId);
        const errors = validatePostDraft(draft);
        if (Object.keys(errors).length) throw new DomainError('INVALID', Object.values(errors)[0]!);
        if (draft.type === 'OFFER' && !author.tutorProfile?.active) {
          throw new DomainError('NOT_TUTOR', 'Activa tu perfil de tutor para publicar ofertas.');
        }
        const p: Post = {
          id: nextId('p'), authorId, type: draft.type, subjectId: draft.subjectId,
          title: draft.title.trim(), description: draft.description.trim(),
          modality: draft.modality, place: draft.modality === 'IN_PERSON' ? draft.place?.trim() : undefined,
          price: draft.price, capacity: draft.type === 'REQUEST' ? 1 : draft.capacity,
          startsAt: toDate(draft.date, draft.startTime).toISOString(),
          endsAt: toDate(draft.date, draft.endTime).toISOString(),
          status: 'OPEN', publishedAt: now(),
        };
        db.posts.push(p); save();
        return delay(viewPost(p));
      },
      async cancel(actorId, postId) {
        const p = getPost(postId);
        if (p.authorId !== actorId) throw new DomainError('FORBIDDEN', 'Solo quien publicó puede retirarla.');
        p.status = 'CANCELLED';
        db.sessions.filter((s) => s.postId === p.id).forEach((s) => { s.status = 'CANCELLED'; });
        save();
        return delay(undefined);
      },
      async responses(actorId, postId) {
        const p = getPost(postId);
        const rs = db.responses.filter((r) =>
          r.postId === postId && r.status !== 'WITHDRAWN' && (p.authorId === actorId || r.responderId === actorId));
        return delay(rs.map<PostResponseView>((r) => ({ ...r, responder: toPublic(account(r.responderId)) })));
      },
      async respond(actorId, postId, message) {
        const me = account(actorId);
        const p = getPost(postId);
        const check = canRespond(me, p);
        if (!check.ok) throw new DomainError('CANNOT_RESPOND', check.reason!);
        if (db.responses.some((r) => r.postId === postId && r.responderId === actorId && r.status !== 'WITHDRAWN')) {
          throw new DomainError('DUPLICATE', 'Ya respondiste a esta publicación.');
        }
        assertFree(actorId, p, 'Tú');
        const r = { id: nextId('r'), postId, responderId: actorId, message: message.trim(), createdAt: now() };
        if (p.type === 'OFFER') {
          // Inscripción a una oferta: se confirma al instante mientras haya cupo.
          db.responses.push({ ...r, status: 'ACCEPTED', respondedAt: now() });
          const s = sessionFor(p);
          if (!s.participants.some((x) => x.role === 'TUTOR')) s.participants.push({ accountId: p.authorId, role: 'TUTOR' });
          s.participants.push({ accountId: actorId, role: 'LEARNER' });
          const taken = s.participants.filter((x) => x.role === 'LEARNER').length;
          if (taken >= p.capacity) p.status = 'FULL';
        } else {
          db.responses.push({ ...r, status: 'PENDING' });
        }
        save();
        return delay(undefined);
      },
      async withdraw(actorId, responseId) {
        const r = db.responses.find((x) => x.id === responseId);
        if (!r || r.responderId !== actorId) throw new DomainError('FORBIDDEN', 'No puedes retirar esta postulación.');
        if (r.status !== 'PENDING') throw new DomainError('STATE', 'Solo puedes retirar postulaciones pendientes.');
        r.status = 'WITHDRAWN'; save();
        return delay(undefined);
      },
      async accept(actorId, responseId) {
        const r = db.responses.find((x) => x.id === responseId);
        if (!r) throw new DomainError('NOT_FOUND', 'Esa postulación ya no existe.');
        const p = getPost(r.postId);
        if (p.authorId !== actorId) throw new DomainError('FORBIDDEN', 'Solo quien publicó puede elegir.');
        if (p.status !== 'OPEN' || r.status !== 'PENDING') throw new DomainError('STATE', 'Esta postulación ya no se puede aceptar.');
        // BR-10: ninguno de los dos puede tener otra tutoría en la franja.
        assertFree(actorId, p, 'Tú');
        assertFree(r.responderId, p, account(r.responderId).fullName.split(' ')[0]!);
        // BR-09: se acepta una y se rechazan las demás, todo junto.
        db.responses.filter((x) => x.postId === p.id && x.status === 'PENDING').forEach((x) => {
          x.status = x.id === r.id ? 'ACCEPTED' : 'REJECTED';
          x.respondedAt = now();
        });
        const s = sessionFor(p);
        s.participants = [
          { accountId: r.responderId, role: 'TUTOR' },
          { accountId: p.authorId, role: 'LEARNER' },
        ];
        p.status = 'FULL';
        save();
        return delay(undefined);
      },
      async myResponses(actorId) {
        const mine = db.responses.filter((r) => r.responderId === actorId && r.status !== 'WITHDRAWN');
        return delay(mine.map((r) => ({
          ...r, responder: toPublic(account(r.responderId)), post: viewPost(getPost(r.postId)),
        })));
      },
    },

    sessions: {
      async mine(accountId) {
        const views: SessionView[] = db.sessions
          .filter((s) => s.participants.some((p) => p.accountId === accountId))
          .map((s) => {
            const me = s.participants.find((p) => p.accountId === accountId)!;
            const counterparts = s.participants
              .filter((p) => p.accountId !== accountId && (me.role === 'LEARNER' ? p.role === 'TUTOR' : true))
              .map((p) => {
                const a = account(p.accountId);
                // Las cuentas de ejemplo tienen correos inventados que podrían ser de personas reales:
                // nunca se exponen, así Google Calendar no les manda invitaciones.
                return { ...toPublic(a), institutionalEmail: SEED_ACCOUNT_IDS.has(a.id) ? '' : a.institutionalEmail };
              });
            return { ...s, post: viewPost(getPost(s.postId)), counterparts, myRole: me.role };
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
    },

    profiles: {
      async publicAccount(id) {
        const a = account(id);
        return delay({ ...toPublic(a), tutorProfile: a.tutorProfile });
      },
      async saveTutorProfile(accountId, profile) {
        const a = account(accountId);
        if (profile.active && profile.subjectIds.length === 0) {
          throw new DomainError('INVALID', 'Elige al menos una materia que puedas enseñar.');
        }
        a.tutorProfile = { id: a.tutorProfile?.id ?? nextId('tp'), accountId, ...profile };
        save();
        return delay(a);
      },
      async setActiveRole(accountId, role) {
        const a = account(accountId);
        if (role === 'TUTOR' && !a.tutorProfile?.active) {
          throw new DomainError('NOT_TUTOR', 'Primero activa tu perfil de tutor.');
        }
        a.activeRole = role; save();
        return delay(a);
      },
    },
  };
}

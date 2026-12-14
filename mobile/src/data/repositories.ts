import { slotsToPayload } from '@/domain/weekdaySlots';
/**
 * Adaptador HTTP de los puertos contra la API de Django (rutas en backend/accounts, catalog y tutoring: urls.py).
 */
import type { Account, PostResponseView, PostView, PublicAccountDetail, SessionView, TutorCard } from '@/domain/types';
import type { SignInResult } from '@/domain/ports';
import type { MobileRepositories } from '~/application/MobileRepositories';
import { DomainError, type DirectRequestDraft } from '@/domain/rules';
import { slotDate } from './dates';
import { createHttpClient, type TokenStorage } from './http';

type SignInResponse =
  | { access: string; refresh: string }
  | { signUpRequired: true; signUpToken: string; fullName: string; institutionalEmail: string };

const schedule = (d: Pick<DirectRequestDraft, 'date' | 'startTime' | 'endTime'>) => ({
  startsAt: slotDate(d.date, d.startTime).toISOString(),
  endsAt: slotDate(d.date, d.endTime).toISOString(),
});

export function createHttpRepositories(baseUrl: string, storage: TokenStorage, options: { emailLogin?: boolean } = {}): MobileRepositories {
  const http = createHttpClient(baseUrl, storage);
  const qs = (o: object) => {
    const p = new URLSearchParams();
    Object.entries(o).forEach(([k, v]) => { if (v) p.set(k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), String(v)); });
    const s = p.toString();
    return s ? `?${s}` : '';
  };

  /** El backend responde tokens si la cuenta existe, o pide completar el registro. */
  const toSignInResult = async (r: SignInResponse): Promise<SignInResult> => {
    if ('signUpRequired' in r) {
      return { status: 'needs-sign-up', signUpToken: r.signUpToken, fullName: r.fullName, institutionalEmail: r.institutionalEmail };
    }
    await http.setSession(r);
    return { status: 'signed-in', account: await http.get<Account>('/accounts/me/') };
  };

  return {
    auth: {
      onSessionExpired: http.onSessionExpired,
      currentAccount: async () => (await http.hasSession() ? http.get<Account>('/accounts/me/').catch(async (error) => {
        if (error instanceof DomainError && ['TOKEN_NOT_VALID', 'NOT_AUTHENTICATED', 'AUTHENTICATION_FAILED', 'HTTP_401'].includes(error.code.toUpperCase())) {
          await http.setSession(null);
          return null;
        }
        throw error;
      }) : null),
      signInWithGoogle: async (credential) => toSignInResult(await http.publicPost<SignInResponse>('/auth/google/', { credential })),
      ...(options.emailLogin
        ? { emailSignIn: async (email: string) => toSignInResult(await http.publicPost<SignInResponse>('/auth/email/', { email })) }
        : {}),
      completeSignUp: async (input) => {
        const t = await http.publicPost<{ access: string; refresh: string }>('/accounts/register/', input);
        await http.setSession(t);
        return http.get<Account>('/accounts/me/');
      },
      logout: async () => { await http.setSession(null); },
    },
    catalog: {
      categories: () => http.get('/categories/'),
      subjects: () => http.get('/subjects/'),
    },
    posts: {
      list: (f = {}) => http.get<PostView[]>(`/posts/${qs(f)}`),
      listPage: (f, page, pageSize) => http.get(`/posts/${qs({ ...f, page, pageSize })}`),
      update: (_a, id, edit) => http.patch(`/posts/${id}/`, edit),
      get: (id) => http.get<PostView>(`/posts/${id}/`),
      create: (_authorId, d) => http.post<PostView>('/posts/', {
        type: d.type, subjectId: d.subjectId, title: d.title, description: d.description,
        modality: d.modality, place: d.place, price: d.price, capacity: d.capacity, ...schedule(d),
      }),
      cancel: (_a, id) => http.post(`/posts/${id}/cancel/`),
      responses: (_a, id) => http.get<PostResponseView[]>(`/posts/${id}/responses/`),
      respond: (_a, id, message) => http.post(`/posts/${id}/responses/`, { message }),
      withdraw: (_a, rid) => http.post(`/responses/${rid}/withdraw/`),
      accept: (_a, rid) => http.post(`/responses/${rid}/accept/`),
      myResponses: () => http.get('/responses/mine/'),
      requestTutor: (_a, tutorId, d) => http.post<PostView>(`/tutors/${tutorId}/requests/`, {
        subjectId: d.subjectId, title: d.title, description: d.description,
        modality: d.modality, place: d.place, price: d.price, ...schedule(d),
      }),
      incoming: () => http.get<PostView[]>('/requests/incoming/'),
      answer: (_t, postId, accept) => http.post(`/posts/${postId}/answer/`, { accept }),
    },
    sessions: {
      reportAttendance: (_a, id, accountId, attended) => http.post(`/sessions/${id}/attendance/`, { accountId, attended }),
      attendanceStanding: () => http.get('/attendance/mine/'),
      appealAbsence: (_a, reportId, text) => http.post(`/attendance/reports/${reportId}/appeal/`, { text: text.trim() }),
      mine: () => http.get<SessionView[]>('/sessions/mine/'),
      cancel: (_a, id) => http.post(`/sessions/${id}/cancel/`),
    },
    waitlist: { giveUpSeat: id => http.post(`/posts/${id}/leave/`) },
    payments: {
      checkout: sessionId => http.post('/payments/checkout/', { sessionId }),
      forSession: id => http.get(`/payments/sessions/${id}/`),
      confirm: (sessionId, transactionId) => http.post('/payments/confirm/', { sessionId, transactionId }),
      checkoutOffer: postId => http.post('/payments/checkout/', { postId }),
      checkoutRequest: responseId => http.post('/payments/checkout/', { responseId }),
      postStatus: id => http.get(`/payments/posts/${id}/`),
      confirmPost: (postId, transactionId) => http.post('/payments/confirm/', { postId, transactionId }),
    },
    reviews: {
      forTutor: id => http.get(`/tutors/${id}/reviews/`),
      create: (id, rating, comment) => http.post(`/sessions/${id}/review/`, { rating, comment }),
    },
    notifications: {
      list: () => http.get('/notifications/'),
      unreadCount: async () => (await http.get<{ count: number }>('/notifications/unread-count/')).count,
      markRead: async id => { await http.post(`/notifications/${id}/read/`); },
      markAllRead: () => http.post('/notifications/read-all/'),
    },
    profiles: {
      publicAccount: (id) => http.get<PublicAccountDetail>(`/accounts/${id}/`),
      searchTutors: (f = {}) => http.get<TutorCard[]>(`/tutors/${qs(f)}`),
      searchTutorsPage: (f, page, pageSize) => http.get(`/tutors/${qs({ ...f, page, pageSize })}`),
      saveAccountDetails: (_a, details) => http.patch('/accounts/me/', details),
      exportMyData: format => http.blob(`/accounts/me/export/?formato=${format}`),
      saveTutorProfile: (_a, profile) => http.put<Account>('/accounts/me/tutor-profile/', { ...profile, availability: slotsToPayload(profile.availability) }),
      setActiveRole: (_a, role) => http.patch<Account>('/accounts/me/', { activeRole: role }),
    },
  };
}

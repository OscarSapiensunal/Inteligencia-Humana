/**
 * Adaptador HTTP de los puertos contra la API de Django (rutas en backend/accounts, catalog y tutoring: urls.py).
 */
import type {
  Account, PostResponseView, PostView, PublicAccount, SessionView, SyntheticDataStatus, TutorCard, TutorProfile,
} from '@/domain/types';
import type { DataRepositories, SignInResult } from '@/domain/ports';
import { toDate, type DirectRequestDraft } from '@/domain/rules';
import { createHttpClient, tokens } from './httpClient';

type SignInResponse =
  | { access: string; refresh: string }
  | { signUpRequired: true; signUpToken: string; fullName: string; institutionalEmail: string };

const schedule = (d: Pick<DirectRequestDraft, 'date' | 'startTime' | 'endTime'>) => ({
  startsAt: toDate(d.date, d.startTime).toISOString(),
  endsAt: toDate(d.date, d.endTime).toISOString(),
});

export function createHttpRepositories(baseUrl: string, options: { emailLogin?: boolean } = {}): DataRepositories {
  const http = createHttpClient(baseUrl);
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
    tokens.set(r.access, r.refresh);
    return { status: 'signed-in', account: await http.get<Account>('/accounts/me/') };
  };

  return {
    auth: {
      currentAccount: async () => (tokens.access ? http.get<Account>('/accounts/me/').catch(() => null) : null),
      signInWithGoogle: async (credential) => toSignInResult(await http.post<SignInResponse>('/auth/google/', { credential })),
      ...(options.emailLogin
        ? { emailSignIn: async (email: string) => toSignInResult(await http.post<SignInResponse>('/auth/email/', { email })) }
        : {}),
      completeSignUp: async (input) => {
        const t = await http.post<{ access: string; refresh: string }>('/accounts/register/', input);
        tokens.set(t.access, t.refresh);
        return http.get<Account>('/accounts/me/');
      },
      logout: async () => { tokens.clear(); },
    },
    catalog: {
      categories: () => http.get('/categories/'),
      subjects: () => http.get('/subjects/'),
    },
    posts: {
      list: (f = {}) => http.get<PostView[]>(`/posts/${qs(f)}`),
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
      mine: () => http.get<SessionView[]>('/sessions/mine/'),
      cancel: (_a, id) => http.post(`/sessions/${id}/cancel/`),
    },
    profiles: {
      publicAccount: (id) => http.get<PublicAccount & { tutorProfile?: TutorProfile }>(`/accounts/${id}/`),
      searchTutors: (f = {}) => http.get<TutorCard[]>(`/tutors/${qs(f)}`),
      saveTutorProfile: (_a, profile) => http.put<Account>('/accounts/me/tutor-profile/', profile),
      setActiveRole: (_a, role) => http.patch<Account>('/accounts/me/', { activeRole: role }),
    },
    admin: {
      syntheticData: () => http.get<SyntheticDataStatus>('/admin/synthetic-data/'),
      setSyntheticDataEnabled: (enabled) => http.patch<SyntheticDataStatus>('/admin/synthetic-data/', { enabled }),
    },
  };
}

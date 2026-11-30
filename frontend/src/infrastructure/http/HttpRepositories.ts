/**
 * Implementación HTTP de los puertos. Los endpoints siguen el diagrama de
 * arquitectura del Canva (/api/accounts, /api/requests, /api/applications,
 * /api/sessions) unificando solicitudes y ofertas en /posts, como en el
 * modelo relacional. Es el contrato propuesto para el equipo de backend.
 */
import type { Account, PostResponseView, PostView, PublicAccount, SessionView, TutorProfile } from '@/domain/types';
import type { DataRepositories, SignInResult } from '@/domain/ports';
import { toDate } from '@/domain/rules';
import { createHttpClient, tokens } from './httpClient';

export function createHttpRepositories(baseUrl: string): DataRepositories {
  const http = createHttpClient(baseUrl);
  const qs = (o: object) => {
    const p = new URLSearchParams();
    Object.entries(o).forEach(([k, v]) => { if (v) p.set(k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), String(v)); });
    const s = p.toString();
    return s ? `?${s}` : '';
  };

  return {
    auth: {
      currentAccount: async () => (tokens.access ? http.get<Account>('/accounts/me/').catch(() => null) : null),
      /**
       * POST /auth/google/ { credential } — el backend verifica el ID token con google-auth,
       * exige hd == "unal.edu.co" y responde tokens JWT, o pide completar el registro.
       */
      signInWithGoogle: async (credential): Promise<SignInResult> => {
        const r = await http.post<
          | { access: string; refresh: string }
          | { signUpRequired: true; signUpToken: string; fullName: string; institutionalEmail: string }
        >('/auth/google/', { credential });
        if ('signUpRequired' in r) {
          return { status: 'needs-sign-up', signUpToken: r.signUpToken, fullName: r.fullName, institutionalEmail: r.institutionalEmail };
        }
        tokens.set(r.access, r.refresh);
        return { status: 'signed-in', account: await http.get<Account>('/accounts/me/') };
      },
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
        modality: d.modality, place: d.place, price: d.price, capacity: d.capacity,
        startsAt: toDate(d.date, d.startTime).toISOString(),
        endsAt: toDate(d.date, d.endTime).toISOString(),
      }),
      cancel: (_a, id) => http.post(`/posts/${id}/cancel/`),
      responses: (_a, id) => http.get<PostResponseView[]>(`/posts/${id}/responses/`),
      respond: (_a, id, message) => http.post(`/posts/${id}/responses/`, { message }),
      withdraw: (_a, rid) => http.post(`/responses/${rid}/withdraw/`),
      accept: (_a, rid) => http.post(`/responses/${rid}/accept/`),
      myResponses: () => http.get('/responses/mine/'),
    },
    sessions: {
      mine: () => http.get<SessionView[]>('/sessions/mine/'),
      cancel: (_a, id) => http.post(`/sessions/${id}/cancel/`),
    },
    profiles: {
      publicAccount: (id) => http.get<PublicAccount & { tutorProfile?: TutorProfile }>(`/accounts/${id}/`),
      saveTutorProfile: (_a, profile) => http.put<Account>('/accounts/me/tutor-profile/', profile),
      setActiveRole: (_a, role) => http.patch<Account>('/accounts/me/', { activeRole: role }),
    },
  };
}

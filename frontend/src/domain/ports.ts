/**
 * Puertos (interfaces) que la UI usa. La implementación concreta
 * (mock en memoria o HTTP contra Django) se inyecta en infrastructure/container.ts.
 * La UI nunca importa fetch ni localStorage directamente.
 */
import type {
  Account, Category, ID, PostFilters, PostResponseView, PostView,
  SessionView, Subject, TutorProfile, PublicAccount,
} from './types';
import type { PostDraft } from './rules';
import type { CalendarEvent } from './calendar';

/**
 * La Nacional autentica con Google Workspace (@unal.edu.co), así que no hay contraseñas propias.
 * El front recibe un ID token de Google ("credential") y el backend lo verifica.
 */
export type SignInResult =
  | { status: 'signed-in'; account: Account }
  /** Primera vez: falta el consentimiento (Ley 1581) y completar el perfil. */
  | { status: 'needs-sign-up'; signUpToken: string; fullName: string; institutionalEmail: string };

export interface SignUpInput {
  signUpToken: string;
  fullName: string;
  faculty?: string;
  interestCategoryIds: ID[];
  consent: boolean;
}

export interface AuthRepository {
  currentAccount(): Promise<Account | null>;
  signInWithGoogle(credential: string): Promise<SignInResult>;
  completeSignUp(input: SignUpInput): Promise<Account>;
  /** Solo existe con los datos de ejemplo. */
  demoSignIn?(): Promise<Account>;
  logout(): Promise<void>;
}

/** Botón oficial "Continuar con Google" (Google Identity Services). */
export interface IdentityProvider {
  readonly enabled: boolean;
  /** Dibuja el botón dentro de `el`. Devuelve una función para limpiarlo. */
  mountButton(el: HTMLElement, onCredential: (credential: string) => void, onError: (message: string) => void): Promise<() => void>;
}

export type CalendarSyncResult = { status: 'created' | 'updated' | 'already-there'; link?: string; meetLink?: string };

/** Calendario del usuario (Google Calendar). */
export interface CalendarPort {
  readonly enabled: boolean;
  /**
   * Crea o actualiza el evento e invita a los demás participantes.
   * Debe llamarse directo desde un clic: puede abrir la ventana de permisos de Google.
   */
  addEvent(event: CalendarEvent, loginHint?: string): Promise<CalendarSyncResult>;
  /** Borra el evento si este navegador lo había sincronizado. Devuelve si lo borró. */
  removeEvent(event: Pick<CalendarEvent, 'id' | 'sessionId'>, loginHint?: string): Promise<boolean>;
  /** Enlace al evento si este navegador ya lo sincronizó. */
  syncedLink(sessionId: string): string | null;
}

export interface CatalogRepository {
  categories(): Promise<Category[]>;
  subjects(): Promise<Subject[]>;
}

export interface PostRepository {
  list(filters?: PostFilters): Promise<PostView[]>;
  get(id: ID): Promise<PostView>;
  create(authorId: ID, draft: PostDraft): Promise<PostView>;
  cancel(actorId: ID, postId: ID): Promise<void>;
  responses(actorId: ID, postId: ID): Promise<PostResponseView[]>;
  respond(actorId: ID, postId: ID, message: string): Promise<void>;
  withdraw(actorId: ID, responseId: ID): Promise<void>;
  /** Acepta una postulación: crea/actualiza la tutoría y verifica cruces (BR-09, BR-10). */
  accept(actorId: ID, responseId: ID): Promise<void>;
  myResponses(actorId: ID): Promise<(PostResponseView & { post: PostView })[]>;
}

export interface SessionRepository {
  mine(accountId: ID): Promise<SessionView[]>;
  cancel(accountId: ID, sessionId: ID): Promise<void>;
}

export interface ProfileRepository {
  publicAccount(id: ID): Promise<PublicAccount & { tutorProfile?: TutorProfile }>;
  saveTutorProfile(accountId: ID, profile: Pick<TutorProfile, 'bio' | 'subjectIds' | 'availability' | 'active'>): Promise<Account>;
  setActiveRole(accountId: ID, role: Account['activeRole']): Promise<Account>;
}

export interface Repositories {
  auth: AuthRepository;
  catalog: CatalogRepository;
  posts: PostRepository;
  sessions: SessionRepository;
  profiles: ProfileRepository;
  /** Servicios externos: viven aquí para inyectarlos igual que los repositorios. */
  identity: IdentityProvider;
  calendar: CalendarPort;
}

/** Lo que implementan el mock y el cliente HTTP (los datos propios de la plataforma). */
export type DataRepositories = Omit<Repositories, 'identity' | 'calendar'>;

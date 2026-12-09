/**
 * Entidades del dominio, con los mismos nombres que las tablas del modelo
 * relacional (account, tutor_profile, post, post_response, tutoring_session).
 */

export type ID = string;
/** Fecha-hora ISO 8601, p. ej. "2026-12-03T14:00:00-05:00" */
export type ISODateTime = string;
/** Dinero en COP como entero de pesos. Nunca float (regla del modelo). */
export type COP = number;

export type ActiveRole = 'LEARNER' | 'TUTOR';

export interface Category {
  id: ID;
  name: string; // Académico, Artístico, Deportivo
}

export interface Subject {
  id: ID;
  categoryId: ID;
  name: string;
}

export interface AvailabilitySlot {
  id: ID;
  startsAt: ISODateTime;
  endsAt: ISODateTime;
}

export interface TutorProfile {
  id: ID;
  accountId: ID;
  bio: string;
  active: boolean;
  subjectIds: ID[];
  availability: AvailabilitySlot[];
}

export interface Account {
  id: ID;
  fullName: string;
  institutionalEmail: string;
  faculty?: string;
  activeRole: ActiveRole;
  interestCategoryIds: ID[];
  tutorProfile?: TutorProfile;
  createdAt: ISODateTime;
  /** Puede administrar la plataforma (sección /admin). Solo lectura desde el front. */
  isAdmin: boolean;
}

/** Estado de los datos sintéticos de prueba (cuentas demo.* y sus publicaciones). */
export interface SyntheticDataStatus {
  enabled: boolean;
  demoAccounts: number;
  demoPosts: number;
}

/** Vista pública reducida de una cuenta (lo que otros usuarios ven). */
export interface PublicAccount {
  id: ID;
  fullName: string;
  faculty?: string;
  hasTutorProfile: boolean;
}

/** REQUEST = un aprendiz pide ayuda. OFFER = un tutor ofrece una sesión (con cupo). */
export type PostType = 'REQUEST' | 'OFFER';
export type Modality = 'IN_PERSON' | 'VIRTUAL';
/** DECLINED: el tutor rechazó una solicitud directa. */
export type PostStatus = 'OPEN' | 'FULL' | 'CANCELLED' | 'EXPIRED' | 'DECLINED';

export interface Post {
  id: ID;
  authorId: ID;
  type: PostType;
  subjectId: ID;
  title: string;
  description: string;
  modality: Modality;
  /** Obligatorio si la modalidad es presencial (BR-04). */
  place?: string;
  /** Presupuesto TOTAL de la sesión en COP, no por hora (BR-05). */
  price: COP;
  /** 1 para REQUEST; >= 1 para OFFER (clases grupales). */
  capacity: number;
  startsAt: ISODateTime;
  endsAt: ISODateTime;
  status: PostStatus;
  publishedAt: ISODateTime;
  /** Solo en solicitudes directas: el tutor al que se le pidió (no aparecen en la cartelera). */
  targetTutorId?: ID | null;
}

export type ResponseStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN';

/** Postulación (tutor → REQUEST) o inscripción (aprendiz → OFFER). */
export interface PostResponse {
  id: ID;
  postId: ID;
  responderId: ID;
  message: string;
  status: ResponseStatus;
  createdAt: ISODateTime;
  respondedAt?: ISODateTime;
}

export type SessionStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
export type ParticipantRole = 'TUTOR' | 'LEARNER';

export interface SessionParticipant {
  accountId: ID;
  role: ParticipantRole;
}

export interface TutoringSession {
  id: ID;
  postId: ID;
  participants: SessionParticipant[];
  placeOrLink?: string;
  status: SessionStatus;
  createdAt: ISODateTime;
}

/** Publicación enriquecida para pintar en la UI. */
export interface PostView extends Post {
  author: PublicAccount;
  subject: Subject;
  category: Category;
  responseCount: number;
  acceptedCount: number;
}

export interface PostResponseView extends PostResponse {
  responder: PublicAccount;
}

/** Con quién es la tutoría. El correo se comparte solo entre participantes (Ley 1581). */
export interface SessionCounterpart extends PublicAccount {
  /** Vacío si no se puede invitar (p. ej. cuentas de ejemplo). */
  institutionalEmail: string;
}

export interface SessionView extends TutoringSession {
  post: PostView;
  counterparts: SessionCounterpart[];
  myRole: ParticipantRole;
}

/** Tutor tal como aparece en la búsqueda y en su perfil público. */
export interface TutorCard extends PublicAccount {
  tutorProfile: TutorProfile;
}

export interface TutorFilters {
  subjectId?: ID;
  text?: string;
  /** yyyy-mm-dd: tutores con alguna franja disponible ese día. */
  date?: string;
}

export interface PostFilters {
  type?: PostType;
  categoryId?: ID;
  subjectId?: ID;
  modality?: Modality;
  text?: string;
  /** Publicaciones de una persona (incluye llenas y vencidas, no canceladas). */
  authorId?: ID;
}

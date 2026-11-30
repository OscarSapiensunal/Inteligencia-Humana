/**
 * Raíz de composición: el único lugar que decide qué adaptador se usa.
 * Sin VITE_API_URL se usan los datos de ejemplo en memoria.
 */
import type { Repositories } from '@/domain/ports';
import { createGoogleCalendar } from './google/GoogleCalendar';
import { createGoogleIdentity } from './google/GoogleIdentity';
import { createHttpRepositories } from './http/HttpRepositories';
import { createMockRepositories } from './mock/MockRepositories';

const apiUrl = import.meta.env.VITE_API_URL;
const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || undefined;

export const usingMock = !apiUrl;

const data = apiUrl
  ? createHttpRepositories(apiUrl, { emailLogin: import.meta.env.VITE_EMAIL_LOGIN === 'true' })
  : createMockRepositories();

export const repositories: Repositories = {
  ...data,
  identity: createGoogleIdentity(googleClientId),
  calendar: createGoogleCalendar(googleClientId),
};

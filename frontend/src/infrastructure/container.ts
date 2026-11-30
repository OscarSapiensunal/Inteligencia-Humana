/**
 * Raíz de composición: el único lugar que sabe qué implementación se usa.
 */
import type { Repositories } from '@/domain/ports';
import { createGoogleCalendar } from './google/GoogleCalendar';
import { createGoogleIdentity } from './google/GoogleIdentity';
import { createHttpRepositories } from './http/HttpRepositories';
import { createMockRepositories } from './mock/MockRepositories';

const apiUrl = import.meta.env.VITE_API_URL;
const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || undefined;

export const usingMock = !apiUrl;

const data = apiUrl ? createHttpRepositories(apiUrl) : createMockRepositories();

export const repositories: Repositories = {
  ...data,
  identity: createGoogleIdentity(googleClientId),
  calendar: createGoogleCalendar(googleClientId),
};

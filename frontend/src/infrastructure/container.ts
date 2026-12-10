/**
 * Raíz de composición: el único lugar que decide qué adaptador se usa.
 * Sin VITE_API_URL se usan los datos de ejemplo en memoria.
 *
 * La condición lee `import.meta.env` directamente: Vite lo reemplaza por el valor del build, y así
 * el bundler descarta el adaptador que no se usa (el de datos de ejemplo no viaja en el build con API).
 */
import type { Repositories } from '@/domain/ports';
import { createGoogleCalendar } from './google/GoogleCalendar';
import { createGoogleIdentity } from './google/GoogleIdentity';
import { createOffCalendar } from './calendar/offCalendar';
import { createHttpRepositories } from './http/HttpRepositories';
import { createMockRepositories } from './mock/MockRepositories';

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || undefined;

export const usingMock = !import.meta.env.VITE_API_URL;

const data = import.meta.env.VITE_API_URL
  ? createHttpRepositories(import.meta.env.VITE_API_URL, { emailLogin: import.meta.env.VITE_EMAIL_LOGIN === 'true' })
  : createMockRepositories();

export const repositories: Repositories = {
  ...data,
  identity: createGoogleIdentity(googleClientId),
  // Con datos de ejemplo no se toca Google: el calendario queda apagado.
  calendar: usingMock ? createOffCalendar() : createGoogleCalendar(googleClientId),
};

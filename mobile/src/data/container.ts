import { localParts, weekdayOf } from './dates';
import { buildSeed, type MockDb } from '@/infrastructure/mock/seed';
import { createMockRepositories } from './mock/repositories';
import { createHttpRepositories } from './repositories';
import { appStorage, tokenStorage } from './storage';
import { signOutGoogle } from './google';

const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');
if (apiUrl && !__DEV__ && !apiUrl.startsWith('https://')) {
  throw new Error('La API de la aplicación distribuida debe usar HTTPS.');
}
export const usingDemo = !apiUrl;

export async function loadRepositories() {
  if (apiUrl) {
    const data = createHttpRepositories(apiUrl, tokenStorage, { emailLogin: __DEV__ && process.env.EXPO_PUBLIC_EMAIL_LOGIN === 'true' });
    const logout = data.auth.logout;
    data.auth.logout = async () => {
      await logout();
      await signOutGoogle().catch(() => {});
    };
    return data;
  }
  const key = 'ih-mobile-demo';
  let db: MockDb = buildSeed();
  const saved = await appStorage.getItem(key).catch(() => null);
  if (saved) {
    try { db = JSON.parse(saved) as MockDb; } catch { /* Recuperar la demo si el archivo no se puede leer. */ }
  }
  // Las demos guardadas antes de la disponibilidad semanal usaban fechas concretas.
  for (const account of db.accounts) {
    const profile = account.tutorProfile;
    if (!profile) continue;
    profile.availability = profile.availability.map(slot => {
      if ('startsAt' in slot && 'endsAt' in slot && typeof slot.startsAt === 'string' && typeof slot.endsAt === 'string') {
        const start = localParts(slot.startsAt);
        return { id: slot.id, weekday: weekdayOf(start.date), startTime: start.time, endTime: localParts(slot.endsAt).time };
      }
      return slot;
    });
  }
  return createMockRepositories(db, (value) => { void appStorage.setItem(key, value).catch(() => {}); });
}

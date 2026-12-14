import { loadGis, UNAL_DOMAIN } from '@/infrastructure/google/gis';
import { createGoogleIdentity } from '@/infrastructure/google/GoogleIdentity';
import { DomainError } from '@/domain/rules';

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
export const googleEnabled = Boolean(process.env.EXPO_PUBLIC_API_URL && webClientId);
export const webIdentity = createGoogleIdentity(googleEnabled ? webClientId : undefined);
if (googleEnabled) void loadGis().catch(() => {});

export async function calendarToken(email: string) {
  const gis = await loadGis();
  return new Promise<string>((resolve, reject) => {
    const denied = () => reject(new DomainError('CALENDAR_DENIED', 'Autoriza el acceso a Google Calendar para sincronizar.'));
    gis.accounts.oauth2.initTokenClient({
      client_id: webClientId!,
      scope: 'https://www.googleapis.com/auth/calendar.events',
      hosted_domain: UNAL_DOMAIN,
      login_hint: email,
      callback: (value) => value.access_token ? resolve(value.access_token) : denied(),
      error_callback: denied,
    }).requestAccessToken({ prompt: '', login_hint: email });
  });
}

export async function signOutGoogle() { /* GIS devuelve la identidad en cada inicio de sesión. */ }

export async function invalidateCalendarToken() { /* GIS solicita otro token en cada intento. */ }

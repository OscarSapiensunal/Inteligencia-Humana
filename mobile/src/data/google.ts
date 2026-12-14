import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { DomainError } from '@/domain/rules';

// Google Sign-In pide el ID token para el cliente web que Django espera en aud.
const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
export const calendarScope = 'https://www.googleapis.com/auth/calendar.events';
export const googleEnabled = Boolean(process.env.EXPO_PUBLIC_API_URL && webClientId
  && Constants.executionEnvironment !== 'storeClient' && (Platform.OS !== 'ios' || iosClientId));

let configured = false;
async function client() {
  const sdk = await import('@react-native-google-signin/google-signin');
  if (!configured) {
    sdk.GoogleSignin.configure({ webClientId, iosClientId, hostedDomain: 'unal.edu.co' });
    configured = true;
  }
  return sdk;
}

export async function requestCredential(): Promise<string | null> {
  const { GoogleSignin: google, isErrorWithCode, statusCodes } = await client();
  const android = Platform.OS === 'android';
  try {
    if (android) await google.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const result = await google.signIn();
    if (result.type === 'cancelled') return null;
    if (!result.data.idToken) throw new DomainError('GOOGLE_TOKEN', 'Google no devolvió una sesión válida. Intenta de nuevo.');
    return result.data.idToken;
  } catch (error) {
    if (android && isErrorWithCode(error)) {
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new DomainError('GOOGLE_PLAY_SERVICES', 'Actualiza los Servicios de Google Play para ingresar con Google.');
      }
      if (error.code === '10') {
        throw new DomainError('GOOGLE_ANDROID_CONFIG', 'Google rechazó la configuración de este APK. Verifica el paquete y el SHA-1 de su firma.');
      }
    }
    throw error;
  }
}

export async function calendarToken(email: string) {
  const { GoogleSignin: google } = await client();
  const user = google.getCurrentUser() ?? (await google.signInSilently()).data;
  if (user?.user.email.toLowerCase() !== email.toLowerCase()) {
    throw new DomainError('CALENDAR_ACCOUNT', 'Vuelve a ingresar con tu cuenta institucional de Google para sincronizar.');
  }
  if (!user.scopes.includes(calendarScope)) {
    const granted = await google.addScopes({ scopes: [calendarScope] });
    if (granted?.type !== 'success' || !granted.data.scopes.includes(calendarScope)) {
      throw new DomainError('CALENDAR_DENIED', 'Autoriza el acceso a Google Calendar para sincronizar.');
    }
  }
  return (await google.getTokens()).accessToken;
}

export async function signOutGoogle() {
  if (googleEnabled) await (await client()).GoogleSignin.signOut();
}

export async function invalidateCalendarToken(token: string) {
  if (Platform.OS === 'android') await (await client()).GoogleSignin.clearCachedAccessToken(token);
}

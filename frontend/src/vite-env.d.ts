/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  /** ID de cliente OAuth de Google (público). Sin él no aparece el botón de Google. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  /** 'true' para mostrar el ingreso escribiendo el correo (solo desarrollo; el backend debe tener ALLOW_EMAIL_LOGIN). */
  readonly VITE_EMAIL_LOGIN?: string;
  readonly BASE_URL: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }

/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  /** ID de cliente OAuth de Google (público). Sin él no aparece el botón de Google. */
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly BASE_URL: string;
}
interface ImportMeta { readonly env: ImportMetaEnv }

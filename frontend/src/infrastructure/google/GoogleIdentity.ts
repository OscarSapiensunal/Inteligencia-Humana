import type { IdentityProvider } from '@/domain/ports';
import { UNAL_DOMAIN, loadGis } from './gis';

export function createGoogleIdentity(clientId: string | undefined): IdentityProvider {
  if (!clientId) {
    return { enabled: false, mountButton: async () => () => {} };
  }
  // Un solo callback activo: GIS se inicializa una vez por página.
  let current: ((c: string) => void) | null = null;
  let initialized = false;

  return {
    enabled: true,
    async mountButton(el, onCredential, onError) {
      let gis;
      try { gis = await loadGis(); } catch (e) { onError((e as Error).message); return () => {}; }
      current = onCredential;
      if (!initialized) {
        gis.accounts.id.initialize({
          client_id: clientId,
          // `hd` solo muestra cuentas de la Nacional en el selector; el backend igual lo verifica.
          hd: UNAL_DOMAIN,
          ux_mode: 'popup',
          context: 'signin',
          callback: (r) => current?.(r.credential),
        });
        initialized = true;
      }
      gis.accounts.id.renderButton(el, {
        type: 'standard', theme: 'outline', size: 'large', text: 'continue_with',
        shape: 'rectangular', logo_alignment: 'left', locale: 'es-419',
        width: Math.min(Math.max(el.clientWidth, 220), 400),
      });
      return () => { if (current === onCredential) current = null; };
    },
  };
}

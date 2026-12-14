import { Button } from './components';
import { googleEnabled, requestCredential } from '~/data/google';

export function GoogleButton({ onCredential, onError, pending }: {
  onCredential(credential: string): void; onError(error: string): void; pending: boolean;
}) {
  if (!googleEnabled) return null;
  return <Button tone="ghost" pending={pending} onPress={async () => {
    try {
      const credential = await requestCredential();
      if (credential) onCredential(credential);
    } catch (error) { onError((error as Error).message); }
  }}>Continuar con Google</Button>;
}

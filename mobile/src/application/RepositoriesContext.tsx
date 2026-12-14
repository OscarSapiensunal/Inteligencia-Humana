import { createContext, useContext, type ReactNode } from 'react';
import type { MobileRepositories } from '~/application/MobileRepositories';

const Ctx = createContext<MobileRepositories | null>(null);

export function RepositoriesProvider({ value, children }: { value: MobileRepositories; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Inyección de dependencias: los componentes piden puertos, no implementaciones. */
export function useRepositories(): MobileRepositories {
  const r = useContext(Ctx);
  if (!r) throw new Error('useRepositories debe usarse dentro de <RepositoriesProvider>.');
  return r;
}

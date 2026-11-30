import { createContext, useContext, type ReactNode } from 'react';
import type { Repositories } from '@/domain/ports';

const Ctx = createContext<Repositories | null>(null);

export function RepositoriesProvider({ value, children }: { value: Repositories; children: ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Inyección de dependencias: los componentes piden puertos, no implementaciones. */
export function useRepositories(): Repositories {
  const r = useContext(Ctx);
  if (!r) throw new Error('useRepositories debe usarse dentro de <RepositoriesProvider>.');
  return r;
}

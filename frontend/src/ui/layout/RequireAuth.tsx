import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useSession } from '@/application/SessionContext';

/** Redirige a /ingresar y regresa a la página pedida después de ingresar. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { account, loading } = useSession();
  const location = useLocation();
  if (loading) return <div className="container" style={{ paddingBlock: 64 }}>Cargando…</div>;
  if (!account) return <Navigate to="/ingresar" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

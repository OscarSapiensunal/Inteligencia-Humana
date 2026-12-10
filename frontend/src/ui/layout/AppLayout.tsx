import { Suspense } from 'react';
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom';
import { useSession } from '@/application/SessionContext';
import { useRepositories } from '@/application/RepositoriesContext';
import { usePendingCount } from '@/application/usePendingCount';
import { ButtonLink, Segmented } from '@/ui/components/controls';
import { firstName } from '@/ui/lib/format';
import type { ActiveRole } from '@/domain/types';
import s from './AppLayout.module.css';

export function AppLayout() {
  const { account, logout, setAccount } = useSession();
  const { profiles } = useRepositories();
  const navigate = useNavigate();
  const pending = usePendingCount();

  const switchRole = async (role: ActiveRole) => {
    if (!account || role === account.activeRole) return;
    if (role === 'TUTOR' && !account.tutorProfile?.active) { navigate('/perfil#tutor'); return; }
    setAccount(await profiles.setActiveRole(account.id, role));
  };

  return (
    <div className={s.shell}>
      <a className={s.skip} href="#contenido">Saltar al contenido</a>
      <header className={s.header}>
        <div className={`container ${s.bar}`}>
          <Link to="/" className={s.brand} aria-label="Inteligencia Humana, inicio">
            <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
              <rect x="5" y="3" width="22" height="26" fill="#fff" stroke="currentColor" strokeWidth="2" />
              <circle cx="16" cy="6" r="2.6" fill="var(--highlight)" />
              <path d="M9 13h14M9 17h10" stroke="currentColor" strokeWidth="2" />
              <path d="M9 23v6M13 23v6M17 23v6M21 23v6" stroke="currentColor" strokeWidth="1.5" strokeDasharray="1.5 1.5" />
            </svg>
            <span>Inteligencia Humana</span>
          </Link>

          <nav className={s.nav} aria-label="Principal">
            <NavLink to="/cartelera">Cartelera</NavLink>
            <NavLink to="/tutores">Tutores</NavLink>
            {account ? (
              <NavLink to="/mis-tutorias">
                Mis tutorías
                {pending ? (
                  <span className={s.badge}>
                    {pending}<span className="visually-hidden"> {pending === 1 ? 'pendiente' : 'pendientes'}</span>
                  </span>
                ) : null}
              </NavLink>
            ) : null}
            {account ? <NavLink to="/perfil">Perfil</NavLink> : null}
            {account?.isAdmin ? <NavLink to="/admin">Admin</NavLink> : null}
          </nav>

          <div className={s.actions}>
            {account ? (
              <>
                <Segmented<ActiveRole>
                  label="Cómo estás usando la plataforma"
                  value={account.activeRole}
                  onChange={switchRole}
                  options={[{ value: 'LEARNER', label: 'Aprendo' }, { value: 'TUTOR', label: 'Enseño' }]}
                />
                <ButtonLink to="/publicar" tone="primary" size="small">Publicar</ButtonLink>
                <button className={s.logout} type="button" onClick={() => { void logout().then(() => navigate('/')); }}>
                  Salir<span className="visually-hidden"> de la cuenta de {firstName(account.fullName)}</span>
                </button>
              </>
            ) : (
              <ButtonLink to="/ingresar" tone="primary" size="small">Ingresar</ButtonLink>
            )}
          </div>
        </div>
      </header>

      <main id="contenido" className={s.main}>
        <Suspense fallback={<p className={s.loading} role="status">Cargando…</p>}>
          <Outlet />
        </Suspense>
      </main>

      <footer className={s.footer}>
        <div className="container">
          <p>Inteligencia Humana. Proyecto de Ingeniería de Software II, Universidad Nacional de Colombia, 2026-II.</p>
          <p>Los pagos se acuerdan entre las partes; la plataforma no los procesa.</p>
        </div>
      </footer>
    </div>
  );
}

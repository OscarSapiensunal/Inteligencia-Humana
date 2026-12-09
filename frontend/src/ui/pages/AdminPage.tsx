import { useRepositories } from '@/application/RepositoriesContext';
import { useSession } from '@/application/SessionContext';
import { useAction, useAsync } from '@/application/useAsync';
import { Notice } from '@/ui/components/controls';
import s from './AdminPage.module.css';

export function AdminPage() {
  const { account } = useSession();
  return (
    <div className={`container ${s.page}`}>
      <h1 className={s.title}>Administración</h1>
      {account?.isAdmin ? (
        <SyntheticDataCard />
      ) : (
        <Notice tone="error">
          No tienes permiso para ver esta página. Solo las cuentas administradoras pueden entrar.
        </Notice>
      )}
    </div>
  );
}

/** Interruptor de los datos demo. Solo se monta para administradores: así no llama a la API desde otras cuentas. */
function SyntheticDataCard() {
  const { admin } = useRepositories();
  const status = useAsync(() => admin.syntheticData(), []);
  const change = useAction(admin.setSyntheticDataEnabled);
  const data = status.data;
  const busy = change.pending;

  const toggle = async (enabled: boolean) => {
    const r = await change.run(enabled);
    if (r.ok) status.reload();
  };

  return (
    <section className={s.card} aria-labelledby="synthetic-title">
      <div className={s.head}>
        <div>
          <h2 id="synthetic-title" className={s.h2}>Datos sintéticos de prueba</h2>
          <p className={s.muted}>
            Cuentas ficticias <code>demo.*@unal.edu.co</code> con tutorías y publicaciones de ejemplo.
            No se mezclan con cuentas reales, y al desactivarlas se borran junto con sus publicaciones.
          </p>
        </div>
        <div className={s.switchWrap}>
          <input
            className={s.switch}
            type="checkbox"
            role="switch"
            aria-labelledby="synthetic-title"
            aria-describedby="synthetic-state"
            checked={data?.enabled ?? false}
            disabled={!data || busy}
            onChange={(e) => { void toggle(e.target.checked); }}
          />
          <span id="synthetic-state" className={s.state}>
            {busy ? 'Cambiando…' : data ? (data.enabled ? 'Activados' : 'Desactivados') : status.error ? 'No disponible' : 'Cargando…'}
          </span>
        </div>
      </div>

      {data ? (
        <dl className={s.counts}>
          <div>
            <dt>Cuentas demo</dt>
            <dd>{data.demoAccounts}</dd>
          </div>
          <div>
            <dt>Publicaciones demo</dt>
            <dd>{data.demoPosts}</dd>
          </div>
        </dl>
      ) : null}

      {status.error ? <Notice tone="error">{status.error.message}</Notice> : null}
      {change.error ? <Notice tone="error">{change.error}</Notice> : null}
    </section>
  );
}

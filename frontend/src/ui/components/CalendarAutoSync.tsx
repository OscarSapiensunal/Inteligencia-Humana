import type { CalendarAutoSync as AutoSyncState } from '@/application/useCalendarAutoSync';
import { Button, Notice } from './controls';
import s from './CalendarAutoSync.module.css';

/** Interruptor de la sincronización automática, con su estado y sus avisos. No bloquea la página. */
export function CalendarAutoSync({ state, calendarEnabled, accountIsDemo }: {
  state: AutoSyncState; calendarEnabled: boolean; accountIsDemo: boolean;
}) {
  // Sin Google configurado no hay nada que sincronizar: el panel no se muestra.
  if (!calendarEnabled) return null;

  if (accountIsDemo) {
    return (
      <section className={s.panel} aria-label="Sincronización con Google Calendar">
        <p className={s.note}>La sincronización automática no está disponible en la cuenta de demostración.</p>
      </section>
    );
  }

  const pending = state.plan.create.length;

  return (
    <section className={s.panel} aria-label="Sincronización con Google Calendar">
      <div className={s.head}>
        <button
          type="button"
          role="switch"
          aria-checked={state.enabled}
          className={s.switch}
          disabled={state.busy}
          onClick={() => void state.toggle()}
        >
          <span className={s.track} aria-hidden="true" />
          <span className={s.label}>Sincronización automática con Google Calendar</span>
        </button>
        {state.busy ? <span className={s.hint}>Sincronizando…</span> : null}
      </div>
      <p className={s.hint}>
        {state.enabled
          ? 'Las tutorías programadas se agregan solas a tu calendario. Si recargas la página, Google puede pedirte reconectar.'
          : 'Activa esta opción para agregar tus tutorías programadas a Google Calendar sin hacerlo una por una.'}
      </p>

      {state.needsReconnect ? (
        <Notice>
          <span className={s.actions}>
            {pending === 1 ? 'Hay 1 tutoría sin sincronizar.' : `Hay ${pending} tutorías sin sincronizar.`}
            <Button size="small" tone="primary" disabled={state.busy} onClick={() => void state.reconnect()}>
              Reconectar Google Calendar
            </Button>
          </span>
        </Notice>
      ) : null}

      {state.summary ? <Notice tone="success">{state.summary}</Notice> : null}

      {state.errors.length ? (
        <Notice tone="error">
          <span className={s.actions}>
            {state.errors.length === 1 ? 'No se pudo sincronizar una tutoría:' : `No se pudieron sincronizar ${state.errors.length} tutorías:`}
            <button type="button" className={s.dismiss} onClick={state.dismissErrors}>Entendido</button>
          </span>
          <ul className={s.errors}>
            {state.errors.map((e) => <li key={e}>{e}</li>)}
          </ul>
        </Notice>
      ) : null}
    </section>
  );
}

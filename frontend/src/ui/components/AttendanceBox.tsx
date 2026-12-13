import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useRepositories } from '@/application/RepositoriesContext';
import { useSession } from '@/application/SessionContext';
import { useAction } from '@/application/useAsync';
import { attendanceWindow } from '@/domain/attendance';
import type { SessionCounterpart, SessionView } from '@/domain/types';
import { Button, Notice } from '@/ui/components/controls';
import { firstName, formatDay, formatTime } from '@/ui/lib/format';
import s from './AttendanceBox.module.css';

/**
 * HU-21: "¿Asistió?" por cada persona del otro lado de la tutoría. Aparece desde la hora de inicio
 * hasta 48 h después del fin. Cada respuesta es una sola vez; "no asistió" pide confirmar porque cuenta
 * como inasistencia de la otra persona (RF-34).
 */
export function AttendanceBox({ session, onDone }: { session: SessionView; onDone(): void }) {
  const box = useRef<HTMLDivElement>(null);
  const phase = attendanceWindow(session.post, session.attendanceClosesAt, new Date());
  if (session.status === 'CANCELLED' || session.paymentRequired) return null;
  const pending = session.counterparts.filter((c) => c.attended == null);
  const answered = session.counterparts.filter((c) => c.attended != null);
  // La pregunta respondida desaparece: el foco pasa a la caja para no perderse (teclado y lector de pantalla).
  const done = () => { box.current?.focus(); onDone(); };
  if (session.myAttendance !== false && answered.length === 0 && !(phase === 'open' && pending.length > 0)) return null;

  return (
    <div className={s.box} ref={box} tabIndex={-1}>
      {session.myAttendance === false ? (
        <Notice>
          {/* Notice es flex: sin este span, el texto y el enlace quedarían separados como bloques. */}
          <span>
            Quedó registrado que no asististe a esta tutoría. Si es un error, escríbenos desde <Link to="/ayuda">Ayuda</Link>.
          </span>
        </Notice>
      ) : null}
      {/* aria-live: al responder se anuncia "Respondiste que…" aunque la vista no se mueva. */}
      <div aria-live="polite">
        {answered.map((c) => (
          <p key={c.id} className={s.done}>
            Respondiste que {firstName(c.fullName)} {c.attended ? 'asistió' : 'no asistió'}.
          </p>
        ))}
      </div>
      {phase === 'open' ? pending.map((c) => (
        <Question key={c.id} session={session} person={c} onDone={done} />
      )) : null}
      {phase === 'open' && pending.length > 0 && session.attendanceClosesAt ? (
        <p className={s.hint}>
          Puedes responder hasta el {formatDay(session.attendanceClosesAt).toLowerCase()}, {formatTime(session.attendanceClosesAt)}
        </p>
      ) : null}
    </div>
  );
}

function Question({ session, person, onDone }: { session: SessionView; person: SessionCounterpart; onDone(): void }) {
  const { account } = useSession();
  const { sessions } = useRepositories();
  const answer = useAction(sessions.reportAttendance);
  const [confirmingNo, setConfirmingNo] = useState(false);
  const name = firstName(person.fullName);
  const group = useRef<HTMLFieldSetElement>(null);
  const opened = useRef(false);
  // El botón pulsado desaparece al cambiar de paso: el foco va a la advertencia, y al volver, a "No asistió".
  useEffect(() => {
    if (confirmingNo) group.current?.querySelector<HTMLElement>('[data-focus="warn"]')?.focus();
    else if (opened.current) group.current?.querySelector<HTMLElement>('[data-focus="no"]')?.focus();
    opened.current ||= confirmingNo;
  }, [confirmingNo]);
  const send = async (attended: boolean) => {
    if ((await answer.run(account!.id, session.id, person.id, attended)).ok) onDone();
  };

  return (
    <fieldset className={s.question} ref={group}>
      <legend className={s.legend}>¿{name} asistió a la tutoría?</legend>
      {answer.error ? <Notice tone="error">{answer.error}</Notice> : null}
      {confirmingNo ? (
        <>
          <p className={s.warn} data-focus="warn" tabIndex={-1}>Contará como una inasistencia de {name} y no se puede cambiar.</p>
          <div className={s.row}>
            <Button tone="danger" size="small" disabled={answer.pending} onClick={() => { void send(false); }}>
              Sí, {name} no asistió
            </Button>
            <Button tone="ghost" size="small" disabled={answer.pending} onClick={() => setConfirmingNo(false)}>Volver</Button>
          </div>
        </>
      ) : (
        <div className={s.row}>
          <Button tone="primary" size="small" disabled={answer.pending} onClick={() => { void send(true); }}>Asistió</Button>
          <Button tone="ghost" size="small" disabled={answer.pending} data-focus="no" onClick={() => setConfirmingNo(true)}>
            No asistió
          </Button>
        </div>
      )}
    </fieldset>
  );
}

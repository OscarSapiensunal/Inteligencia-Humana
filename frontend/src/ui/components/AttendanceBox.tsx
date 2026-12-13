import { useState } from 'react';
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
  const phase = attendanceWindow(session.post, session.attendanceClosesAt, new Date());
  if (session.status === 'CANCELLED' || session.paymentRequired) return null;
  const pending = session.counterparts.filter((c) => c.attended == null);
  const answered = session.counterparts.filter((c) => c.attended != null);

  return (
    <div className={s.box}>
      {session.myAttendance === false ? (
        <Notice>
          {/* Notice es flex: sin este span, el texto y el enlace quedarían separados como bloques. */}
          <span>
            Quedó registrado que no asististe a esta tutoría. Si es un error, escríbenos desde <Link to="/ayuda">Ayuda</Link>.
          </span>
        </Notice>
      ) : null}
      {answered.map((c) => (
        <p key={c.id} className={s.done}>
          Respondiste que {firstName(c.fullName)} {c.attended ? 'asistió' : 'no asistió'}.
        </p>
      ))}
      {phase === 'open' ? pending.map((c) => (
        <Question key={c.id} session={session} person={c} onDone={onDone} />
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
  const send = async (attended: boolean) => {
    if ((await answer.run(account!.id, session.id, person.id, attended)).ok) onDone();
  };

  return (
    <fieldset className={s.question}>
      <legend className={s.legend}>¿{name} asistió a la tutoría?</legend>
      {answer.error ? <Notice tone="error">{answer.error}</Notice> : null}
      {confirmingNo ? (
        <>
          <p className={s.warn}>Contará como una inasistencia de {name} y no se puede cambiar.</p>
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
          <Button tone="ghost" size="small" disabled={answer.pending} onClick={() => setConfirmingNo(true)}>No asistió</Button>
        </div>
      )}
    </fieldset>
  );
}

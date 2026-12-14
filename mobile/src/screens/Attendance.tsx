import { useState } from 'react';
import { View } from 'react-native';
import { attendanceWindow, appealTextError } from '@/domain/attendance';
import { canReview } from '@/domain/sessionAccess';
import type { AbsenceAppeal, SessionView } from '@/domain/types';
import { useRepositories } from '~/application/RepositoriesContext';
import { useAction } from '~/application/useAsync';
import { formatDay } from '~/data/dates';
import { Button, Copy, Failed, Field, Notice, Pills, Row, styles } from '~/ui/components';

type Props = { id: string; refresh(): void; now: Date };

function Appeal({ id, item, refresh, now }: Props & { item: AbsenceAppeal }) {
  const { sessions } = useRepositories();
  const send = useAction(sessions.appealAbsence);
  const [text, setText] = useState('');
  const [sent, setSent] = useState(false);
  if (item.appealStatus === 'REVOKED') return <Notice success>Un administrador retiró la marca «no asistió».</Notice>;
  if (item.appealStatus === 'UPHELD') return <Notice>Un administrador mantuvo la marca «no asistió».</Notice>;
  if (item.appealStatus === 'PENDING' || sent) return <Notice>Apelación en revisión. Mientras tanto no cuenta para el bloqueo de tutorías nuevas.</Notice>;
  if (!item.canAppeal || +now > Date.parse(item.appealClosesAt)) return null;
  const error = appealTextError(text);
  return <>
    <Copy>Puedes apelar una sola vez hasta el {formatDay(item.appealClosesAt)}.</Copy>
    <Field label="Por qué la marca no es correcta" multiline maxLength={300} value={text} onChangeText={setText}
      hint="De 10 a 300 caracteres." error={text ? error ?? undefined : undefined} />
    {send.error && <Failed error={send.error} />}
    <Button disabled={!!error} pending={send.pending} onPress={async () => {
      if ((await send.run(id, item.reportId, text.trim())).ok) { setSent(true); refresh(); }
    }}>Apelar la marca</Button>
  </>;
}

export function Attendance({ session, id, now, refresh }: Props & { session: SessionView }) {
  const { sessions, reviews } = useRepositories();
  const report = useAction(sessions.reportAttendance);
  const review = useAction(reviews.create);
  const [confirm, setConfirm] = useState('');
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [rating, setRating] = useState('');
  const [comment, setComment] = useState('');
  const [sent, setSent] = useState(false);
  if (session.status === 'CANCELLED' || session.paymentRequired) return null;
  const open = attendanceWindow(session.post, session.attendanceClosesAt, now) === 'open';
  const answer = async (person: string, attended: boolean) => {
    if ((await report.run(id, session.id, person, attended)).ok) {
      setAnswers(prev => ({ ...prev, [person]: attended }));
      setConfirm('');
      refresh();
    }
  };
  return <>
    {session.myAttendance === false && <Notice>Quedó registrado que no asististe a esta tutoría.</Notice>}
    {session.myAbsenceAppeals?.map(item => <Appeal key={item.reportId} {...{ id, item, refresh, now }} />)}
    {session.counterparts.map(person => {
      const value = person.attended ?? answers[person.id];
      if (value != null) return <Notice key={person.id}>Respondiste que {person.fullName} {value ? 'asistió' : 'no asistió'}.</Notice>;
      if (!open) return null;
      return <View key={person.id} style={styles.stack}>
        <Copy variant="label">¿{person.fullName} asistió a la tutoría?</Copy>
        {confirm === person.id ? <>
          <Notice>Contará como una inasistencia de {person.fullName} y no se puede cambiar.</Notice>
          <Row>
            <Button tone="danger" pending={report.pending} onPress={() => answer(person.id, false)}>Confirmar que no asistió</Button>
            <Button tone="ghost" disabled={report.pending} onPress={() => setConfirm('')}>Volver</Button>
          </Row>
        </> : <Row>
          <Button disabled={report.pending} onPress={() => answer(person.id, true)}>Asistió</Button>
          <Button disabled={report.pending} tone="ghost" onPress={() => setConfirm(person.id)}>No asistió</Button>
        </Row>}
      </View>;
    })}
    {report.error && <Failed error={report.error} />}
    {session.myReview || sent ? <Notice success>Reseña enviada.</Notice> : canReview(session) && <>
      <Copy variant="label">Calificar al tutor</Copy>
      <Pills value={rating} onChange={setRating} options={['1','2','3','4','5'].map(value => ({ value, label: value }))} />
      <Field multiline label="Comentario (opcional)" value={comment} maxLength={500} onChangeText={setComment} />
      {review.error && <Failed error={review.error} />}
      <Button pending={review.pending} disabled={!rating} onPress={async () => {
        if ((await review.run(session.id, Number(rating), comment.trim())).ok) { setSent(true); refresh(); }
      }}>Enviar reseña</Button>
    </>}
  </>;
}

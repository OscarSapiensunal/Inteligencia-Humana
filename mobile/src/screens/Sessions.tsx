import { standingNotice } from '@/domain/attendance';
import { canCancelSession, isInProgress, pendingReviews } from '@/domain/sessionAccess';
import { Attendance } from './Attendance';
import { Checkout } from './Checkout';
import { Notifications } from './Notifications';
import { useCallback, useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { canUseCalendar, sessionToEvent } from '@/domain/calendar';
import type { Account, PostView, SessionView } from '@/domain/types';
import { formatCOP, modalityLabel, postTypeLabel } from '@/ui/lib/format';
import { useSession } from '~/application/SessionContext';
import { useRepositories } from '~/application/RepositoriesContext';
import { useAction, useAsync } from '~/application/useAsync';
import { formatDay, formatRange } from '~/data/dates';
import { googleEnabled } from '~/data/google';
import { usingDemo } from '~/data/container';
import { calendarAccountUrl, calendarDenied, calendarLink, removeCalendar, syncAgenda, syncCalendar } from '~/data/calendar';
import { googleTemplateUrl } from '~/data/calendarLinks';
import { shareCalendar } from '~/data/shareCalendar';
import { Button, Columns, Copy, Failed, Go, Header, Load, Notice, Page, Paper, Row, Tag, styles } from '~/ui/components';
import { postStatus } from '~/ui/Flyer';
import { RequireAccount, useReloadOnReturn } from '~/ui/navigation';
import { c } from '~/ui/theme';
import { responseStatus } from './PostDetail';

const detail = (id: string) => ({ pathname: '/publicaciones/[id]' as const, params: { id } });

export function Sessions() {
  const { account } = useSession();
  return <RequireAccount>{account && <MySessions key={account.id} account={account} />}</RequireAccount>;
}

function MySessions({ account }: { account: Account }) {
  const { posts, sessions } = useRepositories();
  const id = account.id;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);
  const credential = useAsync(() => calendarDenied(account.institutionalEmail), [account.institutionalEmail]);
  useReloadOnReturn(credential.reload);
  const standing = useAsync(() => sessions.attendanceStanding(id), [sessions, id]);
  useReloadOnReturn(standing.reload);
  const warning = standing.data && standingNotice(standing.data, iso => new Date(iso).toLocaleString('es-CO'));
  const data = useAsync(async () => {
    const [agenda, mine, responses, incoming] = await Promise.all([
      sessions.mine(id), posts.list({ authorId: id }), posts.myResponses(id), posts.incoming(id),
    ]);
    return { agenda, mine, responses, incoming };
  }, [sessions, posts, id]);
  useReloadOnReturn(data.reload);
  const refresh = () => { data.reload(); standing.reload(); credential.reload(); };
  const answer = useAction(posts.answer);
  const resync = useAction(async () => syncAgenda(await sessions.mine(id), account.institutionalEmail));
  const [calendarMessage, setCalendarMessage] = useState<string | null>(null);
  const calendarEnabled = canUseCalendar(googleEnabled, account);
  const waiting = data.data?.mine.filter((p) => !p.targetTutorId && p.type === 'REQUEST' && p.status === 'OPEN' && p.responseCount > 0) ?? [];
  const upcoming = data.data?.agenda.filter((x) => x.status === 'SCHEDULED') ?? [];
  const history = data.data?.agenda.filter((x) => x.status !== 'SCHEDULED') ?? [];
  const respond = async (post: PostView, accept: boolean) => {
    if ((await answer.run(id, post.id, accept)).ok) data.reload();
  };
  return <Page>
    <Header title="Mis tutorías" subtitle="Revisa tus solicitudes, confirma encuentros y consulta tu agenda." />
    {calendarEnabled && <Button tone="ghost" pending={resync.pending} onPress={async () => {
      setCalendarMessage(null);
      const result = await resync.run();
      if (result.ok) setCalendarMessage(result.value);
      refresh();
    }}>Resincronizar Google Calendar</Button>}
    {calendarMessage && <Notice>{calendarMessage}</Notice>}
    {resync.error && <Failed error={resync.error} />}
    {calendarEnabled && !!credential.data && <Notice error>Google rechazó el permiso de Calendar. Vuelve a sincronizar una tutoría para reconectar tu cuenta.</Notice>}
    <Notifications />
    {data.loading && !data.data && <Load />}
    {data.error && <Failed error={data.error} retry={data.reload} />}
    {!!waiting.length && <Paper accent={c.pin}>
      <Copy variant="section">Postulaciones por revisar</Copy>
      {waiting.map((p) => <Go to={detail(p.id)} key={p.id} tone="ghost">{p.title}</Go>)}
    </Paper>}
    {!!data.data?.incoming.length && <View style={styles.stack}>
      <Copy variant="section">Solicitudes para ti</Copy>
      {answer.error && <Failed error={answer.error} />}
      {data.data.incoming.map((p) => <Paper key={p.id} accent={c.pin}>
        <Copy variant="card">{p.title}</Copy>
        <Copy variant="muted">{p.author.fullName} · {p.subject.name} · {formatDay(p.startsAt)} · {formatRange(p.startsAt, p.endsAt)}</Copy>
        <Copy variant="caption">{p.modality === 'VIRTUAL' ? 'Virtual' : p.place} · {formatCOP(p.price)}</Copy>
        <Row>
          {p.responseCount === 0 ? <>
          <Button pending={answer.pending} onPress={() => { void respond(p, true); }}>Aceptar</Button>
          <Button disabled={answer.pending} tone="ghost" onPress={() => { void respond(p, false); }}>Rechazar</Button></> : <Tag>Pendiente de pago</Tag>}
          <Go tone="ghost" to={detail(p.id)}>Ver solicitud</Go>
        </Row>
      </Paper>)}
    </View>}
    {!!data.data && <>
      <View style={styles.stack}>
        <Copy variant="section">Agenda</Copy>
        {upcoming.length ? <Columns>{upcoming.map((session) => <AgendaItem key={session.id} {...{ session, account, now, refresh }} checkCalendar={credential.reload} />)}</Columns>
          : <Paper><Copy>No tienes tutorías agendadas.</Copy><Row><Go to="/cartelera" tone="ghost">Ver la cartelera</Go>
            <Go to="/publicar">Pedir una tutoría</Go></Row></Paper>}
      </View>
      {standing.error && <Failed error={standing.error} retry={standing.reload} />}
      {warning && <Notice error={warning.tone === 'error'}>{warning.text}</Notice>}
      {pendingReviews(history, now).some(x => !x.paymentRequired) && <Notice>Tienes tutorías por calificar en el historial.</Notice>}
      <Columns>
        <Paper>
          <Copy variant="section">Mis publicaciones</Copy>
          {!data.data.mine.length && <Copy variant="muted">Aún no has publicado nada.</Copy>}
          {data.data.mine.map((p) => <View key={p.id} style={{ gap: 5 }}>
            <Go to={detail(p.id)} tone="ghost">{p.title}</Go>
            <Copy variant="caption">{p.targetTutorId ? 'Solicitud directa' : postTypeLabel[p.type]} · {postStatus[p.status]} · {p.subject.name}</Copy>
          </View>)}
        </Paper>
        <Paper>
          <Copy variant="section">Mis postulaciones e inscripciones</Copy>
          {!data.data.responses.length && <Copy variant="muted">Aún no tienes postulaciones ni inscripciones.</Copy>}
          {data.data.responses.map((r) => <View key={r.id} style={{ gap: 5 }}>
            <Go to={detail(r.postId)} tone="ghost">{r.post.title}</Go>
            <Copy variant="caption">{r.post.subject.name} · {responseStatus[r.status]}</Copy>
          </View>)}
        </Paper>
      </Columns>
      {!!history.length && <Paper>
        <Copy variant="section">Historial</Copy>
        {history.map((item) => <View key={item.id} style={{ gap: 6 }}>
          <Copy variant="label">{item.post.title}</Copy>
          <Copy variant="caption">{item.status === 'CANCELLED' ? 'Cancelada' : 'Finalizada'} · {formatDay(item.post.startsAt)}</Copy>
          <Attendance session={item} {...{ id, now, refresh }} />
          <CalendarCleanup session={item} email={account.institutionalEmail} />
        </View>)}
      </Paper>}
    </>}
  </Page>;
}

function useSyncedLink(email: string, id: string) {
  const [link, setLink] = useState<string | null>(null);
  const load = useCallback(() => { void calendarLink(email, id).then(setLink).catch(() => {}); }, [email, id]);
  useEffect(load, [load]);
  return { link, setLink };
}

function eventFor(session: SessionView) {
  return sessionToEvent(session, process.env.EXPO_PUBLIC_WEB_URL?.replace(/\/+$/, '') || 'inteligencia-humana://');
}

function CalendarCleanup({ session, email }: { session: SessionView; email: string }) {
  const { link, setLink } = useSyncedLink(email, session.id);
  const remove = useAction(removeCalendar);
  if (session.status !== 'CANCELLED' || !link || !googleEnabled) return null;
  return <>
    <Button tone="ghost" pending={remove.pending} onPress={async () => {
      if ((await remove.run(eventFor(session), email)).ok) setLink(null);
    }}>Quitar evento de Google Calendar</Button>
    {remove.error && <Failed error={remove.error} />}
  </>;
}

function AgendaItem({ session, account, refresh, now, checkCalendar }: { checkCalendar(): void; now: Date; session: SessionView; account: Account; refresh(): void }) {
  const { sessions } = useRepositories();
  const cancel = useAction(sessions.cancel);
  const calendar = useAction(syncCalendar);
  const open = useAction((url: string) => Linking.openURL(url));
  const share = useAction(shareCalendar);
  const [asking, setAsking] = useState(false);
  const [meet, setMeet] = useState<string>();
  const email = account.institutionalEmail;
  const { link, setLink } = useSyncedLink(email, session.id);
  const p = session.post;
  return <Paper accent={c.pen}>
    <Tag>{session.myRole === 'TUTOR' ? 'Enseñas' : 'Aprendes'}</Tag>
    <Copy variant="card">{p.title}</Copy>
    {isInProgress(session, now) && <Tag>En curso</Tag>}
    <Copy>{formatDay(p.startsAt)} · {formatRange(p.startsAt, p.endsAt)}</Copy>
    <Copy variant="muted">{[p.modality === 'VIRTUAL' ? modalityLabel.VIRTUAL : session.placeOrLink || p.place,
      session.counterparts.length ? `Con ${session.counterparts.map((x) => x.fullName).join(', ')}` : 'Aún sin inscritos',
      formatCOP(p.price)].filter(Boolean).join(' · ')}</Copy>
    <Attendance session={session} id={account.id} {...{ now, refresh }} />
    {session.paymentRequired ? <Checkout target={{ sessionId: session.id }} price={p.price} refresh={refresh} /> : <>
    {canUseCalendar(googleEnabled, account) && <Button tone="ghost" icon="calendar-outline" pending={calendar.pending} onPress={async () => {
      const result = await calendar.run(eventFor(session), email);
      checkCalendar();
      if (result.ok) { setLink(result.value.htmlLink ?? null); setMeet(result.value.hangoutLink); }
    }}>{link ? 'Actualizar Google Calendar' : 'Sincronizar con Google Calendar'}</Button>}
    <Row>
      {link && <Button tone="ghost" onPress={() => { void open.run(calendarAccountUrl(link, email)); }}>Ver evento</Button>}
      {meet && <Button tone="ghost" onPress={() => { void open.run(meet); }}>Abrir Google Meet</Button>}
      {!link && <Button tone="ghost" onPress={() => {
        const event = eventFor(session);
        void open.run(googleTemplateUrl(usingDemo ? { ...event, attendees: [] } : event));
      }}>Abrir en Google Calendar</Button>}
      <Button tone="ghost" pending={share.pending} onPress={() => { void share.run(eventFor(session)); }}>Exportar .ics</Button>
    </Row>
    {(calendar.error || share.error || open.error) && <Failed error={calendar.error || share.error || open.error || ''} />}
    </>}
    <Go to={detail(p.id)} tone="ghost">Ver publicación</Go>
    {canCancelSession(session, account.id, +now) && (asking ? <>
      <Notice>El horario quedará libre. Los participantes verán que la tutoría fue cancelada.{link ? ' Si falla la sincronización, puedes quitar el evento desde Historial.' : ''}</Notice>
      <Row>
        <Button tone="danger" pending={cancel.pending} onPress={async () => {
          if (!(await cancel.run(account.id, session.id)).ok) return;
          if (link && googleEnabled) await removeCalendar(eventFor(session), email).catch(() => {});
          refresh();
        }}>Confirmar cancelación</Button>
        <Button tone="ghost" disabled={cancel.pending} onPress={() => setAsking(false)}>Mantener tutoría</Button>
      </Row>
    </> : <Button tone="danger" onPress={() => setAsking(true)}>Cancelar tutoría</Button>)}
    {cancel.error && <Failed error={cancel.error} />}
  </Paper>;
}

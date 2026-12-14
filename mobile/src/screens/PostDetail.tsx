import { canGiveUpSeat, giveUpSeatCopy } from '@/domain/seats';
import { Checkout } from './Checkout';
import { EditPost } from './Drafts';
import { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Account, PostResponseView, PostView } from '@/domain/types';
import { canRespond, isNotFound } from '@/domain/rules';
import { firstName } from '@/ui/lib/format';
import { useAction, useAsync } from '~/application/useAsync';
import { useRepositories } from '~/application/RepositoriesContext';
import { useSession } from '~/application/SessionContext';
import { Button, Check, Columns, Copy, Failed, Field, Go, Load, Notice, Page, Paper, Row, Tag } from '~/ui/components';
import { Flyer, postStatus } from '~/ui/Flyer';
import { loginFor, useReloadOnReturn } from '~/ui/navigation';
import { c } from '~/ui/theme';

export const responseStatus = { PENDING: 'Esperando respuesta', ACCEPTED: 'Confirmada', REJECTED: 'No elegida', WITHDRAWN: 'Retirada', RELEASED: 'Cupo liberado' };

export function PostDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { posts } = useRepositories();
  const { account, loading } = useSession();
  const post = useAsync(() => posts.get(id), [posts, id, account?.id, loading]);
  const responses = useAsync(async () => ({
    owner: account?.id,
    postId: id,
    items: account && post.data?.id === id ? await posts.responses(account.id, id) : [],
  }), [posts, id, account?.id, post.data?.id, post.data?.targetTutorId]);
  useReloadOnReturn(post.reload);
  useReloadOnReturn(responses.reload);
  const refresh = () => { post.reload(); responses.reload(); };
  if (loading) return <Page><Load label="Restaurando sesión…" /></Page>;
  if (post.error) return <Page><Failed error={post.error} retry={isNotFound(post.error) ? undefined : post.reload} /><Go to="/cartelera">Volver a la cartelera</Go></Page>;
  if (!post.data || post.data.id !== id) return <Page><Load label="Cargando publicación…" /></Page>;

  const current = post.data;
  const author = account?.id === current.authorId;
  const responseData = responses.data?.owner === account?.id && responses.data?.postId === id ? responses.data.items : undefined;
  const mine = responseData?.find((x) => x.responderId === account?.id);
  let panel;
  if (account && responses.error) panel = <Failed error={responses.error} retry={responses.reload} />;
  else if (account && (!responseData || responses.loading)) panel = <Load label="Cargando postulaciones…" />;
  else if (current.targetTutorId && account) panel = <Direct post={current} account={account} refresh={refresh}
    pendingId={responseData?.find(r => r.status === 'PENDING')?.id} />;
  else if (account && author) panel = <Manage post={current} responses={responseData ?? []} account={account} refresh={refresh} />;
  else if (account && mine) panel = <MyResponse post={current} response={mine} account={account} refresh={refresh} />;
  else panel = <Respond post={current} account={account} refresh={refresh} />;
  return <Page><Columns>
    <>
      <Flyer post={current} linked={false} />
      {!!current.description && <Paper><Copy variant="section">Detalles</Copy><Copy>{current.description}</Copy></Paper>}
    </>
    <Paper accent={c.accent}>
      {author && <EditPost key={current.id} post={current} refresh={refresh} />}
      {panel}
    </Paper>
  </Columns></Page>;
}

type Panel = { post: PostView; account: Account; refresh(): void };

function Respond({ post, account, refresh }: Omit<Panel, 'account'> & { account: Account | null }) {
  const { posts } = useRepositories();
  const [message, setMessage] = useState('');
  const [agree, setAgree] = useState(false);
  const [touched, setTouched] = useState(false);
  const respond = useAction(posts.respond);
  const offer = post.type === 'OFFER';
  const allowed = canRespond(account, post);

  return <>
    <Copy variant="section">{offer ? 'Tomar un cupo' : 'Postularme'}</Copy>
    {!allowed.ok || !account ? <>
      <Copy>{allowed.reason}</Copy>
      {!account && <Go to={loginFor(`/publicaciones/${post.id}`)}>Ingresar</Go>}
      {account && post.status === 'OPEN' && !offer && !account.tutorProfile?.active && <Go to="/perfil">Activar perfil de tutor</Go>}
    </> : <>
      {offer && post.price > 0 ? <>
        <Check value={agree} onChange={setAgree}>Acepto la fecha, el lugar y el valor de la publicación.</Check>
        <Checkout target={{ postId: post.id }} price={post.price} refresh={refresh} disabled={!agree} />
      </> : <>
      <Copy variant="muted">{offer ? 'Tu cupo se confirma si tienes el horario libre.' : 'Quien publicó leerá tu mensaje y elegirá a un tutor.'}</Copy>
      <Field multiline label={offer ? 'Mensaje para el tutor (opcional)' : '¿Por qué puedes ayudar?'} value={message}
        onChangeText={setMessage} maxLength={255} error={touched && !offer && message.trim().length < 20 ? 'Escribe al menos 20 caracteres.' : undefined} />
      <Check value={agree} onChange={setAgree}>Acepto la fecha, el lugar y el valor de la publicación.</Check>
      {respond.error && <Failed error={respond.error} />}
      <Button pending={respond.pending} disabled={!agree} onPress={async () => {
        setTouched(true);
        if (!offer && message.trim().length < 20) return;
        if ((await respond.run(account.id, post.id, message.trim())).ok) refresh();
      }}>{offer ? 'Tomar el cupo' : 'Enviar postulación'}</Button>
      </>}
    </>}
  </>;
}

function MyResponse({ post, response, account, refresh }: Panel & { response: PostResponseView }) {
  const { posts, waitlist } = useRepositories();
  const withdraw = useAction(posts.withdraw);
  const giveUp = useAction(waitlist.giveUpSeat);
  const [confirmSeatRelease, setConfirmSeatRelease] = useState(false);
  const seatCopy = giveUpSeatCopy();
  return <>
    <Copy variant="section">{response.status === 'ACCEPTED' && post.type === 'OFFER' ? 'Tienes un cupo' :
      response.status === 'PENDING' ? 'Postulación enviada' : responseStatus[response.status]}</Copy>
    {!!response.message && <Copy>{response.message}</Copy>}
    {response.status === 'ACCEPTED' && <Go to="/mis-tutorias">Ver tutoría agendada</Go>}
    {response.status === 'PENDING' && <Button tone="danger" pending={withdraw.pending} onPress={async () => {
      if ((await withdraw.run(account.id, response.id)).ok) refresh();
    }}>Retirar postulación</Button>}
    {canGiveUpSeat(post, response.status, new Date()) && (confirmSeatRelease ? <>
      <Notice>{seatCopy.explain} Si lo agregaste a Google Calendar, resincroniza desde Mis tutorías.</Notice>
      <Row>
        <Button tone="danger" pending={giveUp.pending} onPress={async () => {
          if ((await giveUp.run(post.id)).ok) { setConfirmSeatRelease(false); refresh(); }
        }}>{seatCopy.confirm}</Button>
        <Button tone="ghost" disabled={giveUp.pending} onPress={() => setConfirmSeatRelease(false)}>Mantenerlo</Button>
      </Row>
    </> : <Button tone="ghost" onPress={() => setConfirmSeatRelease(true)}>{seatCopy.action}</Button>)}
    {giveUp.error && <Failed error={giveUp.error} />}
    {withdraw.error && <Failed error={withdraw.error} />}
  </>;
}

function WithdrawPost({ post, account }: Pick<Panel, 'post' | 'account'>) {
  const { posts } = useRepositories();
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const cancel = useAction(posts.cancel);
  if (post.status !== 'OPEN') return null;
  return <>
    {cancel.error && <Failed error={cancel.error} />}
    {confirm ? <>
      <Notice>Se retirará la publicación de la cartelera o de las solicitudes pendientes.</Notice>
      <Row><Button tone="danger" pending={cancel.pending} onPress={async () => {
        if ((await cancel.run(account.id, post.id)).ok) router.replace('/mis-tutorias');
      }}>Confirmar retiro</Button>
      <Button tone="ghost" disabled={cancel.pending} onPress={() => setConfirm(false)}>Volver</Button></Row>
    </> : <Button tone="danger" onPress={() => setConfirm(true)}>{post.targetTutorId ? 'Retirar solicitud' : 'Retirar publicación'}</Button>}
  </>;
}

function Manage({ post, responses, account, refresh }: Panel & { responses: PostResponseView[] }) {
  const { posts } = useRepositories();
  const accept = useAction(posts.accept);
  const [selected, setSelected] = useState<string>();
  const offer = post.type === 'OFFER';
  return <>
    <Copy variant="section">{offer ? `Inscritos (${post.acceptedCount}/${post.capacity})` : `Postulaciones (${responses.length})`}</Copy>
    {!responses.length && <Copy variant="muted">{offer ? 'Aún nadie toma un cupo.' : 'Aún no hay postulaciones.'}</Copy>}
    {accept.error && <Failed error={accept.error} />}
    {responses.map((response) => <Paper key={response.id}>
      <Row><Copy variant="label">{response.responder.fullName}</Copy><Tag>{responseStatus[response.status]}</Tag></Row>
      {!!response.responder.faculty && <Copy variant="caption">{response.responder.faculty}</Copy>}
      {!!response.message && <Copy>{response.message}</Copy>}
      {!offer && response.status === 'PENDING' && post.status === 'OPEN' && (
        selected === response.id ? <>
          {post.price > 0 ? <Checkout target={{ postId: post.id, responseId: response.id }} price={post.price} refresh={refresh} /> : <>
          <Notice>Se agendará con esta persona y se descartarán las demás postulaciones.</Notice>
          <Button pending={accept.pending} onPress={async () => {
            if ((await accept.run(account.id, response.id)).ok) { setSelected(undefined); refresh(); }
          }}>Confirmar y agendar</Button></>}
          <Button tone="ghost" disabled={accept.pending} onPress={() => setSelected(undefined)}>Volver</Button>
        </> : <Button tone="ghost" disabled={accept.pending} onPress={() => { accept.clearError(); setSelected(response.id); }}>
          {`Elegir a ${firstName(response.responder.fullName)}`}
        </Button>
      )}
    </Paper>)}
    {post.status === 'FULL' && <Go to="/mis-tutorias">Ver agenda</Go>}
    <WithdrawPost post={post} account={account} />
  </>;
}

function Direct({ post, account, refresh, pendingId }: Panel & { pendingId?: string }) {
  const { posts } = useRepositories();
  const answer = useAction(posts.answer);
  const isTutor = account.id === post.targetTutorId;
  const title = post.status === 'OPEN' ? (isTutor ? `${firstName(post.author.fullName)} te pide una tutoría` : 'Esperando al tutor') : postStatus[post.status];
  return <>
    <Copy variant="section">{pendingId ? 'Pendiente de pago' : title}</Copy>
    {pendingId && !isTutor && post.price > 0 && <Checkout target={{ postId: post.id, responseId: pendingId }} price={post.price} refresh={refresh} />}
    {answer.error && <Failed error={answer.error} />}
    {post.status === 'OPEN' && isTutor && !pendingId && <Row>
      <Button pending={answer.pending} onPress={async () => { if ((await answer.run(account.id, post.id, true)).ok) refresh(); }}>{post.price ? 'Aceptar solicitud' : 'Aceptar y agendar'}</Button>
      <Button tone="ghost" disabled={answer.pending} onPress={async () => { if ((await answer.run(account.id, post.id, false)).ok) refresh(); }}>Rechazar</Button>
    </Row>}
    {post.status === 'OPEN' && !isTutor && <WithdrawPost post={post} account={account} />}
    {post.status === 'FULL' && <Go to="/mis-tutorias">Ver agenda</Go>}
    {post.status === 'DECLINED' && !isTutor && <Go to="/tutores" tone="ghost">Buscar otro tutor</Go>}
  </>;
}

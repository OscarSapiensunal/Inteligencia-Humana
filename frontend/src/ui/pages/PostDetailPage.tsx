import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useRepositories } from '@/application/RepositoriesContext';
import { useSession } from '@/application/SessionContext';
import { useAction, useAsync } from '@/application/useAsync';
import { canRespond } from '@/domain/rules';
import type { PostResponseView, PostView } from '@/domain/types';
import { Flyer } from '@/ui/components/Flyer';
import { tabsFor } from '@/ui/components/TearTabs';
import { Avatar, Button, ButtonLink, Notice, TextArea } from '@/ui/components/controls';
import { firstName, formatCOP, formatDay, formatRange, tutoringsDone } from '@/ui/lib/format';
import s from './PostDetailPage.module.css';

const TEAR_MS = 720;

export function PostDetailPage() {
  const { id = '' } = useParams();
  const { posts } = useRepositories();
  const { account } = useSession();
  const post = useAsync(() => posts.get(id), [posts, id]);
  const responses = useAsync(
    () => (account ? posts.responses(account.id, id) : Promise.resolve([] as PostResponseView[])),
    [posts, id, account?.id],
  );
  const [tearing, setTearing] = useState<number | null>(null);

  const refresh = () => { post.reload(); responses.reload(); };

  if (post.error) {
    return (
      <div className={`container ${s.missing}`}>
        <h1>Esta publicación ya no está en la cartelera.</h1>
        <p>Puede que la hayan retirado o que la sesión ya haya pasado.</p>
        <ButtonLink to="/cartelera">Volver a la cartelera</ButtonLink>
      </div>
    );
  }
  if (!post.data) return <div className="container"><p className={s.loading}>Cargando publicación…</p></div>;

  const p = post.data;
  const isAuthor = account?.id === p.authorId;
  const mine = responses.data?.find((r) => r.responderId === account?.id);

  /** Tras responder: arranca la siguiente tira y luego recarga los datos reales. */
  const onResponded = () => {
    setTearing(tabsFor(p).torn);
    setTimeout(() => { setTearing(null); refresh(); }, TEAR_MS);
  };

  return (
    <div className={`container ${s.page}`}>
      <p className={s.back}>
        {p.targetTutorId ? <Link to="/mis-tutorias">Mis tutorías</Link> : <Link to="/cartelera">Cartelera</Link>}
      </p>
      <div className={s.grid}>
        <div className={s.flyerCol}>
          <Flyer post={p} variant="detail" tearing={tearing} />
          {p.description ? (
            <section className={s.description} aria-label="Descripción">
              <p>{p.description}</p>
            </section>
          ) : null}
        </div>

        <aside className={s.panel} aria-label="Acciones">
          {p.targetTutorId ? (
            <DirectRequestPanel post={p} onChange={refresh} />
          ) : isAuthor ? (
            <AuthorPanel post={p} responses={responses.data ?? []} onChange={refresh} />
          ) : mine ? (
            <MyResponsePanel post={p} response={mine} onChange={refresh} />
          ) : (
            <RespondPanel post={p} onResponded={onResponded} />
          )}
        </aside>
      </div>
    </div>
  );
}

function Conditions({ post }: { post: PostView }) {
  return (
    <dl className={s.conditions}>
      <div><dt>Fecha</dt><dd>{formatDay(post.startsAt)}</dd></div>
      <div><dt>Hora</dt><dd>{formatRange(post.startsAt, post.endsAt)}</dd></div>
      <div><dt>Lugar</dt><dd>{post.modality === 'IN_PERSON' ? post.place : 'Virtual, enlace por acordar'}</dd></div>
      <div><dt>{post.type === 'OFFER' ? 'Valor por persona' : 'Pago total'}</dt><dd>{formatCOP(post.price)}</dd></div>
    </dl>
  );
}

function RespondPanel({ post, onResponded }: { post: PostView; onResponded(): void }) {
  const { account } = useSession();
  const { posts } = useRepositories();
  const [message, setMessage] = useState('');
  const [agree, setAgree] = useState(false);
  const respond = useAction(posts.respond);
  const check = canRespond(account, post);
  const isOffer = post.type === 'OFFER';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!account) return;
    const result = await respond.run(account.id, post.id, message);
    if (result.ok) onResponded();
  };

  if (!check.ok) {
    const needsTutor = account && post.type === 'REQUEST' && !account.tutorProfile?.active;
    return (
      <div className={s.panelBody}>
        <h2 className={s.panelTitle}>{isOffer ? 'Tomar un cupo' : 'Postularme'}</h2>
        <p className={s.muted}>{check.reason}</p>
        {!account ? <ButtonLink to="/ingresar" state={{ from: `/publicaciones/${post.id}` }} tone="primary">Ingresar</ButtonLink> : null}
        {needsTutor ? <ButtonLink to="/perfil#tutor" tone="primary">Activar perfil de tutor</ButtonLink> : null}
      </div>
    );
  }

  return (
    <form className={s.panelBody} onSubmit={submit}>
      <h2 className={s.panelTitle}>{isOffer ? 'Tomar un cupo' : 'Postularme'}</h2>
      <p className={s.muted}>
        {isOffer
          ? 'Tu cupo queda confirmado al instante si no tienes otra tutoría a esa hora.'
          : `${firstName(post.author.fullName)} verá tu mensaje junto al de los demás tutores y elegirá a uno.`}
      </p>
      <Conditions post={post} />
      <TextArea
        label={isOffer ? 'Mensaje para el tutor (opcional)' : '¿Por qué puedes ayudar?'}
        hint={isOffer ? undefined : 'Cuenta tu experiencia con el tema. Dos o tres frases bastan.'}
        value={message} onChange={(e) => setMessage(e.target.value)}
        required={!isOffer} minLength={isOffer ? undefined : 20} maxLength={255}
      />
      <label className={s.check}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} required />
        <span>Acepto la fecha, el lugar y el valor tal como están publicados.</span>
      </label>
      {respond.error ? <Notice tone="error">{respond.error}</Notice> : null}
      <Button type="submit" tone="primary" block disabled={respond.pending || !agree}>
        {respond.pending ? 'Enviando…' : isOffer ? 'Tomar el cupo' : 'Enviar postulación'}
      </Button>
    </form>
  );
}

function MyResponsePanel({ post, response, onChange }: { post: PostView; response: PostResponseView; onChange(): void }) {
  const { account } = useSession();
  const { posts } = useRepositories();
  const withdraw = useAction(posts.withdraw);
  const label = {
    PENDING: 'Postulación enviada',
    ACCEPTED: post.type === 'OFFER' ? 'Tienes un cupo' : '¡Te eligieron!',
    REJECTED: 'Eligieron a otra persona',
    WITHDRAWN: 'Retiraste tu postulación',
  }[response.status];

  return (
    <div className={s.panelBody}>
      <h2 className={s.panelTitle}>{label}</h2>
      {response.status === 'PENDING' ? (
        <p className={s.muted}>{firstName(post.author.fullName)} aún no elige. Te avisaremos en Mis tutorías.</p>
      ) : null}
      {response.status === 'ACCEPTED' ? (
        <p className={s.muted}>La tutoría quedó agendada. En <Link to="/mis-tutorias">Mis tutorías</Link> puedes llevarla a tu Google Calendar.</p>
      ) : null}
      <Conditions post={post} />
      {response.message ? <blockquote className={s.quote}>{response.message}</blockquote> : null}
      {withdraw.error ? <Notice tone="error">{withdraw.error}</Notice> : null}
      {response.status === 'PENDING' && account ? (
        <Button tone="danger" disabled={withdraw.pending}
          onClick={async () => { if ((await withdraw.run(account.id, response.id)).ok) onChange(); }}>
          Retirar postulación
        </Button>
      ) : null}
    </div>
  );
}

function AuthorPanel({ post, responses, onChange }: { post: PostView; responses: PostResponseView[]; onChange(): void }) {
  const { account } = useSession();
  const { posts } = useRepositories();
  const navigate = useNavigate();
  const accept = useAction(posts.accept);
  const cancel = useAction(posts.cancel);
  const [confirming, setConfirming] = useState<string | null>(null);
  const isOffer = post.type === 'OFFER';
  const accepted = responses.find((r) => r.status === 'ACCEPTED');

  if (!account) return null;

  return (
    <div className={s.panelBody}>
      <h2 className={s.panelTitle}>
        {isOffer ? `Inscritos (${post.acceptedCount} de ${post.capacity})` :
          accepted ? `Elegiste a ${firstName(accepted.responder.fullName)}` : `Postulaciones (${responses.length})`}
      </h2>

      {responses.length === 0 ? (
        <p className={s.muted}>
          {isOffer ? 'Aún nadie toma un cupo. Comparte el enlace con tus compañeros.' :
            'Aún no hay postulaciones. Los tutores de esta materia ya pueden verla en la cartelera.'}
        </p>
      ) : (
        <ul className={s.responses}>
          {responses.map((r) => (
            <li key={r.id} className={s.response} data-status={r.status}>
              <div className={s.who}>
                <Avatar name={r.responder.fullName} />
                <div>
                  <p className={s.name}>{r.responder.fullName}</p>
                  {r.responder.faculty ? <p className={s.muted}>{r.responder.faculty}</p> : null}
                  <p className={s.muted}>{tutoringsDone(r.responder.completedTutorings)}</p>
                </div>
              </div>
              {r.message ? <p className={s.message}>{r.message}</p> : null}
              {!isOffer && r.status === 'PENDING' && post.status === 'OPEN' ? (
                confirming === r.id ? (
                  <div className={s.confirm}>
                    <p>Se agenda la tutoría con {firstName(r.responder.fullName)} y se descartan las demás postulaciones.</p>
                    <div className={s.row}>
                      <Button tone="primary" size="small" disabled={accept.pending}
                        onClick={async () => {
                          if ((await accept.run(account.id, r.id)).ok) { setConfirming(null); onChange(); }
                        }}>
                        {accept.pending ? 'Agendando…' : 'Confirmar y agendar'}
                      </Button>
                      <Button tone="ghost" size="small" onClick={() => setConfirming(null)}>Volver</Button>
                    </div>
                  </div>
                ) : (
                  <Button size="small" onClick={() => { accept.clearError(); setConfirming(r.id); }}>
                    Elegir a {firstName(r.responder.fullName)}
                  </Button>
                )
              ) : r.status === 'REJECTED' ? <p className={s.muted}>No elegida</p> : null}
            </li>
          ))}
        </ul>
      )}

      {accept.error ? <Notice tone="error">{accept.error}</Notice> : null}
      {accepted && !isOffer ? (
        <Notice tone="success">Tutoría agendada. En <Link to="/mis-tutorias">Mis tutorías</Link> puedes llevarla a tu Google Calendar e invitar a quien elegiste.</Notice>
      ) : null}

      {post.status === 'OPEN' ? (
        <Button tone="danger" size="small" disabled={cancel.pending}
          onClick={async () => { if ((await cancel.run(account.id, post.id)).ok) navigate('/mis-tutorias'); }}>
          Retirar publicación
        </Button>
      ) : null}
    </div>
  );
}

/** Solicitud directa (HU-08, HU-10): quien pide espera; el tutor acepta o rechaza. */
function DirectRequestPanel({ post, onChange }: { post: PostView; onChange(): void }) {
  const { account } = useSession();
  const { posts, profiles } = useRepositories();
  const tutor = useAsync(() => profiles.publicAccount(post.targetTutorId!), [profiles, post.targetTutorId]);
  const answer = useAction(posts.answer);
  const cancel = useAction(posts.cancel);
  const navigate = useNavigate();
  if (!account) return null;

  const isTutor = account.id === post.targetTutorId;
  const tutorName = tutor.data ? firstName(tutor.data.fullName) : 'El tutor';
  const learner = firstName(post.author.fullName);
  const title = post.status === 'FULL' ? 'Tutoría agendada'
    : post.status === 'DECLINED' ? (isTutor ? 'Rechazaste esta solicitud' : `${tutorName} no puede esta vez`)
    : post.status === 'OPEN' ? (isTutor ? `${learner} te pide una tutoría` : `Esperando a ${tutorName}`)
    : 'Esta solicitud ya no está activa';

  return (
    <div className={s.panelBody}>
      <h2 className={s.panelTitle}>{title}</h2>
      {post.status === 'OPEN' && !isTutor ? (
        <p className={s.muted}>{tutorName} verá tu solicitud en Mis tutorías y podrá aceptarla o rechazarla.</p>
      ) : null}
      {post.status === 'DECLINED' && !isTutor ? (
        <p className={s.muted}>Puedes buscar <Link to="/tutores">otro tutor</Link> o publicar la solicitud en la cartelera.</p>
      ) : null}
      {post.status === 'FULL' ? (
        <p className={s.muted}>En <Link to="/mis-tutorias">Mis tutorías</Link> puedes llevarla a tu Google Calendar.</p>
      ) : null}
      <Conditions post={post} />
      {answer.error ? <Notice tone="error">{answer.error}</Notice> : null}
      {post.status === 'OPEN' && isTutor ? (
        <div className={s.row}>
          <Button tone="primary" disabled={answer.pending}
            onClick={async () => { if ((await answer.run(account.id, post.id, true)).ok) onChange(); }}>
            Aceptar y agendar
          </Button>
          <Button tone="ghost" disabled={answer.pending}
            onClick={async () => { if ((await answer.run(account.id, post.id, false)).ok) onChange(); }}>
            Rechazar
          </Button>
        </div>
      ) : null}
      {post.status === 'OPEN' && !isTutor ? (
        <Button tone="danger" size="small" disabled={cancel.pending}
          onClick={async () => { if ((await cancel.run(account.id, post.id)).ok) navigate('/mis-tutorias'); }}>
          Retirar solicitud
        </Button>
      ) : null}
    </div>
  );
}

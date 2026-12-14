import { editBlock, lockedFields, lockExplanation } from '@/domain/postEdit';
import type { PostEditChanges } from '@/domain/ports';
import { WEEKDAY_NAMES } from '@/domain/weekdaySlots';
import { PRICE_MIN, formatPesosLimit, isNotFound } from '@/domain/rules';
import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { DirectRequestDraft, DraftErrors, PostDraft } from '@/domain/rules';
import type { PostView, AvailabilitySlot, Modality, PostType, Subject, TutorProfile as TutorProfileData } from '@/domain/types';
import { useAction, useAsync } from '~/application/useAsync';
import { useCatalog } from '~/application/useCatalog';
import { useSession } from '~/application/SessionContext';
import { useRepositories } from '~/application/RepositoriesContext';
import { localParts, nextDate, slotDate, tomorrow, validateDirectRequest, validatePostDraft } from '~/data/dates';
import { Avatar, Button, Columns, Copy, Failed, Field, Go, Header, Load, Notice, Page, Paper, Pick, Pills, Row, Tag } from '~/ui/components';
import { DateField } from '~/ui/DateField';
import { Flyer } from '~/ui/Flyer';
import { loginFor, RequireAccount, useReloadOnReturn } from '~/ui/navigation';
import { c } from '~/ui/theme';

const startDraft = (): DirectRequestDraft => ({
  subjectId: '', title: '', description: '', modality: 'IN_PERSON', place: '', price: 0,
  date: tomorrow(), startTime: '14:00', endTime: '16:00',
});

export function WhenFields({ date, startTime, endTime, onDate, onStart, onEnd, errors }: {
  date: string; startTime: string; endTime: string; onDate?: (value: string) => void;
  onStart(value: string): void; onEnd(value: string): void; errors: DraftErrors;
}) {
  return <>
    <Copy variant="label">Horario · Bogotá</Copy>
    {onDate && <DateField mode="date" label="Fecha" value={date} onChange={onDate} error={errors.date} />}
    {!onDate && errors.date && <Notice error>{errors.date}</Notice>}
    <Columns>
      <DateField mode="time" label="Desde" value={startTime} onChange={onStart} error={errors.startTime} />
      <DateField mode="time" label="Hasta" value={endTime} onChange={onEnd} error={errors.endTime} />
    </Columns>
  </>;
}

function DraftFields<T extends DirectRequestDraft>({ draft, set, errors, subjects, offer, editing, locked }: {
  draft: T; set<K extends keyof DirectRequestDraft>(key: K, value: DirectRequestDraft[K]): void;
  errors: DraftErrors; subjects: Subject[]; offer?: boolean; editing?: boolean; locked?: boolean;
}) {
  return <>
    <Pick label="Materia" value={draft.subjectId} onChange={(v) => set('subjectId', v)}
      options={subjects.map((x) => ({ value: x.id, label: x.name }))} error={errors.subjectId} />
    <Field label={offer ? 'Qué vas a enseñar' : 'Qué necesitas'} value={draft.title} onChangeText={(v) => set('title', v)}
      placeholder={offer ? 'Repaso de límites para el final' : 'Repasar integrales por partes'} maxLength={120} error={errors.title} />
    <Field multiline label="Detalles (opcional)" value={draft.description} onChangeText={(v) => set('description', v)} maxLength={1000} />
    {!locked && <WhenFields date={draft.date} startTime={draft.startTime} endTime={draft.endTime}
      onDate={(v) => set('date', v)} onStart={(v) => set('startTime', v)} onEnd={(v) => set('endTime', v)} errors={errors} />}
    {!editing && <><Copy variant="label">Modalidad</Copy>
    <Pills<Modality> value={draft.modality} onChange={(v) => { set('modality', v); if (v === 'VIRTUAL') set('place', ''); }}
      options={[{ value: 'IN_PERSON', label: 'Presencial' }, { value: 'VIRTUAL', label: 'Virtual' }]} /></>}
    {draft.modality === 'IN_PERSON' && <Field label="Lugar" value={draft.place} onChangeText={(v) => set('place', v)}
      placeholder="Edificio, salón o punto de encuentro" maxLength={150} error={errors.place} />}
    {!locked && <Field label={offer ? 'Valor por persona (COP)' : 'Pago total de la sesión (COP)'} keyboardType="number-pad"
      value={Number.isNaN(draft.price) ? '' : String(draft.price)}
      onChangeText={(v) => set('price', v === '' ? NaN : Number(v))} error={errors.price} hint={`Usa $0 para una tutoría gratuita. Mínimo pago: ${formatPesosLimit(PRICE_MIN)} COP. El tutor recibe el 70 %.`} />}
  </>;
}

export function Publish() {
  const { tipo } = useLocalSearchParams<{ tipo?: string }>();
  return <RequireAccount next={tipo === 'oferta' ? '/publicar?tipo=oferta' : '/publicar'}><PublishForm offer={tipo === 'oferta'} /></RequireAccount>;
}

function PublishForm({ offer }: { offer: boolean }) {
  const { account } = useSession();
  const { posts } = useRepositories();
  const { subjects, loading, error, reload } = useCatalog();
  const router = useRouter();
  const tutor = Boolean(account!.tutorProfile?.active);
  const [draft, setDraft] = useState<PostDraft>(() => ({ ...startDraft(),
    type: offer && tutor ? 'OFFER' : 'REQUEST', capacity: offer && tutor ? 4 : 1 }));
  const [touched, setTouched] = useState(false);
  const create = useAction(posts.create);
  const set = <K extends keyof PostDraft,>(key: K, value: PostDraft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));
  const isOffer = draft.type === 'OFFER';
  const errors = touched ? validatePostDraft(draft) : {};
  const from = slotDate(draft.date, draft.startTime);
  const to = slotDate(draft.date, draft.endTime);
  const preview = { ...draft, id: 'preview',
    startsAt: Number.isNaN(+from) ? new Date().toISOString() : from.toISOString(),
    endsAt: Number.isNaN(+to) ? new Date().toISOString() : to.toISOString(),
    responseCount: 0, acceptedCount: 0, capacity: draft.capacity || 1, author: account!,
    subject: subjects.find((x) => x.id === draft.subjectId) ?? { name: 'Materia' } };

  return <Page>
    <Header title={isOffer ? 'Ofrecer una clase' : 'Pedir una tutoría'} subtitle="Completa el volante para publicarlo en la cartelera." />
    <Columns>
      <Paper accent={c.pen}>
        <Pills<PostType> value={draft.type} onChange={(type) => setDraft((previous) => ({ ...previous, type, capacity: type === 'OFFER' ? 4 : 1 }))}
          options={[{ value: 'REQUEST', label: 'Busco tutor' }, { value: 'OFFER', label: 'Doy clase', disabled: !tutor }]} />
        {!tutor && <Go to="/perfil" tone="ghost">Activar perfil para ofrecer clases</Go>}
        {error && <Failed error={error} retry={reload} />}
        <DraftFields draft={draft} set={set} errors={errors} subjects={subjects} offer={isOffer} />
        {isOffer && <Field label="Cupo" value={Number.isNaN(draft.capacity) ? '' : String(draft.capacity)} keyboardType="number-pad"
          onChangeText={(v) => set('capacity', v === '' ? NaN : Number(v))} error={errors.capacity} hint="Entre 1 y 30 personas." />}
        {create.error && <Failed error={create.error} />}
        <Button pending={create.pending} disabled={loading || Boolean(error)} onPress={async () => {
          setTouched(true);
          if (Object.keys(validatePostDraft(draft)).length) return;
          const result = await create.run(account!.id, { ...draft, title: draft.title.trim(), place: draft.place?.trim() });
          if (result.ok) router.replace({ pathname: '/publicaciones/[id]', params: { id: result.value.id } });
        }}>{isOffer ? 'Publicar oferta' : 'Publicar solicitud'}</Button>
      </Paper>
      <><Copy variant="label">VISTA PREVIA</Copy><Flyer post={preview} linked={false} /></>
    </Columns>
  </Page>;
}

export function TutorProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profiles, reviews } = useRepositories();
  const ratings = useAsync(() => reviews.forTutor(id), [reviews, id]);
  useReloadOnReturn(ratings.reload);
  const { account } = useSession();
  const { subjects, error, reload } = useCatalog();
  const tutor = useAsync(async () => ({ ...await profiles.publicAccount(id), fetchedAt: Date.now() }), [profiles, id]);
  useReloadOnReturn(tutor.reload);
  const profile = tutor.data?.tutorProfile;
  const slots = profile?.availability ?? [];
  if (tutor.error) return <Page><Failed error={tutor.error} retry={isNotFound(tutor.error) ? undefined : tutor.reload} /><Go to="/tutores">Ver todos los tutores</Go></Page>;
  if (!tutor.data) return <Page><Load /></Page>;
  return <Page>
    <Row><Avatar name={tutor.data.fullName} /><View style={{ flex: 1, minWidth: 0 }}><Header title={tutor.data.fullName} subtitle={tutor.data.faculty ? `Facultad de ${tutor.data.faculty}` : undefined} /></View></Row>
    <Columns>
      <Paper>
        {!profile?.active ? <Notice>Esta persona no tiene un perfil de tutor activo.</Notice> : <>
          {profile.bio ? <Copy>{profile.bio}</Copy> : null}
          {ratings.error && <Failed error={ratings.error} retry={ratings.reload} />}
          {ratings.data && <Copy variant="caption">{ratings.data.count ? `${ratings.data.average}/5 · ${ratings.data.count} reseñas` : 'Sin reseñas'}</Copy>}
          <Copy variant="section">Materias</Copy>
          <Row>{subjects.filter((x) => profile.subjectIds.includes(x.id)).map((x) => <Tag key={x.id}>{x.name}</Tag>)}</Row>
          {error && <Failed error={error} retry={reload} />}
          <Copy variant="section">Disponibilidad</Copy>
          {slots.length ? slots.map((x) => <Copy key={x.id}>{slotLabel(x)}</Copy>)
            : <Copy variant="muted">No tiene franjas próximas publicadas.</Copy>}
        </>}
      </Paper>
      {profile?.active && tutor.data.id !== account?.id ? <Paper accent={c.accent}>
        <Copy variant="section">Solicitar una tutoría</Copy>
        {!account ? <><Copy>Ingresa con tu correo institucional para enviar la solicitud.</Copy>
          <Go to={loginFor(`/tutores/${id}`)}>Ingresar</Go></>
          : slots.length ? <RequestForm profile={profile} tutorId={id} slots={slots} subjects={subjects} key={id} />
            : <Go to="/publicar" tone="ghost">Publicar solicitud abierta</Go>}
      </Paper> : null}
    </Columns>
    {!!ratings.data?.results.length && <Paper><Copy variant="section">Reseñas</Copy>
      {ratings.data.results.map(r => <Copy key={r.id}>{r.reviewerName} · {r.rating}/5 {r.comment}</Copy>)}
    </Paper>}
  </Page>;
}

function slotLabel(slot: AvailabilitySlot) {
  const day = slot.weekday === null ? 'Todos los días' : WEEKDAY_NAMES[slot.weekday];
  return `${day} · ${slot.startTime.slice(0, 5)} a ${slot.endTime.slice(0, 5)}`;
}

function fromSlot(slot: AvailabilitySlot) {
  return { date: nextDate(slot, Date.now()), startTime: slot.startTime.slice(0, 5), endTime: slot.endTime.slice(0, 5) };
}

function RequestForm({ profile, tutorId, slots, subjects }: { profile: TutorProfileData; tutorId: string; slots: AvailabilitySlot[]; subjects: Subject[] }) {
  const router = useRouter();
  const { account } = useSession();
  const { posts } = useRepositories();
  const request = useAction(posts.requestTutor);
  const [picked, setPicked] = useState(slots[0]!.id);
  const [draft, setDraft] = useState<DirectRequestDraft>(() => ({
    ...startDraft(), ...fromSlot(slots[0]!), modality: 'VIRTUAL', subjectId: profile.subjectIds[0] ?? '',
  }));
  const [touched, setTouched] = useState(false);
  const set = <K extends keyof DirectRequestDraft,>(k: K, v: DirectRequestDraft[K]) => setDraft((prev) => ({ ...prev, [k]: v }));
  return <>
    <Copy variant="muted">Elige una franja. El tutor podrá aceptar o rechazar la solicitud.</Copy>
    <Pick label="Franja" value={picked} options={slots.map((x) => ({ value: x.id, label: slotLabel(x) }))}
      onChange={(id) => { setPicked(id); const slot = slots.find((x) => x.id === id); if (slot) setDraft((d) => ({ ...d, ...fromSlot(slot) })); }} />
    <DraftFields draft={draft} set={set} subjects={subjects.filter((x) => profile.subjectIds.includes(x.id))}
      errors={touched ? validateDirectRequest(draft, slots.filter((x) => x.id === picked)) : {}} />
    {request.error && <Failed error={request.error} />}
    <Button pending={request.pending} onPress={async () => {
      setTouched(true);
      if (Object.keys(validateDirectRequest(draft, slots.filter((x) => x.id === picked))).length) return;
      const r = await request.run(account!.id, tutorId, { ...draft, title: draft.title.trim(), place: draft.place?.trim() });
      if (r.ok) router.replace({ pathname: '/publicaciones/[id]', params: { id: r.value.id } });
    }}>Enviar solicitud</Button>
  </>;
}

export function EditPost({ post, refresh }: { post: PostView; refresh(): void }) {
  const [editing, setEditing] = useState(false);
  if (editing) return <EditForm post={post} close={() => setEditing(false)} refresh={refresh} />;
  if (editBlock(post)) return null;
  return <Button tone="ghost" onPress={() => setEditing(true)}>Editar publicación</Button>;
}

function EditForm({ post, close, refresh }: { post: PostView; close(): void; refresh(): void }) {
  const { posts } = useRepositories();
  const { subjects, error, reload } = useCatalog();
  const save = useAction(posts.update);
  const start = localParts(post.startsAt);
  const end = localParts(post.endsAt);
  const [draft, setDraft] = useState<PostDraft>(() => ({
    ...post, date: start.date, startTime: start.time, endTime: end.time,
  }));
  const [touched, setTouched] = useState(false);
  const set = <K extends keyof PostDraft,>(key: K, value: PostDraft[K]) => setDraft(prev => ({ ...prev, [key]: value }));
  const locks = lockedFields(post, post.hasEnrollments !== false);
  const locked = locks.length > 0;
  const offer = post.type === 'OFFER';
  const errors = validatePostDraft(draft);
  if (draft.price === post.price) delete errors.price;
  const block = editBlock(post);
  async function submit() {
    setTouched(true);
    if (Object.keys(errors).length || block) return;
    const patch: PostEditChanges = {};
    if (draft.subjectId !== post.subjectId) patch.subjectId = draft.subjectId;
    if (draft.title.trim() !== post.title) patch.title = draft.title.trim();
    if (draft.description.trim() !== post.description) patch.description = draft.description.trim();
    if (post.modality === 'IN_PERSON' && draft.place?.trim() !== post.place) patch.place = draft.place?.trim();
    if (!locked) {
      if (draft.price !== post.price) patch.price = draft.price;
      if (offer && draft.capacity !== post.capacity) patch.capacity = draft.capacity;
      if (draft.date !== start.date || draft.startTime !== start.time) patch.startsAt = slotDate(draft.date, draft.startTime).toISOString();
      if (draft.date !== end.date || draft.endTime !== end.time) patch.endsAt = slotDate(draft.date, draft.endTime).toISOString();
    }
    if (!Object.keys(patch).length) return close();
    if ((await save.run(post.authorId, post.id, patch)).ok) { close(); refresh(); }
  }
  return <>
    <Copy variant="section">Editar publicación</Copy>
    {locked && <Notice>{lockExplanation(locks)}</Notice>}
    {error && <Failed error={error} retry={reload} />}
    <DraftFields editing {...{ draft, set, offer, subjects, locked }} errors={touched ? errors : {}} />
    {offer && !locked && <Field label="Cupo" keyboardType="number-pad" value={String(draft.capacity)}
      onChangeText={v => set('capacity', Number(v))} error={touched ? errors.capacity : undefined} />}
    {block && <Notice error>{block}</Notice>}
    {save.error && <Failed error={save.error} />}
    <Row>
      <Button pending={save.pending} disabled={!!block} onPress={submit}>Guardar cambios</Button>
      <Button tone="ghost" disabled={save.pending} onPress={close}>Cancelar</Button>
    </Row>
  </>;
}

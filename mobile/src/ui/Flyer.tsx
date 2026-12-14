import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { PostView, PostStatus, TutorCard, Subject } from '@/domain/types';
import { formatCOP, modalityLabel, postTypeLabel } from '@/ui/lib/format';
import { nextDate, formatDay, formatRange } from '~/data/dates';
import { Avatar, Copy, Row, Rule, Tag } from './components';
import { c } from './theme';

export const postStatus: Record<PostStatus, string> = {
  OPEN: 'Abierta', FULL: 'Agendada', CANCELLED: 'Retirada', EXPIRED: 'Vencida', DECLINED: 'Rechazada',
};

type FlyerData = Pick<PostView, 'id' | 'title' | 'type' | 'price' | 'startsAt' | 'endsAt' | 'modality'
  | 'place' | 'capacity' | 'acceptedCount' | 'responseCount'> & {
  author: Pick<PostView['author'], 'fullName'>;
  subject: Pick<Subject, 'name'>;
  status?: PostStatus;
  targetTutorId?: string | null;
};

export function Flyer({ post, linked = true }: { post: FlyerData; linked?: boolean }) {
  const router = useRouter();
  const offer = post.type === 'OFFER';
  const count = offer ? post.acceptedCount : post.responseCount;
  const capacity = offer ? post.capacity : 6;
  const tabCount = Math.min(Math.max(capacity, 1), 12);
  const filled = Math.round(tabCount * Math.min(count / Math.max(capacity, 1), 1));
  const card = <>
    <View style={[s.pin, offer && { backgroundColor: c.accent }]} />
    <View style={s.contents}>
      <Row>
        <Tag tone={offer ? 'yellow' : 'blue'}>{post.targetTutorId ? 'Solicitud directa' : postTypeLabel[post.type]}</Tag>
        <Copy variant="caption">{post.subject.name}</Copy>
      </Row>
      <Copy variant={linked ? 'card' : 'section'}>{post.title.trim() || 'Título de tu publicación'}</Copy>
      <Copy variant="caption">{post.author.fullName}</Copy>
      <Rule />
      <View style={s.info}><Ionicons name="calendar-outline" size={17} color={c.pen} />
        <Copy variant="caption">{`${formatDay(post.startsAt)} · ${formatRange(post.startsAt, post.endsAt)}`}</Copy>
      </View>
      <View style={s.info}><Ionicons name={post.modality === 'VIRTUAL' ? 'videocam-outline' : 'location-outline'} size={17} color={c.pen} />
        <Copy variant="caption">{post.modality === 'IN_PERSON' ? post.place || modalityLabel.IN_PERSON : modalityLabel.VIRTUAL}</Copy>
      </View>
      <View style={s.footer}>
        <Copy variant="label">{formatCOP(Number.isFinite(post.price) ? post.price : 0)}</Copy>
        <Copy variant="caption">{post.status && post.status !== 'OPEN' ? postStatus[post.status] :
          offer ? `${count}/${capacity} cupos` : `${count} ${count === 1 ? 'postulación' : 'postulaciones'}`}</Copy>
        {linked && <Ionicons name="arrow-forward" size={17} color={c.pen} />}
      </View>
    </View>
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.tears}>
      {Array.from({ length: tabCount }, (_, i) => <View key={i} style={[s.tear, i < filled && s.taken]} />)}
    </View>
  </>;

  return linked
    ? <Pressable accessibilityRole="link" accessibilityLabel={post.title} style={({ pressed }) => [s.flyer, pressed && { opacity: 0.76 }]}
        onPress={() => router.push({ pathname: '/publicaciones/[id]', params: { id: post.id } })}>{card}</Pressable>
    : <View style={s.flyer}>{card}</View>;
}

export function TutorTile({ tutor, subjects, now }: { tutor: TutorCard; subjects: Subject[]; now: number }) {
  const router = useRouter();
  const names = subjects.filter((subject) => tutor.tutorProfile.subjectIds.includes(subject.id));
  const next = tutor.tutorProfile.availability.map(slot => nextDate(slot, now)).filter(Boolean).sort()[0];
  return <Pressable accessibilityRole="link" accessibilityLabel={tutor.fullName}
    style={({ pressed }) => [s.tutor, pressed && { opacity: 0.76 }]}
    onPress={() => router.push({ pathname: '/tutores/[id]', params: { id: tutor.id } })}>
    <Row><Avatar name={tutor.fullName} /><View style={{ flex: 1, gap: 2 }}><Copy variant="card">{tutor.fullName}</Copy>
      {!!tutor.faculty && <Copy variant="caption">{tutor.faculty}</Copy>}</View><Ionicons name="arrow-forward" size={18} color={c.pen} /></Row>
    {!!tutor.tutorProfile.bio && <Copy variant="muted">{tutor.tutorProfile.bio}</Copy>}
    <Row>{names.map((subject) => <Tag key={subject.id}>{subject.name}</Tag>)}</Row>
    <Rule />
    <Copy variant="caption">{next ? `Próxima franja · ${formatDay(next + 'T12:00:00-05:00')}` : 'Sin franjas próximas'}</Copy>
  </Pressable>;
}

const s = StyleSheet.create({
  flyer: { backgroundColor: c.paper, borderWidth: 1, borderColor: c.line,
    boxShadow: '0px 5px 13px rgba(21,26,77,0.09)', paddingTop: 18 },
  contents: { paddingHorizontal: 16, paddingBottom: 13, gap: 9 },
  pin: { position: 'absolute', top: 6, alignSelf: 'center', width: 8, height: 8, borderRadius: 5, backgroundColor: c.pin },
  info: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  footer: { marginTop: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  tears: { flexDirection: 'row', borderTopWidth: 1, borderStyle: 'dashed', borderColor: '#b9c6d8', height: 14 },
  tear: { flex: 1, borderEndWidth: 1, borderStyle: 'dashed', borderColor: '#b9c6d8', backgroundColor: '#f2f8fc' },
  taken: { backgroundColor: c.shade },
  tutor: { backgroundColor: c.paper, borderColor: c.line, borderWidth: 1, borderTopColor: c.accent, borderTopWidth: 3, padding: 16, gap: 12 },
});

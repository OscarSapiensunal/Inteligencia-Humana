import { PAGE_SIZE, pageCount } from '@/domain/pagination';
import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRepositories } from '~/application/RepositoriesContext';
import { useAsync } from '~/application/useAsync';
import { useCatalog } from '~/application/useCatalog';
import { useSession } from '~/application/SessionContext';
import type { Modality, PostType } from '@/domain/types';
import { usingDemo } from '~/data/container';
import { slotDate, weekdayOf } from '~/data/dates';
import { Button, Columns, Copy, Failed, Field, Go, Header, Load, Page, Paper, Pick, Pills, Row, styles } from '~/ui/components';
import { DateField } from '~/ui/DateField';
import { Flyer, TutorTile } from '~/ui/Flyer';
import { useReloadOnReturn } from '~/ui/navigation';
import { c } from '~/ui/theme';

export function Home() {
  const router = useRouter();
  const { posts } = useRepositories();
  const { account } = useSession();
  const { categories, subjects } = useCatalog();
  const wall = useAsync(async () => {
    const pages = await Promise.all((['REQUEST', 'OFFER'] as const).map(type => posts.listPage({ type }, 1, 1)));
    return pages.flatMap(page => page.results);
  }, [posts]);
  const [q, setQ] = useState('');
  const find = () => router.push({ pathname: '/cartelera', params: { q: q.trim() } });
  const featured = [wall.data?.find((p) => p.type === 'REQUEST'), wall.data?.find((p) => p.type === 'OFFER')];
  return <Page>
    <View style={s.hero}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Array.from({ length: 30 }, (_, i) => <View key={i} style={[s.gridH, { top: i * 22 }]} />)}
        {Array.from({ length: 52 }, (_, i) => <View key={i} style={[s.gridV, { left: i * 22 }]} />)}
      </View>
      <View style={s.heroInner}>
        <Copy variant="label" color={c.pen}>{usingDemo ? 'UNAL · Modo demostración' : 'Tutorías entre estudiantes · UNAL'}</Copy>
        <Copy variant="hero">Lo que no entiendes, alguien en la Nacional ya lo domina.</Copy>
        <Copy variant="muted">Pide ayuda con una materia u ofrece lo que sabes. Con tu cuenta @unal.edu.co haces las dos cosas.</Copy>
        <Field label="Buscar en la cartelera" value={q} onChangeText={setQ} placeholder="Cálculo integral, guitarra, R…" returnKeyType="search" onSubmitEditing={find} />
        <Button tone="highlight" icon="search-outline" onPress={find}>Buscar</Button>
        <Row>
          <Go to="/publicar">Pedir una tutoría</Go>
          <Go to={account && !account.tutorProfile?.active ? '/perfil' : { pathname: '/publicar', params: { tipo: 'oferta' } }}
            tone="ghost">Ofrecer una clase</Go>
        </Row>
      </View>
    </View>

    <View style={styles.stack}>
      <Header title="En la cartelera" subtitle="Solicitudes y clases de la comunidad." />
      {wall.error ? <Failed error={wall.error} retry={wall.reload} /> : wall.loading && !wall.data ? <Load /> : null}
      <Columns>{featured.filter((p) => p !== undefined).map((post) => <Flyer key={post.id} post={post} />)}</Columns>
      <Go to="/cartelera" tone="ghost" icon="arrow-forward">Ver toda la cartelera</Go>
    </View>
    <Columns>
      <Paper>
        <Copy variant="section">Cómo funciona</Copy>
        <Copy>Publica lo que necesitas, recibe postulaciones y elige a un tutor. Revisamos los cruces de horario al agendar.</Copy>
        <Copy>También puedes elegir una franja de un tutor o tomar un cupo en una clase de la cartelera.</Copy>
        <Go to="/tutores" tone="ghost">Explorar tutores</Go>
      </Paper>
      <Paper>
        <Copy variant="section">Qué se enseña aquí</Copy>
        {categories.map((category) => <View style={{ gap: 7 }} key={category.id}>
          <Copy variant="label">{category.name}</Copy><Row>{subjects.filter((subject) => subject.categoryId === category.id).map((subject) =>
            <Go key={subject.id} tone="ghost" to={{ pathname: '/cartelera', params: { materia: subject.id } }}>{subject.name}</Go>)}</Row>
        </View>)}
      </Paper>
    </Columns>
    <Copy variant="caption">Universidad Nacional de Colombia · Ingeniería de Software II. Los pagos se acuerdan entre las partes.</Copy>
  </Page>;
}

function useDebounced(value: string) {
  const [debounced, set] = useState(value);
  useEffect(() => { const timer = setTimeout(() => set(value), 250); return () => clearTimeout(timer); }, [value]);
  return debounced;
}

export function Board() {
  const { q, materia } = useLocalSearchParams<{ q?: string; materia?: string }>();
  return <BoardResults key={JSON.stringify([q, materia])} q={q} materia={materia} />;
}

function BoardResults({ q, materia }: { q?: string; materia?: string }) {
  const { posts } = useRepositories();
  const { categories, subjects, error: catalogError, reload: reloadCatalog } = useCatalog();
  const [text, setText] = useState(q ?? '');
  const [type, setType] = useState<'' | PostType>('');
  const [category, setCategory] = useState('');
  const [subject, setSubject] = useState(materia ?? '');
  const [modality, setModality] = useState<'' | Modality>('');
  const [filters, setFilters] = useState(Boolean(materia));
  const search = useDebounced(text.trim());
  const { page, setPage } = usePage([search, type, category, subject, modality]);
  const results = useAsync(() => posts.listPage({
    text: search, type: type || undefined, categoryId: category, subjectId: subject, modality: modality || undefined,
  }, page, PAGE_SIZE), [posts, page, search, type, category, subject, modality]);
  useReloadOnReturn(results.reload);
  const { width } = useWindowDimensions();
  const columns = width >= 1000 ? 3 : width >= 620 ? 2 : 1;
  return <FlatList key={`${columns}-${page}`} numColumns={columns} style={styles.flex}
    contentContainerStyle={[styles.page, { paddingHorizontal: width < 360 ? 14 : 20 }]} keyboardShouldPersistTaps="handled"
    data={results.error ? [] : results.data?.results ?? []} keyExtractor={(item) => item.id}
    columnWrapperStyle={columns > 1 ? { gap: 16 } : undefined}
    renderItem={({ item }) => <View style={{ flex: 1, minWidth: 0, maxWidth: (Math.min(width, 1120) - (width < 360 ? 28 : 40) - (columns - 1) * 16) / columns }}><Flyer post={item} /></View>}
    ListHeaderComponent={<View style={styles.stack}>
      <Header tag="Comunidad UNAL" title="Cartelera" subtitle="Encuentra solicitudes de tutoría y clases con cupo." />
      <Field label="Buscar publicaciones" value={text} onChangeText={setText} placeholder="Materia, tema o nombre…" returnKeyType="search" />
      <Pills value={type} onChange={setType} options={[{ value: '', label: 'Todas' }, { value: 'REQUEST', label: 'Busco tutor' }, { value: 'OFFER', label: 'Doy clase' }]} />
      <Row>
        <Button tone="ghost" icon="options-outline" onPress={() => setFilters(!filters)}>{filters ? 'Ocultar filtros' : 'Filtros'}</Button>
        {(type || category || subject || modality || text) ? <Button tone="ghost" onPress={() => {
          setType(''); setCategory(''); setSubject(''); setModality(''); setText('');
        }}>Limpiar</Button> : null}
      </Row>
      {filters && <Paper>
        {catalogError && <Failed error={catalogError} retry={reloadCatalog} />}
        <Pick label="Área" value={category} options={[{ value: '', label: 'Todas las áreas' }, ...categories.map((x) => ({ value: x.id, label: x.name }))]}
          onChange={(v) => { setCategory(v); setSubject(''); }} />
        <Pick label="Materia" value={subject} options={[{ value: '', label: 'Todas las materias' },
          ...subjects.filter((x) => !category || x.categoryId === category).map((x) => ({ value: x.id, label: x.name }))]} onChange={setSubject} />
        <Copy variant="label">Modalidad</Copy>
        <Pills value={modality} onChange={setModality} options={[{ value: '', label: 'Todas' }, { value: 'IN_PERSON', label: 'Presencial' }, { value: 'VIRTUAL', label: 'Virtual' }]} />
      </Paper>}
      {results.loading ? <Load /> : results.error ? <Failed error={results.error} retry={results.reload} /> :
        <Copy variant="caption">{`${results.data?.count ?? 0} publicaciones`}</Copy>}
    </View>}
    ListFooterComponent={<Pager page={page} count={results.data?.count ?? 0} setPage={setPage} />}
    ListEmptyComponent={!results.error && !results.loading ? <Paper><Copy>No hay publicaciones que coincidan con tu búsqueda.</Copy>
      <Go to="/publicar" tone="ghost">Publicar una solicitud</Go></Paper> : undefined}
  />;
}

export function Tutors() {
  const { profiles } = useRepositories();
  const { subjects, error, reload } = useCatalog();
  const [text, setText] = useState('');
  const [subject, setSubject] = useState('');
  const [date, setDate] = useState('');
  const q = useDebounced(text.trim());
  const day = useDebounced(date);
  const invalid = Boolean(day && Number.isNaN(+slotDate(day, '12:00')));
  const { page, setPage } = usePage([q, subject, day]);
  const tutors = useAsync(async () => ({
    ...await profiles.searchTutorsPage({ text: q, subjectId: subject, weekday: invalid || !day ? undefined : String(weekdayOf(day)) }, page, PAGE_SIZE),
    fetchedAt: Date.now(),
  }), [profiles, page, q, subject, day, invalid]);
  useReloadOnReturn(tutors.reload);
  const { width } = useWindowDimensions();
  const columns = width >= 690 ? 2 : 1;
  return <FlatList key={`${columns}-${page}`} numColumns={columns} style={styles.flex} keyboardShouldPersistTaps="handled"
    contentContainerStyle={[styles.page, { paddingHorizontal: width < 360 ? 14 : 20 }]}
    columnWrapperStyle={columns > 1 ? { gap: 16 } : undefined}
    data={tutors.error ? [] : tutors.data?.results ?? []} keyExtractor={(t) => t.id}
    renderItem={({ item }) => <View style={{ flex: 1, minWidth: 0, maxWidth: (Math.min(width, 1120) - (width < 360 ? 28 : 40) - (columns - 1) * 16) / columns }}><TutorTile tutor={item} subjects={subjects} now={tutors.data?.fetchedAt ?? 0} /></View>}
    ListHeaderComponent={<View style={styles.stack}>
      <Header tag="Comunidad UNAL" title="Tutores" subtitle="Busca por materia y consulta las franjas disponibles." />
      <Field label="Buscar tutor" value={text} onChangeText={setText} placeholder="Nombre, materia o experiencia…" returnKeyType="search" />
      <Columns>
        <Pick label="Materia" value={subject} options={[{ value: '', label: 'Todas las materias' }, ...subjects.map((x) => ({ value: x.id, label: x.name }))]} onChange={setSubject} />
        <DateField mode="date" label="Disponibilidad en una fecha" value={date} onChange={setDate}
          error={invalid ? 'Usa una fecha válida (AAAA-MM-DD).' : undefined} />
      </Columns>
      {error && <Failed error={error} retry={reload} />}
      {tutors.loading ? <Load /> : tutors.error ? <Failed error={tutors.error} retry={tutors.reload} /> :
        <Copy variant="caption">{`${tutors.data?.count ?? 0} perfiles de tutor`}</Copy>}
    </View>}
    ListFooterComponent={<Pager page={page} count={tutors.data?.count ?? 0} setPage={setPage} />}
    ListEmptyComponent={!tutors.error && !tutors.loading ? <Paper><Copy>No encontramos tutores con estos filtros.</Copy></Paper> : undefined}
  />;
}

const s = StyleSheet.create({
  hero: { position: 'relative', overflow: 'hidden', backgroundColor: c.paper, borderWidth: 1, borderColor: '#c4d9e9', borderTopWidth: 3, borderTopColor: c.pen },
  heroInner: { padding: 17, gap: 13, width: '100%', maxWidth: 720 },
  gridH: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: c.grid, opacity: 0.7 },
  gridV: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: c.grid, opacity: 0.7 },
});

function usePage(filters: string[]) {
  const key = JSON.stringify(filters);
  const [cursor, setCursor] = useState({ key, page: 1 });
  if (cursor.key !== key) setCursor({ key, page: 1 });
  return { page: cursor.key === key ? cursor.page : 1, setPage: (page: number) => setCursor({ key, page }) };
}

function Pager({ page, count, setPage }: { page: number; count: number; setPage(page: number): void }) {
  const total = pageCount(count, PAGE_SIZE);
  if (total === 1 && page === 1) return null;
  return <Row>
    <Button tone="ghost" disabled={page === 1} onPress={() => setPage(page - 1)}>Anterior</Button>
    <Copy>{page} / {total}</Copy>
    <Button tone="ghost" disabled={page >= total} onPress={() => setPage(page + 1)}>Siguiente</Button>
  </Row>;
}

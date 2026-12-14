import { useCallback, useEffect, type ReactNode } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, useFocusEffect, usePathname, useRouter, type Href } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSession } from '~/application/SessionContext';
import { useRepositories } from '~/application/RepositoriesContext';
import { useAsync } from '~/application/useAsync';
import { c, font } from './theme';
import { Failed, Load, Page } from './components';

export type BackTo = '/' | '/cartelera' | '/tutores' | '/publicar' | '/mis-tutorias' | '/perfil' | `/tutores/${string}` | `/publicaciones/${string}` | '/publicar?tipo=oferta';
export function safeReturn(value: string | undefined): BackTo {
  return value && /^(\/(?:cartelera|tutores|mis-tutorias|perfil|publicar)?|\/publicar\?tipo=oferta|\/(?:tutores|publicaciones)\/[\w-]+)$/.test(value)
    ? value as BackTo : '/cartelera';
}
export const loginFor = (from: string): Href => ({ pathname: '/ingresar', params: { from } });

export function RequireAccount({ children, next }: { children: ReactNode; next?: string }) {
  const path = usePathname();
  const { account, loading, sessionError, retrySession } = useSession();
  if (loading) return <Page><Load label="Restaurando sesión…" /></Page>;
  if (sessionError) return <Page><Failed error={sessionError} retry={retrySession} /></Page>;
  if (!account) return <Redirect href={loginFor(next ?? path)} />;
  return children;
}

export function useReloadOnReturn(reload: () => void) {
  useFocusEffect(useCallback(() => {
    reload();
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') reload(); });
    return () => subscription.remove();
  }, [reload]));
}

export function usePendingCount() {
  const { account } = useSession();
  const { posts } = useRepositories();
  const id = account?.id;
  const { data, reload } = useAsync(async () => {
    if (!id) return null;
    const [incoming, mine] = await Promise.all([posts.incoming(id), posts.list({ authorId: id })]);
    return { id, count: incoming.length + mine.filter((post) => !post.targetTutorId && post.type === 'REQUEST'
      && post.status === 'OPEN' && post.responseCount > 0).length };
  }, [id, posts]);
  const path = usePathname();
  useEffect(() => { if (id) reload(); }, [id, path, reload]);
  useEffect(() => {
    if (!id) return;
    const timer = setInterval(reload, 30000);
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') reload(); });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [id, reload]);
  return data && data.id === id ? data.count : 0;
}

export function BrandHeader({ back }: { back?: boolean }) {
  const router = useRouter();
  const { account, loading } = useSession();
  const path = usePathname();
  const returning = path === '/ingresar' || path === '/registro';
  return <View style={s.bar}>
    <View style={s.inner}>
      {back && <Pressable accessibilityRole="button" accessibilityLabel="Volver" style={s.back}
        onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
        <Ionicons name="arrow-back" color={c.pen} size={22} />
      </Pressable>}
      <Pressable accessibilityRole="link" accessibilityLabel="Inteligencia Humana, inicio" style={s.brand}
        onPress={() => router.navigate('/')}>
        <View style={s.mark}><View style={s.pin} /><View style={s.line} /><View style={[s.line, { width: 9 }]} /></View>
        <Text style={s.name}>Inteligencia Humana</Text>
      </Pressable>
      {!loading && !returning && <Pressable accessibilityRole="button" style={s.account}
        onPress={() => router.push(account ? '/publicar' : loginFor(path))}>
        <Text style={s.action}>{account ? 'Publicar' : 'Ingresar'}</Text>
      </Pressable>}
    </View>
  </View>;
}

const s = StyleSheet.create({
  bar: { backgroundColor: c.paper, borderBottomWidth: 1, borderColor: c.line },
  inner: { width: '100%', maxWidth: 1120, minHeight: 59, paddingVertical: 7, alignSelf: 'center',
    paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 7 },
  brand: { flex: 1, minWidth: 0, alignItems: 'center', flexDirection: 'row', gap: 8, minHeight: 44 },
  name: { color: c.ink, fontFamily: font.display, flexShrink: 1, fontSize: 21, letterSpacing: -0.35 },
  mark: { width: 22, height: 27, borderWidth: 2, borderColor: c.ink, alignItems: 'center', justifyContent: 'center', gap: 3 },
  pin: { position: 'absolute', top: 2, width: 5, height: 5, borderRadius: 3, backgroundColor: c.pin },
  line: { width: 12, height: 1.5, backgroundColor: c.ink, marginTop: 1 },
  back: { width: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  account: { paddingHorizontal: 8, paddingVertical: 8, minHeight: 44, justifyContent: 'center' },
  action: { fontFamily: font.bold, fontSize: 14, color: c.pen },
});

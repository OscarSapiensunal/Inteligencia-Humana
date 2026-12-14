import { useCallback, useState } from 'react';
import { AppState, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useRepositories } from '~/application/RepositoriesContext';
import { useAction, useAsync } from '~/application/useAsync';
import { Button, Copy, Failed, Go, Load, Paper, styles } from '~/ui/components';
import { safeReturn } from '~/ui/navigation';

export function Notifications() {
  const { notifications } = useRepositories();
  const [expanded, setExpanded] = useState(false);
  const { data, error, reload, loading } = useAsync(() => notifications.list(), [notifications]);
  const mark = useAction(async (id?: string) => {
    if (id) await notifications.markRead(id);
    else await notifications.markAllRead();
    reload();
  });
  useFocusEffect(useCallback(() => {
    reload();
    const timer = setInterval(() => { if (AppState.currentState === 'active') reload(); }, 30000);
    const sub = AppState.addEventListener('change', state => { if (state === 'active') reload(); });
    return () => { clearInterval(timer); sub.remove(); };
  }, [reload]));
  return <Paper>
    <Button tone="ghost" onPress={() => setExpanded(!expanded)}>{expanded ? 'Ocultar avisos' : `Avisos (${data?.unreadCount ?? 0})`}</Button>
    {error && <Failed error={error} retry={reload} />}
    {expanded && <>
      {loading && !data && <Load />}
      {mark.error && <Failed error={mark.error} />}
      {data && !data.results.length && <Copy>No tienes avisos.</Copy>}
      {!!data?.unreadCount && <Button pending={mark.pending} onPress={() => mark.run()}>Marcar todos como leídos</Button>}
      {data?.results.map(item => <View key={item.id} style={styles.stack}>
        <Copy variant="label">{item.title}</Copy><Copy>{item.body}</Copy>
        {safeReturn(item.link) === item.link && <Go tone="ghost" to={safeReturn(item.link)}>Ver detalle</Go>}
        {!item.read && <Button tone="ghost" disabled={mark.pending} onPress={() => mark.run(item.id)}>Marcar como leído</Button>}
      </View>)}
    </>}
  </Paper>;
}

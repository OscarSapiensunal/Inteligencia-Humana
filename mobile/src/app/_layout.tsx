import { useEffect, useState } from 'react';
import { Stack } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import type { MobileRepositories } from '~/application/MobileRepositories';
import { loadRepositories } from '~/data/container';
import { RepositoriesProvider } from '~/application/RepositoriesContext';
import { SessionProvider } from '~/application/SessionContext';
import { c } from '~/ui/theme';
import { BrandHeader } from '~/ui/navigation';
import { Load, Page } from '~/ui/components';

export default function RootLayout() {
  const [fonts, fontError] = useFonts({
    IHTexto: require('../../assets/Texto.ttf'),
    IHEtiqueta: require('../../assets/Etiqueta.ttf'),
    IHTitular: require('../../assets/Titular.ttf'),
  });
  const [repositories, setRepositories] = useState<MobileRepositories>();
  useEffect(() => { void loadRepositories().then(setRepositories); }, []);

  return <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.paper }}>
    <StatusBar style="dark" />
    {repositories && (fonts || fontError)
      ? <RepositoriesProvider value={repositories}><SessionProvider>
        <Stack screenOptions={{ contentStyle: { backgroundColor: c.wall },
          header: () => <BrandHeader back /> }}>
          <Stack.Screen name="(principal)" options={{ headerShown: false }} />
        </Stack>
      </SessionProvider></RepositoriesProvider>
      : <Page><Load label="Abriendo Inteligencia Humana…" /></Page>}
  </SafeAreaView>;
}

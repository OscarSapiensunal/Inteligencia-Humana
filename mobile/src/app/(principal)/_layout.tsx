import { Tabs } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { usePendingCount, BrandHeader } from '~/ui/navigation';
import { useSession } from '~/application/SessionContext';
import { c, font } from '~/ui/theme';

export default function MainTabs() {
  const { account } = useSession();
  const pending = usePendingCount();
  return <Tabs screenOptions={{
    header: () => <BrandHeader />, sceneStyle: { backgroundColor: c.wall },
    tabBarActiveTintColor: c.pen, tabBarInactiveTintColor: c.soft,
    tabBarLabelStyle: { fontFamily: font.medium, fontSize: 11 },
    tabBarItemStyle: { minHeight: 49 },
    tabBarHideOnKeyboard: true, tabBarStyle: { backgroundColor: c.paper, borderTopColor: c.line },
  }}>
    <Tabs.Screen name="index" options={{ title: 'Inicio', tabBarAccessibilityLabel: 'Inicio', tabBarIcon: ({ focused, size }) => <Ionicons name="home-outline" color={focused ? c.pen : c.soft} size={size} /> }} />
    <Tabs.Screen name="cartelera" options={{ title: 'Cartelera', tabBarAccessibilityLabel: 'Cartelera', tabBarIcon: ({ focused, size }) => <Ionicons name="grid-outline" color={focused ? c.pen : c.soft} size={size} /> }} />
    <Tabs.Screen name="tutores/index" options={{ title: 'Tutores', tabBarAccessibilityLabel: 'Tutores', tabBarIcon: ({ focused, size }) => <Ionicons name="people-outline" color={focused ? c.pen : c.soft} size={size} /> }} />
    <Tabs.Screen name="mis-tutorias" options={{ title: 'Mis tutorías', tabBarAccessibilityLabel: pending ? `Mis tutorías, ${pending} pendientes` : 'Mis tutorías', tabBarItemStyle: account ? { minHeight: 49 } : { display: 'none' },
      tabBarBadge: pending || undefined, tabBarBadgeStyle: { backgroundColor: c.pin, color: c.ink },
      tabBarIcon: ({ focused, size }) => <Ionicons name="calendar-outline" color={focused ? c.pen : c.soft} size={size} /> }} />
    <Tabs.Screen name="perfil" options={{ title: 'Perfil', tabBarAccessibilityLabel: 'Perfil', tabBarItemStyle: account ? { minHeight: 49 } : { display: 'none' },
      tabBarIcon: ({ focused, size }) => <Ionicons name="person-outline" color={focused ? c.pen : c.soft} size={size} /> }} />
  </Tabs>;
}

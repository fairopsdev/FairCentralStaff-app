import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';

import type { IconName } from '@/components/ui';
import { useFair } from '@/lib/fair';
import { colors } from '@/lib/theme';
import { fonts } from '@/lib/fonts';

function icon(name: IconName) {
  return function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Ionicons name={name} size={size} color={color as string} />;
  };
}

const badge = (n?: number) => (n ? (n > 99 ? '99+' : n) : undefined);

// The tabs follow each person's access at this fair. Campground and grounds
// staff (Reserve access) get Reserve and Maintenance in place of Lookup and
// Inbox, which stay in More. Everyone else: Today, Lookup, Chat, Inbox (with
// Messages access) and More.
export default function TabsLayout() {
  const { fair } = useFair();
  const reserve = !!fair?.access.reserve;
  const inbox = !!fair?.access.messages && !reserve;
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.navy,
        tabBarInactiveTintColor: colors.faint,
        tabBarLabelStyle: { fontSize: 11, fontFamily: fonts.bold },
        headerTintColor: '#fff',
        headerTitleStyle: { fontFamily: fonts.heading, color: '#fff' },
        headerStyle: { backgroundColor: colors.navy },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.bg },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Today', headerTitle: fair?.name || 'Today', tabBarIcon: icon('today') }} />
      <Tabs.Screen name="lookup" options={{ title: 'Lookup', headerTitle: 'Look up', tabBarIcon: icon('search'), href: reserve ? null : undefined }} />
      <Tabs.Screen name="reserve" options={{ title: 'Reserve', headerTitle: 'Reserve', tabBarIcon: icon('bonfire'), href: reserve ? undefined : null }} />
      <Tabs.Screen name="maintenance" options={{ title: 'Maintenance', headerTitle: 'Maintenance', tabBarIcon: icon('construct'), href: reserve ? undefined : null }} />
      <Tabs.Screen name="chat" options={{ title: 'Chat', headerTitle: 'Staff chat', tabBarIcon: icon('chatbubbles'), tabBarBadge: badge(fair?.chat_unread) }} />
      <Tabs.Screen name="inbox" options={{ title: 'Inbox', headerTitle: 'Office inbox', tabBarIcon: icon('mail-unread'), tabBarBadge: badge(fair?.inbox_unread), href: inbox ? undefined : null }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: icon('ellipsis-horizontal-circle') }} />
    </Tabs>
  );
}

import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Badge, Button, Card, Loading, Muted, Notice, Screen, SectionTitle } from '@/components/ui';
import type { IconName } from '@/components/ui';
import { errorText } from '@/lib/api';
import { ago } from '@/lib/format';
import { useFair } from '@/lib/fair';
import { type ChatThread, threadIcon, useChatThreads } from '@/lib/staff';
import { colors, space } from '@/lib/theme';
import { fonts } from '@/lib/fonts';

const GROUPS: { kind: ChatThread['kind']; title: string }[] = [
  { kind: 'announcements', title: 'Announcements' },
  { kind: 'channel', title: 'Channels' },
  { kind: 'direct', title: 'Direct messages' },
];

export default function StaffChatList() {
  const { orgId: org } = useFair();
  const q = useChatThreads(org);

  if (q.isLoading) return <Loading />;
  const threads = q.data?.threads || [];
  const open = (t: ChatThread) => router.push({ pathname: '/thread/[id]', params: { org, id: t.id } });

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {q.error ? <Notice tone="error">{errorText(q.error)}</Notice> : null}
      {GROUPS.map((g) => {
        const items = threads.filter((t) => t.kind === g.kind);
        if (g.kind === 'announcements' && !items.length) return null;
        return (
          <View key={g.kind} style={{ gap: space.sm }}>
            {g.kind !== 'announcements' ? <SectionTitle>{g.title}</SectionTitle> : null}
            <Card style={{ padding: 0 }}>
              {items.map((t, i) => (
                <Pressable
                  key={t.id}
                  onPress={() => open(t)}
                  style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md }, i < items.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.line }, pressed && { opacity: 0.6 }]}>
                  <Ionicons name={threadIcon(t) as IconName} size={20} color={t.kind === 'announcements' ? colors.amber : colors.navy} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ fontSize: 16, fontFamily: t.unread ? fonts.heading : fonts.bold, color: colors.navy }} numberOfLines={1}>{t.name}</Text>
                    {t.last_preview ? (
                      <Text style={{ color: colors.muted }} numberOfLines={1}>
                        {t.last_author_name ? `${t.last_author_name}: ` : ''}{t.last_preview}
                      </Text>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    {t.last_message_at ? <Text style={{ fontSize: 12, color: colors.faint }}>{ago(t.last_message_at)}</Text> : null}
                    {t.muted ? <Ionicons name="notifications-off" size={14} color={colors.faint} /> : null}
                    {t.unread ? <Badge label={t.unread > 99 ? '99+' : String(t.unread)} fg="#fff" bg={colors.brandBlue} /> : null}
                  </View>
                </Pressable>
              ))}
              {g.kind === 'direct' && !items.length ? <View style={{ padding: space.md }}><Muted>No direct messages yet.</Muted></View> : null}
            </Card>
          </View>
        );
      })}
      <Button title="New direct message" icon="create" variant="secondary" onPress={() => router.push({ pathname: '/new-direct', params: { org } })} />
      <Muted style={{ textAlign: 'center' }}>Fair admins and staff can add channels on the web, in Staff chat.</Muted>
    </Screen>
  );
}

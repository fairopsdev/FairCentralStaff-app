import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card, Empty, Loading, Muted, Notice, Screen, Segmented } from '@/components/ui';
import { errorText } from '@/lib/api';
import { ago } from '@/lib/format';
import { useFair } from '@/lib/fair';
import { useOfficeInbox } from '@/lib/staff';
import { colors, radius, space } from '@/lib/theme';
import { fonts } from '@/lib/fonts';

type Filter = 'open' | 'waiting' | 'mine' | 'resolved';

// The fair office inbox: messages from families and exhibitors.
export default function OfficeInbox() {
  const { orgId: org } = useFair();
  const [filter, setFilter] = useState<Filter>('open');
  const q = useOfficeInbox(org, filter);
  const list = q.data?.conversations || [];

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {q.data?.counts.waiting ? <Muted>{q.data.counts.waiting} waiting on a reply</Muted> : null}
      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        options={[{ value: 'open', label: 'Open' }, { value: 'waiting', label: 'Waiting' }, { value: 'mine', label: 'Mine' }, { value: 'resolved', label: 'Done' }]}
      />
      {q.isLoading ? <Loading /> : null}
      {q.error ? <Notice tone="error">{errorText(q.error)}</Notice> : null}
      {!q.isLoading && !q.error && !list.length ? <Empty icon="mail-open-outline" title="Nothing here" /> : null}
      {list.length ? (
        <Card style={{ padding: 0 }}>
          {list.map((c, i) => (
            <Pressable
              key={c.id}
              onPress={() => router.push({ pathname: '/office/[id]', params: { org, id: c.id } })}
              style={({ pressed }) => [{ padding: space.md, gap: 3 }, i < list.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.line }, pressed && { opacity: 0.6 }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
                <Text style={{ flex: 1, fontSize: 16, fontFamily: c.unread ? fonts.heading : fonts.bold, color: colors.navy }} numberOfLines={1}>
                  {c.unread ? '● ' : ''}{c.requester_name || c.requester_email || 'Exhibitor'}
                </Text>
                <Text style={{ fontSize: 12, color: colors.faint }}>{ago(c.last_activity_at)}</Text>
              </View>
              <Text style={{ color: colors.text }} numberOfLines={1}>{c.subject}</Text>
              <Text style={{ color: colors.muted }} numberOfLines={1}>{c.last_message_preview}</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                {c.location ? (
                  <Text style={{ backgroundColor: colors.redSoft, color: colors.red, fontFamily: fonts.bold, fontSize: 12, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, overflow: 'hidden' }}>
                    📍 {c.location}
                  </Text>
                ) : null}
                {c.assigned_name ? <Text style={{ fontSize: 12, color: colors.muted }}>{c.assigned_name}</Text> : null}
              </View>
            </Pressable>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

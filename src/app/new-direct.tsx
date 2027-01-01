import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Button, Card, Field, Loading, Muted, Notice, Screen } from '@/components/ui';
import { call, errorText } from '@/lib/api';
import { staffKeys, useStaffDirectory } from '@/lib/staff';
import { colors, space } from '@/lib/theme';
import { fonts } from '@/lib/fonts';

// Start (or reopen) a direct conversation with one to seven other staff members.
export default function NewDirect() {
  const { org } = useLocalSearchParams<{ org: string }>();
  const qc = useQueryClient();
  const dir = useStaffDirectory(org);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const people = (dir.data || []).filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()));
  const toggle = (id: string) => setPicked((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));

  const start = async () => {
    setError('');
    setBusy(true);
    try {
      const res = await call<{ thread: { id: string } }>('staffChat', { action: 'openDirect', organization_id: org, member_ids: picked });
      qc.invalidateQueries({ queryKey: staffKeys.threads(org) });
      router.replace({ pathname: '/thread/[id]', params: { org, id: res.thread.id } });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (dir.isLoading) return <Loading />;
  return (
    <Screen
      footer={<Button title={picked.length > 1 ? `Message ${picked.length} people` : 'Message'} icon="chatbubble-ellipses" onPress={start} loading={busy} disabled={!picked.length || picked.length > 7} />}>
      {dir.error ? <Notice tone="error">{errorText(dir.error)}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Field label="Search staff" value={search} onChangeText={setSearch} autoCorrect={false} />
      <Muted>Choose one person, or up to seven for a small group.</Muted>
      <Card style={{ padding: 0 }}>
        {people.map((p, i) => {
          const on = picked.includes(p.user_id);
          return (
            <Pressable
              key={p.user_id}
              onPress={() => toggle(p.user_id)}
              style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md }, i < people.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.line }, pressed && { opacity: 0.6 }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontFamily: fonts.bold, color: colors.navy }}>{p.name}</Text>
                <Text style={{ color: colors.muted }}>{p.job}</Text>
              </View>
              <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? colors.navy : colors.faint} />
            </Pressable>
          );
        })}
        {!people.length ? <View style={{ padding: space.md }}><Muted>No one found.</Muted></View> : null}
      </Card>
    </Screen>
  );
}

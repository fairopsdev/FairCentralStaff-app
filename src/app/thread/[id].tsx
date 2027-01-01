import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Loading, Muted, Notice } from '@/components/ui';
import { call, errorText } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { staffKeys, useChatThread } from '@/lib/staff';
import { colors, radius, space } from '@/lib/theme';
import { fonts } from '@/lib/fonts';

// One staff chat channel or direct conversation. Polls every few seconds.
export default function StaffThread() {
  const { org, id } = useLocalSearchParams<{ org: string; id: string }>();
  const nav = useNavigation();
  const qc = useQueryClient();
  const q = useChatThread(org, id);
  const insets = useSafeAreaInsets();
  const scroll = useRef<any>(null);
  const [text, setText] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const t = q.data?.thread;
  const count = q.data?.messages.length || 0;

  useEffect(() => {
    if (!t) return;
    nav.setOptions({
      title: t.name,
      headerRight: t.kind === 'announcements' ? undefined : () => (
        <Pressable onPress={toggleMute} hitSlop={10} accessibilityLabel={t.muted ? 'Turn alerts on' : 'Mute alerts'}>
          <Ionicons name={t.muted ? 'notifications-off' : 'notifications'} size={22} color={colors.navy} />
        </Pressable>
      ),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t?.name, t?.muted, t?.kind, nav]);

  useEffect(() => {
    qc.invalidateQueries({ queryKey: staffKeys.threads(org) });
    qc.invalidateQueries({ queryKey: staffKeys.fairs });
  }, [count, org, qc]);

  const toggleMute = async () => {
    if (!t) return;
    try {
      await call('staffChat', { action: 'updateThread', organization_id: org, id, muted: !t.muted });
      await q.refetch();
    } catch (e) {
      setError(errorText(e));
    }
  };

  const send = async () => {
    if (!text.trim()) return;
    setError('');
    setBusy(true);
    try {
      await call('staffChat', { action: 'send', organization_id: org, id, body: text.trim(), urgent });
      setText('');
      setUrgent(false);
      await q.refetch();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (q.isLoading) return <Loading />;
  if (q.error || !t) return <View style={{ padding: 16 }}><Notice tone="error">{errorText(q.error)}</Notice></View>;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: space.lg, gap: space.md }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
        {t.description ? <Muted style={{ textAlign: 'center' }}>{t.description}</Muted> : null}
        {!q.data!.messages.length ? <Muted style={{ textAlign: 'center' }}>No messages yet.</Muted> : null}
        {q.data!.messages.map((m) => (
          <View key={m.id} style={[s.bubble, m.mine ? s.me : s.them, m.urgent && s.urgent]}>
            {!m.mine ? (
              <Text style={s.author}>
                {m.author_kind === 'tablet' ? '▣ ' : ''}{m.author_name}
              </Text>
            ) : null}
            {m.urgent ? <Text style={s.urgentLabel}>URGENT</Text> : null}
            <Text style={{ color: m.mine && !m.urgent ? '#fff' : colors.text, fontSize: 16, lineHeight: 22, fontStyle: m.deleted ? 'italic' : 'normal' }}>
              {m.deleted ? 'Message deleted' : m.body}
            </Text>
            <Text style={[s.time, m.mine && !m.urgent && { color: '#C9D4E8' }]}>{dateTime(m.created_date)}</Text>
          </View>
        ))}
      </ScrollView>
      {t.can_post ? (
        <View style={[s.composer, { paddingBottom: insets.bottom + space.sm }, urgent && { backgroundColor: colors.redSoft }]}>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <TextInput value={text} onChangeText={setText} placeholder={`Message ${t.name}`} placeholderTextColor={colors.faint} multiline maxLength={2000} style={s.input} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <Switch value={urgent} onValueChange={setUrgent} trackColor={{ true: colors.red, false: colors.line }} accessibilityLabel="Urgent" />
            <Text style={{ flex: 1, color: urgent ? colors.red : colors.muted, fontFamily: urgent ? fonts.heading : fonts.body }}>
              {urgent ? 'Urgent: alerts everyone here' : 'Urgent'}
            </Text>
            <View style={{ minWidth: 110 }}>
              <Button title="Send" icon="send" onPress={send} loading={busy} disabled={!text.trim()} small />
            </View>
          </View>
        </View>
      ) : (
        <View style={[s.composer, { paddingBottom: insets.bottom + space.sm }]}>
          <Muted>{t.kind === 'announcements' ? 'Only fair admins post in Announcements.' : 'You can’t post here.'}</Muted>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  bubble: { maxWidth: '85%', padding: space.md, borderRadius: radius.lg, gap: 4 },
  me: { alignSelf: 'flex-end', backgroundColor: colors.navy, borderBottomRightRadius: 4 },
  them: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderBottomLeftRadius: 4 },
  urgent: { backgroundColor: colors.redSoft, borderWidth: 1, borderColor: colors.red },
  urgentLabel: { fontSize: 11, fontFamily: fonts.black, color: colors.red, letterSpacing: 1 },
  author: { fontSize: 13, fontFamily: fonts.heading, color: colors.navy },
  time: { fontSize: 12, color: colors.faint },
  composer: { backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.line, padding: space.md, gap: space.sm },
  input: { minHeight: 44, maxHeight: 140, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: space.md, fontSize: 16, color: colors.text },
});

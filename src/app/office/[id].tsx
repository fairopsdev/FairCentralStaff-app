import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Loading, Muted, Notice } from '@/components/ui';
import { call, errorText } from '@/lib/api';
import { dateTime } from '@/lib/format';
import { staffKeys, useOfficeConversation } from '@/lib/staff';
import { colors, radius, space } from '@/lib/theme';
import { fonts } from '@/lib/fonts';

// One family's conversation with the fair office, answered from the phone.
export default function OfficeConversation() {
  const { org, id } = useLocalSearchParams<{ org: string; id: string }>();
  const nav = useNavigation();
  const qc = useQueryClient();
  const q = useOfficeConversation(org, id);
  const insets = useSafeAreaInsets();
  const scroll = useRef<any>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<'' | 'send' | 'resolve' | 'take' | 'reopen'>('');
  const [error, setError] = useState('');
  const c = q.data?.conversation;

  useEffect(() => {
    if (c) nav.setOptions({ title: c.requester_name || 'Conversation' });
    qc.invalidateQueries({ queryKey: ['office-inbox', org] });
    qc.invalidateQueries({ queryKey: staffKeys.fairs });
  }, [c?.requester_name, nav, org, qc]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (kind: typeof busy, payload: Record<string, unknown>) => {
    setError('');
    setBusy(kind);
    try {
      await call('fairMessages', { organization_id: org, id, ...payload });
      if (kind === 'send' || kind === 'resolve') setText('');
      await q.refetch();
      qc.invalidateQueries({ queryKey: ['office-inbox', org] });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy('');
    }
  };

  if (q.isLoading) return <Loading />;
  if (q.error || !c) return <View style={{ padding: 16 }}><Notice tone="error">{errorText(q.error)}</Notice></View>;
  const closed = ['resolved', 'closed'].includes(c.status);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView ref={scroll} contentContainerStyle={{ padding: space.lg, gap: space.md }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
        <Text style={{ fontSize: 20, fontFamily: fonts.heading, color: colors.navy }}>{c.subject}</Text>
        <Muted>{[c.requester_email, c.requester_phone, c.show_name].filter(Boolean).join(' · ')}</Muted>
        {c.location ? <Notice tone="error" icon="location">At the fairgrounds: {c.location}</Notice> : null}
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {c.assigned_name ? <Muted style={{ flex: 1 }}>Assigned to {c.assigned_name}</Muted> : (
            <View style={{ flex: 1 }}><Button title="Take it" icon="person-add" variant="secondary" small onPress={() => run('take', { action: 'update', assign: 'me' })} loading={busy === 'take'} /></View>
          )}
          {closed ? (
            <View style={{ flex: 1 }}><Button title="Reopen" icon="refresh" variant="secondary" small onPress={() => run('reopen', { action: 'update', status: 'open' })} loading={busy === 'reopen'} /></View>
          ) : null}
        </View>
        {q.data!.messages.map((m) => {
          const staff = m.author_type === 'staff';
          if (m.author_type === 'system') return <Muted key={m.id} style={{ textAlign: 'center' }}>{m.body}</Muted>;
          return (
            <View key={m.id} style={[s.bubble, staff ? s.me : s.them, m.is_internal && s.note]}>
              <Text style={[s.author, staff && !m.is_internal && { color: '#C9D4E8' }]}>
                {m.is_internal ? 'Internal note · ' : ''}{m.author_name || (staff ? 'Show office' : 'Exhibitor')}{m.channel === 'sms' ? ' · text' : ''}
              </Text>
              <Text style={{ color: staff && !m.is_internal ? '#fff' : colors.text, fontSize: 16, lineHeight: 22 }}>{m.body}</Text>
              <Text style={[s.time, staff && !m.is_internal && { color: '#C9D4E8' }]}>{dateTime(m.created_date)}</Text>
            </View>
          );
        })}
      </ScrollView>
      <View style={[s.composer, { paddingBottom: insets.bottom + space.sm }]}>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <TextInput value={text} onChangeText={setText} placeholder={`Reply to ${c.requester_name || 'them'}`} placeholderTextColor={colors.faint} multiline maxLength={5000} style={s.input} />
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <View style={{ flex: 1 }}>
            <Button title="Send & resolve" variant="secondary" small onPress={() => run('resolve', { action: 'reply', body: text.trim(), status: 'resolved' })} loading={busy === 'resolve'} disabled={!text.trim()} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Send" icon="send" small onPress={() => run('send', { action: 'reply', body: text.trim() })} loading={busy === 'send'} disabled={!text.trim()} />
          </View>
        </View>
        <Muted>They get your reply by email{c.requester_email ? '' : ' if they have an address'} and in their Fair Central app.</Muted>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  bubble: { maxWidth: '85%', padding: space.md, borderRadius: radius.lg, gap: 4 },
  me: { alignSelf: 'flex-end', backgroundColor: colors.navy, borderBottomRightRadius: 4 },
  them: { alignSelf: 'flex-start', backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderBottomLeftRadius: 4 },
  note: { backgroundColor: colors.amberSoft, borderWidth: 1, borderColor: colors.amber },
  author: { fontSize: 13, fontFamily: fonts.heading, color: colors.navy },
  time: { fontSize: 12, color: colors.faint },
  composer: { backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.line, padding: space.md, gap: space.sm },
  input: { minHeight: 44, maxHeight: 140, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, padding: space.md, fontSize: 16, color: colors.text },
});

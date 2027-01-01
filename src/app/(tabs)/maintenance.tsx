import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Badge, Button, Empty, Loading, Muted, Notice, Screen, Segmented } from '@/components/ui';
import { errorText } from '@/lib/api';
import { useFair } from '@/lib/fair';
import { ago } from '@/lib/format';
import { reserveKeys, updateMaintenance, useMaintenance, type Maint } from '@/lib/reserve';
import { colors, radius, space } from '@/lib/theme';
import { fonts } from '@/lib/fonts';

type Tab = 'open' | 'mine' | 'done';

// Maintenance: report a problem, and work the open requests (Reserve edit).
export default function Maintenance() {
  const { orgId, fair } = useFair();
  const qc = useQueryClient();
  const q = useMaintenance(orgId, !!fair?.access.reserve);
  const [tab, setTab] = useState<Tab>('open');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const report = <Button title="Report a problem" icon="add" variant="gold" onPress={() => router.push('/report')} />;
  if (!fair?.access.reserve) return <Screen>{report}<Muted>Maintenance requests show here for staff with Reserve access.</Muted></Screen>;
  if (q.isLoading) return <Loading />;
  const d = q.data;
  const me = d?.me || '';
  const rows = !d ? [] : tab === 'open' ? d.open : tab === 'mine' ? d.open.filter((m) => m.assigned_to_email.toLowerCase() === me) : d.done_today;
  const step = async (m: Maint, st: 'assign' | 'start' | 'done') => {
    setBusy(`${m.id}-${st}`); setError('');
    try { await updateMaintenance(orgId, m.id, st); await qc.invalidateQueries({ queryKey: reserveKeys.maint(orgId) }); } catch (e) { setError(errorText(e)); } finally { setBusy(''); }
  };
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {report}
      <Segmented value={tab} onChange={setTab} options={[{ value: 'open', label: `Open${d ? ` (${d.open.length})` : ''}` }, { value: 'mine', label: 'Mine' }, { value: 'done', label: 'Done today' }]} />
      {q.error ? <Notice tone="error">{errorText(q.error)}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!rows.length && d ? <Empty icon="construct-outline" title="Nothing here" body={tab === 'open' ? 'No open maintenance requests.' : undefined} /> : null}
      {rows.map((m) => {
        const mine = m.assigned_to_email.toLowerCase() === me;
        const pill = m.status === 'in_progress' ? { l: 'In progress', fg: colors.blue, bg: colors.blueSoft }
          : m.status === 'resolved' || m.status === 'closed' ? { l: 'Done', fg: colors.green, bg: colors.greenSoft }
          : mine ? { l: 'Assigned to you', fg: colors.blue, bg: colors.blueSoft } : { l: 'Open', fg: colors.goldInk, bg: colors.goldSoft };
        return (
          <View key={m.id} style={[s.card, { borderTopColor: m.urgent && m.status !== 'resolved' ? colors.red : m.status === 'resolved' ? colors.green : colors.brandBlue }]}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
              <View style={{ flex: 1, gap: 2 }}>
                {m.urgent && m.status !== 'resolved' ? <View style={s.urgent}><Text style={s.urgentText}>URGENT</Text></View> : null}
                <Text style={s.title}>{m.title}</Text>
                <Muted style={{ fontSize: 13 }}>{[m.resource_name, m.area].filter(Boolean).join(' · ') || 'No location given'}</Muted>
              </View>
              <Badge label={pill.l} fg={pill.fg} bg={pill.bg} />
            </View>
            {m.description ? <Text style={s.desc}>{m.description}</Text> : null}
            <Muted style={{ fontSize: 13 }}>{m.status === 'resolved' ? `Fixed ${ago(m.resolved_at)}${m.assigned_to_name ? ` by ${m.assigned_to_name}` : ''}` : `Reported ${ago(m.created_date)}${m.reported_by_name ? ` by ${m.reported_by_name}` : ''}${m.assigned_to_name && !mine ? ` · ${m.assigned_to_name} has it` : ''}`}</Muted>
            {d?.can_edit && m.status === 'open' && !m.assigned_to_email ? <Button title="Assign to me" small loading={busy === `${m.id}-assign`} onPress={() => step(m, 'assign')} /> : null}
            {d?.can_edit && m.status === 'open' && m.assigned_to_email ? <Button title="Start" small variant="secondary" loading={busy === `${m.id}-start`} onPress={() => step(m, 'start')} /> : null}
            {d?.can_edit && m.status === 'in_progress' ? <Button title="Mark done" small loading={busy === `${m.id}-done`} onPress={() => step(m, 'done')} /> : null}
          </View>
        );
      })}
    </Screen>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: radius.md, borderWidth: 1, borderColor: colors.cardLine, borderTopWidth: 4, padding: space.md, gap: space.sm },
  urgent: { alignSelf: 'flex-start', backgroundColor: colors.red, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, marginBottom: 2 },
  urgentText: { color: '#fff', fontSize: 11, fontFamily: fonts.black, letterSpacing: 0.5 },
  title: { fontSize: 15, fontFamily: fonts.heading, color: colors.navy },
  desc: { fontSize: 14, color: colors.text },
});

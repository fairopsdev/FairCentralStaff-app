import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, Button, Empty, Loading, Muted, Notice, Screen, Segmented } from '@/components/ui';
import { errorText } from '@/lib/api';
import { useFair } from '@/lib/fair';
import { date, money } from '@/lib/format';
import { decide, reserveKeys, setArrived, useReserveDay, type Guest, type Spot } from '@/lib/reserve';
import { colors, radius, space } from '@/lib/theme';
import { fonts } from '@/lib/fonts';

type Tab = 'arriving' | 'leaving' | 'pending' | 'map';
const SPOT: Record<Spot['state'], { bg: string; fg: string; label: string }> = {
  free: { bg: colors.greenSoft, fg: '#1E5A37', label: 'Free' },
  some: { bg: colors.blueSoft, fg: colors.blue, label: 'Some room' },
  taken: { bg: colors.brandBlue, fg: '#fff', label: 'Taken' },
  arriving: { bg: colors.gold, fg: colors.navy, label: 'Arriving today' },
  closed: { bg: '#B7C0CD', fg: colors.navy, label: 'Closed for repair' },
};

// Reserve: today's arrivals and departures, requests to approve, and the spots.
export default function Reserve() {
  const { orgId, fair } = useFair();
  const qc = useQueryClient();
  const q = useReserveDay(orgId, !!fair?.access.reserve);
  const [tab, setTab] = useState<Tab>('arriving');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  if (!fair?.access.reserve) return <Screen><Notice tone="warn">Reserve needs Reserve access at this fair. Ask a fair admin.</Notice></Screen>;
  if (q.isLoading) return <Loading />;
  const d = q.data;
  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key); setError('');
    try { await fn(); await qc.invalidateQueries({ queryKey: reserveKeys.day(orgId) }); } catch (e) { setError(errorText(e)); } finally { setBusy(''); }
  };
  const list = d ? (tab === 'arriving' ? d.arriving : tab === 'leaving' ? d.leaving : tab === 'pending' ? d.pending : []) : [];
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      {q.error ? <Notice tone="error">{errorText(q.error)}</Notice> : null}
      {d ? (
        <View style={s.stats}>
          <Stat n={d.counts.arriving} label="arriving" stripe={colors.brandBlue} />
          <Stat n={d.counts.leaving} label="leaving" stripe={colors.faint} />
          <Stat n={d.counts.pending} label="pending" stripe={colors.gold} />
          <Stat n={d.counts.free} label="spots free" stripe={colors.green} />
        </View>
      ) : null}
      <Segmented value={tab} onChange={setTab} options={[
        { value: 'arriving', label: 'Arriving' }, { value: 'leaving', label: 'Leaving' }, { value: 'pending', label: 'Pending' }, { value: 'map', label: 'Spots' },
      ]} />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {tab === 'map' && d ? <Spots spots={d.spots} /> : null}
      {tab !== 'map' && !list.length && d ? (
        <Empty icon={tab === 'pending' ? 'checkmark-done' : 'bonfire-outline'} title={tab === 'pending' ? 'Nothing to decide' : tab === 'arriving' ? 'Nobody arriving today' : 'Nobody leaving today'} />
      ) : null}
      {list.map((g) => (
        <GuestCard key={g.id} g={g} tab={tab} canEdit={!!d?.can_edit} busy={busy}
          onArrive={(undo) => act(`a-${g.id}`, () => setArrived(orgId, g.id, undo))}
          onDecide={(a) => act(`d-${g.id}`, () => decide(g.id, a))} />
      ))}
    </Screen>
  );
}

function Stat({ n, label, stripe }: { n: number; label: string; stripe: string }) {
  return (
    <View style={[s.stat, { borderTopColor: stripe }]}>
      <Text style={s.statNum}>{n}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

function GuestCard({ g, tab, canEdit, busy, onArrive, onDecide }: { g: Guest; tab: Tab; canEdit: boolean; busy: string; onArrive: (undo: boolean) => void; onDecide: (a: 'approve' | 'decline') => void }) {
  const arrived = !!g.arrived_at;
  const pill = tab === 'pending' ? { label: 'Pending', fg: colors.goldInk, bg: colors.goldSoft }
    : arrived ? { label: 'Arrived', fg: colors.green, bg: colors.greenSoft }
    : g.owed > 0 ? { label: `${money(g.owed)} due`, fg: colors.goldInk, bg: colors.goldSoft }
    : { label: tab === 'leaving' ? 'Leaving today' : 'Paid', fg: colors.blue, bg: colors.blueSoft };
  const stays = `${date(g.start_date, { month: 'short', day: 'numeric' })} – ${date(g.end_date, { month: 'short', day: 'numeric' })}`;
  return (
    <View style={[s.card, { borderTopColor: arrived ? colors.green : tab === 'pending' ? colors.gold : tab === 'leaving' ? colors.faint : colors.brandBlue }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={s.spot}><Text style={s.spotText} numberOfLines={1}>{g.spot || '—'}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{g.name || 'Guest'}</Text>
          <Muted style={{ fontSize: 13 }}>{[g.type, stays, g.quantity > 1 ? `×${g.quantity}` : ''].filter(Boolean).join(' · ')}</Muted>
        </View>
        <Badge label={pill.label} fg={pill.fg} bg={pill.bg} />
      </View>
      {g.notes ? <Muted>{g.notes}</Muted> : null}
      {arrived ? <Muted style={{ fontSize: 13 }}>Checked in by {g.arrived_by_name || 'staff'}</Muted> : null}
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {tab === 'arriving' && canEdit ? (
          <View style={{ flex: 2 }}><Button title={arrived ? 'Undo arrival' : 'Mark arrived'} variant={arrived ? 'secondary' : 'primary'} small loading={busy === `a-${g.id}`} onPress={() => onArrive(arrived)} /></View>
        ) : null}
        {tab === 'pending' && canEdit ? (
          <>
            <View style={{ flex: 2 }}><Button title="Approve" small loading={busy === `d-${g.id}`} onPress={() => onDecide('approve')} /></View>
            <View style={{ flex: 1 }}><Button title="Decline" variant="danger" small onPress={() => onDecide('decline')} /></View>
          </>
        ) : null}
        {g.phone ? (
          <Pressable onPress={() => Linking.openURL(`tel:${g.phone.replace(/[^\d+]/g, '')}`)} accessibilityRole="button" accessibilityLabel={`Call ${g.name}`} style={s.call}>
            <Ionicons name="call" size={18} color={colors.navy} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Spots({ spots }: { spots: Spot[] }) {
  if (!spots.length) return <Empty icon="map-outline" title="No spots yet" body="Add sites in Reserve on the website." />;
  return (
    <View style={[s.card, { borderTopColor: colors.green, gap: space.md }]}>
      <View style={s.grid}>
        {spots.map((sp) => (
          <View key={sp.id} style={[s.cell, { backgroundColor: SPOT[sp.state].bg }]} accessibilityLabel={`${sp.name}: ${SPOT[sp.state].label}`}>
            <Text style={[s.cellText, { color: SPOT[sp.state].fg }]} numberOfLines={1}>{sp.name}</Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
        {(['free', 'taken', 'arriving', 'closed'] as const).map((k) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: SPOT[k].bg, borderWidth: k === 'free' ? 1 : 0, borderColor: colors.green }} />
            <Text style={{ fontSize: 12, color: colors.muted }}>{SPOT[k].label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  stats: { flexDirection: 'row', gap: space.sm },
  stat: { flex: 1, backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: colors.cardLine, borderTopWidth: 4, paddingVertical: 10, alignItems: 'center' },
  statNum: { fontSize: 20, fontFamily: fonts.heading, color: colors.navy },
  statLabel: { fontSize: 12, color: colors.muted },
  card: { backgroundColor: '#fff', borderRadius: radius.md, borderWidth: 1, borderColor: colors.cardLine, borderTopWidth: 4, padding: space.md, gap: space.sm },
  spot: { minWidth: 52, height: 44, paddingHorizontal: 6, borderRadius: radius.sm, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
  spotText: { color: '#fff', fontFamily: fonts.heading, fontSize: 14 },
  name: { fontSize: 15, fontFamily: fonts.heading, color: colors.navy },
  call: { width: 44, height: 40, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.cardLine, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: { width: '15%', flexGrow: 1, height: 40, borderRadius: 6, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  cellText: { fontSize: 12, fontFamily: fonts.black },
});

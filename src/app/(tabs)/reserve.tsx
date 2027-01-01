import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Badge, Button, Empty, Loading, Muted, Notice, Screen, Segmented } from '@/components/ui';
import { errorText } from '@/lib/api';
import { useFair } from '@/lib/fair';
import { date, money } from '@/lib/format';
import { decide, moveGuest, reserveKeys, setArrived, useFreeSpots, useReserveDay, type Guest, type Spot } from '@/lib/reserve';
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
  const [moving, setMoving] = useState<Guest | null>(null);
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
          onDecide={(a) => act(`d-${g.id}`, () => decide(g.id, a))} onMove={() => setMoving(g)} />
      ))}
      {moving ? (
        <MoveSheet org={orgId} guest={moving} onClose={() => setMoving(null)}
          onMoved={() => { setMoving(null); qc.invalidateQueries({ queryKey: reserveKeys.day(orgId) }); }} />
      ) : null}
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

function GuestCard({ g, tab, canEdit, busy, onArrive, onDecide, onMove }: { g: Guest; tab: Tab; canEdit: boolean; busy: string; onArrive: (undo: boolean) => void; onDecide: (a: 'approve' | 'decline') => void; onMove: () => void }) {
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
        {canEdit && tab !== 'leaving' ? (
          <Pressable onPress={onMove} accessibilityRole="button" accessibilityLabel={`Move ${g.name || 'guest'} to another spot`} style={s.call}>
            <Ionicons name="swap-horizontal" size={18} color={colors.navy} />
          </Pressable>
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

// Move a guest: spots free for their whole stay, the same kind first. Pick
// one, then confirm. The price stays as booked and the move is noted.
function MoveSheet({ org, guest, onClose, onMoved }: { org: string; guest: Guest; onClose: () => void; onMoved: () => void }) {
  const insets = useSafeAreaInsets();
  const q = useFreeSpots(org, guest.id);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const spots = q.data?.spots || [];
  const chosen = spots.find((x) => x.id === pick);
  const same = spots.filter((x) => x.same_kind);
  const other = spots.filter((x) => !x.same_kind);
  const move = async () => {
    if (!chosen) return;
    setBusy(true); setError('');
    try { await moveGuest(org, guest.id, chosen.id); onMoved(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const grid = (list: typeof spots) => (
    <View style={s.grid}>
      {list.map((x) => (
        <Pressable key={x.id} onPress={() => setPick(x.id)} accessibilityRole="button" accessibilityState={{ selected: pick === x.id }}
          style={[s.cell, { backgroundColor: pick === x.id ? colors.navy : colors.greenSoft, width: '22%' }]}>
          <Text style={[s.cellText, { color: pick === x.id ? '#fff' : '#1E5A37' }]} numberOfLines={1}>{x.name}</Text>
        </Pressable>
      ))}
    </View>
  );
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + space.md }}>
        <View style={s.sheetHead}>
          <View style={{ flex: 1 }}>
            <Text style={s.sheetTitle}>Move {guest.name || 'guest'}</Text>
            <Muted style={{ fontSize: 13 }}>From {guest.spot || 'their spot'} · {date(guest.start_date, { month: 'short', day: 'numeric' })} – {date(guest.end_date, { month: 'short', day: 'numeric' })}</Muted>
          </View>
          <Text style={s.close} onPress={onClose}>Cancel</Text>
        </View>
        <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: insets.bottom + 120 }}>
          {q.isLoading ? <Loading label="Finding free spots" /> : null}
          {q.error ? <Notice tone="error">{errorText(q.error)}</Notice> : null}
          {q.data && !spots.length ? <Empty icon="close-circle-outline" title="No spot is free for the whole stay" body="Try again after a departure, or change their dates on the website." /> : null}
          {same.length ? <><Text style={s.groupTitle}>{guest.type ? `Other ${guest.type} spots` : 'Same kind'}</Text>{grid(same)}</> : null}
          {other.length ? <><Text style={s.groupTitle}>Other kinds of spot</Text>{grid(other)}</> : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
        </ScrollView>
        <View style={[s.sheetFoot, { paddingBottom: insets.bottom + space.md }]}>
          {chosen && !chosen.same_kind ? <Muted style={{ fontSize: 13 }}>{chosen.name} is a {chosen.type || 'different kind of spot'}. Their price stays as booked.</Muted> : null}
          <Button title={chosen ? `Move to ${chosen.name}` : 'Pick a spot'} disabled={!chosen} loading={busy} onPress={move} />
        </View>
      </View>
    </Modal>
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
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingBottom: space.md },
  sheetTitle: { fontSize: 20, fontFamily: fonts.heading, color: colors.navy },
  close: { color: colors.brandBlue, fontFamily: fonts.bold, fontSize: 16 },
  groupTitle: { fontSize: 13, fontFamily: fonts.black, color: colors.muted, letterSpacing: 0.5, textTransform: 'uppercase' },
  sheetFoot: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: space.lg, gap: space.sm, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: colors.cardLine },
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

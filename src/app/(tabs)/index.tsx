import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, Empty, Loading, Muted, Notice, Row, Screen, SectionTitle } from '@/components/ui';
import { errorText } from '@/lib/api';
import { useFair } from '@/lib/fair';
import { ago, money } from '@/lib/format';
import { useToday } from '@/lib/staff';
import { colors, radius, space } from '@/lib/theme';
import { fonts } from '@/lib/fonts';

function Stat({ label, value, tone }: { label: string; value: string | number; tone?: string }) {
  return (
    <View style={s.stat}>
      <Text style={[s.statValue, tone ? { color: tone } : null]}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

function Meter({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <View style={s.track}>
      <View style={[s.fill, { width: `${pct}%` }]} />
    </View>
  );
}

// Today at a glance: the gate, ticket sales, check-in and the rings, for what
// this person can see at the fair. Refreshes every 30 seconds.
export default function Today() {
  const { fair, orgId, loading, error, refetch } = useFair();
  const q = useToday(orgId);

  if (loading) return <Loading />;
  if (error) return <Screen><Notice tone="error">{errorText(error)}</Notice><Button title="Try again" onPress={refetch} /></Screen>;
  if (!fair) {
    return (
      <Screen>
        <Empty icon="people-outline" title="No staff access" body="FairCentral Staff is for people who work at a fair. Ask a fair admin to add you as staff, then pull down to refresh." />
        <Button title="Refresh" variant="secondary" onPress={refetch} />
      </Screen>
    );
  }

  const t = q.data;
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => { q.refetch(); refetch(); }}>
      {q.isLoading ? <Loading /> : null}
      {q.error ? <Notice tone="error">{errorText(q.error)}</Notice> : null}

      {t?.messages && (t.messages.waiting || t.messages.unread) ? (
        <Card onPress={() => router.navigate('/inbox')}>
          <View style={{ flexDirection: 'row', gap: space.md }}>
            <Stat label="Waiting on a reply" value={t.messages.waiting} tone={t.messages.waiting ? colors.red : undefined} />
            <Stat label="Unread" value={t.messages.unread} />
          </View>
          {t.messages.latest.map((m) => (
            <View key={m.id} style={{ gap: 2 }}>
              <Text style={s.line} numberOfLines={1}>{m.requester_name || 'Exhibitor'} · {m.subject}</Text>
              <Muted numberOfLines={1}>{m.location ? `📍 ${m.location} · ` : ''}{ago(m.last_activity_at)}</Muted>
            </View>
          ))}
        </Card>
      ) : null}

      {t?.reserve ? (
        <>
          <SectionTitle>Campground and grounds</SectionTitle>
          <Card onPress={() => router.navigate('/reserve')} style={{ borderTopWidth: 4, borderTopColor: colors.green }}>
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <Stat label="Arriving" value={t.reserve.arriving} />
              <Stat label="Leaving" value={t.reserve.leaving} />
              <Stat label="To approve" value={t.reserve.pending} tone={t.reserve.pending ? colors.amber : undefined} />
            </View>
          </Card>
          <Card onPress={() => router.navigate('/maintenance')} style={{ borderTopWidth: 4, borderTopColor: t.reserve.maintenance_urgent ? colors.red : colors.brandBlue }}>
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <Stat label="Open maintenance" value={t.reserve.maintenance_open} />
              <Stat label="Urgent" value={t.reserve.maintenance_urgent} tone={t.reserve.maintenance_urgent ? colors.red : undefined} />
            </View>
          </Card>
        </>
      ) : null}
      <Button title="Report a problem" icon="construct" variant="secondary" onPress={() => router.push('/report')} />

      {t?.gate ? (
        <>
          <SectionTitle>At the gate</SectionTitle>
          <Card>
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <Stat label="Admitted" value={t.gate.admitted.toLocaleString()} tone={colors.green} />
              <Stat label="Turned away" value={t.gate.refused.toLocaleString()} tone={t.gate.refused ? colors.amber : undefined} />
            </View>
            {t.gate.gates.map((g) => (
              <View key={g.name} style={s.split}>
                <Text style={s.line}>{g.name}</Text>
                <Text style={s.num}>{g.admitted.toLocaleString()}{g.refused ? ` · ${g.refused} refused` : ''}</Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {t?.sales ? (
        <>
          <SectionTitle>Ticket sales today</SectionTitle>
          <Card>
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <Stat label="Sales" value={t.sales.count.toLocaleString()} />
              <Stat label="Total" value={money(t.sales.total)} />
            </View>
            <View style={{ flexDirection: 'row', gap: space.md }}>
              <Stat label="Cash" value={money(t.sales.cash)} />
              <Stat label="Card" value={money(t.sales.card)} />
              <Stat label="Comps" value={t.sales.comps} />
            </View>
            {t.sales.windows.map((w) => (
              <View key={w.name} style={s.split}>
                <Text style={s.line}>{w.name}</Text>
                <Text style={s.num}>{w.count} · {money(w.total)}</Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {t?.shows?.length ? (
        <>
          <SectionTitle>Check-in</SectionTitle>
          <Card style={{ gap: space.lg }}>
            {t.shows.map((sh) => (
              <View key={sh.id} style={{ gap: 6 }}>
                <View style={s.split}>
                  <Text style={[s.line, { flex: 1 }]} numberOfLines={1}>{sh.name}</Text>
                  <Text style={s.num}>{sh.checked_in} / {sh.expected}</Text>
                </View>
                <Meter done={sh.checked_in} total={sh.expected} />
                <Muted>{sh.expected - sh.checked_in} not here yet · {sh.weighed} weighed{sh.scratched ? ` · ${sh.scratched} scratched` : ''}</Muted>
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {t?.rings?.length ? (
        <>
          <SectionTitle>Rings</SectionTitle>
          <Card style={{ padding: 0 }}>
            {t.rings.map((r, i) => (
              <Row
                key={r.id}
                icon="radio"
                iconColor={r.status !== 'idle' ? colors.green : colors.faint}
                title={r.name}
                subtitle={[r.current ? `Now: ${r.current}` : 'Nothing showing', r.next ? `Next: ${r.next}` : '', r.left ? `${r.left} classes left` : ''].filter(Boolean).join(' · ')}
                last={i === t.rings.length - 1}
              />
            ))}
          </Card>
        </>
      ) : null}

      {t && !t.gate && !t.sales && !t.shows?.length && !t.rings?.length && !t.messages ? (
        <Empty icon="sunny-outline" title="Nothing to show yet" body="Today fills in with the gate, ticket sales, check-in and the rings for the parts of the fair you work in." />
      ) : null}

      {fair.access.announce ? <Button title="Announce to families" icon="megaphone" variant="gold" onPress={() => router.push('/announce')} /> : null}
    </Screen>
  );
}

const s = StyleSheet.create({
  stat: { flex: 1, gap: 2 },
  statValue: { fontSize: 26, fontFamily: fonts.heading, color: colors.navy, fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 13, color: colors.muted, fontFamily: fonts.bold },
  split: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm },
  line: { fontSize: 15, fontFamily: fonts.bold, color: colors.navy },
  num: { fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: radius.pill, backgroundColor: colors.line, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radius.pill, backgroundColor: colors.green },
});

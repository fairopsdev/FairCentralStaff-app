import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Badge, Button, Card, Empty, Field, Loading, Muted, Notice, Screen, SectionTitle } from '@/components/ui';
import { call, errorText } from '@/lib/api';
import { useFair } from '@/lib/fair';
import { ago, entryTone, weightTone } from '@/lib/format';
import { type Lookup, type LookupEntry, type LookupPass, lookup } from '@/lib/staff';
import { colors, radius, space } from '@/lib/theme';
import { fonts } from '@/lib/fonts';

// Quick lookup: a ticket or pass, an entry number, an exhibitor (name, number,
// phone or email) or an animal (ear tag, tattoo or name). Type it or scan it.
export default function LookupScreen() {
  const { orgId, fair } = useFair();
  const params = useLocalSearchParams<{ q?: string; at?: string }>();
  const [text, setText] = useState('');
  const [result, setResult] = useState<Lookup | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (q = text) => {
    const v = q.trim();
    setError('');
    if (v.length < 2) return setError('Type at least two letters or numbers.');
    setBusy(true);
    try {
      setResult(await lookup(orgId, v));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  // A scan comes back here with ?q=…&at=…: look it up once per scan.
  const [seenScan, setSeenScan] = useState('');
  const scanKey = params.q ? `${params.at || ''}:${params.q}` : '';
  if (scanKey && scanKey !== seenScan) {
    setSeenScan(scanKey);
    setText(params.q as string);
    setTimeout(() => run(params.q as string), 0);
  }

  const replace = (e: LookupEntry) => setResult((r) => (r ? { ...r, entries: r.entries.map((x) => (x.id === e.id ? e : x)) } : r));
  const nothing = result && !result.passes.length && !result.entries.length && !result.exhibitors.length;

  return (
    <Screen>
      <View style={s.searchRow}>
        <View style={{ flex: 1 }}>
          <Field
            label="Search"
            value={text}
            onChangeText={setText}
            placeholder={fair?.access.ticketing ? 'Ticket code, entry #, name, ear tag…' : 'Entry #, name, phone, ear tag…'}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => run()}
          />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <View style={{ flex: 1 }}><Button title="Search" icon="search" onPress={() => run()} loading={busy} /></View>
        <View style={{ flex: 1 }}><Button title="Scan" icon="qr-code" variant="secondary" onPress={() => router.push('/scan')} /></View>
      </View>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {busy && !result ? <Loading /> : null}
      {nothing ? <Empty icon="search-outline" title="Nothing found" body={`No match for “${result.query}” at this fair.`} /> : null}

      {result?.passes.map((p) => <PassCard key={p.id} p={p} />)}

      {result?.exhibitors.length ? (
        <>
          <SectionTitle>Exhibitors</SectionTitle>
          <Card style={{ padding: 0 }}>
            {result.exhibitors.map((x, i) => (
              <View key={x.id} style={[s.person, i < result.exhibitors.length - 1 && s.rowLine]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.title}>{x.name}{x.exhibitor_number ? ` · #${x.exhibitor_number}` : ''}</Text>
                  <Muted>{[x.club, x.guardian_name ? `Guardian: ${x.guardian_name}` : ''].filter(Boolean).join(' · ')}</Muted>
                </View>
                {x.phone ? <Button small title="Call" icon="call" variant="secondary" onPress={() => Linking.openURL(`tel:${x.phone.replace(/[^\d+]/g, '')}`)} /> : null}
              </View>
            ))}
          </Card>
        </>
      ) : null}

      {result?.entries.length ? (
        <>
          <SectionTitle>Entries</SectionTitle>
          {result.entries.map((e) => <EntryCard key={e.id} e={e} orgId={orgId} onChange={replace} />)}
        </>
      ) : null}
    </Screen>
  );
}

function PassCard({ p }: { p: LookupPass }) {
  const ok = p.active && (p.max_scans == null || p.scans_used < p.max_scans);
  return (
    <Card>
      <View style={s.split}>
        <Text style={[s.title, { flex: 1 }]}>{p.ticket_type_name}</Text>
        <Badge label={p.voided ? 'Voided' : ok ? 'Valid' : 'Used up'} fg={ok ? colors.green : colors.red} bg={ok ? colors.greenSoft : colors.redSoft} />
      </View>
      <Muted>{[p.person_name, p.event_name, p.code].filter(Boolean).join(' · ')}</Muted>
      <Text style={s.body}>Scans: {p.scans_used}{p.max_scans != null ? ` of ${p.max_scans}` : ''}{p.last_scan_at ? ` · last ${ago(p.last_scan_at)}${p.last_scan_gate_name ? ` at ${p.last_scan_gate_name}` : ''}` : ''}</Text>
      {p.voided && p.void_reason ? <Notice tone="error">{p.void_reason}</Notice> : null}
      {p.scans.map((sc, i) => (
        <Muted key={i}>{sc.ok ? '✓' : '✕'} {ago(sc.at)}{sc.gate ? ` · ${sc.gate}` : ''}{sc.reason ? ` · ${sc.reason}` : ''}</Muted>
      ))}
    </Card>
  );
}

function EntryCard({ e, orgId, onChange }: { e: LookupEntry; orgId: string; onChange: (e: LookupEntry) => void }) {
  const [mode, setMode] = useState<'' | 'check_in' | 'scratch'>('');
  const [weight, setWeight] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const tone = entryTone(e.status);
  const wt = weightTone(e.weight_status);

  const submit = async () => {
    setError('');
    if (mode === 'scratch' && !reason.trim()) return setError('Give a reason for the scratch.');
    setBusy(true);
    try {
      await call('checkInEntry', {
        action: mode,
        organization_id: orgId,
        entryId: e.id,
        ...(mode === 'check_in' ? { weight: weight.trim() ? Number(weight) : null } : { reason: reason.trim() }),
      });
      const checked = mode === 'check_in';
      onChange({
        ...e,
        status: checked ? 'checked_in' : 'scratched',
        weight: checked && weight.trim() ? Number(weight) : e.weight,
        weight_status: checked && weight.trim() ? 'weighed' : e.weight_status,
        can_check_in: false,
        can_scratch: checked,
      });
      setDone(checked ? 'Checked in.' : 'Scratched.');
      setMode('');
      setWeight('');
      setReason('');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <View style={s.split}>
        <Text style={[s.title, { flex: 1 }]} numberOfLines={2}>#{e.entry_number} · {e.animal_name || e.exhibitor_name}</Text>
        <Badge label={tone.label} fg={tone.fg} bg={tone.bg} />
      </View>
      <Text style={s.body}>{e.exhibitor_name}</Text>
      <Muted>{[e.show_name, e.department_name, e.class_name].filter(Boolean).join(' · ')}</Muted>
      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
        <Badge label={e.weight ? `${e.weight} lb` : wt.label} fg={wt.fg} bg={wt.bg} />
      </View>
      {done ? <Notice tone="success">{done}</Notice> : null}

      {mode === 'check_in' ? (
        <View style={s.form}>
          <Field label="Weight (optional)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder="lb" />
          {error ? <Notice tone="error">{error}</Notice> : null}
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}><Button title="Check in" onPress={submit} loading={busy} /></View>
            <View style={{ flex: 1 }}><Button title="Cancel" variant="ghost" onPress={() => setMode('')} /></View>
          </View>
        </View>
      ) : mode === 'scratch' ? (
        <View style={s.form}>
          <Field label="Reason" value={reason} onChangeText={setReason} placeholder="Sick, didn't arrive, exhibitor asked…" />
          {error ? <Notice tone="error">{error}</Notice> : null}
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}><Button title="Scratch" variant="danger" onPress={submit} loading={busy} /></View>
            <View style={{ flex: 1 }}><Button title="Cancel" variant="ghost" onPress={() => setMode('')} /></View>
          </View>
        </View>
      ) : e.can_check_in || e.can_scratch ? (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          {e.can_check_in ? <View style={{ flex: 1 }}><Button small title="Check in" icon="checkmark-circle" onPress={() => { setDone(''); setMode('check_in'); }} /></View> : null}
          {e.can_scratch ? <View style={{ flex: 1 }}><Button small title="Scratch" icon="close-circle" variant="secondary" onPress={() => { setDone(''); setMode('scratch'); }} /></View> : null}
        </View>
      ) : null}
    </Card>
  );
}

const s = StyleSheet.create({
  searchRow: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-end' },
  split: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm },
  title: { fontSize: 17, fontFamily: fonts.heading, color: colors.navy },
  body: { fontSize: 15, color: colors.text },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  rowLine: { borderBottomWidth: 1, borderBottomColor: colors.line },
  form: { gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: colors.bg },
});

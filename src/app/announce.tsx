import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Button, Field, Loading, Muted, Notice, Screen, SectionTitle, Segmented } from '@/components/ui';
import { call, errorText } from '@/lib/api';
import { useFair } from '@/lib/fair';
import type { AnnounceShow } from '@/lib/staff';
import { colors, radius, space } from '@/lib/theme';
import { fonts } from '@/lib/fonts';

type Group = 'families' | 'staff';
type Base = 'everyone' | 'exhibitors' | 'tickets' | 'campers' | 'staff';
type Options = {
  shows: AnnounceShow[]; ticket_types?: { id: string; name: string }[]; events?: { id: string; name: string }[];
  reserve_groups?: { id: string; name: string }[]; clubs?: string[]; age_groups?: string[]; teams?: { key: string; label: string }[];
  staff_teams?: string[]; volunteers?: number;
};
type Preview = { label: string; recipients: number; accounts: number; app_users: number; over_limit: boolean; no_email: number; entries: number };
type SavedList = { id: string; name: string; audience: Record<string, unknown> };
type Scheduled = { id: string; subject: string; scheduled_at: string; audience_label: string; sent_by: string };

// Send later: the next week's days, and times in 15-minute steps.
// At least a minute from now, as the server asks.
const tooSoon = (d: Date) => d.getTime() < Date.now() + 60_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const dayLabel = (d: Date, i: number) => (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }));
const timeLabel = (mins: number) => new Date(2000, 0, 1, Math.floor(mins / 60), mins % 60).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const whenLabel = (iso: string) => new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const BASES: Record<Group, { value: Base; label: string; note: string }[]> = {
  families: [
    { value: 'everyone', label: 'Everyone at this fair', note: 'Anyone with a ticket, entry or reservation' },
    { value: 'exhibitors', label: 'Exhibitors and families', note: 'Everyone with an entry' },
    { value: 'tickets', label: 'Ticket and pass holders', note: 'Bought online or at a window' },
    { value: 'campers', label: 'Campers and vendors', note: 'Everyone with a reservation' },
  ],
  staff: [{ value: 'staff', label: 'Staff', note: 'People who work this fair, in the Staff app' }],
};

// A filter: a yes/no switch, or a pick from a list of values.
type FilterDef = { key: string; label: string; kind: 'flag' | 'pick'; excludes?: string; options?: (o: Options, a: Record<string, any>) => { value: string; label: string }[] };
const FILTERS: Record<Base, FilterDef[]> = {
  everyone: [],
  exhibitors: [
    { key: 'show_id', label: 'Show', kind: 'pick', options: (o) => o.shows.map((x) => ({ value: x.id, label: x.name })) },
    { key: 'department_id', label: 'Department', kind: 'pick', options: (o, a) => (o.shows.find((x) => x.id === a.show_id)?.departments || []).map((d) => ({ value: d.id, label: d.name })) },
    { key: 'club', label: 'Club or chapter', kind: 'pick', options: (o) => (o.clubs || []).map((c) => ({ value: c, label: c })) },
    { key: 'age_group', label: 'Age group', kind: 'pick', options: (o) => (o.age_groups || []).map((c) => ({ value: c, label: c })) },
    { key: 'not_checked_in', label: 'Not checked in yet', kind: 'flag' },
    { key: 'owes', label: 'Owes money or checkout needed', kind: 'flag' },
    { key: 'unsigned', label: 'Has forms to sign', kind: 'flag' },
    { key: 'placed_top', label: 'Placed in the top 3', kind: 'flag' },
  ],
  tickets: [
    { key: 'ticket_type_id', label: 'Ticket type', kind: 'pick', options: (o) => (o.ticket_types || []).map((x) => ({ value: x.id, label: x.name })) },
    { key: 'event_id', label: 'Event', kind: 'pick', options: (o) => (o.events || []).map((x) => ({ value: x.id, label: x.name })) },
    { key: 'here_today', label: 'Scanned in at a gate today', kind: 'flag' },
  ],
  campers: [
    { key: 'group_id', label: 'Camping area', kind: 'pick', options: (o) => (o.reserve_groups || []).map((x) => ({ value: x.id, label: x.name })) },
    { key: 'arriving_today', label: 'Arriving today', kind: 'flag' },
    { key: 'leaving_today', label: 'Leaving today', kind: 'flag' },
    { key: 'vendors', label: 'Vendors only', kind: 'flag' },
    { key: 'owes', label: 'Owes money', kind: 'flag' },
  ],
  staff: [
    { key: 'team', label: 'Works in', kind: 'pick', options: (o) => (o.teams || []).map((t) => ({ value: t.key, label: t.label.charAt(0).toUpperCase() + t.label.slice(1) })) },
    { key: 'staff_team', label: 'Team or crew', kind: 'pick', options: (o) => (o.staff_teams || []).map((t) => ({ value: t, label: t })) },
    { key: 'volunteers', label: 'Volunteers only', kind: 'flag', excludes: 'paid_only' },
    { key: 'paid_only', label: 'Paid staff only', kind: 'flag', excludes: 'volunteers' },
  ],
};

// Send a notification: to families and guests (exhibitors, ticket holders,
// campers and vendors, or everyone) or to staff, narrowed by filters, by phone
// notification and/or email. The same announcements as Messages on the web.
export default function Announce() {
  const { orgId, fair } = useFair();
  const opts = useQuery({
    queryKey: ['announce-options-v2', orgId], enabled: !!orgId, staleTime: 5 * 60_000,
    queryFn: () => call<Options>('fairBroadcast', { action: 'options', organization_id: orgId }),
  });
  const lists = useQuery({
    queryKey: ['announce-lists', orgId], enabled: !!orgId,
    queryFn: async () => (await call<{ lists: SavedList[] }>('fairBroadcast', { action: 'lists', organization_id: orgId })).lists || [],
  });
  const [group, setGroup] = useState<Group>('families');
  const [base, setBase] = useState<Base>('exhibitors');
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [picking, setPicking] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [push, setPush] = useState(true);
  const [email, setEmail] = useState(true);
  const [urgent, setUrgent] = useState(false);
  const [news, setNews] = useState(false);
  const [saveAs, setSaveAs] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const [later, setLater] = useState(false);
  const [today] = useState(() => startOfDay(new Date()).getTime());
  const [dayIdx, setDayIdx] = useState(0);
  const [mins, setMins] = useState(() => { const n = new Date(); return Math.min(23 * 60 + 45, Math.ceil((n.getHours() * 60 + n.getMinutes() + 60) / 15) * 15); });
  const qc = useQueryClient();
  const scheduledQ = useQuery({
    queryKey: ['announce-scheduled', orgId], enabled: !!orgId,
    queryFn: async () => (await call<{ scheduled: Scheduled[] }>('fairBroadcast', { action: 'scheduled', organization_id: orgId })).scheduled || [],
  });
  const t0 = new Date(today);
  const sendAt = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + dayIdx, Math.floor(mins / 60), mins % 60);
  const cancelScheduled = async (id: string) => {
    setError('');
    try {
      await call('fairBroadcast', { action: 'cancelScheduled', organization_id: orgId, id });
      qc.invalidateQueries({ queryKey: ['announce-scheduled', orgId] });
    } catch (e) {
      setError(errorText(e));
    }
  };

  const audience = useMemo(() => ({ base, ...filters }), [base, filters]);
  const key = JSON.stringify(audience);
  const previewQ = useQuery({
    queryKey: ['announce-preview', orgId, key], enabled: !!orgId, staleTime: 30_000,
    queryFn: () => call<Preview>('fairBroadcast', { action: 'preview', organization_id: orgId, audience }),
  });
  const preview = previewQ.data || null;

  const o = opts.data || { shows: [] };
  const defs = FILTERS[base];
  const active = defs.filter((d) => filters[d.key]);
  const available = defs.filter((d) => !filters[d.key] && !(d.excludes && filters[d.excludes]) && (d.kind === 'flag' || (d.options?.(o, filters).length || 0) > 0));
  const labelOf = (d: FilterDef) => (d.kind === 'flag' ? 'Yes' : d.options?.(o, filters).find((x) => x.value === filters[d.key])?.label || String(filters[d.key]));
  const setFilter = (k: string, v: any) => setFilters((f) => {
    const next = { ...f };
    if (v === undefined || v === false || v === '') delete next[k]; else next[k] = v;
    if (k === 'show_id') delete next.department_id;
    return next;
  });
  const pickGroup = (g: Group) => { setGroup(g); setBase(g === 'staff' ? 'staff' : 'exhibitors'); setFilters({}); };

  const send = async () => {
    setError('');
    if (!subject.trim() || !body.trim()) return setError('Write a title and a message.');
    if (!push && !email) return setError('Choose phone notification, email, or both.');
    if (later && tooSoon(sendAt)) return setError('Pick a time later than now.');
    setBusy(true);
    try {
      const res = await call<{ sent: number; failed: number; pushed: number }>('fairBroadcast', {
        action: 'send', organization_id: orgId, subject: subject.trim(), body: body.trim(), audience, urgent, public: news && group === 'families',
        channels: { push, email, email_fallback: push && email }, send_at: later ? sendAt.toISOString() : undefined,
      });
      if (saveAs.trim()) await call('fairBroadcast', { action: 'saveList', organization_id: orgId, name: saveAs.trim(), audience }).catch(() => null);
      if (later) {
        qc.invalidateQueries({ queryKey: ['announce-scheduled', orgId] });
        setSent(`scheduled for ${whenLabel(sendAt.toISOString())}`);
        return;
      }
      setSent([push ? `${res.pushed} phone notifications` : '', email ? `${res.sent} emailed` : '', res.failed ? `${res.failed} failed` : ''].filter(Boolean).join(' · '));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (!fair?.access.announce) return <Screen><Notice tone="warn">Sending notifications needs Messages edit access at this fair. Ask a fair admin.</Notice></Screen>;
  if (sent) {
    return (
      <Screen>
        <Notice tone="success">{sent.startsWith('scheduled') ? `Scheduled: it goes out ${sent.slice(14)}. You can cancel it here until then.` : `Sent: ${sent}.`}</Notice>
        <Muted>It&apos;s also in Messages → Announcements on the web.</Muted>
        <Button title="Done" onPress={() => router.back()} />
      </Screen>
    );
  }

  const reach = preview ? Math.max(preview.accounts, preview.recipients) : 0;
  return (
    <Screen>
      {opts.isLoading ? <Loading /> : null}
      {opts.error ? <Notice tone="error">{errorText(opts.error)}</Notice> : null}
      <Segmented value={group} onChange={pickGroup} options={[{ value: 'families', label: 'Families and guests' }, { value: 'staff', label: 'Staff' }]} />

      {(lists.data || []).length ? (
        <View style={{ gap: space.sm }}>
          <SectionTitle>Saved lists</SectionTitle>
          <View style={s.wrap}>
            {(lists.data || []).map((l) => (
              <Pressable key={l.id} onPress={() => { const a = { ...l.audience } as any; const b = (a.base || 'exhibitors') as Base; delete a.base; setGroup(b === 'staff' ? 'staff' : 'families'); setBase(b); setFilters(a); }} style={s.chip} accessibilityRole="button">
                <Text style={s.chipText}>{l.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      <SectionTitle>1. Start with</SectionTitle>
      <View style={s.card}>
        {BASES[group].map((b, i) => {
          const on = base === b.value;
          return (
            <Pressable key={b.value} onPress={() => { setBase(b.value); setFilters({}); }} accessibilityRole="radio" accessibilityState={{ selected: on }}
              style={[s.radio, i < BASES[group].length - 1 && s.line, on && { backgroundColor: '#F3F7FC' }]}>
              <View style={[s.ring, { borderColor: on ? colors.brandBlue : colors.faint }]}>{on ? <View style={s.dot} /> : null}</View>
              <View style={{ flex: 1 }}><Text style={s.radioTitle}>{b.label}</Text><Muted style={{ fontSize: 13 }}>{b.note}</Muted></View>
            </Pressable>
          );
        })}
      </View>

      {defs.length ? (
        <View style={[s.card, { borderTopWidth: 4, borderTopColor: colors.brandBlue, padding: space.md, gap: space.sm }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={[s.radioTitle, { flex: 1 }]}>2. Narrow it down</Text>
            {active.length ? <Text onPress={() => setFilters({})} style={s.link}>Clear all</Text> : null}
          </View>
          {active.map((d) => (
            <View key={d.key} style={s.active}>
              <Text style={s.activeKind}>{d.label}</Text>
              <Text style={s.activeValue} numberOfLines={1}>{d.kind === 'flag' ? '' : labelOf(d)}</Text>
              <Pressable onPress={() => setFilter(d.key, undefined)} accessibilityLabel={`Remove ${d.label}`} hitSlop={8} style={s.remove}><Text style={{ fontFamily: fonts.black, color: colors.navy }}>×</Text></Pressable>
            </View>
          ))}
          {picking ? (
            <View style={{ gap: 6 }}>
              <Muted>{defs.find((d) => d.key === picking)?.label}:</Muted>
              <View style={s.wrap}>
                {(defs.find((d) => d.key === picking)?.options?.(o, filters) || []).slice(0, 40).map((x) => (
                  <Pressable key={x.value} onPress={() => { setFilter(picking, x.value); setPicking(''); }} style={s.chip} accessibilityRole="button"><Text style={s.chipText}>{x.label}</Text></Pressable>
                ))}
                <Pressable onPress={() => setPicking('')} style={[s.chip, { borderStyle: 'dashed' }]}><Text style={s.chipText}>Cancel</Text></Pressable>
              </View>
            </View>
          ) : (
            <>
              <Muted style={{ fontSize: 13 }}>Add a filter. People must match all of them.</Muted>
              <View style={s.wrap}>
                {available.map((d) => (
                  <Pressable key={d.key} onPress={() => (d.kind === 'flag' ? setFilter(d.key, true) : setPicking(d.key))} style={[s.chip, { borderStyle: 'dashed', borderColor: colors.faint }]} accessibilityRole="button">
                    <Text style={s.chipText}>+ {d.label}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}
        </View>
      ) : null}

      <View style={s.reach}>
        <View style={{ flex: 1 }}>
          <Text style={s.reachNum}>{preview ? `${reach.toLocaleString()} ${reach === 1 ? 'person' : 'people'}` : 'Counting…'}</Text>
          {preview ? <Text style={s.reachSub}>{preview.app_users} have the app · {preview.recipients} email addresses</Text> : null}
        </View>
      </View>
      {preview?.over_limit ? <Notice tone="warn">That&apos;s more people than one notification can reach. Add a filter.</Notice> : null}

      <SectionTitle>3. Message</SectionTitle>
      <Field label="Title" value={subject} onChangeText={setSubject} maxLength={150} />
      <Field label="Message" value={body} onChangeText={setBody} multiline style={{ minHeight: 120, textAlignVertical: 'top' }} />

      <View style={[s.card, { padding: space.md, gap: space.md }]}>
        <Toggle label="Phone notification" value={push} onChange={setPush} />
        <Toggle label={push ? 'Email people without the app' : 'Email'} value={email} onChange={setEmail} />
        <Toggle label="Urgent" value={urgent} onChange={setUrgent} color={colors.red} />
        {group === 'families' ? <Toggle label="Also post as fair news" value={news} onChange={setNews} color={colors.green} /> : null}
        {group === 'families' && news ? <Muted style={{ fontSize: 13 }}>Anyone can read it on your fair&apos;s page in the FairCentral app, with or without an account.</Muted> : null}
        <Muted style={{ fontSize: 13 }}>{group === 'staff' ? 'Staff get it in the FairCentral Staff app.' : 'Families get it in the FairCentral and MyLivestockShow apps if they left announcements on. Never sent by text.'}</Muted>
      </View>

      {(subject || body) ? (
        <View style={s.preview}>
          <View style={s.previewIcon}><Text style={{ color: colors.gold, fontFamily: fonts.black, fontSize: 11 }}>{group === 'staff' ? 'FS' : 'FC'}</Text></View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, color: '#3D4757', fontFamily: fonts.bold }}>{group === 'staff' ? 'Fair Staff' : 'FairCentral'} · {fair?.name}</Text>
            <Text style={{ fontSize: 14, fontFamily: fonts.heading, color: colors.text }}>{subject || 'Title'}</Text>
            <Text style={{ fontSize: 13, color: '#3D4757' }} numberOfLines={3}>{body}</Text>
          </View>
        </View>
      ) : null}

      <View style={[s.card, { padding: space.md, gap: space.md }]}>
        <Toggle label="Send later" value={later} onChange={setLater} />
        {later ? (
          <>
            <View style={s.wrap}>
              {Array.from({ length: 7 }, (_, i) => {
                const d = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + i);
                return (
                  <Pressable key={i} onPress={() => setDayIdx(i)} style={[s.chip, dayIdx === i && s.chipOn]} accessibilityRole="radio" accessibilityState={{ selected: dayIdx === i }}>
                    <Text style={[s.chipText, dayIdx === i && { color: '#fff' }]}>{dayLabel(d, i)}</Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Pressable onPress={() => setMins((m) => Math.max(0, m - 15))} style={s.step} accessibilityRole="button" accessibilityLabel="15 minutes earlier"><Text style={s.stepText}>−</Text></Pressable>
              <Text style={s.time}>{timeLabel(mins)}</Text>
              <Pressable onPress={() => setMins((m) => Math.min(23 * 60 + 45, m + 15))} style={s.step} accessibilityRole="button" accessibilityLabel="15 minutes later"><Text style={s.stepText}>+</Text></Pressable>
              <Pressable onPress={() => setMins((m) => Math.min(23 * 60 + 45, m + 60))} style={[s.chip, { marginLeft: 'auto' }]} accessibilityRole="button"><Text style={s.chipText}>+1 hour</Text></Pressable>
            </View>
            <Muted style={{ fontSize: 13 }}>Goes out {whenLabel(sendAt.toISOString())}, to whoever matches the filters then.</Muted>
          </>
        ) : null}
      </View>

      <Field label="Save these filters as a list (optional)" placeholder="Name, like Swine exhibitors" value={saveAs} onChangeText={setSaveAs} maxLength={80} />
      {previewQ.error ? <Notice tone="error">{errorText(previewQ.error)}</Notice> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button title={preview ? `${later ? 'Schedule for' : 'Send to'} ${reach.toLocaleString()} ${reach === 1 ? 'person' : 'people'}` : 'Send'} variant="gold" icon={later ? 'time' : 'paper-plane'} onPress={send} loading={busy} disabled={!preview || preview.over_limit || reach === 0} />
      <Muted style={{ textAlign: 'center', fontSize: 12 }}>Every message is kept in Messages → Announcements.</Muted>

      {(scheduledQ.data || []).length ? (
        <View style={{ gap: space.sm }}>
          <SectionTitle>Waiting to go out</SectionTitle>
          {(scheduledQ.data || []).map((m) => (
            <View key={m.id} style={[s.card, { padding: space.md, gap: 4, borderTopWidth: 4, borderTopColor: colors.gold }]}>
              <Text style={s.radioTitle}>{m.subject}</Text>
              <Muted style={{ fontSize: 13 }}>{whenLabel(m.scheduled_at)} · {m.audience_label}{m.sent_by ? ` · by ${m.sent_by}` : ''}</Muted>
              <Text onPress={() => cancelScheduled(m.id)} style={[s.link, { color: colors.red, alignSelf: 'flex-start', paddingVertical: 4 }]} accessibilityRole="button">Cancel it</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Screen>
  );
}

function Toggle({ label, value, onChange, color = colors.navy }: { label: string; value: boolean; onChange: (v: boolean) => void; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text style={{ flex: 1, fontSize: 16, fontFamily: fonts.bold, color: color === colors.red ? colors.red : colors.navy }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: color, false: colors.line }} />
    </View>
  );
}

const s = StyleSheet.create({
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  step: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.cardLine, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 22, fontFamily: fonts.heading, color: colors.navy },
  time: { fontSize: 22, fontFamily: fonts.heading, color: colors.navy, minWidth: 96, textAlign: 'center' },
  card: { backgroundColor: '#fff', borderRadius: radius.md, borderWidth: 1, borderColor: colors.cardLine, overflow: 'hidden' },
  radio: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  line: { borderBottomWidth: 1, borderBottomColor: '#E8ECF2' },
  ring: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brandBlue },
  radioTitle: { fontSize: 15, fontFamily: fonts.heading, color: colors.navy },
  link: { color: colors.brandBlue, fontFamily: fonts.black, fontSize: 13 },
  active: { flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.sm, backgroundColor: colors.blueSoft },
  activeKind: { fontSize: 12, fontFamily: fonts.black, color: colors.brandBlue, flexShrink: 0 },
  activeValue: { flex: 1, fontSize: 14, fontFamily: fonts.bold, color: colors.navy },
  remove: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: 34, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.cardLine, backgroundColor: '#fff', justifyContent: 'center' },
  chipText: { fontSize: 13, fontFamily: fonts.bold, color: colors.navy },
  reach: { flexDirection: 'row', alignItems: 'center', padding: space.md, borderRadius: radius.md, backgroundColor: colors.navy },
  reachNum: { color: '#fff', fontSize: 22, fontFamily: fonts.heading },
  reachSub: { color: '#C9D6EA', fontSize: 13 },
  preview: { flexDirection: 'row', gap: 10, padding: space.md, borderRadius: 14, backgroundColor: '#E8ECF2' },
  previewIcon: { width: 34, height: 34, borderRadius: 8, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center' },
});

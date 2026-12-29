import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';

import { Button, Card, ChoiceList, Field, Loading, Muted, Notice, Screen, SectionTitle } from '@/components/ui';
import { call, errorText } from '@/lib/api';
import { useFair } from '@/lib/fair';
import { useAnnounceOptions } from '@/lib/staff';
import { colors, space } from '@/lib/theme';

type Preview = { label: string; recipients: number; accounts: number; app_users: number; over_limit: boolean; no_email: number };

// Announce to families: the same announcements as Messages → Announcements on
// the web. They go to the people behind the entries of a show or department,
// by email, as a phone notification in the family apps, or both. Never by text.
export default function Announce() {
  const { orgId, fair } = useFair();
  const opts = useAnnounceOptions(orgId);
  const [showId, setShowId] = useState('');
  const [deptId, setDeptId] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [email, setEmail] = useState(true);
  const [push, setPush] = useState(true);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');

  const shows = opts.data || [];
  const show = shows.find((x) => x.id === showId);
  const audience = { show_id: showId || undefined, department_id: deptId || undefined };

  useEffect(() => {
    if (!showId && shows.length === 1) setShowId(shows[0].id);
  }, [shows, showId]);

  useEffect(() => {
    let live = true;
    setPreview(null);
    if (!orgId || !showId) return;
    call<Preview>('fairBroadcast', { action: 'preview', organization_id: orgId, audience })
      .then((p) => live && setPreview(p))
      .catch((e) => live && setError(errorText(e)));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, showId, deptId]);

  const send = async () => {
    setError('');
    if (!showId) return setError('Choose a show.');
    if (!subject.trim() || !body.trim()) return setError('Write a subject and a message.');
    if (!email && !push) return setError('Choose email, phone notification, or both.');
    setBusy(true);
    try {
      const res = await call<{ sent: number; failed: number; pushed: number }>('fairBroadcast', {
        action: 'send', organization_id: orgId, subject: subject.trim(), body: body.trim(), audience, channels: { email, push },
      });
      setSent([email ? `${res.sent} emailed` : '', push ? `${res.pushed} phone notifications` : '', res.failed ? `${res.failed} failed` : ''].filter(Boolean).join(' · '));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  if (!fair?.access.announce) {
    return <Screen><Notice tone="warn">Announcements need Messages access at this fair. Ask a fair admin.</Notice></Screen>;
  }
  if (sent) {
    return (
      <Screen>
        <Notice tone="success">Sent: {sent}.</Notice>
        <Muted>It&apos;s also in Messages → Announcements on the web.</Muted>
        <Button title="Done" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      {opts.isLoading ? <Loading /> : null}
      {opts.error ? <Notice tone="error">{errorText(opts.error)}</Notice> : null}
      <SectionTitle>Who gets it</SectionTitle>
      {shows.length ? (
        <ChoiceList
          items={shows}
          selected={showId}
          keyOf={(x) => x.id}
          label={(x) => x.name}
          onSelect={(x) => { setShowId(x.id); setDeptId(''); }}
        />
      ) : !opts.isLoading ? <Muted>No current shows.</Muted> : null}
      {show?.departments.length ? (
        <ChoiceList
          items={[{ id: '', name: 'Every department' }, ...show.departments]}
          selected={deptId}
          keyOf={(d) => d.id}
          label={(d) => d.name}
          onSelect={(d) => setDeptId(d.id)}
        />
      ) : null}
      {preview ? (
        <Card>
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.navy }}>{preview.label}</Text>
          <Muted>{preview.recipients} email addresses · {preview.app_users} of {preview.accounts} accounts have the app</Muted>
          {preview.over_limit ? <Notice tone="warn">That&apos;s more people than one announcement can reach. Choose a department.</Notice> : null}
        </Card>
      ) : null}

      <SectionTitle>Message</SectionTitle>
      <Field label="Subject" value={subject} onChangeText={setSubject} maxLength={150} />
      <Field label="Message" value={body} onChangeText={setBody} multiline style={{ minHeight: 140, textAlignVertical: 'top' }} />

      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: colors.navy }}>Email</Text>
          <Switch value={email} onValueChange={setEmail} trackColor={{ true: colors.navy, false: colors.line }} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: colors.navy }}>Phone notification</Text>
          <Switch value={push} onValueChange={setPush} trackColor={{ true: colors.navy, false: colors.line }} />
        </View>
        <Muted>Phone notifications go to families with the Fair Central or MyLivestockShow app who left announcements turned on. Announcements are never sent by text.</Muted>
      </Card>

      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button title="Send announcement" icon="megaphone" onPress={send} loading={busy} disabled={!showId || preview?.over_limit} />
    </Screen>
  );
}

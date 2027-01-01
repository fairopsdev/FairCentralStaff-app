import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Button, Field, Muted, Notice, Screen, SectionTitle } from '@/components/ui';
import { errorText } from '@/lib/api';
import { useFair } from '@/lib/fair';
import { reportProblem, reserveKeys, useReserveDay } from '@/lib/reserve';
import { pickPhoto, uploadPhoto, type Photo } from '@/lib/upload';
import { colors, radius, space } from '@/lib/theme';
import { fonts } from '@/lib/fonts';

const KINDS = [
  { value: 'plumbing', label: 'Plumbing' }, { value: 'electrical', label: 'Electrical' }, { value: 'restroom', label: 'Restroom' },
  { value: 'trash', label: 'Trash' }, { value: 'building', label: 'Building or fence' }, { value: 'other', label: 'Other' },
];

// Report a problem: any staff member. Urgent alerts the maintenance crew's
// phones; at a reservable spot, Reserve editors can close it for repair.
export default function Report() {
  const { orgId, fair } = useFair();
  const qc = useQueryClient();
  const spots = useReserveDay(orgId, !!fair?.access.reserve);
  const [kind, setKind] = useState('other');
  const [spotId, setSpotId] = useState('');
  const [spotQuery, setSpotQuery] = useState('');
  const [area, setArea] = useState('');
  const [details, setDetails] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [close, setClose] = useState(false);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const list = spots.data?.spots || [];
  const spot = list.find((x) => x.id === spotId);
  const matches = spotQuery.trim().length >= 1 ? list.filter((x) => x.name.toLowerCase().includes(spotQuery.trim().toLowerCase())).slice(0, 6) : [];

  const addPhoto = async (camera: boolean) => {
    setError('');
    try {
      const p = await pickPhoto(camera);
      if (p) setPhoto(p);
    } catch (e) {
      setError(errorText(e));
    }
  };

  const send = async () => {
    setError('');
    if (!details.trim()) return setError('Say what the problem is.');
    setBusy(true);
    try {
      const photo_url = photo ? await uploadPhoto(photo, orgId) : undefined;
      await reportProblem(orgId, { photo_url, category: kind, resource_id: spotId || undefined, area: area.trim() || undefined, description: details.trim(), urgent, close_resource: close && !!spotId });
      qc.invalidateQueries({ queryKey: reserveKeys.maint(orgId) });
      qc.invalidateQueries({ queryKey: reserveKeys.day(orgId) });
      router.back();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <SectionTitle>What’s wrong?</SectionTitle>
      <View style={s.chips} accessibilityRole="radiogroup">
        {KINDS.map((k) => (
          <Pressable key={k.value} onPress={() => setKind(k.value)} accessibilityRole="radio" accessibilityState={{ selected: kind === k.value }} style={[s.chip, kind === k.value && s.chipOn]}>
            <Text style={[s.chipText, kind === k.value && { color: '#fff', fontFamily: fonts.black }]}>{k.label}</Text>
          </Pressable>
        ))}
      </View>

      <SectionTitle>Where</SectionTitle>
      {list.length ? (
        spot ? (
          <Pressable onPress={() => { setSpotId(''); setClose(false); }} accessibilityRole="button" style={s.picked}>
            <Text style={s.pickedText}>{spot.name}</Text><Text style={{ color: colors.brandBlue, fontFamily: fonts.heading }}>Change</Text>
          </Pressable>
        ) : (
          <>
            <Field label="Spot (optional)" placeholder="Type a spot, like B-23" value={spotQuery} onChangeText={setSpotQuery} autoCapitalize="characters" />
            {matches.map((m) => (
              <Pressable key={m.id} onPress={() => { setSpotId(m.id); setSpotQuery(''); }} accessibilityRole="button" style={s.match}><Text style={s.pickedText}>{m.name}</Text></Pressable>
            ))}
          </>
        )
      ) : null}
      <Field label={list.length ? 'Or an area' : 'Area'} placeholder="Swine barn, midway restrooms…" value={area} onChangeText={setArea} maxLength={120} />

      <Field label="Details" value={details} onChangeText={setDetails} multiline maxLength={2000} style={{ minHeight: 110, textAlignVertical: 'top' }} />

      <SectionTitle>Photo</SectionTitle>
      {photo ? (
        <View style={s.photoWrap}>
          <Image source={{ uri: photo.uri }} style={s.photo} contentFit="cover" accessibilityLabel="Photo of the problem" />
          <Pressable onPress={() => setPhoto(null)} accessibilityRole="button" accessibilityLabel="Remove photo" style={s.photoRemove} hitSlop={8}>
            <Ionicons name="close" size={18} color="#fff" />
          </Pressable>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <View style={{ flex: 1 }}><Button title="Take a photo" icon="camera" variant="secondary" onPress={() => addPhoto(true)} /></View>
          <View style={{ flex: 1 }}><Button title="Choose one" icon="images" variant="secondary" onPress={() => addPhoto(false)} /></View>
        </View>
      )}

      <View style={s.card}>
        <View style={s.toggle}>
          <View style={{ flex: 1 }}><Text style={s.toggleTitle}>Urgent</Text><Muted style={{ fontSize: 13 }}>Alerts the maintenance crew’s phones now</Muted></View>
          <Switch value={urgent} onValueChange={setUrgent} trackColor={{ true: colors.red, false: colors.line }} />
        </View>
        {spot && spots.data?.can_edit ? (
          <View style={[s.toggle, { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.md }]}>
            <View style={{ flex: 1 }}><Text style={s.toggleTitle}>Close {spot.name} for repair</Text><Muted style={{ fontSize: 13 }}>Nobody can book it until this is done. It reopens when the request is marked done.</Muted></View>
            <Switch value={close} onValueChange={setClose} trackColor={{ true: colors.green, false: colors.line }} />
          </View>
        ) : null}
      </View>

      {error ? <Notice tone="error">{error}</Notice> : null}
      <Button title="Send report" variant="gold" loading={busy} onPress={send} />
    </Screen>
  );
}

const s = StyleSheet.create({
  photoWrap: { borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.cardLine },
  photo: { width: '100%', height: 200, backgroundColor: colors.line },
  photoRemove: { position: 'absolute', top: 8, right: 8, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(20,40,75,0.8)', alignItems: 'center', justifyContent: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: { height: 38, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.cardLine, backgroundColor: '#fff', justifyContent: 'center' },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 14, fontFamily: fonts.bold, color: colors.navy },
  picked: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', borderRadius: radius.sm, borderWidth: 1, borderColor: colors.cardLine, padding: space.md },
  pickedText: { fontSize: 16, fontFamily: fonts.heading, color: colors.navy },
  match: { backgroundColor: '#fff', borderRadius: radius.sm, borderWidth: 1, borderColor: colors.cardLine, padding: space.md },
  card: { backgroundColor: '#fff', borderRadius: radius.md, borderWidth: 1, borderColor: colors.cardLine, padding: space.md, gap: space.md },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  toggleTitle: { fontSize: 15, fontFamily: fonts.heading, color: colors.navy },
});

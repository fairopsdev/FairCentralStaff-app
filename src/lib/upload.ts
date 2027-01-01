import type { MediaType } from 'expo-image-picker';

import { call } from './api';

// Upload a photo to Fair Central's file storage, the same way the website
// does: ask for an upload address, then send the file straight there. Problem
// report photos are public links so the website's Maintenance page can show them.
export async function uploadPhoto(file: { uri: string; name: string; type: string }, organizationId: string) {
  const blob = await (await fetch(file.uri)).blob();
  const plan = await call<{ use_base44?: boolean; upload_url?: string; content_type?: string; file_url?: string }>('files', {
    action: 'presignUpload', visibility: 'public', kind: 'maintenance', scope: 'fair', organization_id: organizationId, name: file.name, type: file.type, size: blob.size,
  });
  if (plan.use_base44 || !plan.upload_url || !plan.file_url) throw new Error('Photo uploads need Fair Central file storage. Send the report without the photo, or add it on the website.');
  const put = await fetch(plan.upload_url, { method: 'PUT', body: blob, headers: { 'Content-Type': plan.content_type || file.type } });
  if (!put.ok) throw new Error(`Photo upload failed (${put.status}). Try again.`);
  return plan.file_url;
}

export type Photo = { uri: string; name: string; type: string };

// Takes or picks a photo. The picker is loaded only when asked for, so an
// older copy of the app without it (before a store update) still opens.
export async function pickPhoto(camera: boolean): Promise<Photo | null> {
  let ImagePicker: typeof import('expo-image-picker');
  try {
    ImagePicker = await import('expo-image-picker');
  } catch {
    throw new Error('Update FairCentral Staff from the App Store or Google Play to add photos.');
  }
  const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error(camera ? 'Allow camera access in Settings to take a photo.' : 'Allow photo access in Settings to choose a photo.');
  const opts = { mediaTypes: ['images'] as MediaType[], quality: 0.6 };
  const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  const a = res.canceled ? null : res.assets[0];
  if (!a) return null;
  const type = a.mimeType || 'image/jpeg';
  return { uri: a.uri, type, name: a.fileName || `problem-${Date.now()}.${type.includes('png') ? 'png' : 'jpg'}` };
}

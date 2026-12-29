import * as SecureStore from 'expo-secure-store';

import type { AccountUser } from './api';

// The signed-in account, kept on the phone so the app opens with no signal
// (fairgrounds often have none) and is checked again once it can reach Fair Central.

const USER = 'fcs-offline-user';

export async function saveUser(user: AccountUser) {
  await SecureStore.setItemAsync(USER, JSON.stringify({ id: user.id, email: user.email, full_name: user.full_name, first_name: user.first_name, last_name: user.last_name }));
}

export async function loadUser(): Promise<AccountUser | null> {
  try {
    const raw = await SecureStore.getItemAsync(USER);
    return raw ? (JSON.parse(raw) as AccountUser) : null;
  } catch {
    return null;
  }
}

export async function clearOffline() {
  await SecureStore.deleteItemAsync(USER).catch(() => null);
}

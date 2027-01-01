import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Linking } from 'react-native';

import { Button, Card, Muted, Row, Screen, SectionTitle } from '@/components/ui';
import { accountName } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { STAFF_URL } from '@/lib/config';
import { useFair } from '@/lib/fair';
import { DemoPersonas } from '@/components/DemoPersonas';

export default function More() {
  const { user, signOut } = useAuth();
  const { fair, fairs } = useFair();
  return (
    <Screen>
      <SectionTitle>{fair?.name || 'Fair'}</SectionTitle>
      <Card style={{ padding: 0 }}>
        {fair?.access.announce ? (
          <Row icon="megaphone" title="Send a notification" subtitle="To families, guests or staff, by phone and email" onPress={() => router.push('/announce')} />
        ) : null}
        <Row icon="construct" title="Report a problem" subtitle="Plumbing, power, restrooms, trash…" onPress={() => router.push('/report')} />
        {fair?.access.reserve ? <Row icon="search" title="Look up" subtitle="Tickets, entries, exhibitors, animals" onPress={() => router.push('/lookup')} /> : null}
        {fair?.access.reserve && fair?.access.messages ? <Row icon="mail-unread" title="Office inbox" onPress={() => router.push('/inbox')} /> : null}
        {fairs.length > 1 ? <Row icon="swap-horizontal" title="Switch fair" subtitle={`${fairs.length} fairs`} onPress={() => router.push('/fairs')} /> : null}
        <Row icon="open-outline" title="Open the staff website" subtitle="Everything else is on the web" onPress={() => Linking.openURL(STAFF_URL)} last />
      </Card>

      <SectionTitle>Account</SectionTitle>
      <Card style={{ padding: 0 }}>
        <Row icon="person-circle" title={accountName(user).full || user?.email || "Signed in"} subtitle={user?.email} />
        <Row icon="notifications" title="Notification settings" onPress={() => router.push('/settings/notifications')} />
        <Row icon="trash" title="Delete my account" onPress={() => router.push('/delete-account')} last />
      </Card>
      <DemoPersonas />
      <Button title="Sign out" variant="secondary" icon="log-out" onPress={signOut} />
      <Muted style={{ textAlign: 'center' }}>FairCentral Staff {Constants.expoConfig?.version || ''}</Muted>
    </Screen>
  );
}

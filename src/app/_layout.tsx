import { QueryClient, QueryClientProvider, focusManager, useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { AppState, Platform, Pressable, ScrollView, Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from '@/lib/auth';
import { FairProvider, useFair } from '@/lib/fair';
import { openFromNotification } from '@/lib/links';
import { registerForPush } from '@/lib/push';
import { colors } from '@/lib/theme';
import { useFonts } from 'expo-font';
import { fontFiles, fonts } from '@/lib/fonts';

SplashScreen.preventAutoHideAsync().catch(() => null);

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15_000 } },
});

// Refetch when the app comes back to the front.
AppState.addEventListener('change', (state) => {
  if (Platform.OS !== 'web') focusManager.setFocused(state === 'active');
});

// If something fails while a screen draws, show what went wrong (and a way to
// try again) instead of a blank white page.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  useEffect(() => { SplashScreen.hideAsync().catch(() => null); }, []);
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: colors.bg }}>
      <Text style={{ fontSize: 20, fontWeight: '800', color: colors.navy }}>FairCentral Staff hit a problem</Text>
      <Text style={{ fontSize: 15, color: colors.muted }}>Try again. If it keeps happening, send a screenshot of this page to Fair Central support.</Text>
      <Text selectable style={{ fontSize: 13, color: colors.muted, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' }}>{String(error?.message || error)}</Text>
      <Pressable onPress={retry} accessibilityRole="button" style={{ backgroundColor: colors.navy, borderRadius: 10, paddingVertical: 14, alignItems: 'center' }}>
        <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>Try again</Text>
      </Pressable>
    </ScrollView>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <StatusBar style="dark" />
          <Gate />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

// Everything in FairCentral Staff needs a staff sign-in.
function Gate() {
  // Brand fonts load from the app bundle before the splash screen hides.
  const [fontsLoaded, fontError] = useFonts(fontFiles);
  const fontsReady = fontsLoaded || !!fontError;
  const { status } = useAuth();
  const signedIn = status === 'signedIn';

  useEffect(() => {
    if (status !== 'loading' && fontsReady) SplashScreen.hideAsync().catch(() => null);
  }, [status, fontsReady]);

  if (status === 'loading' || !fontsReady) return null;

  return (
    <FairProvider enabled={signedIn}>
      {signedIn ? <PushBridge /> : null}
      <Stack
        screenOptions={{
          headerTintColor: colors.navy,
          headerTitleStyle: { fontFamily: fonts.bold, color: colors.navy },
          headerStyle: { backgroundColor: '#fff' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
          headerBackButtonDisplayMode: 'minimal',
        }}>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="sign-in" options={{ headerShown: false }} />
          <Stack.Screen name="forgot" options={{ title: 'Reset password' }} />
        </Stack.Protected>
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="scan" options={{ title: 'Scan', presentation: 'fullScreenModal', headerShown: false }} />
          <Stack.Screen name="announce" options={{ title: 'Send a notification', presentation: 'modal' }} />
          <Stack.Screen name="report" options={{ title: 'Report a problem', presentation: 'modal' }} />
          <Stack.Screen name="thread/[id]" options={{ title: 'Staff chat' }} />
          <Stack.Screen name="new-direct" options={{ title: 'New direct message', presentation: 'modal' }} />
          <Stack.Screen name="office/[id]" options={{ title: 'Conversation' }} />
          <Stack.Screen name="fairs" options={{ title: 'Switch fair', presentation: 'modal' }} />
          <Stack.Screen name="settings/notifications" options={{ title: 'Notification settings' }} />
          <Stack.Screen name="delete-account" options={{ title: 'Delete account' }} />
        </Stack.Protected>
      </Stack>
    </FairProvider>
  );
}

// Registers the phone for staff alerts and opens the right screen when one is tapped.
function PushBridge() {
  const qc = useQueryClient();
  const { setFairId } = useFair();
  const last = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    registerForPush({ ask: true }).catch(() => null);
    const sub = Notifications.addNotificationReceivedListener(() => {
      qc.invalidateQueries({ queryKey: ['staff-fairs'] });
      qc.invalidateQueries({ queryKey: ['staff-chat-threads'] });
      qc.invalidateQueries({ queryKey: ['office-inbox'] });
    });
    return () => sub.remove();
  }, [qc]);

  useEffect(() => {
    const id = last?.notification.request.identifier;
    if (!last || !id || handled.current === id) return;
    handled.current = id;
    const data = (last.notification.request.content.data || {}) as Record<string, string>;
    qc.invalidateQueries();
    openFromNotification(data, setFairId);
  }, [last, qc, setFairId]);

  return null;
}

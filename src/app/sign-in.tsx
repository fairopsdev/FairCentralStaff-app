import { Image } from 'expo-image';
import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Field, Muted, Notice } from '@/components/ui';
import { errorText } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import type { BrowserProvider } from '@/lib/browserSignIn';
import { colors, space } from '@/lib/theme';
import { fonts } from '@/lib/fonts';

export default function SignIn() {
  const { signIn, signInWithBrowser } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const withBrowser = async (provider: BrowserProvider) => {
    setError('');
    setBusy(true);
    try {
      await signInWithBrowser(provider);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    setError('');
    if (!email.trim() || !password) return setError('Enter your email and password.');
    setBusy(true);
    try {
      await signIn(email, password);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.navy }}>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={s.wrap} keyboardShouldPersistTaps="handled">
            <View style={s.brand}>
              <Image source={require('@/assets/images/logo-on-dark.png')} style={s.logo} contentFit="contain" accessibilityLabel="Fair Central" />
              <Text style={s.badge}>STAFF</Text>
              <Text style={s.tag}>Fair week at a glance, quick lookup, staff chat and the office inbox.</Text>
            </View>
            <View style={s.card}>
              <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email"
                keyboardType="email-address" textContentType="username" returnKeyType="next" />
              <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password"
                textContentType="password" returnKeyType="go" onSubmitEditing={submit} />
              {error ? <Notice tone="error">{error}</Notice> : null}
              <Button title="Sign in" onPress={submit} loading={busy} />
              <Text style={s.or}>or</Text>
              {Platform.OS === 'ios' ? (
                <Button title="Continue with Apple" icon="logo-apple" variant="apple" onPress={() => withBrowser('apple')} disabled={busy} />
              ) : null}
              <Button title="Continue with Google" icon="logo-google" variant="secondary" onPress={() => withBrowser('google')} disabled={busy} />
              <Link href="/forgot" style={s.link}>Forgot password?</Link>
            </View>
            <View style={{ alignItems: 'center', gap: space.sm }}>
              <Muted style={{ color: '#AFC0DD', textAlign: 'center' }}>
                For people who work at a fair. Sign in with the account you use on the Fair Central staff website. A fair admin adds you as staff.
              </Muted>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  or: { color: colors.muted, textAlign: 'center', fontSize: 14, fontFamily: fonts.bold },
  wrap: { flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.xl },
  brand: { alignItems: 'center', gap: space.sm },
  logo: { width: 260, height: 66 },
  tag: { color: '#D5DEEE', fontSize: 16, textAlign: 'center', lineHeight: 22 },
  card: { backgroundColor: '#fff', borderRadius: 20, padding: space.xl, gap: space.lg },
  link: { color: colors.navy, fontFamily: fonts.bold, textAlign: 'center', fontSize: 15 },
  badge: { color: colors.navy, backgroundColor: colors.gold, fontSize: 13, fontFamily: fonts.black, letterSpacing: 2, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
});

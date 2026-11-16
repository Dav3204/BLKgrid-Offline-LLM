import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme } from '@/src/theme';
import { useAuth } from '@/src/auth/auth-context';
import { Icon, Notice } from '@/src/components/ui';
import { TypingHeadline } from '@/src/components/typing-headline';

export default function Login() {
  const s = useStyles(); const { colors, scheme } = useTheme(); const insets = useSafeAreaInsets();
  const auth = useAuth(); const [available, setAvailable] = useState(false); const [busy, setBusy] = useState<string | null>(null); const [error, setError] = useState('');
  useEffect(() => { if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setAvailable).catch(() => {}); }, []);
  const run = async (key: string, action: () => Promise<void>) => { if (busy) return; setBusy(key); setError(''); try { await action(); } catch (e: any) { if (e.code !== 'ERR_REQUEST_CANCELED') setError(e.message || 'Could not sign in.'); } finally { setBusy(null); } };
  const apple = async () => { const cred = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL] }); if (!cred.identityToken) throw new Error('Apple did not return an identity token'); await auth.signInWithApple(cred.identityToken, [cred.fullName?.givenName, cred.fullName?.familyName].filter(Boolean).join(' '), cred.email); };
  return <ScrollView testID="login-screen" style={s.root} contentContainerStyle={[s.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 20 }]}>
    <View style={s.wordmark}><Text testID="login-brand" style={s.wordmarkText}>BLKgrid</Text></View>
    <View style={s.hero}><TypingHeadline /><Text testID="login-description" style={s.subtitle}>Think freely. Keep it private.{ '\n' }Chat offline, or in the cloud when you need it.</Text></View>
    <View style={s.actions}>
      {available && Platform.OS === 'ios' && <View pointerEvents={busy ? 'none' : 'auto'}><AppleAuthentication.AppleAuthenticationButton testID="apple-sign-in-button" buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN} buttonStyle={scheme === 'dark' ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK} cornerRadius={16} style={s.apple} onPress={() => run('apple', apple)} /></View>}
      <Pressable testID="google-sign-in-button" accessibilityRole="button" disabled={!!busy} style={({ pressed }) => [s.google, pressed && s.pressed]} onPress={() => run('google', auth.signInWithGoogle)}>{busy === 'google' ? <ActivityIndicator color={colors.onInk} /> : <><Icon name="logo-google" sf="g.circle" size={20} color={colors.onInk} /><Text style={s.googleText}>Continue with Google</Text></>}</Pressable>
      <Pressable testID="continue-as-guest-button" disabled={!!busy} style={s.guest} onPress={() => run('guest', () => auth.signInDev('Guest'))}>{busy === 'guest' ? <ActivityIndicator color={colors.onSurface} /> : <Text style={s.guestText}>Continue as Guest</Text>}</Pressable>
      <Pressable testID="offline-entry-button" disabled={!!busy} style={s.offline} onPress={() => run('offline', auth.useOffline)}><Icon name="phone-portrait-outline" sf="iphone" size={16} color={colors.secondaryText} /><Text style={s.offlineText}>Use on-device only</Text></Pressable>
      {(error || auth.error) && <Notice testID="login-error" text={error || auth.error!} error />}
      <Text testID="login-privacy-note" style={s.footnote}>Offline chats stay on this device. Other companies’ cloud models need your own API key. Guest history belongs to this session.</Text>
    </View>
  </ScrollView>;
}
const useStyles = makeStyles(c => ({ root: { flex: 1, backgroundColor: c.surface }, content: { flexGrow: 1, paddingHorizontal: 28 }, wordmark: { alignItems: 'flex-start' }, wordmarkText: { color: c.onSurface, fontSize: 20, letterSpacing: -.5, fontWeight: '700' }, hero: { flex: 1, paddingTop: 54, paddingBottom: 42, justifyContent: 'center', minHeight: 340 }, subtitle: { color: c.secondaryText, fontSize: 15, lineHeight: 24, marginTop: 20 }, actions: { gap: 10 }, apple: { height: 54, width: '100%' }, google: { backgroundColor: c.ink, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 54, gap: 12 }, googleText: { color: c.onInk, fontSize: 16, fontWeight: '600' }, guest: { height: 52, backgroundColor: c.surfaceSecondary, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }, guestText: { color: c.onSurface, fontSize: 16, fontWeight: '500' }, offline: { minHeight: 44, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' }, offlineText: { color: c.secondaryText, fontSize: 14 }, footnote: { color: c.secondaryText, fontSize: 11, lineHeight: 16, textAlign: 'center', paddingHorizontal: 10, marginTop: 4 }, pressed: { opacity: .7 } }));
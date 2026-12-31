import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme } from '@/src/theme';
import { Icon, Notice, ScreenHeader } from '@/src/components/ui';

export default function MicrophoneScreen() {
  const s = useStyles(); const { colors } = useTheme(); const router = useRouter(); const insets = useSafeAreaInsets();
  const [permission, setPermission] = useState<Awaited<ReturnType<typeof getRecordingPermissionsAsync>> | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const appName = Constants.executionEnvironment === ExecutionEnvironment.StoreClient ? 'Expo Go' : 'BLKgrid';
  const check = useCallback(async () => { try { setPermission(await getRecordingPermissionsAsync()); } catch { setError('Microphone permissions are unavailable in this build or browser. You can keep typing.'); } }, []);
  useEffect(() => { let alive = true; queueMicrotask(() => { if (alive) void check(); }); const sub = AppState.addEventListener('change', state => { if (state === 'active') void check(); }); return () => { alive = false; sub.remove(); }; }, [check]);
  const allow = async () => {
    if (busy) return; setBusy(true); setError('');
    try { setPermission(await requestRecordingPermissionsAsync()); }
    catch { setError('The permission prompt could not open. An older installed build may not include microphone access; use the updated iPhone build. In a browser, check this site’s microphone permissions.'); }
    finally { setBusy(false); }
  };
  const blocked = permission && !permission.granted && !permission.canAskAgain;
  return <View testID="microphone-screen" style={s.root}><ScreenHeader testID="microphone" title="Microphone" top={insets.top} onBack={() => router.back()} /><ScrollView contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 32 }]}>
    <View style={s.symbol}><Icon name="mic-outline" sf="mic" size={36} /></View><Text testID="microphone-heading" style={s.title}>Your voice. Your permission.</Text>
    <Text testID="microphone-purpose" style={s.body}>Allow the microphone to speak to your AI. Offline recognition stays on your phone; cloud recognition sends audio to OpenAI using your key. This screen only manages permission—it does not record.</Text>
    <View style={s.card}><Text testID="microphone-status" style={s.status}>{permission?.granted ? 'Microphone allowed' : blocked ? 'Microphone denied' : permission ? 'Permission not yet granted' : 'Checking permission…'}</Text><Text testID="microphone-settings-note" style={s.body}>{Platform.OS === 'web' ? 'Your browser manages microphone access for this site.' : `iOS only shows a microphone switch after ${appName} asks for permission. Tap Allow microphone here first. Return here after changing Settings to check again.`}</Text></View>
    {!!error && <Notice testID="microphone-error" error text={error} />}
    {!permission?.granted && !blocked && <Pressable testID="microphone-request" accessibilityRole="button" disabled={busy} style={s.button} onPress={allow}>{busy ? <ActivityIndicator color={colors.onInk} /> : <Text style={s.buttonText}>Allow microphone</Text>}</Pressable>}
    {blocked && Platform.OS !== 'web' && <Pressable testID="microphone-open-settings" accessibilityRole="button" style={s.button} onPress={() => { Linking.openSettings().catch(() => setError('Settings could not open. Open your phone’s Settings and select this app.')); }}><Text style={s.buttonText}>Open {appName} Settings</Text></Pressable>}
    <Pressable testID="microphone-recheck" accessibilityRole="button" style={s.secondary} onPress={check}><Text style={s.secondaryText}>Check permission again</Text></Pressable>
    <Text testID="microphone-privacy-note" style={s.caption}>You can revoke access in Settings at any time. Voice models and Premium are configured separately; permission is never a purchase requirement.</Text>
  </ScrollView></View>;
}
const useStyles = makeStyles(c => ({ root: { flex: 1, backgroundColor: c.surface }, content: { padding: 24 }, symbol: { width: 76, height: 76, backgroundColor: c.surfaceSecondary, borderRadius: 38, alignItems: 'center', justifyContent: 'center', marginVertical: 20 }, title: { color: c.onSurface, fontSize: 28, lineHeight: 35, fontWeight: '600', letterSpacing: -.5 }, body: { color: c.secondaryText, fontSize: 15, lineHeight: 23, marginTop: 14 }, card: { padding: 20, backgroundColor: c.surfaceSecondary, borderRadius: 22, marginTop: 26 }, status: { color: c.onSurface, fontSize: 18, fontWeight: '600' }, button: { minHeight: 54, borderRadius: 27, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', marginTop: 24 }, buttonText: { color: c.onInk, fontSize: 16, fontWeight: '600' }, secondary: { minHeight: 48, justifyContent: 'center', alignItems: 'center', marginTop: 10 }, secondaryText: { color: c.onSurface, fontSize: 15 }, caption: { color: c.secondaryText, fontSize: 12, lineHeight: 19, marginTop: 20 } }));
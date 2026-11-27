import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme } from '@/src/theme';
import { useAuth } from '@/src/auth/auth-context';
import { usePrefs } from '@/src/state/prefs';
import { useLibrary } from '@/src/local/library';
import { fileSize } from '@/src/local/types';
import { useProviderKeys } from '@/src/cloud-keys';
import { Icon, Notice, ScreenHeader, SectionLabel } from '@/src/components/ui';
import { tap, tapSuccess } from '@/src/haptics';

type Export = { account: Record<string, unknown>; daily_usage: unknown[]; conversations: { title: string; messages: unknown[] }[] };

// Everything BLKgrid holds about you, in one place, with a full export.
export default function DataScreen() {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter();
  const { authFetch, localOnly, user } = useAuth(); const { prefs } = usePrefs(); const library = useLibrary();
  const savedKeys = useProviderKeys(); const [busy, setBusy] = useState(false); const [result, setResult] = useState<{ text: string; error: boolean } | null>(null);
  const cloud = useQuery({ queryKey: ['export', user?.user_id], enabled: !localOnly, staleTime: 0, queryFn: async (): Promise<Export> => { const res = await authFetch('/api/export'); if (!res.ok) throw new Error('Could not load your account data.'); return res.json(); } });
  const exportAll = async () => {
    if (busy) return; setBusy(true); setResult(null); tap();
    try {
      const server = localOnly ? null : (await cloud.refetch({ throwOnError: true })).data;
      const { termsAccepted, termsAcceptedAt, ...settings } = prefs;
      const json = JSON.stringify({ app: 'BLKgrid', exported_at: new Date().toISOString(), cloud_account: server, on_this_device: { settings, api_keys: keys.map(k => ({ provider: k.provider, ends_with: k.last_four })), terms: { version: termsAccepted, accepted_at: termsAcceptedAt }, offline_models: library.models.map(({ name, fileName, size, importedAt }) => ({ name, fileName, size, importedAt })), offline_chats: library.chats } }, null, 2);
      const name = `blkgrid-data-${new Date().toISOString().slice(0, 10)}.json`;
      if (Platform.OS === 'web') { const url = URL.createObjectURL(new Blob([json], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url); setResult({ text: `Your data was downloaded as ${name}.`, error: false }); }
      else {
        const file = new File(Paths.cache, name); if (file.exists) file.delete(); file.create(); file.write(json);
        if (!await Sharing.isAvailableAsync()) throw new Error('Sharing isn’t available on this device.');
        await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: 'Save your BLKgrid data' });
        setResult({ text: 'Your export is ready. Choose “Save to Files” to keep it. The file is not encrypted, so store it somewhere safe.', error: false });
      }
      tapSuccess();
    } catch (e: any) { setResult({ text: e?.message || 'Could not export your data.', error: true }); } finally { setBusy(false); }
  };
  const row = (testID: string, label: string, value: string, where: string, first = false) => <View testID={testID} style={[s.row, !first && s.divider]}><View style={s.flex}><Text style={s.label}>{label}</Text><Text style={s.where}>{where}</Text></View><Text testID={`${testID}-value`} style={s.value}>{value}</Text></View>;
  const data = cloud.data; const messages = data?.conversations.reduce((n, c) => n + c.messages.length, 0) ?? 0; const keys = (savedKeys.data || []).filter(k => k.configured);
  const localMessages = library.chats.reduce((n, c) => n + c.messages.length, 0);
  return <View style={s.root}>
    <ScreenHeader testID="data" title="Your data" onBack={() => router.canGoBack() ? router.back() : router.replace('/chat/new')} top={insets.top} />
    <ScrollView testID="data-screen" contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 40 }]} showsVerticalScrollIndicator={false}>
      <Text style={s.title}>Everything we{'\n'}hold about you.</Text>
      <View style={s.lockRow}><Icon name="lock-closed-outline" sf="lock" size={16} color={colors.secondaryText} /><Text testID="data-encryption-note" style={s.lockText}>Conversation text is encrypted where it is stored, on this phone and on our servers. API keys are encrypted and kept only on this phone.</Text></View>
      {!localOnly && <><SectionLabel testID="data-account-section">With your account</SectionLabel>
        {cloud.isLoading ? <ActivityIndicator testID="data-loading" color={colors.onSurface} style={s.loading} /> : cloud.error ? <Notice testID="data-error" text={cloud.error.message} error /> : <View style={s.group}>
          {row('data-name', 'Name', String(data?.account.name || 'Not provided'), 'From your sign-in provider', true)}
          {row('data-email', 'Email', String(data?.account.email || 'Not provided'), 'From your sign-in provider')}
          {row('data-signin', 'Sign-in method', String(data?.account.auth_provider || 'Unknown'), 'How you signed in')}
          {row('data-cloud-chats', 'Cloud conversations', String(data?.conversations.length ?? 0), `${messages} messages, encrypted`)}
          {row('data-usage', 'Usage records', String(data?.daily_usage.length ?? 0), 'Free messages used per day')}
        </View>}</>}
      <SectionLabel testID="data-device-section">Only on this phone</SectionLabel>
      <View style={s.group}>
        {row('data-local-chats', 'Offline conversations', String(library.chats.length), `${localMessages} messages, encrypted`, true)}
        {!localOnly && row('data-keys', 'API keys', keys.length ? keys.map(k => `${k.label} ····${k.last_four || ''}`).join(', ') : 'None', 'Encrypted in this phone’s keystore; not on our servers')}
        {row('data-models', 'Offline models', String(library.models.length), fileSize(library.models.reduce((n, m) => n + m.size, 0)))}
        {row('data-settings', 'Settings', 'Saved', 'Appearance, sliders and custom instructions')}
      </View>
      <Pressable testID="export-data-button" accessibilityRole="button" disabled={busy} style={({ pressed }) => [s.button, pressed && s.pressed]} onPress={exportAll}>{busy ? <ActivityIndicator color={colors.onInk} /> : <><Icon name="download-outline" sf="square.and.arrow.up" size={18} color={colors.onInk} /><Text style={s.buttonText}>Export all my data</Text></>}</Pressable>
      {result && <Notice testID="export-result" text={result.text} error={result.error} />}
      <Text style={s.help}>The export is a single file with your account details, every conversation and message, and your settings. Model files and full API keys are not included. To delete a conversation, use the menu. To delete your account, go to Settings and choose Delete account.</Text>
      <Pressable testID="data-privacy-link" accessibilityRole="link" style={s.link} onPress={() => router.push('/legal/privacy')}><Text style={s.linkText}>Read the Privacy Policy</Text></Pressable>
    </ScrollView>
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, flex: { flex: 1 }, content: { paddingHorizontal: 20, paddingTop: 20 },
  title: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -1.2, color: c.onSurface, paddingHorizontal: 4 },
  lockRow: { flexDirection: 'row', gap: 10, marginTop: 14, paddingHorizontal: 4 }, lockText: { flex: 1, color: c.secondaryText, fontSize: 14, lineHeight: 21 },
  group: { backgroundColor: c.surfaceSecondary, borderRadius: 24, overflow: 'hidden' }, row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingHorizontal: 18, paddingVertical: 12 }, divider: { borderTopWidth: 1, borderTopColor: c.subtleBorder },
  label: { color: c.onSurface, fontSize: 16, fontWeight: '400' }, where: { color: c.secondaryText, fontSize: 12, marginTop: 3 }, value: { color: c.onSurface, fontSize: 14, maxWidth: '48%', textAlign: 'right' },
  button: { height: 56, borderRadius: 28, backgroundColor: c.ink, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', marginTop: 28 }, buttonText: { color: c.onInk, fontSize: 16, fontWeight: '600' },
  help: { fontSize: 13, lineHeight: 20, color: c.secondaryText, marginTop: 14, paddingHorizontal: 4 }, link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }, linkText: { color: c.onSurface, fontSize: 14, textDecorationLine: 'underline' }, loading: { marginVertical: 30 }, pressed: { opacity: .65 },
}));

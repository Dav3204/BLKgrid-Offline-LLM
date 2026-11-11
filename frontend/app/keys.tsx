import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/src/auth/auth-context';
import { useProviderKeys, Provider, providerDetails } from '@/src/cloud-keys';
import { makeStyles, useTheme } from '@/src/theme';
import { Icon, IconButton, Notice, SectionLabel } from '@/src/components/ui';
import { Sheet } from '@/src/components/sheet';

export default function CloudKeysScreen() {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter(); const qc = useQueryClient();
  const { localOnly, user, authFetch, signOut } = useAuth(); const { data, isLoading, error: loadError, refetch } = useProviderKeys();
  const [provider, setProvider] = useState<Provider | null>(null); const [key, setKey] = useState(''); const [busy, setBusy] = useState(false); const [confirmRemove, setConfirmRemove] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const active = data?.find(p => p.provider === provider);
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/(tabs)/settings');
  const close = () => { if (busy) return; setProvider(null); setKey(''); setError(''); setConfirmRemove(false); };
  const refresh = async () => { await Promise.all([qc.invalidateQueries({ queryKey: ['models'] }), qc.invalidateQueries({ queryKey: ['provider-keys'] })]); };
  const submit = async (remove = false) => {
    if (!provider || busy) return; setBusy(true); setError('');
    try {
      const res = await authFetch(`/api/provider-keys/${provider}`, { method: remove ? 'DELETE' : 'PUT', ...(!remove && { body: JSON.stringify({ api_key: key.trim() }) }) });
      const result = await res.json(); if (!res.ok) throw new Error(typeof result.detail === 'string' ? result.detail : 'Enter a valid API key without spaces.');
      setKey(''); setProvider(null); setConfirmRemove(false);
      setNotice(remove ? `${providerDetails[provider].label} key removed. Its cloud models are now disabled.` : `${providerDetails[provider].label} key saved securely. ${result.verified ? 'The provider accepted your key.' : 'It will be checked on your first request.'}`);
      await refresh();
    } catch (e: any) { setError(e.message || 'Could not save this key.'); } finally { setBusy(false); }
  };
  return <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <View style={[s.header, { paddingTop: insets.top + 8 }]}><IconButton testID="keys-back-button" icon="chevron-back" sf="chevron.left" label="Back" onPress={goBack} /><Text style={s.headerText}>Cloud API Keys</Text><View style={s.headerSpace} /></View>
    <ScrollView testID="cloud-keys-screen" contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
      <Text testID="cloud-keys-title" style={s.title}>Your keys.{ '\n' }Your cloud.</Text><Text testID="cloud-keys-description" style={s.description}>Connect the providers you choose. No key, no cloud requests. On-device models always work without a key.</Text>
      {localOnly ? <><Notice testID="keys-signin-required" text="You’re in on-device mode. Sign in to save encrypted keys with your account and use them across devices." /><Pressable testID="keys-signin-button" style={s.primary} onPress={() => signOut().catch(() => setError('Could not open sign-in.'))}><Text style={s.primaryText}>Sign In to Add Keys</Text></Pressable></> : <>
        {user?.auth_provider === 'guest' && <Notice testID="guest-keys-notice" text="Guest keys belong to this session and expire after 7 days. To access your keys across devices, sign in with Google or Apple." />}
        <SectionLabel testID="key-provider-heading">Connected providers</SectionLabel>
        {isLoading ? <ActivityIndicator testID="keys-loading" color={colors.brandPrimary} /> : loadError ? <><Notice testID="keys-load-error" text={loadError.message} error /><Pressable testID="keys-retry-button" style={s.secondary} onPress={() => refetch()}><Text style={s.linkText}>Try again</Text></Pressable></> : <View style={s.group}>{data?.map((row, index) => <Pressable key={row.provider} testID={`provider-key-${row.provider}`} style={[s.row, index > 0 && s.divider]} onPress={() => { setProvider(row.provider); setError(''); setNotice(''); setKey(''); setConfirmRemove(false); }}><View style={s.keyIcon}><Icon name={row.configured ? 'key-outline' : 'lock-closed-outline'} sf={row.configured ? 'key' : 'lock'} size={20} color={colors.secondaryText} /></View><View style={s.body}><Text style={s.providerName}>{row.label}</Text><Text style={s.providerModels}>{providerDetails[row.provider].models}</Text><Text testID={`key-status-${row.provider}`} style={s.keyStatus}>{row.configured ? `•••• ${row.last_four} · ${row.verified ? 'Key checked' : 'Saved, not checked'}` : 'No key · Models disabled'}</Text></View><Text style={s.actionText}>{row.configured ? 'Manage' : 'Add'}</Text></Pressable>)}</View>}
        {!!notice && <Notice testID="keys-success" text={notice} />}
        <SectionLabel testID="keys-privacy-heading">Private by default</SectionLabel><Text testID="keys-privacy-note" style={s.privacy}>Keys are encrypted on the server and are never shown again after saving. They’re sent only to the matching provider when needed. Provider usage is billed to your account. A successful key check doesn’t guarantee access to every model.</Text>
      </>}
      {!provider && !!error && <Notice testID="keys-screen-error" text={error} error />}
    </ScrollView>
    <Sheet testID="provider-key-sheet" visible={!!provider} title={confirmRemove ? 'Remove this key?' : `${provider ? providerDetails[provider].label : ''} API key`} onClose={close}>
      {confirmRemove ? <><Text testID="remove-key-warning" style={s.description}>This disables this provider’s cloud models for your account. Your conversations stay saved. A request already in progress may still finish.</Text><Pressable testID="confirm-remove-key" disabled={busy} style={s.danger} onPress={() => submit(true)}>{busy ? <ActivityIndicator color={colors.error} /> : <Text style={s.dangerText}>Remove Key</Text>}</Pressable></> : <>
        <Text testID="key-entry-help" style={s.privacy}>{active?.configured ? 'Enter a new key to replace the saved one. Your existing key stays active if the new key check fails.' : 'Add your own provider API key. It is encrypted with your account, not stored in this app’s preferences.'}</Text>
        <TextInput testID="provider-api-key-input" style={s.input} value={key} onChangeText={setKey} secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" importantForAutofill="no" editable={!busy} placeholder="Enter your API key" placeholderTextColor={colors.muted} maxLength={4096} accessibilityLabel="Provider API key" />
        <Text testID="key-verification-note" style={s.caption}>{provider === 'perplexity' ? 'Perplexity keys are checked on first use; saving does not make a paid test request.' : 'We check your key with a read-only provider request. No text or images are generated.'}</Text>
        <Pressable testID="save-provider-key" disabled={key.trim().length < 16 || busy} style={[s.primary, (key.trim().length < 16 || busy) && s.disabled]} onPress={() => submit(false)}>{busy ? <ActivityIndicator color={colors.onInk} /> : <Text style={s.primaryText}>{provider === 'perplexity' ? 'Save Key' : 'Save & Check Key'}</Text>}</Pressable>
        {active?.configured && <Pressable testID="remove-provider-key" disabled={busy} style={s.danger} onPress={() => { setConfirmRemove(true); setKey(''); setError(''); }}><Text style={s.dangerText}>Remove Key</Text></Pressable>}
      </>}
      {!!error && <Notice testID="key-save-error" text={error} error />}
    </Sheet>
  </KeyboardAvoidingView>;
}
const useStyles = makeStyles(c => ({ root: { flex: 1, backgroundColor: c.background }, header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingBottom: 12 }, headerText: { flex: 1, textAlign: 'center', color: c.onSurface, fontSize: 16, fontWeight: '600' }, headerSpace: { width: 44 }, content: { paddingHorizontal: 22, paddingTop: 24 }, title: { fontSize: 36, lineHeight: 42, fontWeight: '700', letterSpacing: -1.3, color: c.onSurface }, description: { fontSize: 15, lineHeight: 23, color: c.secondaryText, marginTop: 14 }, group: { borderRadius: 20, backgroundColor: c.grouped, overflow: 'hidden' }, row: { minHeight: 105, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }, keyIcon: { width: 30, alignItems: 'center' }, body: { flex: 1 }, providerName: { fontSize: 16, fontWeight: '600', color: c.onSurface }, providerModels: { fontSize: 12, color: c.secondaryText, marginTop: 4 }, keyStatus: { fontSize: 11, lineHeight: 16, color: c.secondaryText, marginTop: 6 }, actionText: { fontSize: 13, fontWeight: '600', color: c.brandPrimary }, divider: { borderTopWidth: .5, borderTopColor: c.subtleBorder }, privacy: { color: c.secondaryText, fontSize: 13, lineHeight: 21 }, input: { minHeight: 54, marginTop: 20, padding: 16, backgroundColor: c.surfaceSecondary, color: c.onSurface, borderRadius: 14, fontSize: 16 }, caption: { color: c.secondaryText, fontSize: 11, lineHeight: 17, marginTop: 10 }, primary: { minHeight: 54, marginTop: 20, backgroundColor: c.ink, borderRadius: 16, alignItems: 'center', justifyContent: 'center' }, primaryText: { fontSize: 16, fontWeight: '600', color: c.onInk }, disabled: { opacity: .4 }, danger: { minHeight: 52, marginTop: 10, alignItems: 'center', justifyContent: 'center' }, dangerText: { color: c.error, fontSize: 15 }, secondary: { minHeight: 44, justifyContent: 'center' }, linkText: { color: c.brandPrimary, fontSize: 14 } }));
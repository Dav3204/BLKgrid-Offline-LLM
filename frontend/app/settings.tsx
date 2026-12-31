import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { useRouter } from 'expo-router';
import * as AppleAuthentication from 'expo-apple-authentication';
import { CONTACT_EMAIL } from '@/src/terms';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme } from '@/src/theme';
import { useAuth } from '@/src/auth/auth-context';
import { DEFAULT_PREFS, Prefs, usePrefs } from '@/src/state/prefs';
import { useLibrary } from '@/src/local/library';
import { fileSize } from '@/src/local/types';
import { CONTEXT_SIZES, MAX_THREADS, MEMORY_TIERS, REPLY_LENGTHS, detectedMemoryGb, engineParams, maxContextFor, presets } from '@/src/local/tuning';
import { removeAllProviderKeys } from '@/src/cloud-keys';
import { writeCustomModels } from '@/src/custom-models';
import { Icon, Notice, ScreenHeader, SectionLabel } from '@/src/components/ui';
import { Segments } from '@/src/components/segments';
import { Sheet } from '@/src/components/sheet';
import { enablePush } from '@/src/push';
import { usePlan } from '@/src/plan';
import { tap } from '@/src/haptics';
import { VOICES } from '@/src/voice/speech';

const TunedSlider = Slider as unknown as React.ComponentType<Record<string, unknown>>;
const appearances: Prefs['appearance'][] = ['system', 'dark', 'light'];

export default function SettingsScreen() {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter();
  const { user, signOut, localOnly, useOffline: switchOffline, authFetch } = useAuth(); const [pushNote, setPushNote] = useState(''); const { prefs, setPrefs } = usePrefs(); const library = useLibrary();
  const [sheet, setSheet] = useState<'signout' | 'instructions' | 'clear' | 'delete' | null>(null); const [deleted, setDeleted] = useState<{ appleRevoked: boolean | null } | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [draft, setDraft] = useState(prefs.systemPrompt);
  const engine = engineParams(prefs); const memory = prefs.memoryGb || 8; const detected = detectedMemoryGb(); const { premium, credits, canInvite } = usePlan();
  const locked = (testID: string, label: string, value: string, first = false) => <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`${label}: ${value}. Premium feature`} style={({ pressed }) => [s.row, !first && s.divider, pressed && s.pressed]} onPress={() => router.push('/paywall')}><Text style={s.rowLabel}>{label}</Text><Text style={s.value}>{value}</Text><Icon name="lock-closed-outline" sf="lock" size={14} color={colors.muted} /></Pressable>;
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/chat/new');
  const exit = async () => { setBusy(true); try { if (user && !localOnly) { await removeAllProviderKeys(user.user_id); await writeCustomModels(user.user_id, []).catch(() => {}); } await signOut(); } catch { setError('Could not sign out. Please try again.'); } finally { setBusy(false); setSheet(null); } };
  // Erases the account on the server. Apple accounts confirm with Apple first so that sign-in can be revoked.
  const deleteAccount = async () => {
    if (busy || !user) return; setBusy(true); setError('');
    try {
      let apple = {};
      if (user.auth_provider === 'apple' && Platform.OS === 'ios') {
        const cred = await AppleAuthentication.signInAsync({});
        apple = { apple_identity_token: cred.identityToken, apple_authorization_code: cred.authorizationCode };
      }
      const res = await authFetch('/api/account/delete', { method: 'POST', body: JSON.stringify(apple) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Your account could not be deleted. Please try again.');
      await removeAllProviderKeys(user.user_id).catch(() => {}); await writeCustomModels(user.user_id, []).catch(() => {});
      setPrefs({ notifications: false, pendingInvite: null }); setDeleted({ appleRevoked: data.apple_revoked ?? null });
    } catch (e: any) { if (e?.code !== 'ERR_REQUEST_CANCELED') setError(e?.message || 'Your account could not be deleted. Please try again.'); } finally { setBusy(false); }
  };
  const closeDelete = () => { if (busy) return; setSheet(null); if (deleted) { setDeleted(null); void signOut(); } };
  const clearChats = async () => { setBusy(true); try { for (const chat of [...library.chats]) await library.removeChat(chat.id); } catch { setError('Could not delete every chat. Please try again.'); } finally { setBusy(false); setSheet(null); } };
  const link = (testID: string, label: string, value: string, onPress: () => void, first = false) => <Pressable testID={testID} accessibilityRole="button" style={({ pressed }) => [s.row, !first && s.divider, pressed && s.pressed]} onPress={onPress}><Text style={s.rowLabel}>{label}</Text><Text testID={`${testID}-value`} style={s.value} numberOfLines={1}>{value}</Text><Icon name="chevron-forward" sf="chevron.right" size={13} color={colors.muted} /></Pressable>;
  const webSwitch = Platform.OS === 'web' ? { activeThumbColor: colors.onInk, activeTrackColor: colors.ink } as object : {};
  // The switch sits in its own fixed box so a long label wraps beside it instead of pushing it out of the row.
  const switchRow = (testID: string, label: string, value: boolean, onChange: (value: boolean) => void, first = false) => <View style={[s.row, s.toggleRow, !first && s.divider]}><Text style={s.rowLabel}>{label}</Text><View style={s.switchBox}><Switch testID={testID} accessibilityLabel={label} value={value} onValueChange={next => { onChange(next); tap(); }} trackColor={{ false: colors.surfaceTertiary, true: colors.ink }} thumbColor={value ? colors.onInk : colors.secondaryText} ios_backgroundColor={colors.surfaceTertiary} {...webSwitch} /></View></View>;
  const toggle = (testID: string, label: string, key: 'haptics' | 'suggestions' | 'backgroundRun' | 'keepLoaded' | 'lockMemory' | 'handsFree', first = false) => switchRow(testID, label, prefs[key], value => setPrefs({ [key]: value }), first);
  const setNotifications = async (on: boolean) => {
    setPushNote('');
    if (!on) { setPrefs({ notifications: false }); return; }
    const state = await enablePush(authFetch, user!.user_id);
    setPrefs({ notifications: state === 'granted' });
    if (state === 'blocked') setPushNote('blocked');
    else if (state === 'denied') setPushNote('Notifications were not allowed, so they stay off.');
    else if (state === 'unavailable') setPushNote('Notifications need the installed app on a real phone. They are not available in this preview or in Expo Go.');
  };
  const slider = (testID: string, label: string, value: number, shown: string, low: string, high: string, range: [number, number, number], onChange: (n: number) => void, first = false) => <View style={[s.sliderRow, !first && s.divider]}>
    <View style={s.sliderTop}><Text style={s.rowLabel}>{label}</Text><Text testID={`${testID}-value`} style={s.value}>{shown}</Text></View>
    <TunedSlider testID={testID} accessibilityLabel={label} style={s.slider} minimumValue={range[0]} maximumValue={range[1]} step={range[2]} value={value} onValueChange={(n: number) => onChange(Math.round(n * 100) / 100)} minimumTrackTintColor={colors.ink} maximumTrackTintColor={colors.surfaceTertiary} thumbTintColor={colors.ink} />
    <View style={s.sliderTop}><Text style={s.end}>{low}</Text><Text style={s.end}>{high}</Text></View>
  </View>;
  return <View style={s.root}>
    <ScreenHeader testID="settings" title="Settings" onBack={goBack} top={insets.top} />
    <ScrollView testID="settings-screen" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 40 }]}>
      <View style={s.profile}><View style={s.avatar}><Text style={s.avatarText}>{(user?.name || 'G').slice(0, 1).toUpperCase()}</Text></View><Text testID="account-name" style={s.accountName}>{user?.name || 'Guest'}</Text><Text testID="account-provider" style={s.accountDetail}>{localOnly ? 'On-device only' : user?.email || 'Guest session'}</Text></View>

      <View style={s.group}>{link('settings-plan', 'Plan', premium ? 'Premium' : credits ? `Free · ${credits.remaining} of ${credits.free_limit} left today` : 'Free', () => router.push('/paywall'), true)}</View>

      <SectionLabel testID="personalisation-section">Personalisation</SectionLabel><View style={s.group}>
        {link('settings-instructions', 'Custom instructions', prefs.systemPrompt ? 'On' : 'Off', () => { setDraft(prefs.systemPrompt); setSheet('instructions'); }, true)}
        <View style={[s.stack, s.divider]}><Text style={s.rowLabel}>Appearance</Text><Segments testID="appearance-segments" values={['System', 'Dark', 'Light']} index={appearances.indexOf(prefs.appearance)} onChange={n => setPrefs({ appearance: appearances[n] })} /></View>
        <View style={[s.stack, s.divider]}><Text style={s.rowLabel}>Text size</Text><Segments testID="text-size-segments" values={['Small', 'Default', 'Large']} index={prefs.textSize} onChange={n => setPrefs({ textSize: n as Prefs['textSize'] })} /></View>
        {toggle('haptics-switch', 'Haptic feedback', 'haptics')}
        {toggle('suggestions-switch', 'Suggestions on new chats', 'suggestions')}
        {!localOnly && switchRow('notifications-switch', 'Notifications', prefs.notifications, value => { void setNotifications(value); })}
      </View>
      {!localOnly && <Text testID="notifications-help" style={s.caption}>Get a notification when a cloud reply finishes after you leave the app, or when a model download completes.</Text>}
      {pushNote === 'blocked' ? <View testID="notifications-blocked"><Notice testID="notifications-note" text="Notifications are turned off for BLKgrid in your phone’s settings." /><Pressable testID="notifications-open-settings" accessibilityRole="button" style={s.settingsButton} onPress={() => { Linking.openSettings().catch(() => {}); }}><Text style={s.settingsButtonText}>Open Settings</Text></Pressable></View> : !!pushNote && <Notice testID="notifications-note" text={pushNote} />}

      <SectionLabel testID="generation-section">Answers</SectionLabel><View style={s.group}>
        {!premium ? locked('creativity-locked', 'Creativity', 'Balanced', true) : slider('creativity-slider', 'Creativity', prefs.temperature, prefs.temperature < 0.5 ? 'Focused' : prefs.temperature > 1.2 ? 'Creative' : 'Balanced', 'Precise', 'Imaginative', [0, 2, 0.1], temperature => setPrefs({ temperature }), true)}
        {!premium ? locked('speed-locked', 'Speed', 'Slow') : slider('speed-slider', 'Speed', prefs.speed, ['Thorough', 'Balanced', 'Fast'][prefs.speed > 66 ? 2 : prefs.speed > 33 ? 1 : 0], 'More thorough', 'Faster', [0, 100, 5], speed => setPrefs({ speed }))}
      </View>
      <Text testID="answers-help" style={s.caption}>{premium ? `Creativity applies to on-device, Claude, Gemini and Perplexity models; OpenAI models set their own. Faster keeps less of the conversation in mind (${engine.history} messages).` : 'The Free plan uses fixed settings. Premium unlocks these controls.'}</Text>

      <SectionLabel testID="voice-section">Voice</SectionLabel><View style={s.group}>
        {link('settings-microphone', 'Microphone access', 'Allow or check permission', () => router.push('/microphone'), true)}
        <View style={s.stack}><Text style={s.rowLabel}>Speaking voice</Text><Segments testID="voice-segments" values={['Alloy', 'Ash', 'Coral', 'Sage']} index={VOICES.indexOf(prefs.voice)} onChange={n => setPrefs({ voice: VOICES[n] })} /></View>
        <View style={s.stack}><Text testID="voice-speed-label" style={s.rowLabel}>Speaking speed</Text><Segments testID="voice-speed-segments" values={['1×', '1.15×', '1.3×', '1.5×']} index={[1, 1.15, 1.3, 1.5].indexOf(prefs.voiceSpeed)} onChange={n => setPrefs({ voiceSpeed: ([1, 1.15, 1.3, 1.5] as const)[n] })} /></View>
        <View style={s.stack}><Text testID="voice-pause-label" style={s.rowLabel}>Pause before sending</Text><Segments testID="voice-pause-segments" values={['Quick', 'Balanced', 'Patient']} index={[550, 900, 1400].indexOf(prefs.voicePause)} onChange={n => setPrefs({ voicePause: ([550, 900, 1400] as const)[n] })} /></View>
        {toggle('hands-free-switch', 'Send when I stop talking', 'handsFree')}
        {link('settings-offline-voice', 'Offline voice', 'Hear and speak on this phone', () => router.push('/voice'))}
      </View>
      <Text testID="voice-help" style={s.caption}>Voice conversations and Read aloud are part of Premium. They run on offline voice models on this phone, or on your own OpenAI API key, which OpenAI bills you for. The speaking voice above applies to OpenAI. Recordings are turned into text and are not saved. The voice is AI-generated.</Text>

      <SectionLabel testID="engine-section">On-device engine</SectionLabel>
      {!premium ? <><View style={s.group}>
        {locked('cpu-locked', 'CPU power', 'Standard', true)}{locked('performance-locked', 'Performance', 'Standard')}{locked('memory-locked', 'Phone memory and model size', 'Standard')}{locked('context-locked', 'Conversation memory', 'Standard')}{locked('background-locked', 'Run in background', 'Off')}
      </View><Text testID="engine-help" style={s.caption}>Engine controls are part of Premium. Tap any row to see plans.</Text></> : <>
        <Text style={s.caption}>Quick setup</Text>
        <Segments testID="preset-segments" values={['Battery saver', 'Balanced', 'Maximum']} index={(['saver', 'balanced', 'max'] as const).findIndex(id => { const p = presets[id](memory); return p.cpuPower === prefs.cpuPower && p.performance === prefs.performance && p.contextSize === prefs.contextSize && p.replyLength === prefs.replyLength; })} onChange={n => setPrefs(presets[(['saver', 'balanced', 'max'] as const)[n]](memory))} />
        <Text testID="preset-help" style={s.caption}>Maximum uses every thread, full graphics acceleration and the largest memory window your phone allows, for the fastest replies on the newest Pro phones. It uses more battery and the phone will get warm.</Text>
        <View style={[s.group, s.spaced]}>
          <View style={s.stack}><View style={s.sliderTop}><Text style={s.rowLabel}>Phone memory</Text><Text testID="memory-value" style={s.value}>{detected ? `Detected ${detected >= 16 ? '14 GB+' : `${detected} GB`}` : 'Not detected'}</Text></View><Segments testID="memory-segments" values={['4 GB', '8 GB', '12 GB', '14 GB+']} index={MEMORY_TIERS.indexOf(memory)} onChange={n => setPrefs({ memoryGb: MEMORY_TIERS[n], contextSize: Math.min(prefs.contextSize, maxContextFor(MEMORY_TIERS[n])) })} /></View>
          {slider('cpu-slider', 'CPU power', prefs.cpuPower, `${engine.threads} of ${MAX_THREADS} threads`, 'Cooler, slower', 'Hotter, faster', [10, 100, 10], cpuPower => setPrefs({ cpuPower }))}
          {slider('performance-slider', 'Performance', prefs.performance, ['Battery saver', 'Balanced', 'Maximum'][prefs.performance > 66 ? 2 : prefs.performance > 33 ? 1 : 0], 'Saves battery', 'Full power', [0, 100, 5], performance => setPrefs({ performance }))}
          <View style={[s.stack, s.divider]}><View style={s.sliderTop}><Text style={s.rowLabel}>Conversation memory</Text><Text testID="context-value" style={s.value}>{engine.context.toLocaleString()} tokens</Text></View><Segments testID="context-segments" values={['Short', 'Medium', 'Long', 'Maximum']} index={CONTEXT_SIZES.indexOf(engine.context)} onChange={n => setPrefs({ contextSize: Math.min(CONTEXT_SIZES[n], maxContextFor(memory)) })} /></View>
          <View style={[s.stack, s.divider]}><View style={s.sliderTop}><Text style={s.rowLabel}>Longest reply</Text><Text testID="reply-value" style={s.value}>{prefs.replyLength.toLocaleString()} tokens</Text></View><Segments testID="reply-segments" values={['Brief', 'Short', 'Medium', 'Long', 'Very long']} index={REPLY_LENGTHS.indexOf(prefs.replyLength)} onChange={n => setPrefs({ replyLength: REPLY_LENGTHS[n] })} /></View>
          {slider('focus-slider', 'Word choice', prefs.focus, prefs.focus < 0.7 ? 'Safe' : prefs.focus > 0.95 ? 'Wide' : 'Varied', 'Predictable', 'Varied', [0.5, 1, 0.05], focus => setPrefs({ focus }))}
          {slider('repeat-slider', 'Avoid repeating', prefs.repeatPenalty, prefs.repeatPenalty <= 1 ? 'Off' : prefs.repeatPenalty > 1.2 ? 'Strong' : 'Normal', 'Off', 'Strong', [1, 1.5, 0.05], repeatPenalty => setPrefs({ repeatPenalty }))}
          {toggle('keep-loaded-switch', 'Keep model ready between replies', 'keepLoaded')}
          {toggle('lock-memory-switch', 'Hold model in memory', 'lockMemory')}
          {toggle('background-switch', 'Run in background', 'backgroundRun')}
        </View>
        <Text testID="engine-help" style={s.caption}>These apply to offline models in the installed app. Phone memory decides which models are suggested and how large Conversation memory can go; choose 14 GB+ only if your phone really has it. Using more threads than your phone has fast cores can be slower. Keeping the model ready makes the next reply start sooner but uses memory. With Run in background off, an offline reply stops when you leave the app. Cloud replies always finish on the server.</Text>
        <Pressable testID="reset-tuning" accessibilityRole="button" style={s.reset} onPress={() => { tap(); setPrefs({ temperature: DEFAULT_PREFS.temperature, focus: DEFAULT_PREFS.focus, repeatPenalty: DEFAULT_PREFS.repeatPenalty, lockMemory: false, backgroundRun: false, ...presets.balanced(memory) }); }}><Text style={s.resetText}>Reset to recommended</Text></Pressable>
      </>}

      <SectionLabel testID="data-section">Models and data</SectionLabel><View style={s.group}>
        {link('settings-memory', 'Memory', 'Remember, review and forget', () => router.push('/memory'), true)}
        {link('settings-browser', 'Browse & websites', 'Search and saved sites', () => router.push('/browser'))}
        {link('settings-cloud-keys-button', 'Cloud API keys', '', () => router.push('/keys'))}
        {link('settings-model-button', 'Offline models', library.models.length ? `${library.models.length} · ${fileSize(library.models.reduce((sum, m) => sum + m.size, 0))}` : 'None', () => router.push('/library'))}
        {link('settings-find-model', 'Find my model', '', () => router.push('/onboarding'))}
        {canInvite && Platform.OS !== 'ios' && link('settings-invite', 'Invite a friend', '', () => router.push('/invite'))}
        {link('settings-import', 'Import chats', 'ChatGPT, Claude, Gemini, Grok', () => router.push('/import'))}
        {link('settings-data', 'Your data and export', '', () => router.push('/data'))}
        {link('settings-clear-local', 'Delete on-device chats', String(library.chats.length), () => library.chats.length && setSheet('clear'))}
      </View>
      <Text testID="privacy-explanation" style={s.caption}>Model files, on-device chats and your API keys stay on this phone, encrypted. Cloud chats are stored encrypted with your account.</Text>

      <View style={[s.group, s.account]}>
        {!localOnly && <Pressable testID="switch-offline-mode" accessibilityRole="button" style={s.row} onPress={() => switchOffline().catch(() => setError('Could not switch modes.'))}><Text style={s.rowLabel}>Use on-device only</Text></Pressable>}
        <Pressable testID="sign-out-button" accessibilityRole="button" style={[s.row, !localOnly && s.divider]} onPress={() => setSheet('signout')}><Text style={s.rowLabel}>{localOnly ? 'Sign in for cloud features' : 'Sign out'}</Text></Pressable>
        {!localOnly && <Pressable testID="delete-account-button" accessibilityRole="button" style={[s.row, s.divider]} onPress={() => { setError(''); setSheet('delete'); }}><Text style={[s.rowLabel, { color: colors.error }]}>Delete account</Text></Pressable>}
      </View>
      <View style={[s.group, s.account]}>{link('settings-contact', 'Contact support', CONTACT_EMAIL, () => { Linking.openURL(`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('BLKgrid support')}`).catch(() => setError(`No mail app is set up. Email us at ${CONTACT_EMAIL}.`)); }, true)}</View>
      <View style={[s.group, s.account]}>{link('settings-terms', 'Terms of Service', '', () => router.push('/terms'), true)}{link('settings-privacy', 'Privacy Policy', '', () => router.push('/legal/privacy'))}{link('settings-cookies', 'Cookie Policy', '', () => router.push('/legal/cookies'))}{link('settings-billing', 'Billing and refunds', '', () => router.push('/legal/billing'))}{link('settings-children', 'Children and teens', '', () => router.push('/legal/children'))}</View>
      {!!error && <Notice testID="settings-error" text={error} error />}
      <Text testID="app-version" style={s.version}>BLKgrid 1.0</Text>
    </ScrollView>
    <Sheet testID="signout-sheet" visible={sheet === 'signout'} title={localOnly ? 'Connect your account' : 'Sign out?'} onClose={() => !busy && setSheet(null)}><Text testID="signout-warning" style={s.sheetText}>{localOnly ? 'Your local library stays on this device. Continue to sign-in options for cloud features.' : user?.auth_provider === 'guest' ? 'Guest history cannot be recovered after signing out. Imported models and local chats will remain on this device.' : 'Your cloud history will be here when you sign in again. API keys saved on this phone are removed; model files and offline chats stay.'}</Text><Pressable testID="confirm-signout-button" disabled={busy} style={s.confirm} onPress={exit}>{busy ? <ActivityIndicator color={colors.onInk} /> : <Text style={s.confirmLabel}>{localOnly ? 'Continue to Sign In' : 'Sign Out'}</Text>}</Pressable></Sheet>
    <Sheet testID="delete-account-sheet" visible={sheet === 'delete'} title={deleted ? 'Account deleted' : 'Delete your account?'} onClose={closeDelete}>
      {deleted ? <><Text testID="delete-account-done" style={s.sheetText}>Your account and everything stored with it have been erased.{deleted.appleRevoked === false ? ' To finish removing Sign in with Apple, open your iPhone’s Settings, tap your name, then Sign in with Apple, choose BLKgrid and tap Stop Using Apple ID.' : ''}</Text><Pressable testID="delete-account-finish" accessibilityRole="button" style={s.confirm} onPress={closeDelete}><Text style={s.confirmLabel}>Done</Text></Pressable></>
        : <><Text testID="delete-account-warning" style={s.sheetText}>This permanently erases your account, every cloud conversation and message, generated pictures stored with your account, your usage history and your sign-in sessions. It can’t be undone.{'\n\n'}An App Store subscription is not cancelled by this: cancel it in your App Store account settings. Chats and models stored only on this phone stay until you delete them or the app.{user?.auth_provider === 'apple' && Platform.OS === 'ios' ? '\n\nApple will ask you to confirm, so your Sign in with Apple link can be removed.' : ''}</Text>
          {!!error && <Notice testID="delete-account-error" text={error} error />}
          <Pressable testID="confirm-delete-account" accessibilityRole="button" disabled={busy} style={s.danger} onPress={deleteAccount}>{busy ? <ActivityIndicator color={colors.error} /> : <Text style={s.dangerText}>Delete Account Permanently</Text>}</Pressable>
          <Pressable testID="cancel-delete-account" accessibilityRole="button" disabled={busy} style={s.danger} onPress={closeDelete}><Text style={[s.dangerText, { color: colors.onSurface }]}>Cancel</Text></Pressable></>}
    </Sheet>
    <Sheet testID="clear-sheet" visible={sheet === 'clear'} title="Delete on-device chats?" onClose={() => !busy && setSheet(null)}><Text style={s.sheetText}>This permanently deletes {library.chats.length} chat{library.chats.length === 1 ? '' : 's'} stored on this phone. Your model files and cloud chats are kept.</Text><Pressable testID="confirm-clear-local" disabled={busy} style={s.danger} onPress={clearChats}>{busy ? <ActivityIndicator color={colors.error} /> : <Text style={s.dangerText}>Delete chats</Text>}</Pressable></Sheet>
    <Sheet testID="instructions-sheet" visible={sheet === 'instructions'} title="Custom instructions" onClose={() => setSheet(null)}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}><Text style={s.sheetText}>Tell your assistant how to respond. This is added to every chat.</Text><TextInput testID="system-prompt-input" style={s.input} multiline maxLength={4000} placeholder="For example: keep answers short and use British spelling." placeholderTextColor={colors.muted} value={draft} onChangeText={setDraft} /><Pressable testID="save-instructions" style={s.confirm} onPress={() => { setPrefs({ systemPrompt: draft.trim() }); setSheet(null); }}><Text style={s.confirmLabel}>Save</Text></Pressable></KeyboardAvoidingView></Sheet>
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, content: { paddingHorizontal: 20 },
  profile: { alignItems: 'center', paddingVertical: 20 }, avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: c.surfaceTertiary, alignItems: 'center', justifyContent: 'center' }, avatarText: { color: c.onSurface, fontSize: 28, fontWeight: '600' }, accountName: { fontSize: 22, color: c.onSurface, fontWeight: '700', letterSpacing: -.5, marginTop: 14 }, accountDetail: { color: c.secondaryText, fontSize: 14, marginTop: 4 },
  group: { backgroundColor: c.surfaceSecondary, borderRadius: 24, overflow: 'hidden' }, account: { marginTop: 32 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 18, gap: 10 }, stack: { paddingHorizontal: 18, paddingVertical: 14, gap: 12 }, divider: { borderTopWidth: 1, borderTopColor: c.subtleBorder },
  rowLabel: { color: c.onSurface, fontSize: 16, flex: 1, fontWeight: '400' }, toggleRow: { paddingVertical: 10 }, switchBox: { flexShrink: 0, minWidth: 56, alignItems: 'flex-end', justifyContent: 'center' }, settingsButton: { height: 48, borderRadius: 24, backgroundColor: c.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }, settingsButtonText: { color: c.onSurface, fontSize: 15, fontWeight: '500' }, value: { color: c.secondaryText, fontSize: 14, maxWidth: '50%' },
  sliderRow: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 14 }, sliderTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, slider: { height: 44, marginHorizontal: Platform.OS === 'android' ? -10 : 0 }, end: { color: c.muted, fontSize: 12 },
  spaced: { marginTop: 14 },
  caption: { fontSize: 13, color: c.secondaryText, lineHeight: 19, paddingHorizontal: 6, marginTop: 10 }, reset: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }, resetText: { color: c.onSurface, fontSize: 14, textDecorationLine: 'underline' },
  version: { color: c.muted, fontSize: 12, textAlign: 'center', marginTop: 28 },
  sheetText: { fontSize: 14, color: c.secondaryText, lineHeight: 21 }, input: { fontSize: 16, color: c.onSurface, lineHeight: 23, minHeight: 120, maxHeight: 220, textAlignVertical: 'top', backgroundColor: c.surfaceTertiary, borderRadius: 18, padding: 16, marginTop: 14, fontWeight: '400' },
  confirm: { height: 54, justifyContent: 'center', alignItems: 'center', backgroundColor: c.ink, borderRadius: 27, marginTop: 18 }, confirmLabel: { color: c.onInk, fontSize: 16, fontWeight: '600' }, danger: { height: 54, justifyContent: 'center', alignItems: 'center', marginTop: 12 }, dangerText: { color: c.error, fontSize: 16, fontWeight: '600' }, pressed: { opacity: .6 },
}));

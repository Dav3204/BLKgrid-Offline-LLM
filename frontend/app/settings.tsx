import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme } from '@/src/theme';
import { useAuth } from '@/src/auth/auth-context';
import { DEFAULT_PREFS, Prefs, usePrefs } from '@/src/state/prefs';
import { useLibrary } from '@/src/local/library';
import { fileSize } from '@/src/local/types';
import { engineParams } from '@/src/local/tuning';
import { Icon, Notice, ScreenHeader, SectionLabel } from '@/src/components/ui';
import { Segments } from '@/src/components/segments';
import { Sheet } from '@/src/components/sheet';
import { tap } from '@/src/haptics';

const TunedSlider = Slider as unknown as React.ComponentType<Record<string, unknown>>;
const appearances: Prefs['appearance'][] = ['system', 'dark', 'light'];

export default function SettingsScreen() {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter();
  const { user, signOut, localOnly, useOffline: switchOffline } = useAuth(); const { prefs, setPrefs } = usePrefs(); const library = useLibrary();
  const [sheet, setSheet] = useState<'signout' | 'instructions' | 'clear' | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [draft, setDraft] = useState(prefs.systemPrompt);
  const engine = engineParams(prefs);
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/chat/new');
  const exit = async () => { setBusy(true); try { await signOut(); } catch { setError('Could not sign out. Please try again.'); } finally { setBusy(false); setSheet(null); } };
  const clearChats = async () => { setBusy(true); try { for (const chat of [...library.chats]) await library.removeChat(chat.id); } catch { setError('Could not delete every chat. Please try again.'); } finally { setBusy(false); setSheet(null); } };
  const link = (testID: string, label: string, value: string, onPress: () => void, first = false) => <Pressable testID={testID} accessibilityRole="button" style={({ pressed }) => [s.row, !first && s.divider, pressed && s.pressed]} onPress={onPress}><Text style={s.rowLabel}>{label}</Text><Text testID={`${testID}-value`} style={s.value} numberOfLines={1}>{value}</Text><Icon name="chevron-forward" sf="chevron.right" size={13} color={colors.muted} /></Pressable>;
  const toggle = (testID: string, label: string, key: 'haptics' | 'suggestions' | 'backgroundRun', first = false) => <View style={[s.row, !first && s.divider]}><Text style={s.rowLabel}>{label}</Text><Switch testID={testID} accessibilityLabel={label} value={prefs[key]} onValueChange={value => { setPrefs({ [key]: value }); tap(); }} trackColor={{ false: colors.surfaceTertiary, true: colors.ink }} thumbColor={prefs[key] ? colors.onInk : colors.secondaryText} ios_backgroundColor={colors.surfaceTertiary} {...(Platform.OS === 'web' ? { activeThumbColor: colors.onInk, activeTrackColor: colors.ink } as object : {})} /></View>;
  const slider = (testID: string, label: string, value: number, shown: string, low: string, high: string, range: [number, number, number], onChange: (n: number) => void, first = false) => <View style={[s.sliderRow, !first && s.divider]}>
    <View style={s.sliderTop}><Text style={s.rowLabel}>{label}</Text><Text testID={`${testID}-value`} style={s.value}>{shown}</Text></View>
    <TunedSlider testID={testID} accessibilityLabel={label} style={s.slider} minimumValue={range[0]} maximumValue={range[1]} step={range[2]} value={value} onValueChange={(n: number) => onChange(Math.round(n * 10) / 10)} minimumTrackTintColor={colors.ink} maximumTrackTintColor={colors.surfaceTertiary} thumbTintColor={colors.ink} />
    <View style={s.sliderTop}><Text style={s.end}>{low}</Text><Text style={s.end}>{high}</Text></View>
  </View>;
  return <View style={s.root}>
    <ScreenHeader testID="settings" title="Settings" onBack={goBack} top={insets.top} />
    <ScrollView testID="settings-screen" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 40 }]}>
      <View style={s.profile}><View style={s.avatar}><Text style={s.avatarText}>{(user?.name || 'G').slice(0, 1).toUpperCase()}</Text></View><Text testID="account-name" style={s.accountName}>{user?.name || 'Guest'}</Text><Text testID="account-provider" style={s.accountDetail}>{localOnly ? 'On-device only' : user?.email || 'Guest session'}</Text></View>

      <SectionLabel testID="personalisation-section">Personalisation</SectionLabel><View style={s.group}>
        {link('settings-instructions', 'Custom instructions', prefs.systemPrompt ? 'On' : 'Off', () => { setDraft(prefs.systemPrompt); setSheet('instructions'); }, true)}
        <View style={[s.stack, s.divider]}><Text style={s.rowLabel}>Appearance</Text><Segments testID="appearance-segments" values={['System', 'Dark', 'Light']} index={appearances.indexOf(prefs.appearance)} onChange={n => setPrefs({ appearance: appearances[n] })} /></View>
        <View style={[s.stack, s.divider]}><Text style={s.rowLabel}>Text size</Text><Segments testID="text-size-segments" values={['Small', 'Default', 'Large']} index={prefs.textSize} onChange={n => setPrefs({ textSize: n as Prefs['textSize'] })} /></View>
        {toggle('haptics-switch', 'Haptic feedback', 'haptics')}
        {toggle('suggestions-switch', 'Suggestions on new chats', 'suggestions')}
      </View>

      <SectionLabel testID="generation-section">Answers</SectionLabel><View style={s.group}>
        {slider('creativity-slider', 'Creativity', prefs.temperature, prefs.temperature < 0.5 ? 'Focused' : prefs.temperature > 1.2 ? 'Creative' : 'Balanced', 'Precise', 'Imaginative', [0, 2, 0.1], temperature => setPrefs({ temperature }), true)}
        {slider('speed-slider', 'Speed', prefs.speed, ['Thorough', 'Balanced', 'Fast'][prefs.speed > 66 ? 2 : prefs.speed > 33 ? 1 : 0], 'More thorough', 'Faster', [0, 100, 5], speed => setPrefs({ speed }))}
      </View>
      <Text testID="answers-help" style={s.caption}>Creativity applies to on-device, Claude, Gemini and Perplexity models; OpenAI models set their own. Faster keeps less of the conversation in mind ({engine.history} messages){'\u00A0'}and shortens on-device replies.</Text>

      <SectionLabel testID="engine-section">On-device engine</SectionLabel><View style={s.group}>
        {slider('cpu-slider', 'CPU power', prefs.cpuPower, `${engine.threads} of 8 threads`, 'Cooler, slower', 'Hotter, faster', [10, 100, 5], cpuPower => setPrefs({ cpuPower }), true)}
        {slider('performance-slider', 'Performance', prefs.performance, ['Battery saver', 'Balanced', 'Maximum'][prefs.performance > 66 ? 2 : prefs.performance > 33 ? 1 : 0], 'Saves battery', 'Full power', [0, 100, 5], performance => setPrefs({ performance }))}
        {toggle('background-switch', 'Keep running in background', 'backgroundRun')}
      </View>
      <Text testID="engine-help" style={s.caption}>These apply to offline models in the installed app. Performance controls graphics acceleration and batch size. With background running off, a reply stops when you leave the app; when on, it continues for as long as your phone allows.</Text>
      <Pressable testID="reset-tuning" accessibilityRole="button" style={s.reset} onPress={() => { tap(); setPrefs({ temperature: DEFAULT_PREFS.temperature, speed: DEFAULT_PREFS.speed, cpuPower: DEFAULT_PREFS.cpuPower, performance: DEFAULT_PREFS.performance, backgroundRun: DEFAULT_PREFS.backgroundRun }); }}><Text style={s.resetText}>Reset to recommended</Text></Pressable>

      <SectionLabel testID="data-section">Models and data</SectionLabel><View style={s.group}>
        {link('settings-cloud-keys-button', 'Cloud API keys', '', () => router.push('/keys'), true)}
        {link('settings-model-button', 'Offline models', library.models.length ? `${library.models.length} · ${fileSize(library.models.reduce((sum, m) => sum + m.size, 0))}` : 'None', () => router.push('/library'))}
        {link('settings-find-model', 'Find my model', '', () => router.push('/onboarding'))}
        {link('settings-clear-local', 'Delete on-device chats', String(library.chats.length), () => library.chats.length && setSheet('clear'))}
      </View>
      <Text testID="privacy-explanation" style={s.caption}>Model files and on-device chats stay in this app on your phone. Cloud chats are stored with your account.</Text>

      <View style={[s.group, s.account]}>
        {!localOnly && <Pressable testID="switch-offline-mode" accessibilityRole="button" style={s.row} onPress={() => switchOffline().catch(() => setError('Could not switch modes.'))}><Text style={s.rowLabel}>Use on-device only</Text></Pressable>}
        <Pressable testID="sign-out-button" accessibilityRole="button" style={[s.row, !localOnly && s.divider]} onPress={() => setSheet('signout')}><Text style={[s.rowLabel, !localOnly && { color: colors.error }]}>{localOnly ? 'Sign in for cloud features' : 'Sign out'}</Text></Pressable>
      </View>
      <View style={[s.group, s.account]}>{link('settings-terms', 'Terms of Service', '', () => router.push('/terms'), true)}</View>
      {!!error && <Notice testID="settings-error" text={error} error />}
      <Text testID="app-version" style={s.version}>BLKgrid 1.0</Text>
    </ScrollView>
    <Sheet testID="signout-sheet" visible={sheet === 'signout'} title={localOnly ? 'Connect your account' : 'Sign out?'} onClose={() => !busy && setSheet(null)}><Text testID="signout-warning" style={s.sheetText}>{localOnly ? 'Your local library stays on this device. Continue to sign-in options for cloud features.' : user?.auth_provider === 'guest' ? 'Guest history cannot be recovered after signing out. Imported models and local chats will remain on this device.' : 'Your cloud history will be here when you sign in again. Local files stay on this device.'}</Text><Pressable testID="confirm-signout-button" disabled={busy} style={s.confirm} onPress={exit}>{busy ? <ActivityIndicator color={colors.onInk} /> : <Text style={s.confirmLabel}>{localOnly ? 'Continue to Sign In' : 'Sign Out'}</Text>}</Pressable></Sheet>
    <Sheet testID="clear-sheet" visible={sheet === 'clear'} title="Delete on-device chats?" onClose={() => !busy && setSheet(null)}><Text style={s.sheetText}>This permanently deletes {library.chats.length} chat{library.chats.length === 1 ? '' : 's'} stored on this phone. Your model files and cloud chats are kept.</Text><Pressable testID="confirm-clear-local" disabled={busy} style={s.danger} onPress={clearChats}>{busy ? <ActivityIndicator color={colors.error} /> : <Text style={s.dangerText}>Delete chats</Text>}</Pressable></Sheet>
    <Sheet testID="instructions-sheet" visible={sheet === 'instructions'} title="Custom instructions" onClose={() => setSheet(null)}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}><Text style={s.sheetText}>Tell your assistant how to respond. This is added to every chat.</Text><TextInput testID="system-prompt-input" style={s.input} multiline maxLength={4000} placeholder="For example: keep answers short and use British spelling." placeholderTextColor={colors.muted} value={draft} onChangeText={setDraft} /><Pressable testID="save-instructions" style={s.confirm} onPress={() => { setPrefs({ systemPrompt: draft.trim() }); setSheet(null); }}><Text style={s.confirmLabel}>Save</Text></Pressable></KeyboardAvoidingView></Sheet>
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, content: { paddingHorizontal: 20 },
  profile: { alignItems: 'center', paddingVertical: 20 }, avatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: c.surfaceTertiary, alignItems: 'center', justifyContent: 'center' }, avatarText: { color: c.onSurface, fontSize: 28, fontWeight: '600' }, accountName: { fontSize: 22, color: c.onSurface, fontWeight: '700', letterSpacing: -.5, marginTop: 14 }, accountDetail: { color: c.secondaryText, fontSize: 14, marginTop: 4 },
  group: { backgroundColor: c.surfaceSecondary, borderRadius: 24, overflow: 'hidden' }, account: { marginTop: 32 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 18, gap: 10 }, stack: { paddingHorizontal: 18, paddingVertical: 14, gap: 12 }, divider: { borderTopWidth: 1, borderTopColor: c.subtleBorder },
  rowLabel: { color: c.onSurface, fontSize: 16, flex: 1, fontWeight: '400' }, value: { color: c.secondaryText, fontSize: 14, maxWidth: '50%' },
  sliderRow: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 14 }, sliderTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, slider: { height: 44, marginHorizontal: Platform.OS === 'android' ? -10 : 0 }, end: { color: c.muted, fontSize: 12 },
  caption: { fontSize: 13, color: c.secondaryText, lineHeight: 19, paddingHorizontal: 6, marginTop: 10 }, reset: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }, resetText: { color: c.onSurface, fontSize: 14, textDecorationLine: 'underline' },
  version: { color: c.muted, fontSize: 12, textAlign: 'center', marginTop: 28 },
  sheetText: { fontSize: 14, color: c.secondaryText, lineHeight: 21 }, input: { fontSize: 16, color: c.onSurface, lineHeight: 23, minHeight: 120, maxHeight: 220, textAlignVertical: 'top', backgroundColor: c.surfaceTertiary, borderRadius: 18, padding: 16, marginTop: 14, fontWeight: '400' },
  confirm: { height: 54, justifyContent: 'center', alignItems: 'center', backgroundColor: c.ink, borderRadius: 27, marginTop: 18 }, confirmLabel: { color: c.onInk, fontSize: 16, fontWeight: '600' }, danger: { height: 54, justifyContent: 'center', alignItems: 'center', marginTop: 12 }, dangerText: { color: c.error, fontSize: 16, fontWeight: '600' }, pressed: { opacity: .6 },
}));

import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { makeStyles, useTheme } from '@/src/theme';
import { Glass, Notice, ScreenHeader, SectionLabel } from '@/src/components/ui';
import { VoiceSlot, useLibrary } from '@/src/local/library';
import { deleteModelFile, downloadModelFile, importModelFile } from '@/src/local/model-files';
import { unloadModel } from '@/src/local/runtime';
import { LocalModel, fileSize } from '@/src/local/types';
import { canHearWithListeningModel, canSpeakOffline, releaseOfflineVoice } from '@/src/voice/offline';
import { usePlan } from '@/src/plan';
import { tapSuccess } from '@/src/haptics';

type Download = { slot: VoiceSlot; url: string; fileName: string; bytes: number };
const hf = (repo: string, file: string) => `https://huggingface.co/${repo}/resolve/main/${file}?download=true`;
// Sizes were checked against the published files.
const LISTEN: Download[] = [{ slot: 'listen', url: hf('ggerganov/whisper.cpp', 'ggml-base-q5_1.bin'), fileName: 'ggml-base-q5_1.bin', bytes: 59707625 }];
const VOICE: Download[] = [
  { slot: 'voice', url: hf('BricksDisplay/OuteTTS-1.0-0.6B-GGUF', 'OuteTTS-1.0-0.6B-Q4_K_M.gguf'), fileName: 'OuteTTS-1.0-0.6B-Q4_K_M.gguf', bytes: 401742176 },
  { slot: 'vocoder', url: hf('BricksDisplay/OuteTTS-1.0-0.6B-GGUF', 'codec-q4_k_m.gguf'), fileName: 'codec-q4_k_m.gguf', bytes: 44615840 },
];
const slots: { slot: VoiceSlot; title: string; body: string }[] = [
  { slot: 'listen', title: 'Listening model', body: 'A small speech-recognition model. It works with any offline chat model.' },
  { slot: 'audio', title: 'Audio file for your chat model', body: 'If your offline chat model understands sound, import its audio companion file (often named “mmproj”). The chat model then listens itself, and the listening model is only a backup.' },
  { slot: 'voice', title: 'Voice model', body: 'A text-to-speech model in GGUF format.' },
  { slot: 'vocoder', title: 'Voice companion file', body: 'The codec file published on the same page as the voice model. Both are needed.' },
];

// Offline voice: the files that let the phone hear and speak without any cloud service.
export default function OfflineVoiceScreen() {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter();
  const library = useLibrary(); const { premium } = usePlan();
  const [busy, setBusy] = useState<VoiceSlot | null>(null); const [message, setMessage] = useState(''); const [failed, setFailed] = useState(false);
  const [progress, setProgress] = useState<{ group: 'listen' | 'voice'; received: number; total: number } | null>(null);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const report = (text: string, fail = false) => { setMessage(text); setFailed(fail); };
  const newId = () => `voice-part-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  // A loaded model keeps its file open, so let go of it before the file changes.
  const place = async (slot: VoiceSlot, model: LocalModel | null) => { await releaseOfflineVoice(); if (slot === 'audio') await unloadModel(); await library.setVoicePart(slot, model); };

  const pick = async (slot: VoiceSlot) => {
    if (busy || progress) return; setBusy(slot); report('');
    let imported: LocalModel | null = null;
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: false, copyToCacheDirectory: false });
      if (result.canceled) return;
      imported = await importModelFile(result.assets[0], newId(), slot === 'listen');
      await place(slot, imported); imported = null; tapSuccess(); report('Added. It stays on this device.');
    } catch (e: any) { if (imported) await deleteModelFile(imported).catch(() => {}); report(e?.message || 'Could not import this file.', true); } finally { setBusy(null); }
  };
  const remove = async (slot: VoiceSlot) => { if (busy || progress) return; setBusy(slot); try { await place(slot, null); report('Removed.'); } catch { report('Could not remove this file.', true); } finally { setBusy(null); } };
  const download = async (group: 'listen' | 'voice', items: Download[]) => {
    if (busy || progress) return; report('');
    const current = new AbortController(); controller.current = current;
    const total = items.reduce((sum, item) => sum + item.bytes, 0); let done = 0; let last = 0;
    setProgress({ group, received: 0, total });
    try {
      for (const item of items) {
        const model = await downloadModelFile(item.url, item.fileName, item.bytes, newId(), received => { const time = Date.now(); if (time - last < 250) return; last = time; setProgress({ group, received: done + received, total }); }, current.signal, item.slot === 'listen');
        await place(item.slot, model); done += item.bytes;
      }
      tapSuccess(); report('Downloaded. It stays on this device.');
    } catch (e: any) { if (!current.signal.aborted) report(/storage|valid|incomplete/i.test(e?.message || '') ? e.message : 'The download didn’t finish. Check your connection, then try again.', true); } finally { setProgress(null); controller.current = null; }
  };
  const downloadRow = (group: 'listen' | 'voice', items: Download[], label: string) => progress?.group === group
    ? <View testID={`voice-download-progress-${group}`} style={s.progressRow}><View style={s.track}><View style={[s.fill, { width: `${Math.min(100, Math.round(progress.received / progress.total * 100))}%` }]} /></View><Text style={s.meta}>{fileSize(progress.received)} of {fileSize(progress.total)}</Text><Pressable testID={`voice-download-cancel-${group}`} accessibilityRole="button" style={s.textButton} onPress={() => controller.current?.abort()}><Text style={s.textButtonLabel}>Cancel</Text></Pressable></View>
    : <Pressable testID={`voice-download-${group}`} accessibilityRole="button" disabled={!!busy || !!progress} style={({ pressed }) => [s.primary, pressed && s.pressed]} onPress={() => { void download(group, items); }}><Text style={s.primaryText}>{label}</Text></Pressable>;
  const card = ({ slot, title, body }: typeof slots[number]) => { const part = library.voice[slot]; return <Glass key={slot} testID={`voice-slot-${slot}`} style={s.card}>
    <Text style={s.name}>{title}</Text><Text style={s.body}>{body}</Text>
    <Text testID={`voice-slot-status-${slot}`} style={s.meta}>{part ? `${part.fileName} · ${fileSize(part.size)} · On this device` : 'Not added yet'}</Text>
    <View style={s.actions}>
      <Pressable testID={`voice-import-${slot}`} accessibilityRole="button" disabled={!!busy || !!progress} style={({ pressed }) => [s.secondary, pressed && s.pressed]} onPress={() => { void pick(slot); }}>{busy === slot ? <ActivityIndicator color={colors.onSurface} /> : <Text style={s.secondaryText}>{part ? 'Replace with a file' : 'Import a file'}</Text>}</Pressable>
      {part && <Pressable testID={`voice-remove-${slot}`} accessibilityRole="button" disabled={!!busy || !!progress} style={s.textButton} onPress={() => { void remove(slot); }}><Text style={[s.textButtonLabel, { color: colors.error }]}>Remove</Text></Pressable>}
    </View>
  </Glass>; };
  return <View style={s.root}>
    <ScreenHeader testID="offline-voice" title="Offline voice" onBack={() => router.back()} top={insets.top} />
    <ScrollView testID="offline-voice-screen" contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 40 }]} showsVerticalScrollIndicator={false}>
      <Text style={s.title}>Talk with no{'\n'}internet.</Text>
      <Text testID="offline-voice-subtitle" style={s.subtitle}>Add models that hear and speak on your phone. Your voice never leaves the device, and no API key is needed.</Text>
      {!premium && <Pressable testID="offline-voice-premium" accessibilityRole="button" onPress={() => router.push('/paywall')}><Notice testID="offline-voice-premium-text" text="Voice is part of Premium. Tap to see plans." /></Pressable>}
      {!canSpeakOffline && <Notice testID="offline-voice-runtime" text="Offline voice runs in the installed phone app. You can add the files here, but a browser or Expo Go can’t use them." />}
      {canSpeakOffline && !canHearWithListeningModel && <Notice testID="offline-voice-android" text="Offline listening is available on iPhone. On this device the voice model can still read answers aloud." />}
      {message ? <Notice testID="offline-voice-feedback" text={message} error={failed} /> : null}
      {premium && <>
        <SectionLabel testID="offline-voice-hear">Hearing you</SectionLabel>
        {downloadRow('listen', LISTEN, 'Download the listening model · 60 MB')}
        {slots.slice(0, 2).map(card)}
        <SectionLabel testID="offline-voice-speak">Speaking</SectionLabel>
        {downloadRow('voice', VOICE, 'Download a voice · 446 MB')}
        {slots.slice(2).map(card)}
        <Pressable testID="offline-voice-find" accessibilityRole="link" style={s.textButton} onPress={() => { Linking.openURL('https://huggingface.co/BricksDisplay').catch(() => report('Could not open the link.', true)); }}><Text style={s.textButtonLabel}>Find other voice models</Text></Pressable>
        <Text testID="offline-voice-help" style={s.help}>Offline voice is used when you chat with an offline model, or when no OpenAI key is saved. Speech is generated on the phone, so it can take a few seconds before each sentence, more on older phones. Voice models share the phone’s memory with your chat model: pair them with a small chat model. The voice is AI-generated.{Platform.OS === 'ios' ? '' : ' Listening offline needs an iPhone.'}</Text>
      </>}
    </ScrollView>
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, content: { paddingHorizontal: 24, paddingTop: 20 },
  title: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -1.2, color: c.onSurface }, subtitle: { fontSize: 16, lineHeight: 24, color: c.secondaryText, marginTop: 10, marginBottom: 16 },
  card: { borderRadius: 26, padding: 18, marginBottom: 10 }, name: { fontSize: 16, fontWeight: '600', color: c.onSurface, letterSpacing: -.3 },
  body: { color: c.onSurface, fontSize: 14, lineHeight: 21, marginTop: 8 }, meta: { fontSize: 13, color: c.secondaryText, marginTop: 8, lineHeight: 18 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  primary: { height: 52, borderRadius: 26, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }, primaryText: { color: c.onInk, fontSize: 15, fontWeight: '600' },
  secondary: { minHeight: 44, borderRadius: 22, paddingHorizontal: 18, backgroundColor: c.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }, secondaryText: { color: c.onSurface, fontSize: 14, fontWeight: '500' },
  textButton: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' }, textButtonLabel: { color: c.onSurface, fontSize: 14, fontWeight: '500' },
  progressRow: { marginBottom: 12 }, track: { height: 6, borderRadius: 3, backgroundColor: c.surfaceSecondary, overflow: 'hidden' }, fill: { height: 6, borderRadius: 3, backgroundColor: c.onSurface },
  help: { fontSize: 13, lineHeight: 20, color: c.secondaryText, marginTop: 12 }, pressed: { opacity: .65 },
}));

import React, { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { makeStyles, useTheme } from '@/src/theme';
import { usePrefs } from '@/src/state/prefs';
import { Glass, Icon, IconButton, Notice, ScreenHeader, SectionLabel } from '@/src/components/ui';
import { Sheet } from '@/src/components/sheet';
import { useLibrary } from '@/src/local/library';
import { importModelFile, deleteModelFile } from '@/src/local/model-files';
import { LocalModel, fileSize } from '@/src/local/types';
import { offlineAvailable, offlineUnavailableReason } from '@/src/local/runtime';
import { FREE_OFFLINE, catalogue } from '@/src/recommend';
import { ModelDownload } from '@/src/components/model-download';
import { usePlan } from '@/src/plan';
import { tap, tapSuccess } from '@/src/haptics';

// Offline models: import downloaded GGUF files and manage the library.
export default function LibraryScreen() {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter();
  const { prefs, setPrefs } = usePrefs(); const library = useLibrary(); const { premium } = usePlan();
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(''); const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<LocalModel | null>(null); const [name, setName] = useState(''); const [confirmDelete, setConfirmDelete] = useState(false);
  const pick_ = prefs.recommendedId ? catalogue[prefs.recommendedId] : null;
  const report = (text: string, fail = false) => { setMessage(text); setFailed(fail); };
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/chat/new');
  const openLink = (url: string) => Linking.openURL(url).catch(() => report('Could not open the link.', true));
  const pick = async () => {
    if (busy) return; setBusy(true); report('');
    let imported: LocalModel | null = null;
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: false, copyToCacheDirectory: false });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (library.models.some(m => m.fileName === asset.name && m.size === asset.size)) throw new Error('This file is already in your library.');
      imported = await importModelFile(asset, `local-model-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
      await library.addModel(imported); setPrefs({ modelId: imported.id, engine: 'on_device' });
      report('Model imported and selected. It stays on this device.'); tapSuccess();
    } catch (e: any) { if (imported) await deleteModelFile(imported).catch(() => {}); report(e.message || 'Could not import this model.', true); } finally { setBusy(false); }
  };
  const saveName = async () => { if (!editing || !name.trim()) return; try { await library.renameModel(editing.id, name.trim()); setEditing(null); } catch { report('Could not save the name.', true); } };
  const remove = async () => { if (!editing || busy) return; setBusy(true); try { await library.removeModel(editing.id); if (prefs.modelId === editing.id) setPrefs({ modelId: 'blk-lite-gpt', engine: 'cloud' }); setEditing(null); report('Model removed. Your local conversations are kept.'); } catch (e: any) { report(e.message, true); } finally { setBusy(false); } };
  return <View style={s.root}>
    <ScreenHeader testID="library" title="Offline models" onBack={goBack} top={insets.top} />
    <ScrollView testID="models-screen" contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 40 }]} showsVerticalScrollIndicator={false}>
      <Text style={s.title}>Run AI on{ '\n' }your phone.</Text><Text testID="models-subtitle" style={s.subtitle}>Download a model once, then chat with no internet.</Text>
      {premium && <Pressable testID="import-model-button" accessibilityRole="button" disabled={busy || !library.ready} onPress={pick} style={({ pressed }) => [s.import, pressed && s.pressed]}>{busy ? <ActivityIndicator color={colors.onInk} /> : <Icon name="folder-open-outline" sf="folder.badge.plus" size={20} color={colors.onInk} />}<Text style={s.importText}>{busy ? 'Importing…' : 'Import a file I already have'}</Text></Pressable>}
      {!premium && <Pressable testID="library-premium-notice" accessibilityRole="button" onPress={() => router.push('/paywall')}><Notice testID="library-premium-text" text="The Free plan includes the two small models below, at reduced speed. Premium adds larger models, full speed and importing your own files. Tap to see plans." /></Pressable>}
      {message ? <Notice testID="model-feedback" text={message} error={failed} /> : null}
      {!offlineAvailable && <Notice testID="offline-runtime-notice" text={offlineUnavailableReason} />}
      {library.models.length > 0 && <SectionLabel testID="local-section-title">Your models</SectionLabel>}
      {library.models.map(model => <Glass key={model.id} style={s.localRow}><Pressable testID={`local-model-${model.id}`} accessibilityRole="radio" accessibilityState={{ checked: prefs.modelId === model.id }} style={s.localSelect} onPress={() => { tap(); setPrefs({ modelId: model.id, engine: 'on_device' }); report(`${model.name} selected for new chats.`); }}><View style={s.flex}><Text testID={`local-model-name-${model.id}`} style={s.name} numberOfLines={2}>{model.name}</Text><Text style={s.meta}>{fileSize(model.size)} · On this device</Text></View>{prefs.modelId === model.id && <Icon name="checkmark" sf="checkmark" size={18} />}</Pressable><IconButton testID={`manage-model-${model.id}`} icon="ellipsis-horizontal" sf="ellipsis" label={`Manage ${model.name}`} size={19} onPress={() => { setEditing(model); setName(model.name); setConfirmDelete(false); }} /></Glass>)}
      <SectionLabel testID="download-section">Download a model</SectionLabel>
      <Text testID="library-memory-note" style={s.help}>Showing what fits a phone with {prefs.memoryGb >= 16 ? '14 GB or more' : `${prefs.memoryGb || 8} GB`} of memory. Change this in Settings under On-device engine.</Text>
      {[...(pick_ ? [pick_] : []), ...Object.values(catalogue).filter(item => item.id !== pick_?.id)].filter(item => premium || FREE_OFFLINE.includes(item.id)).map(item => <Glass key={item.id} testID={item.id === pick_?.id ? 'recommended-card' : `catalogue-card-${item.id}`} style={s.card}>
        {item.id === pick_?.id && <Text testID="recommended-section" style={s.tag}>Recommended for you</Text>}
        <Text style={s.name}>{item.name}</Text><Text style={s.meta}>{item.size} · {item.maker} · For {item.ram}</Text><Text style={s.cardBody}>{item.good}</Text>
        {item.minGb > (prefs.memoryGb || 8) && <Text testID={`too-large-${item.id}`} style={s.warn}>Likely too large for this phone’s memory. It may be very slow or close the app.</Text>}
        <ModelDownload item={item} />
      </Glass>)}
      <Pressable testID="find-my-model-button" accessibilityRole="button" style={s.link} onPress={() => router.push('/onboarding')}><Icon name="compass-outline" sf="safari" size={18} color={colors.secondaryText} /><Text style={s.linkText}>{pick_ ? 'Retake the model finder' : 'Not sure which model? Find my model'}</Text></Pressable>
      <Pressable testID="find-models-button" accessibilityRole="link" style={s.link} onPress={() => openLink('https://huggingface.co/models?library=gguf')}><Icon name="open-outline" sf="arrow.up.right" size={18} color={colors.secondaryText} /><Text style={s.linkText}>Browse all open models</Text></Pressable>
      <Text testID="model-help-text" style={s.help}>Use text models in GGUF format. Small 1B–3B “Q4” files run best. Larger files need more memory, and compatibility varies by phone.</Text>
    </ScrollView>
    <Sheet testID="manage-model-sheet" visible={!!editing} title={confirmDelete ? 'Remove this model?' : 'Manage model'} onClose={() => !busy && setEditing(null)}>{confirmDelete ? <><Text testID="delete-model-warning" style={s.help}>The app’s copy of this file will be deleted. The original download and your conversations are kept.</Text><Pressable testID="confirm-delete-model" disabled={busy} style={s.dangerButton} onPress={remove}>{busy ? <ActivityIndicator color={colors.error} /> : <Text style={s.dangerText}>Remove Model</Text>}</Pressable></> : <><TextInput testID="rename-model-input" style={s.input} value={name} onChangeText={setName} maxLength={100} placeholder="Model name" placeholderTextColor={colors.muted} /><Pressable testID="save-model-name" disabled={!name.trim()} onPress={saveName} style={s.saveButton}><Text style={s.importText}>Save Name</Text></Pressable><Pressable testID="delete-model-button" style={s.dangerButton} onPress={() => setConfirmDelete(true)}><Text style={s.dangerText}>Remove Model</Text></Pressable></>}</Sheet>
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, flex: { flex: 1 }, content: { paddingHorizontal: 24, paddingTop: 20 },
  title: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -1.2, color: c.onSurface }, subtitle: { fontSize: 16, lineHeight: 24, color: c.secondaryText, marginTop: 10, marginBottom: 24 },
  import: { height: 56, borderRadius: 28, backgroundColor: c.ink, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' }, importText: { color: c.onInk, fontSize: 16, fontWeight: '600' },
  localRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 24, marginBottom: 10, paddingRight: 6 }, localSelect: { flex: 1, padding: 16, gap: 12, flexDirection: 'row', alignItems: 'center', minHeight: 68 },
  name: { fontSize: 16, fontWeight: '600', color: c.onSurface, letterSpacing: -.3 }, meta: { fontSize: 13, color: c.secondaryText, marginTop: 4, lineHeight: 18 },
  card: { borderRadius: 26, padding: 18, marginBottom: 10, gap: 2 }, tag: { color: c.secondaryText, fontSize: 12, marginBottom: 6 }, cardBody: { color: c.onSurface, fontSize: 14, lineHeight: 21, marginTop: 10, marginBottom: 14, fontWeight: '400' }, cardButton: { height: 48, borderRadius: 24, backgroundColor: c.brandTertiary, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', marginTop: 14, marginBottom: 6 }, cardButtonText: { color: c.onSurface, fontSize: 15, fontWeight: '600' },
  warn: { color: c.warning, fontSize: 13, lineHeight: 19, marginBottom: 12 },
  link: { flexDirection: 'row', gap: 10, minHeight: 48, alignItems: 'center', marginTop: 8 }, linkText: { color: c.onSurface, fontSize: 15 }, help: { fontSize: 13, lineHeight: 20, color: c.secondaryText, marginTop: 16 },
  input: { backgroundColor: c.surfaceTertiary, color: c.onSurface, fontSize: 16, padding: 16, borderRadius: 18 }, saveButton: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.ink, borderRadius: 26, height: 52, marginTop: 16 }, dangerButton: { minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 10 }, dangerText: { color: c.error, fontSize: 16 }, pressed: { opacity: .65 },
}));

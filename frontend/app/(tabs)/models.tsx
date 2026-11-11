import React, { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { makeStyles, useTheme } from '@/src/theme';
import { usePrefs } from '@/src/state/prefs';
import { useAuth } from '@/src/auth/auth-context';
import { CloudModel, useCloudModels } from '@/src/models';
import { Icon, IconButton, Notice, SectionLabel } from '@/src/components/ui';
import { Segments } from '@/src/components/segments';
import { Sheet } from '@/src/components/sheet';
import { useLibrary } from '@/src/local/library';
import { importModelFile, deleteModelFile } from '@/src/local/model-files';
import { LocalModel, fileSize } from '@/src/local/types';
import { offlineAvailable, offlineUnavailableReason } from '@/src/local/runtime';

export default function ModelsScreen() {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets();
  const router = useRouter();
  const { prefs, setPrefs } = usePrefs(); const { localOnly } = useAuth(); const library = useLibrary();
  const [tab, setTab] = useState(prefs.engine === 'on_device' || localOnly ? 1 : 0);
  const { data, isLoading, error, refetch } = useCloudModels(!localOnly && tab !== 1);
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState(''); const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<LocalModel | null>(null); const [name, setName] = useState(''); const [confirmDelete, setConfirmDelete] = useState(false);
  const report = (text: string, fail = false) => { setMessage(text); setFailed(fail); };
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
      report('Model imported. Your file stays on this device. Loading it in the native app checks compatibility.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e: any) { if (imported) await deleteModelFile(imported).catch(() => {}); report(e.message || 'Could not import this model.', true); } finally { setBusy(false); }
  };
  const select = (model: CloudModel) => { if (!model.available) return; setPrefs({ modelId: model.id, engine: 'cloud' }); report(`${model.name} selected for new chats.`); Haptics.selectionAsync().catch(() => {}); };
  const saveName = async () => { if (!editing || !name.trim()) return; try { await library.renameModel(editing.id, name.trim()); setEditing(null); } catch { report('Could not save the name.', true); } };
  const remove = async () => { if (!editing || busy) return; setBusy(true); try { await library.removeModel(editing.id); if (prefs.modelId === editing.id) setPrefs({ modelId: 'gpt-5.4-mini', engine: 'cloud' }); setEditing(null); report('Model removed. Your local conversations are kept.'); } catch (e: any) { report(e.message, true); } finally { setBusy(false); } };
  return <ScrollView style={s.root} testID="models-screen" contentContainerStyle={[s.content, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 110 }]}>
    <Text testID="models-title" style={s.title}>Models</Text><Text testID="models-subtitle" style={s.subtitle}>Choose how you chat.</Text>
    <Segments testID="model-segments" values={['Cloud', 'On Device', 'Images']} index={tab} onChange={n => { setTab(n); report(''); }} />
    {message ? <Notice testID="model-feedback" text={message} error={failed} /> : null}
    {tab === 1 ? <>
      <SectionLabel testID="local-section-title">Your model library</SectionLabel>
      <Pressable testID="import-model-button" disabled={busy || !library.ready} onPress={pick} style={({ pressed }) => [s.import, pressed && s.pressed]}>{busy ? <ActivityIndicator color={colors.brandPrimary} /> : <Icon name="folder-open-outline" sf="folder.badge.plus" size={32} color={colors.brandPrimary} />}<Text style={s.importTitle}>{busy ? 'Importing model…' : 'Import from Files'}</Text><Text style={s.importBody}>Add a downloaded GGUF model.{ '\n' }Yours to keep. No upload required.</Text><View style={s.importPill}><Icon name="add" sf="plus" size={16} color={colors.brandPrimary} /><Text style={s.importPillText}>Choose a file</Text></View></Pressable>
      {!offlineAvailable && <Notice testID="offline-runtime-notice" text={offlineUnavailableReason} />}
      {library.models.map(model => <View key={model.id} style={s.localRow}><Pressable testID={`local-model-${model.id}`} style={s.localSelect} onPress={() => { setPrefs({ modelId: model.id, engine: 'on_device' }); report(`${model.name} selected for offline chats.`); }}><View style={s.modelIcon}><Icon name="document-outline" sf="doc" color={colors.success} /></View><View style={s.body}><Text testID={`local-model-name-${model.id}`} style={s.name} numberOfLines={2}>{model.name}</Text><Text style={s.meta}>{fileSize(model.size)} · GGUF · On this device</Text></View>{prefs.modelId === model.id && <Icon name="checkmark-circle" sf="checkmark.circle.fill" color={colors.brandPrimary} />}</Pressable><IconButton testID={`manage-model-${model.id}`} icon="ellipsis-horizontal" sf="ellipsis" label={`Manage ${model.name}`} onPress={() => { setEditing(model); setName(model.name); setConfirmDelete(false); }} /></View>)}
      <SectionLabel testID="model-help-title">Made for offline thinking</SectionLabel><View style={s.help}><Icon name="phone-portrait-outline" sf="iphone" color={colors.secondaryText} /><Text testID="model-help-text" style={s.helpText}>Start with a small 1B–3B instruct model in Q4 GGUF format. Larger files need more memory. Download the full file first, then import it here. Text models only; compatibility varies.</Text></View>
      <Pressable testID="find-models-button" style={s.link} onPress={() => Linking.openURL('https://huggingface.co/models?library=gguf').catch(() => report('Could not open the model catalogue.', true))}><Text style={s.linkText}>Browse open-source models</Text><Icon name="open-outline" sf="arrow.up.right" size={16} color={colors.brandPrimary} /></Pressable>
    </> : <>
      <SectionLabel testID="cloud-section-title">{tab === 2 ? 'Create something new' : 'Connected intelligence'}</SectionLabel>
      <Pressable testID="models-manage-keys" style={s.link} onPress={() => router.push('/keys')}><Icon name="key-outline" sf="key" size={17} color={colors.brandPrimary} /><Text style={s.linkText}>Manage API Keys</Text></Pressable>
      {localOnly ? <Notice testID="cloud-signin-notice" text="Sign in and add your own API key to enable cloud models." /> : isLoading ? <ActivityIndicator testID="models-loading" color={colors.brandPrimary} /> : error ? <><Notice testID="models-error" text={error.message} error /><Pressable testID="models-retry" style={s.link} onPress={() => refetch()}><Text style={s.linkText}>Try again</Text></Pressable></> : <View style={s.group}>{data?.filter(m => tab === 2 ? m.kind === 'image' : m.kind !== 'image').map((model, n) =>
        <Pressable key={model.id} testID={`model-row-${model.id}`} disabled={!model.available} accessibilityRole="radio" accessibilityState={{ checked: prefs.modelId === model.id && model.available, disabled: !model.available }} onPress={() => select(model)} style={({ pressed }) => [s.row, n > 0 && s.rowBorder, pressed && s.pressed]}>
          <View style={s.modelIcon}><Icon name={model.kind === 'search' ? 'globe-outline' : model.kind === 'image' ? 'image-outline' : 'chatbubble-ellipses-outline'} sf={model.kind === 'search' ? 'globe' : model.kind === 'image' ? 'photo' : 'bubble.left'} color={colors.secondaryText} /></View>
          <View style={s.body}><Text testID={`model-name-${model.id}`} style={s.name}>{model.name}</Text><Text style={s.meta}>{model.description}</Text>{!model.available && <Text testID={`model-unavailable-${model.id}`} style={s.meta}>Disabled · {model.unavailable_reason || 'Add your API key'}</Text>}</View>
          {prefs.modelId === model.id && model.available ? <Icon name="checkmark-circle" sf="checkmark.circle.fill" color={colors.brandPrimary} /> : <Icon name={model.available ? 'chevron-forward' : 'lock-closed-outline'} sf={model.available ? 'chevron.right' : 'lock'} size={16} color={colors.muted} />}
        </Pressable>)}</View>}
      <Notice testID="cloud-privacy-note" text="Cloud models stay disabled without a matching personal key. Provider usage is charged to your provider account." />
    </>}
    <Sheet testID="manage-model-sheet" visible={!!editing} title={confirmDelete ? 'Remove this model?' : 'Manage model'} onClose={() => !busy && setEditing(null)}>{confirmDelete ? <><Text testID="delete-model-warning" style={s.helpText}>The app’s copy of this file will be deleted. The original download and your conversations are kept.</Text><Pressable testID="confirm-delete-model" disabled={busy} style={s.dangerButton} onPress={remove}>{busy ? <ActivityIndicator color={colors.error} /> : <Text style={s.dangerText}>Remove Model</Text>}</Pressable></> : <><TextInput testID="rename-model-input" style={s.input} value={name} onChangeText={setName} maxLength={100} placeholder="Model name" placeholderTextColor={colors.muted} /><Pressable testID="save-model-name" disabled={!name.trim()} onPress={saveName} style={s.saveButton}><Text style={s.saveText}>Save Name</Text></Pressable><Pressable testID="delete-model-button" style={s.dangerButton} onPress={() => setConfirmDelete(true)}><Text style={s.dangerText}>Remove Model</Text></Pressable></>}</Sheet>
  </ScrollView>;
}
const useStyles = makeStyles(c => ({ root: { flex: 1, backgroundColor: c.background }, content: { paddingHorizontal: 22 }, title: { fontSize: 34, fontWeight: '700', letterSpacing: -1, color: c.onSurface }, subtitle: { fontSize: 15, color: c.secondaryText, marginTop: 6, marginBottom: 26 }, group: { borderRadius: 20, backgroundColor: c.grouped, overflow: 'hidden' }, row: { padding: 16, minHeight: 91, flexDirection: 'row', alignItems: 'center', gap: 13 }, rowBorder: { borderTopWidth: .5, borderTopColor: c.subtleBorder }, modelIcon: { width: 42, height: 42, backgroundColor: c.surfaceSecondary, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, imageIcon: { backgroundColor: c.brandTertiary }, body: { flex: 1 }, name: { fontSize: 16, fontWeight: '600', color: c.onSurface, letterSpacing: -.3 }, meta: { fontSize: 12, color: c.secondaryText, marginTop: 5, lineHeight: 17 }, unavailable: { fontSize: 11, color: c.warning, marginTop: 5 }, import: { backgroundColor: c.grouped, borderRadius: 24, borderWidth: 1, borderStyle: 'dashed', borderColor: c.border, padding: 28, alignItems: 'center' }, importTitle: { color: c.onSurface, fontSize: 20, fontWeight: '600', marginTop: 16 }, importBody: { fontSize: 14, color: c.secondaryText, textAlign: 'center', lineHeight: 21, marginTop: 8 }, importPill: { backgroundColor: c.brandTertiary, flexDirection: 'row', gap: 6, alignItems: 'center', padding: 12, paddingHorizontal: 18, borderRadius: 22, marginTop: 20 }, importPillText: { color: c.brandPrimary, fontSize: 14, fontWeight: '600' }, localRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.grouped, borderRadius: 18, marginTop: 10, paddingRight: 4 }, localSelect: { flex: 1, padding: 14, gap: 12, flexDirection: 'row', alignItems: 'center' }, help: { flexDirection: 'row', gap: 12 }, helpText: { flexShrink: 1, fontSize: 14, lineHeight: 21, color: c.secondaryText }, link: { flexDirection: 'row', gap: 6, minHeight: 44, alignItems: 'center', marginTop: 10 }, linkText: { color: c.brandPrimary, fontSize: 14 }, input: { backgroundColor: c.surfaceSecondary, color: c.onSurface, fontSize: 16, padding: 16, borderRadius: 14 }, saveButton: { alignItems: 'center', justifyContent: 'center', backgroundColor: c.ink, borderRadius: 16, height: 52, marginTop: 16 }, saveText: { color: c.onInk, fontWeight: '600', fontSize: 16 }, dangerButton: { minHeight: 52, alignItems: 'center', justifyContent: 'center', marginTop: 10 }, dangerText: { color: c.error, fontSize: 16 }, pressed: { opacity: .6 } }));
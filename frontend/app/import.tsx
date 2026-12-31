import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { pickDocument } from '@/src/utils/pickers';
import { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme } from '@/src/theme';
import { useAuth } from '@/src/auth/auth-context';
import { useLibrary } from '@/src/local/library';
import { ImportSource, parseExport, sources } from '@/src/import-chats';
import { Glass, Icon, Notice, ScreenHeader } from '@/src/components/ui';
import { tap, tapSuccess } from '@/src/haptics';

const MAX_BYTES = 200 * 1048576; const BATCH = 20;

// Bring chat history over from ChatGPT, Claude, Gemini or Grok export files.
export default function ImportScreen() {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter(); const qc = useQueryClient();
  const { authFetch, localOnly } = useAuth(); const library = useLibrary();
  const [open, setOpen] = useState<ImportSource | null>(null); const [busy, setBusy] = useState<ImportSource | null>(null); const [progress, setProgress] = useState(''); const [result, setResult] = useState<{ text: string; error: boolean } | null>(null);
  const run = async (source: ImportSource) => {
    if (busy) return; setResult(null); setBusy(source); setProgress('Choose a file…');
    try {
      const picked = await pickDocument({ type: ['application/json', 'public.json', '*/*'], multiple: false, copyToCacheDirectory: false });
      if (picked.canceled) return;
      const asset = picked.assets[0];
      if ((asset.size || 0) > MAX_BYTES) throw new Error('This file is larger than 200 MB, which is too big to import on a phone.');
      setBusy(source); setProgress('Reading file…');
      const text = Platform.OS === 'web' ? await (await fetch(asset.uri)).text() : await new File(asset.uri).text();
      const chats = parseExport(source, text);
      for (let i = 0; i < chats.length; i += BATCH) {
        setProgress(`Importing ${Math.min(i + BATCH, chats.length)} of ${chats.length}…`);
        const batch = chats.slice(i, i + BATCH);
        if (localOnly) { for (const [n, chat] of batch.entries()) { const now = new Date(Date.now() + i + n).toISOString(); await library.saveChat({ id: `local-chat-${Date.now()}-${i + n}-${Math.random().toString(36).slice(2, 8)}`, title: chat.title, model_id: '', engine: 'on_device', updated_at: now, last_preview: chat.messages[chat.messages.length - 1].content.slice(0, 120), messages: chat.messages.map((m, k) => ({ id: `imported-${i + n}-${k}`, ...m })) }); } }
        else { const res = await authFetch('/api/import/conversations', { method: 'POST', body: JSON.stringify({ source, conversations: batch }) }); if (!res.ok) throw new Error(`The import stopped after ${i} conversations. Please try again.`); }
      }
      await qc.invalidateQueries({ queryKey: ['conversations'] });
      setResult({ text: `Imported ${chats.length} conversation${chats.length === 1 ? '' : 's'}. Find them in your history in the menu.`, error: false }); tapSuccess();
    } catch (e: any) { setResult({ text: e?.message || 'Could not import this file.', error: true }); } finally { setBusy(null); setProgress(''); }
  };
  return <View style={s.root}>
    <ScreenHeader testID="import" title="Import chats" onBack={() => router.canGoBack() ? router.back() : router.replace('/chat/new')} top={insets.top} />
    <ScrollView testID="import-screen" contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 40 }]} showsVerticalScrollIndicator={false}>
      <Text style={s.title}>Bring your{'\n'}chats with you.</Text>
      <Text style={s.subtitle}>Export your history from another AI app, then choose the file here. {localOnly ? 'Imported chats are saved on this phone.' : 'Imported chats are saved to your account.'} Text only: images and attachments are not imported.</Text>
      {result && <Notice testID="import-result" text={result.text} error={result.error} />}
      {sources.map(source => { const expanded = open === source.id; return <Glass key={source.id} testID={`import-card-${source.id}`} style={s.card}>
        <Pressable testID={`import-toggle-${source.id}`} accessibilityRole="button" accessibilityState={{ expanded }} style={s.cardHead} onPress={() => { tap(); setOpen(expanded ? null : source.id); }}><Text style={s.name}>{source.name}</Text><Icon name={expanded ? 'chevron-up' : 'chevron-down'} sf={expanded ? 'chevron.up' : 'chevron.down'} size={14} color={colors.secondaryText} /></Pressable>
        {expanded && <View style={s.body}>
          {source.steps.map((step, i) => <View key={step} style={s.step}><Text style={s.stepNumber}>{i + 1}</Text><Text style={s.stepText}>{step}</Text></View>)}
          <Pressable testID={`import-choose-${source.id}`} accessibilityRole="button" disabled={!!busy} style={({ pressed }) => [s.button, pressed && s.pressed]} onPress={() => run(source.id)}>{busy === source.id ? <><ActivityIndicator color={colors.onInk} /><Text testID="import-progress" style={s.buttonText}>{progress}</Text></> : <Text style={s.buttonText}>Choose {source.file}</Text>}</Pressable>
        </View>}
      </Glass>; })}
      <Text style={s.help}>Export formats are controlled by each company and can change. If a file doesn’t import, nothing is changed in your history.</Text>
    </ScrollView>
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, content: { paddingHorizontal: 24, paddingTop: 20 },
  title: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -1.2, color: c.onSurface }, subtitle: { fontSize: 15, lineHeight: 23, color: c.secondaryText, marginTop: 10, marginBottom: 18 },
  card: { borderRadius: 24, marginBottom: 10 }, cardHead: { minHeight: 64, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, name: { color: c.onSurface, fontSize: 17, fontWeight: '600' },
  body: { paddingHorizontal: 20, paddingBottom: 20, gap: 12 }, step: { flexDirection: 'row', gap: 12 }, stepNumber: { color: c.secondaryText, fontSize: 14, width: 16, lineHeight: 21 }, stepText: { flex: 1, color: c.onSurface, fontSize: 14, lineHeight: 21, fontWeight: '400' },
  button: { minHeight: 52, borderRadius: 26, backgroundColor: c.ink, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', marginTop: 6, paddingHorizontal: 16 }, buttonText: { color: c.onInk, fontSize: 15, fontWeight: '600' },
  help: { fontSize: 13, lineHeight: 20, color: c.secondaryText, marginTop: 12 }, pressed: { opacity: .65 },
}));

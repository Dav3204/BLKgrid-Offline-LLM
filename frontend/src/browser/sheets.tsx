import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput } from 'react-native';
import { Sheet } from '@/src/components/sheet';
import { Notice } from '@/src/components/ui';
import { makeStyles, useTheme } from '@/src/theme';
import { sourceUrl } from './urls';
import type { WebContext } from './context';
import type { WebsiteLink } from './links';

export function LinkEditor({ initial, onSave, onClose }: { initial: WebsiteLink; onSave: (link: WebsiteLink) => Promise<void>; onClose: () => void }) {
  const s = useStyles(); const { colors } = useTheme();
  const [title, setTitle] = useState(initial.title); const [url, setUrl] = useState(initial.url); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const save = async () => {
    setError('');
    try { if (!title.trim()) throw new Error('Give this website a name.'); const safe = sourceUrl(url); setBusy(true); await onSave({ id: initial.id, title: title.trim(), url: safe }); onClose(); }
    catch (e: any) { setError(e.message || 'Could not save this website.'); } finally { setBusy(false); }
  };
  return <Sheet testID="browser-link-sheet" visible title={initial.id ? 'Edit website' : 'Add website'} onClose={() => !busy && onClose()}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Text testID="browser-link-help" style={s.note}>A shortcut, not an account connection. Sign in on the website itself. Query strings and fragments are removed from saved addresses.</Text>
      <TextInput testID="browser-link-name" accessibilityLabel="Website name" value={title} onChangeText={setTitle} maxLength={60} placeholder="Website name" placeholderTextColor={colors.muted} style={s.field} />
      <TextInput testID="browser-link-url" accessibilityLabel="Website address" value={url} onChangeText={setUrl} maxLength={2000} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://example.com" placeholderTextColor={colors.muted} style={s.field} />
      {!!error && <Notice testID="browser-link-error" error text={error} />}
      <Pressable testID="browser-link-save" accessibilityRole="button" disabled={busy} style={({ pressed }) => [s.button, pressed && s.pressed]} onPress={save}><Text style={s.label}>{busy ? 'Saving…' : 'Save website'}</Text></Pressable>
    </KeyboardAvoidingView>
  </Sheet>;
}

export function ExcerptEditor({ initial, local, onConfirm, onClose }: { initial: WebContext; local: boolean; onConfirm: (page: WebContext) => void; onClose: () => void }) {
  const s = useStyles(); const { colors } = useTheme();
  const [title, setTitle] = useState(initial.title); const [url, setUrl] = useState(initial.url); const [text, setText] = useState(initial.text); const [error, setError] = useState('');
  const confirm = () => { try { if (!text.trim()) throw new Error('Paste or keep some page text first.'); onConfirm({ title: title.trim() || new URL(sourceUrl(url)).hostname, url: sourceUrl(url), text: text.trim().slice(0, 4000) }); } catch (e: any) { setError(e.message || 'Check the website address.'); } };
  return <Sheet testID="browser-excerpt-sheet" visible title="Review before sharing" onClose={onClose}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" style={s.scroll}>
        <Text testID="browser-excerpt-disclosure" style={s.note}>{local ? 'Your on-device model will read this excerpt locally.' : 'When you send, this excerpt goes to the selected AI provider through BLKgrid.'} Only the excerpt below is used for the next reply. It is not saved as page history, but the answer and source link stay in your chat. Remove private details before continuing.</Text>
        <TextInput testID="browser-excerpt-title" accessibilityLabel="Page title" style={s.field} placeholder="Page title" placeholderTextColor={colors.muted} value={title} onChangeText={setTitle} maxLength={160} />
        <TextInput testID="browser-excerpt-url" accessibilityLabel="Source address" style={s.field} placeholder="https://example.com" placeholderTextColor={colors.muted} value={url} onChangeText={setUrl} maxLength={1000} autoCapitalize="none" autoCorrect={false} />
        <TextInput testID="browser-excerpt-text" accessibilityLabel="Page excerpt" style={[s.field, s.excerpt]} placeholder="Paste the text you want the model to read…" placeholderTextColor={colors.muted} value={text} onChangeText={setText} multiline maxLength={4000} />
        <Text testID="browser-excerpt-count" style={s.count}>{text.length.toLocaleString()} / 4,000 characters · excerpts may be incomplete</Text>
        {!!error && <Notice testID="browser-excerpt-error" error text={error} />}
      </ScrollView>
      <Pressable testID="browser-excerpt-confirm" accessibilityRole="button" style={({ pressed }) => [s.button, pressed && s.pressed]} onPress={confirm}><Text style={s.label}>Attach to chat</Text></Pressable>
      <Pressable testID="browser-excerpt-cancel" accessibilityRole="button" style={s.cancel} onPress={onClose}><Text style={s.cancelLabel}>Cancel</Text></Pressable>
    </KeyboardAvoidingView>
  </Sheet>;
}
const useStyles = makeStyles(c => ({ note: { color: c.secondaryText, fontSize: 14, lineHeight: 21 }, field: { minHeight: 50, color: c.onSurface, backgroundColor: c.surfaceSecondary, borderRadius: 16, padding: 14, fontSize: 15, marginTop: 12 }, excerpt: { height: 156, textAlignVertical: 'top' }, count: { color: c.muted, fontSize: 12, marginTop: 8 }, button: { minHeight: 52, borderRadius: 26, backgroundColor: c.ink, justifyContent: 'center', alignItems: 'center', marginTop: 18 }, label: { color: c.onInk, fontSize: 16 }, cancel: { minHeight: 44, alignItems: 'center', justifyContent: 'center' }, cancelLabel: { color: c.secondaryText, fontSize: 15 }, pressed: { opacity: .6 }, scroll: { maxHeight: 400 } }));

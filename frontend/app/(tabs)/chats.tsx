import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { makeStyles, useTheme } from '@/src/theme';
import { useAuth } from '@/src/auth/auth-context';
import { usePrefs } from '@/src/state/prefs';
import { useLibrary } from '@/src/local/library';
import { LocalConversation } from '@/src/local/types';
import { Icon, IconButton, Glass, Notice, SectionLabel } from '@/src/components/ui';
import { useCloudModels } from '@/src/models';

type Conversation = { id: string; title: string; last_preview: string; updated_at: string; model_id: string; engine: string };
const ideas = [
  { title: 'Think it through', subtitle: 'Make room for a new perspective', icon: 'bulb-outline' as const, sf: 'lightbulb', draft: 'Help me think through an idea. ' },
  { title: 'Find the right words', subtitle: 'Write something that sounds like you', icon: 'create-outline' as const, sf: 'pencil.line', draft: 'Help me write ' },
  { title: 'Make sense of it', subtitle: 'Turn something complex into clarity', icon: 'book-outline' as const, sf: 'book', draft: 'Explain this simply: ' },
];

export default function ChatsList() {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter();
  const { authFetch, localOnly, user } = useAuth(); const { prefs, ready: prefsReady } = usePrefs(); const library = useLibrary(); const qc = useQueryClient();
  const { data: cloudModels } = useCloudModels(!localOnly && prefs.engine === 'cloud');
  const cloudLocked = !localOnly && prefs.engine === 'cloud' && !cloudModels?.some(m => m.id === prefs.modelId && m.available);
  const [search, setSearch] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const { data, isLoading, error: loadError, refetch } = useQuery({ queryKey: ['conversations', user?.user_id], enabled: !localOnly && !!user, queryFn: async (): Promise<Conversation[]> => { const res = await authFetch('/api/conversations'); if (!res.ok) throw new Error('Could not load your cloud conversations.'); return (await res.json()).conversations; } });
  useFocusEffect(useCallback(() => { if (!localOnly && user) void refetch(); }, [refetch, localOnly, user]));
  const all = useMemo(() => [...(localOnly ? [] : data || []), ...library.chats].sort((a, b) => b.updated_at.localeCompare(a.updated_at)), [data, library.chats, localOnly]);
  const filtered = all.filter(c => `${c.title} ${c.last_preview}`.toLowerCase().includes(search.toLowerCase()));
  const create = async (draft = '') => {
    if (busy || cloudLocked || !library.ready || !prefsReady) return; setBusy(true); setError('');
    try {
      let id: string;
      if (prefs.engine === 'on_device' || localOnly) {
        const model = library.models.find(m => m.id === prefs.modelId) || library.models[0];
        if (!model) { router.push('/(tabs)/models'); return; }
        const chat: LocalConversation = { id: `local-chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, title: 'New Chat', model_id: model.id, engine: 'on_device', updated_at: new Date().toISOString(), last_preview: '', messages: [] };
        await library.saveChat(chat); id = chat.id;
      } else {
        const res = await authFetch('/api/conversations', { method: 'POST', body: JSON.stringify({ title: 'New Chat', model_id: prefs.modelId, engine: 'cloud' }) });
        const json = await res.json(); if (!res.ok) throw new Error(json.detail || 'Could not start a chat.'); id = json.id;
        void qc.invalidateQueries({ queryKey: ['conversations'] });
      }
      Haptics.selectionAsync().catch(() => {}); router.push({ pathname: '/chat/[id]', params: { id, draft } });
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  return <ScrollView testID="chats-screen" style={s.root} contentContainerStyle={[s.content, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 110 }]} keyboardShouldPersistTaps="handled">
    <View style={s.topLine}><Text testID="chats-title" style={s.title}>Chats</Text><Glass style={s.composeGlass}>{busy ? <ActivityIndicator style={s.spinner} color={colors.onSurface} /> : <IconButton testID="new-chat-fab" icon="create-outline" sf="square.and.pencil" label="New conversation" disabled={cloudLocked} onPress={() => create()} />}</Glass></View>
    {all.length > 0 && <View style={s.search}><Icon name="search-outline" sf="magnifyingglass" size={19} color={colors.muted} /><TextInput testID="search-conversations" style={s.searchInput} placeholder="Search conversations" placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} /></View>}
    {(error || loadError) && <Notice testID="chats-error" text={error || loadError!.message} error />}
    {loadError && <Pressable testID="retry-conversations" onPress={() => refetch()} style={s.retry}><Text style={s.retryText}>Try again</Text></Pressable>}
    {isLoading && !localOnly ? <ActivityIndicator testID="chats-loading" color={colors.brandPrimary} style={s.loading} /> : all.length === 0 && !loadError ? <View testID="chats-empty">
      <View style={s.hero}><Text testID="chats-welcome-title" style={s.heroTitle}>What can I help with?</Text><Text testID="chats-welcome-body" style={s.heroBody}>Ask a question. Work through an idea.</Text></View>
      {!cloudLocked && <><SectionLabel testID="chat-ideas-label">Try a starting point</SectionLabel><View style={s.ideas}>{ideas.map((idea, i) => <Pressable testID={`chat-idea-${i}`} key={idea.title} onPress={() => create(idea.draft)} disabled={busy} style={({ pressed }) => [s.idea, i > 0 && s.separator, pressed && s.pressed]}><View style={s.ideaIcon}><Icon name={idea.icon} sf={idea.sf} color={colors.secondaryText} size={21} /></View><View style={s.rowBody}><Text style={s.ideaTitle}>{idea.title}</Text></View><Icon name="chevron-forward" sf="chevron.right" size={14} color={colors.muted} /></Pressable>)}</View></>}
      <View style={s.privacy}><Icon name={prefs.engine === 'on_device' || localOnly ? 'phone-portrait-outline' : 'cloud-outline'} sf={prefs.engine === 'on_device' || localOnly ? 'iphone' : 'cloud'} size={14} color={colors.muted} /><Text testID="chats-processing-label" style={s.privacyText}>{prefs.engine === 'on_device' || localOnly ? 'On-device mode · Your files stay here' : 'Cloud mode · Choose a model in Models'}</Text></View>
    </View> : <><SectionLabel testID="recent-chats-label">{search ? 'Search results' : 'Recent conversations'}</SectionLabel><View style={s.ideas}>{filtered.map((item, i) => <Pressable testID={`conversation-row-${item.id}`} key={item.id} style={({ pressed }) => [s.historyRow, i > 0 && s.separator, pressed && s.pressed]} onPress={() => router.push(`/chat/${item.id}`)}><View style={s.rowBody}><View style={s.titleRow}><Text testID={`conversation-title-${item.id}`} style={s.ideaTitle} numberOfLines={1}>{item.title}</Text><Text style={s.date}>{new Date(item.updated_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</Text></View><Text style={s.preview} numberOfLines={1}>{item.last_preview || 'Start the conversation'}</Text><View style={s.modeRow}><Icon name={item.engine === 'on_device' ? 'phone-portrait-outline' : 'cloud-outline'} sf={item.engine === 'on_device' ? 'iphone' : 'cloud'} size={12} color={colors.muted} /><Text testID={`conversation-engine-${item.id}`} style={s.mode}>{item.engine === 'on_device' ? 'On this device' : 'Cloud'}</Text></View></View><Icon name="chevron-forward" sf="chevron.right" size={14} color={colors.muted} /></Pressable>)}</View>{filtered.length === 0 && <Notice testID="no-search-results" text="No conversations match your search." />}</>}
    {cloudLocked && <><Notice testID="chats-cloud-locked" text="Your selected cloud model needs an API key. Add one, or choose an on-device model." /><View style={s.setupActions}><Pressable testID="chats-add-key" style={s.setupPrimary} onPress={() => router.push('/keys')}><Text style={s.setupPrimaryText}>Add API Key</Text></Pressable><Pressable testID="chats-choose-local" style={s.setupSecondary} onPress={() => router.push('/(tabs)/models')}><Text style={s.setupSecondaryText}>Choose Model</Text></Pressable></View></>}
  </ScrollView>;
}
const useStyles = makeStyles(c => ({ root: { flex: 1, backgroundColor: c.surface }, content: { paddingHorizontal: 24 }, topLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }, composeGlass: { borderRadius: 24 }, spinner: { width: 44, height: 44 }, title: { fontSize: 28, letterSpacing: -.8, fontWeight: '700', color: c.onSurface }, hero: { paddingTop: 95, paddingBottom: 40, alignItems: 'center' }, heroTitle: { fontSize: 27, lineHeight: 34, fontWeight: '700', letterSpacing: -.9, color: c.onSurface, textAlign: 'center' }, heroBody: { color: c.secondaryText, fontSize: 14, lineHeight: 22, marginTop: 12, textAlign: 'center' }, ideas: { borderRadius: 18, backgroundColor: c.surfaceSecondary, overflow: 'hidden' }, idea: { minHeight: 62, paddingHorizontal: 16, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }, ideaIcon: { width: 28, alignItems: 'center' }, ideaTitle: { fontSize: 15, color: c.onSurface, fontWeight: '500', flexShrink: 1 }, rowBody: { flex: 1 }, separator: { borderTopWidth: .5, borderTopColor: c.subtleBorder }, privacy: { flexDirection: 'row', gap: 6, marginTop: 22, justifyContent: 'center', alignItems: 'center' }, privacyText: { color: c.secondaryText, fontSize: 10 }, search: { backgroundColor: c.surfaceSecondary, borderRadius: 12, paddingHorizontal: 12, minHeight: 44, marginTop: 20, flexDirection: 'row', alignItems: 'center', gap: 8 }, searchInput: { flex: 1, color: c.onSurface, fontSize: 16, paddingVertical: 10 }, historyRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, minHeight: 100 }, titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, justifyContent: 'space-between' }, date: { color: c.muted, fontSize: 11 }, preview: { color: c.secondaryText, fontSize: 13, marginTop: 6 }, modeRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 8 }, mode: { color: c.muted, fontSize: 10 }, loading: { marginTop: 80 }, retry: { minHeight: 44, justifyContent: 'center' }, retryText: { color: c.brandPrimary }, setupActions: { gap: 10, marginTop: 10 }, setupPrimary: { minHeight: 50, backgroundColor: c.ink, borderRadius: 16, justifyContent: 'center', alignItems: 'center' }, setupPrimaryText: { fontSize: 15, fontWeight: '600', color: c.onInk }, setupSecondary: { minHeight: 48, backgroundColor: c.surfaceSecondary, borderRadius: 16, justifyContent: 'center', alignItems: 'center' }, setupSecondaryText: { fontSize: 15, color: c.onSurface }, pressed: { opacity: .6 } }));
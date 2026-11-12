import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, makeStyles } from '@/src/theme';
import { Glass, GlassButton, Icon, Notice } from '@/src/components/ui';
import { ModelPill } from '@/src/components/model-pill';
import { MenuTarget, SideMenu } from '@/src/components/side-menu';
import { useConversation } from '@/src/chat/use-conversation';
import { MessageRow } from '@/src/chat/message';
import { ChatMessage } from '@/src/local/types';
import { useLibrary } from '@/src/local/library';
import { useCloudModels } from '@/src/models';
import { useAuth } from '@/src/auth/auth-context';
import { Engine, usePrefs } from '@/src/state/prefs';
import { offlineAvailable, offlineUnavailableReason } from '@/src/local/runtime';
import { tap } from '@/src/haptics';

const ideas = [
  { title: 'Plan something', detail: 'a trip, a week or a project', draft: 'Help me plan ' },
  { title: 'Write it better', detail: 'emails, posts and messages', draft: 'Help me write ' },
  { title: 'Explain a topic', detail: 'in clear, simple steps', draft: 'Explain this simply: ' },
  { title: 'Think it through', detail: 'weigh up a decision', draft: 'Help me think through ' },
];

// The key remounts the screen for every conversation, including each new chat.
export default function ChatRoute() {
  const { id, n } = useLocalSearchParams<{ id: string; n?: string }>();
  return <ChatScreen key={`${id}-${n || ''}`} id={id} />;
}

function ChatScreen({ id }: { id: string }) {
  const chat = useConversation(id); const library = useLibrary(); const { localOnly } = useAuth(); const { prefs, setPrefs } = usePrefs();
  const { data: models } = useCloudModels(!localOnly);
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter();
  const [input, setInput] = useState(''); const [menu, setMenu] = useState(false);
  const list = useRef<FlatList<ChatMessage>>(null); const field = useRef<React.ComponentRef<typeof TextInput>>(null); const atBottom = useRef(true);
  const model = models?.find(m => m.id === chat.modelId); const localModel = library.models.find(m => m.id === chat.modelId);
  const modelName = chat.local ? localModel?.name || 'Choose a model' : model?.name || (models || localOnly ? 'Choose a model' : 'Loading');
  const blocked = chat.local && !offlineAvailable;
  const noLocalModel = chat.local && !localModel;
  const cloudLocked = !chat.local && !!models && !model?.available;
  const ready = chat.local ? !!localModel && !blocked : !!model?.available;
  const canSend = input.trim().length > 0 && !chat.streaming && !chat.modelSaving && chat.loaded && ready;
  const last = chat.messages[chat.messages.length - 1];
  useEffect(() => { if (atBottom.current) list.current?.scrollToEnd({ animated: false }); }, [chat.messages]);
  const open = (chatId: string) => { setMenu(false); router.replace({ pathname: '/chat/[id]', params: { id: chatId, n: String(Date.now()) } }); };
  const go = (target: MenuTarget) => { setMenu(false); router.push(`/${target}`); };
  const send = async () => { if (!canSend) return; const value = input; setInput(''); atBottom.current = true; tap(); const success = await chat.send(value); if (!success) setInput(current => current || value); };
  const pick = async (modelId: string, engine: Engine) => {
    // A conversation never moves between the cloud and this device.
    if (chat.cid && engine !== (chat.local ? 'on_device' : 'cloud')) { setPrefs({ modelId, engine }); open('new'); return; }
    await chat.changeModel(modelId, engine);
  };
  const setup = !chat.messages.length && (cloudLocked || noLocalModel);
  return <View testID="chat-screen" style={s.root}>
    <View style={[s.header, { paddingTop: insets.top + 8 }]}>
      <GlassButton testID="open-menu-button" icon="menu-outline" sf="line.3.horizontal" label="Open menu" onPress={() => { tap(); setMenu(true); }} />
      <View style={s.headerCenter}><ModelPill label={modelName} top={insets.top + 56} cloud={models || []} local={library.models} selectedId={chat.modelId} currentEngine={chat.cid ? (chat.local ? 'on_device' : 'cloud') : null} localOnly={localOnly} disabled={chat.streaming} saving={chat.modelSaving} onSelect={pick} onAddKey={() => router.push('/keys')} onImport={() => router.push('/library')} /></View>
      <GlassButton testID="new-chat-button" icon="create-outline" sf="square.and.pencil" label="New chat" disabled={chat.streaming || (!chat.cid && !chat.messages.length)} onPress={() => { tap(); open('new'); }} />
    </View>
    <KeyboardAvoidingView style={s.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {chat.loading ? <View style={s.empty}><ActivityIndicator testID="chat-loading" color={colors.onSurface} /></View> : !chat.messages.length ? <View testID="chat-empty" style={s.empty}>
        <Text testID="chat-empty-title" style={s.emptyTitle}>{model?.kind === 'image' && !chat.local ? 'What would you like to create?' : 'What can I help with?'}</Text>
        {setup ? <View testID="chat-setup" style={s.setup}>
          <Text testID="chat-key-required" style={s.emptyBody}>{noLocalModel ? 'Add an offline model to chat on this device.' : model?.unavailable_reason === 'Image storage unavailable' ? 'Image storage is temporarily unavailable, so no image request will be sent. Choose another model.' : `Add your ${model?.vendor || 'provider'} API key to use this model, or chat offline with a model on your phone.`}</Text>
          {!localOnly && !noLocalModel && <Pressable testID="chat-add-api-key" accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && s.pressed]} onPress={() => router.push('/keys')}><Text style={s.primaryText}>Add an API key</Text></Pressable>}
          <Pressable testID="chat-get-offline-model" accessibilityRole="button" style={({ pressed }) => [noLocalModel ? s.primary : s.secondary, pressed && s.pressed]} onPress={() => router.push('/library')}><Text style={noLocalModel ? s.primaryText : s.secondaryText}>Get an offline model</Text></Pressable>
        </View> : <>
          <Text testID="chat-empty-description" style={s.emptyBody}>{chat.local ? 'This conversation stays on your device.' : model?.kind === 'search' ? 'Answers from the live web, with sources.' : 'Ask anything.'}</Text>
          {prefs.suggestions && model?.kind !== 'image' && <View testID="chat-ideas" style={s.ideas}>{ideas.map((idea, i) => <Pressable key={idea.title} testID={`chat-idea-${i}`} accessibilityRole="button" style={({ pressed }) => [s.ideaWrap, pressed && s.pressed]} onPress={() => { tap(); setInput(idea.draft); field.current?.focus(); }}><Glass style={s.idea}><Text style={s.ideaTitle}>{idea.title}</Text><Text style={s.ideaDetail} numberOfLines={2}>{idea.detail}</Text></Glass></Pressable>)}</View>}
        </>}
      </View> : <FlatList ref={list} data={chat.messages} keyExtractor={m => m.id} testID="message-list" contentContainerStyle={s.listContent} showsVerticalScrollIndicator={false} onScroll={e => { const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent; atBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 100; }} scrollEventThrottle={64} onContentSizeChange={() => { if (atBottom.current) list.current?.scrollToEnd({ animated: false }); }} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" renderItem={({ item }) => <MessageRow message={item} textSize={prefs.textSize} working={chat.streaming && item.id === last?.id && item.role === 'assistant'} onRegenerate={item.id === last?.id && item.role === 'assistant' && !chat.streaming && ready ? () => { atBottom.current = true; void chat.regenerate(); } : undefined} />} />}
      <View style={s.notices}>
        {blocked && <Notice testID="chat-offline-unavailable" text={offlineUnavailableReason} />}
        {!!chat.error && <Notice testID="chat-error" text={chat.error} error />}
        {!chat.loaded && !chat.loading && <Pressable testID="chat-retry-load" onPress={chat.retryLoad} style={s.retry}><Text style={s.retryText}>Try loading again</Text></Pressable>}
        {!setup && (cloudLocked || noLocalModel) && <Notice testID="chat-model-unavailable" text={noLocalModel ? 'This chat’s model was removed. Choose another on-device model above.' : `This model needs your ${model?.vendor || 'provider'} API key. Choose another model above or add a key.`} />}
      </View>
      <View style={[s.composerWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <Glass style={s.composer}>
          <TextInput ref={field} testID="chat-input" value={input} onChangeText={setInput} placeholder={model?.kind === 'image' && !chat.local ? 'Describe an image' : 'Ask anything'} placeholderTextColor={colors.muted} style={s.input} multiline rows={1} maxLength={12000} editable={!chat.loading} />
          <Pressable testID={chat.streaming ? 'chat-stop-button' : 'chat-send-button'} accessibilityRole="button" accessibilityLabel={chat.streaming ? 'Stop generation' : 'Send message'} onPress={chat.streaming ? chat.stop : send} disabled={!chat.streaming && !canSend} style={({ pressed }) => [s.send, !canSend && !chat.streaming && s.disabledSend, pressed && s.pressed]}><Icon name={chat.streaming ? 'stop' : 'arrow-up'} sf={chat.streaming ? 'stop.fill' : 'arrow.up'} color={colors.onInk} size={chat.streaming ? 14 : 19} /></Pressable>
        </Glass>
        <Text testID="chat-accuracy-note" style={s.accuracy}>AI can make mistakes. Check important info.</Text>
      </View>
    </KeyboardAvoidingView>
    <SideMenu visible={menu} onClose={() => setMenu(false)} currentId={chat.cid} onNewChat={() => open('new')} onOpenChat={open} onNavigate={go} onDeletedCurrent={() => open('new')} />
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, flex: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }, headerCenter: { flex: 1, alignItems: 'center' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  emptyTitle: { fontSize: 28, lineHeight: 34, fontWeight: '700', color: c.onSurface, letterSpacing: -.9, textAlign: 'center' },
  emptyBody: { fontSize: 15, lineHeight: 22, color: c.secondaryText, textAlign: 'center', marginTop: 12 },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 36, width: '100%', maxWidth: 420 }, ideaWrap: { flexBasis: '47%', flexGrow: 1 }, idea: { borderRadius: 22, padding: 16, minHeight: 88 }, ideaTitle: { color: c.onSurface, fontSize: 15, fontWeight: '600' }, ideaDetail: { color: c.secondaryText, fontSize: 13, lineHeight: 18, marginTop: 5 },
  setup: { width: '100%', maxWidth: 380, gap: 10 }, primary: { height: 52, borderRadius: 26, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', marginTop: 14 }, primaryText: { color: c.onInk, fontSize: 16, fontWeight: '600' }, secondary: { height: 52, borderRadius: 26, backgroundColor: c.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }, secondaryText: { color: c.onSurface, fontSize: 16, fontWeight: '500' },
  listContent: { paddingTop: 20, paddingBottom: 8 }, notices: { paddingHorizontal: 22 },
  composerWrap: { paddingHorizontal: 14, paddingTop: 6 }, composer: { flexDirection: 'row', alignItems: 'flex-end', paddingLeft: 20, paddingRight: 7, paddingVertical: 7, borderRadius: 29, minHeight: 58 },
  input: { flex: 1, color: c.onSurface, fontSize: 16, minHeight: 44, maxHeight: 130, paddingTop: 11, paddingBottom: 11, fontWeight: '400' },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', marginLeft: 8 }, disabledSend: { opacity: .25 },
  accuracy: { color: c.muted, fontSize: 11, textAlign: 'center', paddingTop: 8, paddingBottom: 2 },
  retry: { minHeight: 44, justifyContent: 'center' }, retryText: { color: c.onSurface, fontSize: 14, textDecorationLine: 'underline' }, pressed: { opacity: .6 },
}));

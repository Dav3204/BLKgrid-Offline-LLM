import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, makeStyles } from '@/src/theme';
import { Glass, GlassButton, Icon, Notice } from '@/src/components/ui';
import { Sheet } from '@/src/components/sheet';
import { ModelPill } from '@/src/components/model-pill';
import { MenuTarget, SideMenu } from '@/src/components/side-menu';
import { useConversation } from '@/src/chat/use-conversation';
import { MessageRow } from '@/src/chat/message';
import { ChatMessage } from '@/src/local/types';
import { useLibrary } from '@/src/local/library';
import { useCloudModels } from '@/src/models';
import { useAuth } from '@/src/auth/auth-context';
import { Engine, usePrefs } from '@/src/state/prefs';
import { resetLabel, usePlan } from '@/src/plan';
import { offlineAvailable, offlineUnavailableReason } from '@/src/local/runtime';
import { tap } from '@/src/haptics';

const ideas = [
  { title: 'Plan something', detail: 'a trip, a week or a project', draft: 'Help me plan ' },
  { title: 'Write it better', detail: 'emails, posts and messages', draft: 'Help me write ' },
  { title: 'Explain a topic', detail: 'in clear, simple steps', draft: 'Explain this simply: ' },
  { title: 'Think it through', detail: 'weigh up a decision', draft: 'Help me think through ' },
];
const FREE_MODEL = 'blk-lite-gpt';

// The key remounts the screen for every conversation, including each new chat.
export default function ChatRoute() {
  const { id, n } = useLocalSearchParams<{ id: string; n?: string }>();
  return <ChatScreen key={`${id}-${n || ''}`} id={id} />;
}

function ChatScreen({ id }: { id: string }) {
  const { premium, credits, ready: planReady } = usePlan();
  const chat = useConversation(id, premium); const library = useLibrary(); const { localOnly } = useAuth(); const { prefs, setPrefs } = usePrefs();
  const { data: models } = useCloudModels(!localOnly);
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter();
  const [input, setInput] = useState(''); const [menu, setMenu] = useState(false); const [outOfCredits, setOutOfCredits] = useState(false);
  const list = useRef<FlatList<ChatMessage>>(null); const field = useRef<React.ComponentRef<typeof TextInput>>(null); const atBottom = useRef(true);
  const model = models?.find(m => m.id === chat.modelId); const localModel = library.models.find(m => m.id === chat.modelId);
  const modelName = chat.local ? localModel?.name || 'Choose a model' : model?.name || (models || localOnly ? 'Choose a model' : 'Loading');
  // Free plan: only the built-in lite models, within the daily allowance.
  const needsPremium = !premium && (chat.local || (!!models && !model?.builtin));
  const usingCredits = !premium && !chat.local && !!model?.builtin;
  const blocked = chat.local && !offlineAvailable && !needsPremium;
  const noLocalModel = chat.local && !localModel && !needsPremium;
  const cloudLocked = !chat.local && !!models && !model?.available && !needsPremium;
  const ready = !needsPremium && (chat.local ? !!localModel && !blocked : !!model?.available);
  const canSend = input.trim().length > 0 && !chat.streaming && !chat.modelSaving && chat.loaded && ready;
  const last = chat.messages[chat.messages.length - 1];
  const { limitHit, clearLimit } = chat;
  // A new chat on the Free plan starts on a free built-in model instead of a locked one.
  const fallBack = planReady && !chat.cid && !localOnly && !premium && !!models && (chat.local || !model?.builtin);
  useEffect(() => { if (fallBack) setPrefs({ modelId: FREE_MODEL, engine: 'cloud' }); }, [fallBack, setPrefs]);
  useEffect(() => { if (atBottom.current) list.current?.scrollToEnd({ animated: false }); }, [chat.messages]);
  useEffect(() => { if (limitHit) { setOutOfCredits(true); clearLimit(); } }, [limitHit, clearLimit]);
  const open = (chatId: string) => { setMenu(false); router.replace({ pathname: '/chat/[id]', params: { id: chatId, n: String(Date.now()) } }); };
  const go = (target: MenuTarget) => { setMenu(false); router.push(`/${target}`); };
  function upgrade() { setOutOfCredits(false); router.push('/paywall'); }
  // Why a message can't be sent right now, shown above the message box, with the fix one tap away.
  const blocker: { text: string; action: string; go: () => void } | null = chat.loading || !chat.loaded || chat.streaming ? null
    : needsPremium ? { text: chat.local ? 'Offline models are part of Premium.' : 'This model is part of Premium.', action: localOnly ? 'See plans' : 'Use a free model', go: localOnly ? upgrade : switchToFree }
    : cloudLocked ? (model?.unavailable_reason === 'Image storage unavailable' ? { text: 'Image models are unavailable right now.', action: 'Use a free model', go: switchToFree } : { text: `${model?.name || 'This model'} is a cloud model. It only works with your own ${model?.vendor || 'provider'} API key.`, action: 'Add API key', go: () => router.push('/keys') })
    : noLocalModel ? { text: 'No offline model is installed yet.', action: 'Get a model', go: () => router.push('/library') }
    : !chat.local && !models ? { text: 'Loading models…', action: '', go: () => {} }
    : null;
  const send = async () => {
    if (blocker && input.trim()) { blocker.go(); return; }
    if (!canSend) return;
    if (usingCredits && credits && credits.remaining <= 0) { setOutOfCredits(true); return; }
    const value = input; setInput(''); atBottom.current = true; tap(); const success = await chat.send(value); if (!success) setInput(current => current || value);
  };
  const pick = async (modelId: string, engine: Engine) => {
    // A conversation never moves between the cloud and this device.
    if (chat.cid && engine !== (chat.local ? 'on_device' : 'cloud')) { setPrefs({ modelId, engine }); open('new'); return; }
    await chat.changeModel(modelId, engine);
  };
  function switchToFree() { if (chat.cid && chat.local) { setPrefs({ modelId: FREE_MODEL, engine: 'cloud' }); open('new'); } else void chat.changeModel(FREE_MODEL, 'cloud'); }
  const setup = !chat.messages.length && (cloudLocked || noLocalModel);
  return <View testID="chat-screen" style={s.root}>
    <View style={[s.header, { paddingTop: insets.top + 8 }]}>
      <GlassButton testID="open-menu-button" icon="menu-outline" sf="line.3.horizontal" label="Open menu" onPress={() => { tap(); setMenu(true); }} />
      <View style={s.headerCenter}><ModelPill label={modelName} top={insets.top + 56} cloud={models || []} local={library.models} selectedId={chat.modelId} currentEngine={chat.cid ? (chat.local ? 'on_device' : 'cloud') : null} localOnly={localOnly} premium={premium} disabled={chat.streaming} saving={chat.modelSaving} onSelect={pick} onUpgrade={upgrade} onAddKey={() => router.push('/keys')} onImport={() => router.push('/library')} /></View>
      <GlassButton testID="new-chat-button" icon="create-outline" sf="square.and.pencil" label="New chat" disabled={chat.streaming || (!chat.cid && !chat.messages.length)} onPress={() => { tap(); open('new'); }} />
    </View>
    <KeyboardAvoidingView style={s.body} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {/* The empty state scrolls, so it can never spill over the header or the message box when the keyboard is open. */}
      {chat.loading ? <View style={s.center}><ActivityIndicator testID="chat-loading" color={colors.onSurface} /></View> : !chat.messages.length ? <ScrollView testID="chat-empty" style={s.flex} contentContainerStyle={s.empty} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}>
        <Text testID="chat-empty-title" style={s.emptyTitle}>{model?.kind === 'image' && !chat.local ? 'What would you like to create?' : 'What can I help with?'}</Text>
        {needsPremium ? <View testID="chat-premium-required" style={s.setup}>
          <Text style={s.emptyBody}>{chat.local ? 'Offline models are part of Premium.' : 'This model is part of Premium.'} {localOnly ? 'Sign in to use the free built-in models or to upgrade.' : 'You can upgrade, or keep chatting with a free built-in model.'}</Text>
          <Pressable testID="chat-upgrade" accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && s.pressed]} onPress={upgrade}><Text style={s.primaryText}>{localOnly ? 'See plans' : 'Upgrade to Premium'}</Text></Pressable>
          {!localOnly && <Pressable testID="chat-use-free-model" accessibilityRole="button" style={({ pressed }) => [s.secondary, pressed && s.pressed]} onPress={switchToFree}><Text style={s.secondaryText}>Use a free model</Text></Pressable>}
        </View> : setup ? <View testID="chat-setup" style={s.setup}>
          <Text testID="chat-key-required" style={s.emptyBody}>{noLocalModel ? 'Add an offline model to chat on this device.' : model?.unavailable_reason === 'Image storage unavailable' ? 'Image storage is temporarily unavailable, so no image request will be sent. Choose another model.' : `${model?.name || 'This model'} is a cloud model from ${model?.vendor || 'another company'}. It only works with your own ${model?.vendor || 'provider'} API key, which that company bills you for. Add your key, or choose another model above.`}</Text>
          {!localOnly && !noLocalModel && <Pressable testID="chat-add-api-key" accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && s.pressed]} onPress={() => router.push('/keys')}><Text style={s.primaryText}>Add an API key</Text></Pressable>}
          <Pressable testID="chat-get-offline-model" accessibilityRole="button" style={({ pressed }) => [noLocalModel ? s.primary : s.secondary, pressed && s.pressed]} onPress={() => router.push('/library')}><Text style={noLocalModel ? s.primaryText : s.secondaryText}>Get an offline model</Text></Pressable>
        </View> : <>
          <Text testID="chat-empty-description" style={s.emptyBody}>{chat.local ? 'This conversation stays on your device.' : model?.kind === 'search' ? 'Answers from the live web, with sources.' : 'Ask anything.'}</Text>
          {prefs.suggestions && model?.kind !== 'image' && <View testID="chat-ideas" style={s.ideas}>{ideas.map((idea, i) => <Pressable key={idea.title} testID={`chat-idea-${i}`} accessibilityRole="button" style={({ pressed }) => [s.ideaWrap, pressed && s.pressed]} onPress={() => { tap(); setInput(idea.draft); field.current?.focus(); }}><Glass style={s.idea}><Text style={s.ideaTitle}>{idea.title}</Text><Text style={s.ideaDetail} numberOfLines={2}>{idea.detail}</Text></Glass></Pressable>)}</View>}
        </>}
      </ScrollView> : <FlatList ref={list} style={s.flex} data={chat.messages} keyExtractor={m => m.id} testID="message-list" contentContainerStyle={s.listContent} showsVerticalScrollIndicator={false} onScroll={e => { const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent; atBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 100; }} scrollEventThrottle={64} onContentSizeChange={() => { if (atBottom.current) list.current?.scrollToEnd({ animated: false }); }} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" renderItem={({ item }) => <MessageRow message={item} textSize={prefs.textSize} working={chat.streaming && item.id === last?.id && item.role === 'assistant'} onRegenerate={item.id === last?.id && item.role === 'assistant' && !chat.streaming && ready ? () => { atBottom.current = true; void chat.regenerate(); } : undefined} />} />}
      <View style={s.notices}>
        {blocked && <Notice testID="chat-offline-unavailable" text={offlineUnavailableReason} />}
        {!!chat.error && <Notice testID="chat-error" text={chat.error} error />}
        {!chat.loaded && !chat.loading && <Pressable testID="chat-retry-load" onPress={chat.retryLoad} style={s.retry}><Text style={s.retryText}>Try loading again</Text></Pressable>}
        {blocker && <View testID="chat-blocker" style={s.blocker}><Text testID="chat-blocker-text" style={s.blockerText}>{blocker.text}</Text>{!!blocker.action && <Pressable testID="chat-blocker-action" accessibilityRole="button" style={s.blockerButton} onPress={blocker.go}><Text style={s.blockerAction}>{blocker.action}</Text></Pressable>}</View>}
      </View>
      <View style={[s.composerWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        <Glass style={s.composer}>
          <TextInput ref={field} testID="chat-input" value={input} onChangeText={setInput} placeholder={model?.kind === 'image' && !chat.local ? 'Describe an image' : 'Ask anything'} placeholderTextColor={colors.muted} style={s.input} multiline rows={1} maxLength={12000} editable={!chat.loading} />
          <Pressable testID={chat.streaming ? 'chat-stop-button' : 'chat-send-button'} accessibilityRole="button" accessibilityLabel={chat.streaming ? 'Stop generation' : 'Send message'} onPress={chat.streaming ? chat.stop : send} disabled={!chat.streaming && !canSend && !(blocker && input.trim())} style={({ pressed }) => [s.send, !canSend && !chat.streaming && !(blocker && input.trim()) && s.disabledSend, pressed && s.pressed]}><Icon name={chat.streaming ? 'stop' : 'arrow-up'} sf={chat.streaming ? 'stop.fill' : 'arrow.up'} color={colors.onInk} size={chat.streaming ? 14 : 19} /></Pressable>
        </Glass>
        {usingCredits && credits ? <Pressable testID="chat-credits" accessibilityRole="button" style={s.credits} onPress={upgrade}><Text style={s.accuracy}>{credits.remaining} of {credits.free_limit} free messages left today · <Text style={s.creditsLink}>Upgrade</Text></Text></Pressable>
          : <Text testID="chat-accuracy-note" style={[s.accuracy, s.accuracyPad]}>AI can make mistakes. Check important info.</Text>}
      </View>
    </KeyboardAvoidingView>
    <SideMenu visible={menu} onClose={() => setMenu(false)} currentId={chat.cid} onNewChat={() => open('new')} onOpenChat={open} onNavigate={go} onDeletedCurrent={() => open('new')} />
    <Sheet testID="out-of-credits-sheet" visible={outOfCredits} title="You’ve used today’s free messages" onClose={() => setOutOfCredits(false)}>
      <Text testID="out-of-credits-text" style={s.sheetText}>Your {credits?.free_limit ?? 20} free messages come back at {resetLabel(credits?.resets_at)}. Upgrade to Premium for no daily limit and full-speed replies.</Text>
      <Pressable testID="out-of-credits-upgrade" accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && s.pressed]} onPress={upgrade}><Text style={s.primaryText}>Upgrade to Premium</Text></Pressable>
      <Pressable testID="out-of-credits-later" accessibilityRole="button" style={({ pressed }) => [s.later, pressed && s.pressed]} onPress={() => setOutOfCredits(false)}><Text style={s.secondaryText}>Maybe later</Text></Pressable>
    </Sheet>
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, flex: { flex: 1 }, body: { flex: 1, overflow: 'hidden' },
  header: { paddingHorizontal: 16, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 2, backgroundColor: c.surface }, headerCenter: { flex: 1, alignItems: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 24 },
  emptyTitle: { fontSize: 28, lineHeight: 34, fontWeight: '700', color: c.onSurface, letterSpacing: -.9, textAlign: 'center' },
  emptyBody: { fontSize: 15, lineHeight: 22, color: c.secondaryText, textAlign: 'center', marginTop: 12 },
  ideas: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 32, width: '100%', maxWidth: 420 }, ideaWrap: { flexBasis: '47%', flexGrow: 1 }, idea: { borderRadius: 22, padding: 16, minHeight: 88 }, ideaTitle: { color: c.onSurface, fontSize: 15, fontWeight: '600' }, ideaDetail: { color: c.secondaryText, fontSize: 13, lineHeight: 18, marginTop: 5 },
  setup: { width: '100%', maxWidth: 380, gap: 10 }, primary: { height: 52, borderRadius: 26, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', marginTop: 14 }, primaryText: { color: c.onInk, fontSize: 16, fontWeight: '600' }, secondary: { height: 52, borderRadius: 26, backgroundColor: c.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }, secondaryText: { color: c.onSurface, fontSize: 16, fontWeight: '500' }, later: { height: 52, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  listContent: { paddingTop: 20, paddingBottom: 8 }, notices: { paddingHorizontal: 22 },
  composerWrap: { paddingHorizontal: 14, paddingTop: 6 }, composer: { flexDirection: 'row', alignItems: 'flex-end', paddingLeft: 20, paddingRight: 7, paddingVertical: 7, borderRadius: 29, minHeight: 58 },
  input: { flex: 1, color: c.onSurface, fontSize: 16, minHeight: 44, maxHeight: 130, paddingTop: 11, paddingBottom: 11, fontWeight: '400', ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as object : {}) },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', marginLeft: 8 }, disabledSend: { opacity: .25 },
  accuracy: { color: c.muted, fontSize: 11, textAlign: 'center' }, accuracyPad: { paddingTop: 8, paddingBottom: 2 }, credits: { minHeight: 32, justifyContent: 'center' }, creditsLink: { color: c.onSurface, textDecorationLine: 'underline' },
  sheetText: { fontSize: 15, color: c.secondaryText, lineHeight: 22 },
  blocker: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surfaceSecondary, borderRadius: 18, paddingLeft: 16, paddingRight: 6, paddingVertical: 6, marginBottom: 4 }, blockerText: { flex: 1, color: c.onSurface, fontSize: 13, lineHeight: 18, paddingVertical: 6 }, blockerButton: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }, blockerAction: { color: c.onInk, fontSize: 13, fontWeight: '600' },
  retry: { minHeight: 44, justifyContent: 'center' }, retryText: { color: c.onSurface, fontSize: 14, textDecorationLine: 'underline' }, pressed: { opacity: .6 },
}));

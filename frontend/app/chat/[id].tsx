import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, PanResponder, StyleSheet, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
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
import { isFreeOfflineFile } from '@/src/recommend';
import { Attachment, MAX_IMAGES, MAX_ITEMS, composeMessage, pickImages, pickTextFile } from '@/src/chat/attachments';
import { tap } from '@/src/haptics';
import { getProviderKey } from '@/src/cloud-keys';
import { deviceImageBase64, pictureUri } from '@/src/chat/device-images';
import { VoiceEngines, VoiceMode } from '@/src/voice/voice-mode';
import { speak, transcribe } from '@/src/voice/speech';
import { canHearWithListeningModel, canHearWithModel, canSpeakOffline, listenOffline, releaseOfflineVoice, speakOffline } from '@/src/voice/offline';
import { localListen } from '@/src/local/runtime';
import { useWebDraft, WebContext } from '@/src/browser/context';
import { ChatWebAttachment } from '@/src/browser/chat-attachment';
import { usePickerBusy } from '@/src/utils/pickers';
import { ChatMemoryControl } from '@/src/memory/chat-control';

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
  const chat = useConversation(id, premium); const library = useLibrary(); const { localOnly, offlineSession, token, user } = useAuth(); const { prefs, setPrefs } = usePrefs();
  const { data: models } = useCloudModels(!localOnly);
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter();
  const [input, setInput] = useState(''); const [menu, setMenu] = useState(false); const [outOfCredits, setOutOfCredits] = useState(false);
  const { draft: webDraft, clear: clearWebDraft } = useWebDraft();
  const [webPage, setWebPage] = useState<WebContext | null>(null);
  useEffect(() => { let active = true; if (webDraft?.target === id) queueMicrotask(() => { if (active) { setWebPage(webDraft.page); clearWebDraft(); } }); return () => { active = false; }; }, [webDraft, id, clearWebDraft]);
  const [attachments, setAttachments] = useState<Attachment[]>([]); const [attachMenu, setAttachMenu] = useState(false); const [attachError, setAttachError] = useState('');
  const pickerBusy = usePickerBusy(); const [attachBusy, setAttachBusy] = useState(false);
  const attachWorking = useRef(false); const pendingAttachment = useRef<'image' | 'file' | null>(null);
  const [consent, setConsent] = useState<null | (() => void)>(null); const consented = useRef(false);
  const [voice, setVoice] = useState<VoiceEngines | null>(null); const [needKey, setNeedKey] = useState(false); const [speakingId, setSpeakingId] = useState<string | null>(null); const speech = useRef<AbortController | null>(null);
  // Swiping in from the left edge opens the menu, like the menu button.
  const [edge] = useState(() => PanResponder.create({ onMoveShouldSetPanResponder: (_, g) => g.dx > 14 && Math.abs(g.dy) < 28, onPanResponderRelease: (_, g) => { if (g.dx > 42 && Math.abs(g.dy) < 60) { tap(); setMenu(true); } } }));
  const list = useRef<FlatList<ChatMessage>>(null); const field = useRef<React.ComponentRef<typeof TextInput>>(null); const atBottom = useRef(true);
  const model = models?.find(m => m.id === chat.modelId); const localModel = library.models.find(m => m.id === chat.modelId);
  const modelName = chat.local ? localModel?.name || 'Choose a model' : model?.name || (models || localOnly ? 'Choose a model' : 'Loading');
  // Free plan: only the built-in lite models, within the daily allowance.
  // Free plan: the built-in lite models and the two small downloadable offline models.
  const freeLocal = !!localModel && isFreeOfflineFile(localModel.fileName);
  const needsPremium = !premium && (chat.local ? !!localModel && !freeLocal : !!models && !model?.builtin);
  const usingCredits = !premium && !chat.local && !!model?.builtin;
  const blocked = chat.local && !offlineAvailable && !needsPremium;
  const noLocalModel = chat.local && !localModel && !needsPremium;
  const cloudLocked = !chat.local && !!models && !model?.available && !needsPremium;
  const ready = planReady && !needsPremium && (chat.local ? !!localModel && !blocked : !offlineSession && !!model?.available);
  const hasPicture = attachments.some(a => a.kind === 'image');
  // Offline models and the web-search and image models can't look at pictures.
  // OpenAI's image model takes a picture too, to edit it.
  const imageModel = !chat.local && model?.kind === 'image';
  const picturesOk = !chat.local && (model?.kind === 'chat' || (imageModel && model?.key_provider === 'openai'));
  const attach = (kind: 'image' | 'file') => {
    if (attachWorking.current || pickerBusy) return;
    attachWorking.current = true; setAttachBusy(true); pendingAttachment.current = kind; setAttachMenu(false); setAttachError('');
  };
  const afterAttachDismiss = async () => {
    const kind = pendingAttachment.current; if (!kind) return; pendingAttachment.current = null;
    try {
      if (kind === 'image' && !picturesOk) throw new Error(chat.local ? 'Offline models can’t look at pictures. Choose a cloud model to send one.' : 'This model can’t look at pictures. Choose another model to send one.');
      if (kind === 'image' && attachments.filter(a => a.kind === 'image').length >= MAX_IMAGES) throw new Error(`You can attach up to ${MAX_IMAGES} pictures per message.`);
      if (attachments.length >= MAX_ITEMS) throw new Error(`You can attach up to ${MAX_ITEMS} items per message.`);
      const room = Math.min(MAX_IMAGES - attachments.filter(a => a.kind === 'image').length, MAX_ITEMS - attachments.length);
      const picked = kind === 'image' ? await pickImages(room) : [await pickTextFile()].flatMap(file => file ? [file] : []);
      if (picked.length) setAttachments(current => [...current, ...picked]);
    } catch (e: any) { setAttachError(e?.message || 'Could not attach this.'); }
    finally { attachWorking.current = false; setAttachBusy(false); }
  };
  const hasDraft = input.trim().length > 0 || attachments.length > 0 || !!webPage;
  const canSend = hasDraft && !(hasPicture && !picturesOk) && !(imageModel && webPage) && !chat.streaming && !chat.modelSaving && chat.loaded && ready;
  const last = chat.messages[chat.messages.length - 1];
  const { limitHit, clearLimit } = chat;
  // A new chat on the Free plan starts on a free built-in model instead of a locked one.
  const fallBack = planReady && !chat.cid && !localOnly && !offlineSession && !premium && !!models && (chat.local ? !!localModel && !freeLocal : !model?.builtin);
  useEffect(() => { if (fallBack) setPrefs({ modelId: FREE_MODEL, engine: 'cloud' }); }, [fallBack, setPrefs]);
  useEffect(() => { if (atBottom.current) list.current?.scrollToEnd({ animated: false }); }, [chat.messages]);
  useEffect(() => { let active = true; if (limitHit) queueMicrotask(() => { if (active) { setOutOfCredits(true); clearLimit(); } }); return () => { active = false; }; }, [limitHit, clearLimit]);
  const open = (chatId: string) => { setMenu(false); router.replace({ pathname: '/chat/[id]', params: { id: chatId, n: String(Date.now()) } }); };
  const browse = () => { setAttachMenu(false); router.push({ pathname: '/browser', params: { fromChat: '1', target: id, engine: chat.local ? 'local' : 'cloud' } }); };
  const go = (target: MenuTarget) => { setMenu(false); if (target === 'browser') browse(); else router.push(`/${target}`); };
  function upgrade() { setOutOfCredits(false); router.push('/paywall'); }
  // Why a message can't be sent right now, shown above the message box, with the fix one tap away.
  const blocker: { text: string; action: string; go: () => void } | null = chat.loading || !chat.loaded || chat.streaming ? null
    : !chat.local && offlineSession ? { text: 'Cloud chats need internet. Downloaded models and saved access still work on this device.', action: 'Offline models', go: () => router.push('/library') }
    : needsPremium ? { text: chat.local ? 'This offline model is part of Premium.' : 'This model is part of Premium.', action: localOnly ? 'See plans' : 'Use a free model', go: localOnly ? upgrade : switchToFree }
    : cloudLocked ? (model?.unavailable_reason === 'Image storage unavailable' ? { text: 'Image models are unavailable right now.', action: 'Use a free model', go: switchToFree } : { text: `${model?.name || 'This model'} is a cloud model. It only works with your own ${model?.vendor || 'provider'} API key.`, action: 'Add API key', go: () => router.push('/keys') })
    : noLocalModel ? { text: 'No offline model is installed yet.', action: 'Get a model', go: () => router.push('/library') }
    : !chat.local && !models ? { text: 'Loading models…', action: '', go: () => {} }
    : null;
  const send = async () => {
    if (blocker && hasDraft) { blocker.go(); return; }
    if (!canSend) return;
    if (usingCredits && credits && credits.remaining <= 0) { setOutOfCredits(true); return; }
    if (imageModel && hasPicture && !input.trim()) { setAttachError('Describe what to change in the picture.'); return; }
    // Ask once, clearly, before anything is sent to an outside AI company.
    if (!chat.local && !prefs.aiConsent && !consented.current) { setConsent(() => () => { void send(); }); return; }
    const value = input; const kept = attachments; const page = webPage;
    let composed: ReturnType<typeof composeMessage>;
    try { composed = composeMessage(value || (page ? 'Summarize this page.' : ''), kept); }
    catch (e: any) { setAttachError(e.message || 'The attachments could not be prepared.'); return; }
    setInput(''); setAttachments([]); setWebPage(null); setAttachError(''); atBottom.current = true; tap();
    const success = await chat.send(composed.text, composed.images, page || undefined, value);
    // If it could not be sent, put the words and attachments back.
    if (!success) { setInput(current => current || value); setAttachments(current => current.length ? current : kept); setWebPage(current => current || page); }
  };
  const pick = async (modelId: string, engine: Engine) => {
    // A conversation never moves between the cloud and this device.
    if (chat.cid && engine !== (chat.local ? 'on_device' : 'cloud')) { setPrefs({ modelId, engine }); open('new'); return; }
    await chat.changeModel(modelId, engine);
  };
  // Voice and Read aloud are part of Premium. They run on the user's own OpenAI key, or on voice models
  // stored on the phone. Offline chats use the phone's models first, so nothing leaves the device.
  const voiceEngines = async () => {
    if (!premium) { router.push('/paywall'); return null; }
    const key = token && user ? await getProviderKey(user.user_id, 'openai').catch(() => null) : null;
    const access = token && key && !offlineSession ? { token, key, premium } : null;
    const parts = library.voice;
    const own = chat.local && canHearWithModel && localModel && parts.audio ? { model: localModel, audio: parts.audio } : null;
    const backup = canHearWithListeningModel ? parts.listen : undefined;
    const online = { hear: access ? (uri: string, signal: AbortSignal) => transcribe(uri, access, signal) : null, speak: access ? (text: string, signal: AbortSignal) => speak(text, prefs.voice, access, signal, prefs.voiceSpeed) : null };
    const offline = {
      hear: own || backup ? async (uri: string, signal: AbortSignal) => {
        // A chat model that understands sound listens itself; the listening model covers the ones that can't.
        if (own) { try { return await localListen(own.model, own.audio, uri, prefs); } catch (e) { if (!backup) throw e; } }
        return listenOffline(backup!, uri, signal);
      } : null,
      speak: canSpeakOffline && parts.voice && parts.vocoder ? (text: string, signal: AbortSignal) => speakOffline(text, parts.voice!, parts.vocoder!, signal, prefs.voiceSpeed) : null,
    };
    // Local chats never silently fall back to a cloud listening/speaking provider.
    const [first, second] = chat.local ? [offline, { hear: null, speak: null }] : [online, offline];
    const hear = first.hear || second.hear; const speakWith = first.speak || second.speak;
    return { hear, speak: speakWith, hearsOnline: !!hear && hear === online.hear, online: (!!hear && hear === online.hear) || (!!speakWith && speakWith === online.speak) };
  };
  const stopSpeech = () => { speech.current?.abort(); speech.current = null; setSpeakingId(null); };
  useEffect(() => () => speech.current?.abort(), []);
  const readAloud = async (message: ChatMessage) => {
    const again = speakingId === message.id; stopSpeech(); if (again) return;
    const engines = await voiceEngines(); if (!engines) return;
    if (!engines.speak) { setNeedKey(true); return; }
    const current = new AbortController(); speech.current = current; setSpeakingId(message.id);
    try { await engines.speak(message.content, current.signal); }
    catch (e: any) { if (!current.signal.aborted) chat.setError(e?.message || 'This could not be read aloud.'); }
    finally { if (speech.current === current) { speech.current = null; setSpeakingId(null); } }
  };
  const openVoice = async () => {
    tap();
    if (blocker) { blocker.go(); return; }
    if (!ready || !chat.loaded) return;
    const engines = await voiceEngines(); if (!engines) return;
    const hear = engines.hear; if (!hear) { setNeedKey(true); return; }
    // Ask first whenever anything would be sent to an outside AI company.
    if ((!chat.local || engines.online) && !prefs.aiConsent && !consented.current) { setConsent(() => () => { void openVoice(); }); return; }
    stopSpeech(); setVoice({ hear, speak: engines.speak, hearsOnline: engines.hearsOnline });
  };
  // What was said goes into this chat like a typed message; the reply's text comes back to be spoken.
  const say = async (text: string) => { atBottom.current = true; return await chat.send(text) ? chat.lastReply.current : null; };
  const editImage = async (imageId: string) => {
    const data = await deviceImageBase64(imageId).catch(() => null);
    if (!data) { setAttachError('This picture is no longer on this device.'); return; }
    setAttachError(''); setAttachments([{ id: `edit-${Date.now()}`, kind: 'image', name: 'Picture to edit', uri: pictureUri(data), base64: data }]); field.current?.focus();
  };
  const canTalk = !imageModel && !input.trim() && !attachments.length && !webPage && !chat.streaming && !chat.loading;
  function switchToFree() { if (chat.cid && chat.local) { setPrefs({ modelId: FREE_MODEL, engine: 'cloud' }); open('new'); } else void chat.changeModel(FREE_MODEL, 'cloud'); }
  const setup = !chat.messages.length && (cloudLocked || noLocalModel);
  const regenerate = async () => { atBottom.current = true; if (await chat.regenerate(webPage || undefined)) setWebPage(null); };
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
          <Text style={s.emptyBody}>{chat.local ? 'This offline model is part of Premium.' : 'This model is part of Premium.'} {localOnly ? 'Sign in to use the free built-in models or to upgrade.' : 'You can upgrade, or keep chatting with a free built-in model.'}</Text>
          <Pressable testID="chat-upgrade" accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && s.pressed]} onPress={upgrade}><Text style={s.primaryText}>{localOnly ? 'See plans' : 'Upgrade to Premium'}</Text></Pressable>
          {!localOnly && <Pressable testID="chat-use-free-model" accessibilityRole="button" style={({ pressed }) => [s.secondary, pressed && s.pressed]} onPress={switchToFree}><Text style={s.secondaryText}>Use a free model</Text></Pressable>}
        </View> : setup ? <View testID="chat-setup" style={s.setup}>
          <Text testID="chat-key-required" style={s.emptyBody}>{noLocalModel ? 'Add an offline model to chat on this device.' : model?.unavailable_reason === 'Image storage unavailable' ? 'Image storage is temporarily unavailable, so no image request will be sent. Choose another model.' : `${model?.name || 'This model'} is a cloud model from ${model?.vendor || 'another company'}. It only works with your own ${model?.vendor || 'provider'} API key, which that company bills you for. Add your key, or choose another model above.`}</Text>
          {!localOnly && !noLocalModel && <Pressable testID="chat-add-api-key" accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && s.pressed]} onPress={() => router.push('/keys')}><Text style={s.primaryText}>Add an API key</Text></Pressable>}
          <Pressable testID="chat-get-offline-model" accessibilityRole="button" style={({ pressed }) => [noLocalModel ? s.primary : s.secondary, pressed && s.pressed]} onPress={() => router.push('/library')}><Text style={noLocalModel ? s.primaryText : s.secondaryText}>Get an offline model</Text></Pressable>
        </View> : <>
          <Text testID="chat-empty-description" style={s.emptyBody}>{chat.local ? 'Your model runs on this device. Browsing is optional and goes online.' : model?.kind === 'search' ? 'Answers from the live web, with sources.' : 'Ask anything.'}</Text>
          {prefs.suggestions && model?.kind !== 'image' && <View testID="chat-ideas" style={s.ideas}>{ideas.map((idea, i) => <Pressable key={idea.title} testID={`chat-idea-${i}`} accessibilityRole="button" style={({ pressed }) => [s.ideaWrap, pressed && s.pressed]} onPress={() => { tap(); setInput(idea.draft); field.current?.focus(); }}><Glass style={s.idea}><Text style={s.ideaTitle}>{idea.title}</Text><Text style={s.ideaDetail} numberOfLines={2}>{idea.detail}</Text></Glass></Pressable>)}</View>}
        </>}
      </ScrollView> : <FlatList ref={list} style={s.flex} data={chat.messages} keyExtractor={m => m.id} testID="message-list" contentContainerStyle={s.listContent} showsVerticalScrollIndicator={false} onScroll={e => { const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent; atBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 100; }} scrollEventThrottle={64} onContentSizeChange={() => { if (atBottom.current) list.current?.scrollToEnd({ animated: false }); }} keyboardDismissMode="interactive" keyboardShouldPersistTaps="handled" extraData={speakingId} renderItem={({ item }) => <MessageRow onEditImage={editImage} onSpeak={readAloud} speaking={speakingId === item.id} message={item} textSize={prefs.textSize} working={chat.streaming && item.id === last?.id && item.role === 'assistant'} onRegenerate={item.id === last?.id && item.role === 'assistant' && !chat.streaming && ready ? () => { void regenerate(); } : undefined} />} />}
      <View style={s.notices}>
        {blocked && <Notice testID="chat-offline-unavailable" text={offlineUnavailableReason} />}
        {!!chat.error && <Notice testID="chat-error" text={chat.error} error />}
        {!chat.loaded && !chat.loading && <Pressable testID="chat-retry-load" onPress={chat.retryLoad} style={s.retry}><Text style={s.retryText}>Try loading again</Text></Pressable>}
        {blocker && <View testID="chat-blocker" style={s.blocker}><Text testID="chat-blocker-text" style={s.blockerText}>{blocker.text}</Text>{!!blocker.action && <Pressable testID="chat-blocker-action" accessibilityRole="button" style={s.blockerButton} onPress={blocker.go}><Text style={s.blockerAction}>{blocker.action}</Text></Pressable>}</View>}
      </View>
      <View style={[s.composerWrap, { paddingBottom: Math.max(insets.bottom, 10) }]}>
        {offlineSession && !localOnly && <Text testID="chat-offline-session" style={s.attachHint}>Using saved on-device access. Cloud features need a connection.</Text>}
        {(attachBusy || pickerBusy) && <View testID="chat-attachment-busy" style={s.attachRow}><ActivityIndicator color={colors.secondaryText} /><Text style={s.attachHint}>Choosing or preparing attachment…</Text></View>}
        {attachments.some(item => item.kind === 'file') && <Text testID="chat-file-excerpt-note" style={s.attachHint}>Text excerpts only, within the message limit. Full files are not uploaded.</Text>}
        {!imageModel && !attachBusy && <ChatMemoryControl />}
        {(!imageModel || !!webPage) && <ChatWebAttachment page={webPage} local={chat.local} disabled={chat.streaming} onBrowse={browse} onRemove={() => setWebPage(null)} />}
        {imageModel && !!webPage && <Notice testID="chat-web-unsupported" error text="Choose a text model to discuss this web page, or remove the excerpt." />}
        {attachments.length > 0 && <View testID="chat-attachments" style={s.chips}>{attachments.map(item => <View key={item.id} testID={`attachment-${item.kind}`} style={s.chip}>{item.kind === 'image' ? <Image source={{ uri: item.uri }} style={s.thumb} accessibilityLabel="Attached picture" /> : <Icon name="document-text-outline" sf="doc.text" size={16} color={colors.secondaryText} />}<Text style={s.chipText} numberOfLines={1}>{item.name}</Text><Pressable testID={`attachment-remove-${item.id}`} accessibilityRole="button" accessibilityLabel={`Remove ${item.name}`} hitSlop={10} onPress={() => setAttachments(current => current.filter(a => a.id !== item.id))}><Icon name="close" sf="xmark" size={13} color={colors.secondaryText} /></Pressable></View>)}</View>}
        {hasPicture && !picturesOk && <Notice testID="chat-picture-unsupported" text="This model can’t look at pictures. Remove the picture or choose another model." error />}
        {!!attachError && <Notice testID="chat-attach-error" text={attachError} error />}
        <Glass style={s.composer}>
          <Pressable testID="chat-attach-button" accessibilityRole="button" accessibilityLabel="Add a picture or file" disabled={chat.streaming || chat.loading || attachBusy || pickerBusy} style={({ pressed }) => [s.attach, pressed && s.pressed]} onPress={() => { tap(); setAttachError(''); setAttachMenu(true); }}><Icon name="add" sf="plus" size={22} color={colors.onSurface} /></Pressable>
          <TextInput ref={field} testID="chat-input" value={input} onChangeText={setInput} placeholder={imageModel ? (hasPicture ? 'Describe the change' : 'Describe an image') : 'Ask anything'} placeholderTextColor={colors.muted} style={s.input} multiline rows={1} maxLength={12000} editable={!chat.loading} />
          {canTalk && <Pressable testID="chat-voice-button" accessibilityRole="button" accessibilityLabel="Talk with your voice" style={({ pressed }) => [s.attach, pressed && s.pressed]} onPress={() => { void openVoice(); }}><Icon name="mic-outline" sf="waveform" size={21} color={colors.onSurface} /></Pressable>}
          <Pressable testID={chat.streaming ? 'chat-stop-button' : 'chat-send-button'} accessibilityRole="button" accessibilityLabel={chat.streaming ? 'Stop generation' : 'Send message'} onPress={chat.streaming ? chat.stop : send} disabled={!chat.streaming && !canSend && !(blocker && hasDraft)} style={({ pressed }) => [s.send, !canSend && !chat.streaming && !(blocker && hasDraft) && s.disabledSend, pressed && s.pressed]}><Icon name={chat.streaming ? 'stop' : 'arrow-up'} sf={chat.streaming ? 'stop.fill' : 'arrow.up'} color={colors.onInk} size={chat.streaming ? 14 : 19} /></Pressable>
        </Glass>
        {usingCredits && credits ? <Pressable testID="chat-credits" accessibilityRole="button" style={s.credits} onPress={upgrade}><Text style={s.accuracy}>{credits.remaining} of {credits.free_limit} free messages left today · <Text style={s.creditsLink}>Upgrade</Text></Text></Pressable>
          : <Text testID="chat-accuracy-note" style={[s.accuracy, s.accuracyPad]}>AI can make mistakes. Check important info.</Text>}
      </View>
    </KeyboardAvoidingView>
    <View testID="menu-edge" style={edgeStyles.strip} {...edge.panHandlers} />
    <SideMenu visible={menu} onClose={() => setMenu(false)} currentId={chat.cid} onNewChat={() => open('new')} onOpenChat={open} onNavigate={go} onDeletedCurrent={() => open('new')} />
    <Sheet testID="attach-sheet" visible={attachMenu} title="Add to message" onDismiss={() => { void afterAttachDismiss(); }} onClose={() => setAttachMenu(false)}>
      <Pressable testID="attach-web" accessibilityRole="button" style={({ pressed }) => [s.attachRow, pressed && s.pressed]} onPress={browse}><Icon name="globe-outline" sf="globe" size={20} /><View style={s.flex}><Text style={s.secondaryText}>Web page</Text><Text testID="attach-web-hint" style={s.attachHint}>Search, open a page, then review an excerpt. Works with local models too.</Text></View></Pressable>
      <Pressable testID="attach-photo" accessibilityRole="button" disabled={attachBusy || pickerBusy} style={({ pressed }) => [s.attachRow, pressed && s.pressed]} onPress={() => attach('image')}><Icon name="image-outline" sf="photo" size={20} /><View style={s.flex}><Text style={s.secondaryText}>Pictures</Text><Text testID="attach-photo-limit" style={s.attachHint}>Up to 20. Resized on your phone for this reply, not saved.</Text></View></Pressable>
      <Pressable testID="attach-file" accessibilityRole="button" disabled={attachBusy || pickerBusy} style={({ pressed }) => [s.attachRow, pressed && s.pressed]} onPress={() => attach('file')}><Icon name="document-text-outline" sf="doc.text" size={20} /><View style={s.flex}><Text style={s.secondaryText}>Text file</Text><Text testID="attach-file-limit" style={s.attachHint}>Select files up to 15 GB each. Only a bounded text excerpt is read, not the entire file. No ZIPs. iOS may need free space to prepare a copy.</Text></View></Pressable>
    </Sheet>
    <VoiceMode engines={voice} handsFree={prefs.handsFree} pauseMs={prefs.voicePause} modelName={modelName} onSay={say} onStopReply={chat.stop} onClose={() => { setVoice(null); chat.stop(); void releaseOfflineVoice(); }} />
    <Sheet testID="ai-consent-sheet" visible={!!consent} title="Sharing with AI companies" onClose={() => setConsent(null)}>
      <Text testID="ai-consent-text" style={s.sheetText}>Cloud and built-in models are run by other companies. Your messages, attachments, web excerpts, enabled memories, custom instructions and recent conversation go to the company running the model (OpenAI, Google, Anthropic or Perplexity). Cloud voice recordings go to OpenAI. Local inference and local voice stay on this device. Optional browsing sends searches and visits to websites, not to the local model’s provider.</Text>
      <Pressable testID="ai-consent-agree" accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && s.pressed]} onPress={() => { const next = consent; setPrefs({ aiConsent: true }); consented.current = true; setConsent(null); next?.(); }}><Text style={s.primaryText}>Allow and continue</Text></Pressable>
      <Pressable testID="ai-consent-decline" accessibilityRole="button" style={({ pressed }) => [s.secondary, pressed && s.pressed]} onPress={() => setConsent(null)}><Text style={s.secondaryText}>Not now</Text></Pressable>
    </Sheet>
    <Sheet testID="voice-key-sheet" visible={needKey} title="Set up voice" onClose={() => setNeedKey(false)}>
      <Pressable testID="voice-microphone-help" accessibilityRole="button" style={s.secondary} onPress={() => { setNeedKey(false); router.push('/microphone'); }}><Text style={s.secondaryText}>Check microphone permission</Text></Pressable>
      <Text testID="voice-key-text" style={s.sheetText}>Voice needs a way to hear you and to speak. Use offline voice models that run on this phone, with no key and nothing sent anywhere{localOnly ? '.' : ', or add your own OpenAI API key, which OpenAI bills you for. Your key stays on this phone.'}</Text>
      <Pressable testID="voice-offline-setup" accessibilityRole="button" style={({ pressed }) => [s.primary, pressed && s.pressed]} onPress={() => { setNeedKey(false); router.push('/voice'); }}><Text style={s.primaryText}>Set up offline voice</Text></Pressable>
      {!localOnly && <Pressable testID="voice-key-add" accessibilityRole="button" style={({ pressed }) => [s.secondary, pressed && s.pressed]} onPress={() => { setNeedKey(false); router.push('/keys'); }}><Text style={s.secondaryText}>Add OpenAI key</Text></Pressable>}
    </Sheet>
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
  composerWrap: { paddingHorizontal: 14, paddingTop: 6 }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }, chip: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%', minHeight: 44, borderRadius: 16, paddingLeft: 8, paddingRight: 12, backgroundColor: c.surfaceSecondary }, thumb: { width: 32, height: 32, borderRadius: 8 }, chipText: { color: c.onSurface, fontSize: 13, maxWidth: 170 },
  attach: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginRight: 2 }, attachRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingVertical: 8 }, attachHint: { color: c.secondaryText, fontSize: 13, lineHeight: 18, marginTop: 2 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', paddingLeft: 7, paddingRight: 7, paddingVertical: 7, borderRadius: 29, minHeight: 58 },
  input: { flex: 1, color: c.onSurface, fontSize: 16, minHeight: 44, maxHeight: 130, paddingTop: 11, paddingBottom: 11, fontWeight: '400', ...(Platform.OS === 'web' ? { outlineStyle: 'none' } as object : {}) },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', marginLeft: 8 }, disabledSend: { opacity: .25 },
  accuracy: { color: c.muted, fontSize: 11, textAlign: 'center' }, accuracyPad: { paddingTop: 8, paddingBottom: 2 }, credits: { minHeight: 32, justifyContent: 'center' }, creditsLink: { color: c.onSurface, textDecorationLine: 'underline' },
  sheetText: { fontSize: 15, color: c.secondaryText, lineHeight: 22 },
  blocker: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surfaceSecondary, borderRadius: 18, paddingLeft: 16, paddingRight: 6, paddingVertical: 6, marginBottom: 4 }, blockerText: { flex: 1, color: c.onSurface, fontSize: 13, lineHeight: 18, paddingVertical: 6 }, blockerButton: { minHeight: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }, blockerAction: { color: c.onInk, fontSize: 13, fontWeight: '600' },
  retry: { minHeight: 44, justifyContent: 'center' }, retryText: { color: c.onSurface, fontSize: 14, textDecorationLine: 'underline' }, pressed: { opacity: .6 },
}));
// A thin strip along the left edge that listens for the swipe; it sits over the chat without covering the header or composer.
const edgeStyles = StyleSheet.create({ strip: { position: 'absolute', left: 0, top: 80, bottom: 180, width: 32 } });

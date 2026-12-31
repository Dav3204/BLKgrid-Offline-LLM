import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { fetch as streamFetch } from 'expo/fetch';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/src/auth/auth-context';
import { Engine, usePrefs } from '@/src/state/prefs';
import { useLibrary } from '@/src/local/library';
import { ChatMessage, LocalConversation } from '@/src/local/types';
import { localReply } from '@/src/local/runtime';
import { engineParams, presets } from '@/src/local/tuning';
import { CloudModel, canonicalModel } from '@/src/models';
import { getProviderKey } from '@/src/cloud-keys';
import { readCustomModels } from '@/src/custom-models';
import { API_URL } from '@/src/config';
import { saveDeviceImage } from './device-images';
import { WebContext, WEB_GUARD, webReference } from '@/src/browser/context';
import { useMemory } from '@/src/memory/context';
import { MEMORY_GUARD } from '@/src/memory/rules';

// routeId 'new' is an unsaved chat: the conversation is created on first send.
export function useConversation(routeId: string, premium = false) {
  const isNew = routeId === 'new';
  const auth = useAuth(); const { prefs, setPrefs } = usePrefs(); const library = useLibrary(); const qc = useQueryClient();
  const memory = useMemory();
  const libraryRef = useRef(library); useEffect(() => { libraryRef.current = library; }, [library]);
  const prefsRef = useRef(prefs); useEffect(() => { prefsRef.current = prefs; }, [prefs]);
  const [cid, setCid] = useState<string | null>(isNew ? null : routeId); const cidRef = useRef(cid);
  const [messages, setMessages] = useState<ChatMessage[]>([]); const [title, setTitle] = useState('New Chat'); const [savedModel, setSavedModel] = useState('');
  const [loading, setLoading] = useState(!isNew); const [streaming, setStreaming] = useState(false); const [error, setError] = useState(''); const [reload, setReload] = useState(0); const [loaded, setLoaded] = useState(isNew);
  const [modelSaving, setModelSaving] = useState(false); const [limitHit, setLimitHit] = useState(false);
  const premiumRef = useRef(premium); useEffect(() => { premiumRef.current = premium; }, [premium]);
  const abort = useRef<AbortController | null>(null); const working = useRef(false);
  // The text of the newest finished reply, for voice mode to speak.
  const lastReply = useRef('');
  const lastWeb = useRef<{ userId: string; page: WebContext } | null>(null);
  const { authFetch } = auth;
  const local = cid ? cid.startsWith('local-chat-') : prefs.engine === 'on_device' || auth.localOnly || auth.offlineSession;
  // An unsaved chat follows the model chosen in the picker.
  const modelId = cid ? savedModel : local ? (library.models.find(m => m.id === prefs.modelId) || library.models[0])?.id || '' : prefs.modelId;

  useEffect(() => {
    if (isNew || !library.ready) return; let alive = true;
    Promise.resolve().then(async () => {
      if (!alive) return; setLoading(true); setError(''); setLoaded(false);
      try {
        if (routeId.startsWith('local-chat-')) {
          const conv = libraryRef.current.chats.find(c => c.id === routeId); if (!conv) throw new Error('This local conversation was not found.');
          if (alive) { setMessages(conv.messages); setTitle(conv.title); setSavedModel(conv.model_id); }
        } else {
          const res = await authFetch(`/api/conversations/${routeId}/messages`); const data = await res.json();
          if (!res.ok) throw new Error(data.detail || 'Could not load this conversation.');
          if (alive) { setMessages(data.messages); setTitle(data.conversation.title); setSavedModel(canonicalModel(data.conversation.model_id)); }
        }
        if (alive) setLoaded(true);
      } catch (e: any) { if (alive) setError(e.message); } finally { if (alive) setLoading(false); }
    });
    return () => { alive = false; };
  }, [routeId, isNew, authFetch, library.ready, reload]);
  useEffect(() => () => abort.current?.abort(), []);
  // Leaving the app: an offline reply stops unless "Run in background" is on.
  // A cloud reply keeps going on the server, which sends a notification when it is done.
  const away = useRef(false); const localRef = useRef(local); useEffect(() => { localRef.current = local; }, [local]);
  useEffect(() => { const sub = AppState.addEventListener('change', next => {
    const id = cidRef.current; const cloud = !!id && !localRef.current;
    if (next === 'background' && working.current) {
      // Free plan: replies do not continue in the background.
      if (!premiumRef.current) abort.current?.abort();
      else if (cloud) { away.current = true; authFetch(`/api/conversations/${id}/away`, { method: 'POST', body: JSON.stringify({ away: true }) }).catch(() => {}); }
      else if (!prefsRef.current.backgroundRun) abort.current?.abort();
    }
    if (next === 'active' && working.current && cloud) authFetch(`/api/conversations/${id}/away`, { method: 'POST', body: JSON.stringify({ away: false }) }).catch(() => {});
  }); return () => sub.remove(); }, [authFetch]);
  // After coming back: wait for the reply the server finished (or is finishing) without us.
  const recover = async (id: string, count: number, signal: AbortSignal) => {
    for (let n = 0; n < 120 && !signal.aborted; n++) {
      const res = await authFetch(`/api/conversations/${id}/messages`).catch(() => null);
      const data = res?.ok ? await res.json() : null;
      if (data && data.messages.length > count && data.messages[data.messages.length - 1].role === 'assistant') { setMessages(data.messages); return true; }
      await new Promise(resolve => setTimeout(resolve, 2500));
    }
    return false;
  };

  const clearLimit = useCallback(() => setLimitHit(false), []);
  const saveLocal = async (id: string, model: string, next: ChatMessage[], nextTitle: string) => {
    const chat: LocalConversation = { id, title: nextTitle, model_id: model, engine: 'on_device', updated_at: new Date().toISOString(), last_preview: next[next.length - 1]?.content.slice(0, 120) || '', messages: next };
    await libraryRef.current.saveChat(chat);
  };
  const changeModel = async (nextId: string, engine: Engine) => {
    if (working.current || modelSaving) return false;
    if (!cidRef.current) { setPrefs({ modelId: nextId, engine }); return true; }
    setModelSaving(true); setError('');
    try {
      const id = cidRef.current;
      if (local) {
        const conv = libraryRef.current.chats.find(c => c.id === id);
        if (!conv || !libraryRef.current.models.some(m => m.id === nextId)) throw new Error('This local model is no longer available.');
        await libraryRef.current.saveChat({ ...conv, model_id: nextId, updated_at: new Date().toISOString() });
      } else {
        const res = await authFetch(`/api/conversations/${id}/model`, { method: 'PATCH', body: JSON.stringify({ model_id: nextId }) });
        const data = await res.json(); if (!res.ok) throw new Error(data.detail || 'Could not save your model choice.');
        void qc.invalidateQueries({ queryKey: ['conversations'] });
      }
      setSavedModel(nextId); setPrefs({ modelId: nextId, engine }); return true;
    } catch (e: any) { setError(e.message); return false; } finally { setModelSaving(false); }
  };
  // regenerate=true answers the last user message again instead of adding one.
  const run = async (text: string, regenerate: boolean, images: string[] = [], webContext?: WebContext, memoryInput?: string) => {
    if (working.current || modelSaving || !loaded || !modelId) return false;
    const previous = messages.filter(m => !m.failed);
    const lastUser = previous.map(m => m.role).lastIndexOf('user');
    const page = webContext || (regenerate && lastWeb.current?.userId === previous[lastUser]?.id ? lastWeb.current?.page : undefined);
    if (regenerate && previous[lastUser]?.web_context_used && !page) { setError('Reattach the web page to regenerate this reply. Excerpts are not saved.'); return false; }
    const content = regenerate ? previous[lastUser]?.content : text.trim();
    if (!content) return false;
    working.current = true; away.current = false; setStreaming(true); setError('');
    const controller = new AbortController(); abort.current = controller;
    const assistant: ChatMessage = { id: `assistant-${Date.now()}`, role: 'assistant', content: '' };
    const next: ChatMessage[] = regenerate ? previous.slice(0, lastUser + 1) : [...previous, { id: `user-${Date.now()}`, role: 'user', content, web_context_used: !!page }];
    const nextTitle = title === 'New Chat' ? content.slice(0, 48) : title;
    // Free plan: offline models run on a fixed low-power, slow setting.
    const tuning = premium ? prefs : { ...prefs, ...presets.saver(prefs.memoryGb), focus: 0.95, repeatPenalty: 1.1, lockMemory: false };
    let accepted = false; let full = ''; let finalImage: string | null = null; let finalSources: string[] = [];
    const updateAssistant = (patch: Partial<ChatMessage>) => setMessages(current => current.map(m => m.id === assistant.id ? { ...m, ...patch } : m));
    const wasLocal = local; const model = modelId; let id = cidRef.current;
    const adopt = (created: string) => { id = created; cidRef.current = created; setCid(created); setSavedModel(model); };
    setMessages([...next, assistant]);
    try {
      if (wasLocal) {
        const file = libraryRef.current.models.find(m => m.id === model); if (!file) throw new Error('Import this model again, or choose another local model.');
        if (!id) adopt(`local-chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
        // localReply is the only inference path here; there is no cloud fallback.
        await saveLocal(id!, model, next, nextTitle); accepted = true; setTitle(nextTitle);
        const grounded = page ? next.map((message, index) => index === next.length - 1 ? { ...message, content: message.content + webReference(page) } : message) : next;
        const sources = page ? [page.url] : [];
        lastWeb.current = page ? { userId: next[next.length - 1].id, page } : null;
        full = await localReply(file, grounded, prefs.systemPrompt + (page ? WEB_GUARD : '') + (memory.context ? MEMORY_GUARD + memory.context : ''), premium ? prefs.temperature : 0.7, tuning, premium && prefs.keepLoaded, token => { full += token; updateAssistant({ content: full }); }, controller.signal);
        updateAssistant({ content: full, citations: sources });
        await saveLocal(id!, model, [...next, { ...assistant, content: full, citations: sources }], nextTitle);
      } else {
        if (!id) {
          const created = await authFetch('/api/conversations', { method: 'POST', body: JSON.stringify({ title: 'New Chat', model_id: model, engine: 'cloud' }) });
          const json = await created.json(); if (!created.ok) throw new Error(json.detail || 'Could not start a chat.');
          adopt(json.id);
        }
        // Your own key for this model's provider is read from this device and sent only with this request.
        const info = qc.getQueriesData<CloudModel[]>({ queryKey: ['models'] }).flatMap(([, list]) => list || []).find(m => m.id === model);
        const own = model.startsWith('custom:') && auth.user ? (await readCustomModels(auth.user.user_id)).find(m => `custom:${m.id}` === model) : null;
        const ownKey = own ? own.key : info && !info.builtin && auth.user ? await getProviderKey(auth.user.user_id, info.key_provider) : null;
        const res = await streamFetch(`${API_URL}/api/conversations/${id}/stream`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}`, ...(ownKey && { 'X-Provider-Key': ownKey }) }, body: JSON.stringify({ content, model_id: model, engine: 'cloud', temperature: prefs.temperature, system_prompt: prefs.systemPrompt || null, regenerate, premium, ...(memory.context && { memory_context: memory.context }), ...(page && { web_context: page }), ...(images.length > 0 && { images }), ...(own && { custom: { model: own.model, base_url: own.baseUrl } }), history_limit: premium ? engineParams(tuning).history : 8 }), signal: controller.signal });
        if (res.status === 401) { await auth.signOut(); throw new Error('Your session expired. Please sign in again.'); }
        if (res.status === 402) { setLimitHit(true); throw new Error('You’ve used today’s free messages.'); }
        if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not send this message.'); }
        if (!res.body) throw new Error('Streaming is unavailable. Please try again.');
        accepted = true; setTitle(nextTitle);
        lastWeb.current = page ? { userId: next[next.length - 1].id, page } : null;
        const reader = res.body.getReader(); const decoder = new TextDecoder(); let buffer = ''; let finished = false;
        const consume = (block: string) => {
          const event = block.match(/^event:\s*(.+)$/m)?.[1]; const dataLine = block.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');
          if (!dataLine) return; const data = JSON.parse(dataLine);
          if (event === 'error') throw new Error(data.message || 'Generation failed.');
          if (event === 'delta') { full += data.content; updateAssistant({ content: full }); }
          if (event === 'image') {
            // A picture made with the user's own OpenAI key arrives here and is kept on this device only.
            if (data.data) saveDeviceImage(data.image_id, data.data).catch(() => {});
            finalImage = data.image_id; updateAssistant({ image_id: finalImage });
          }
          if (event === 'sources') { finalSources = data.citations || []; updateAssistant({ citations: finalSources }); }
          if (event === 'done') { finished = true; full = data.content; finalImage = data.image_id; finalSources = data.citations || []; updateAssistant({ content: full, image_id: finalImage, citations: finalSources }); }
        };
        try {
          for (;;) { const { value, done } = await reader.read(); if (done) break; buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n'); const blocks = buffer.split('\n\n'); buffer = blocks.pop() || ''; for (const block of blocks) consume(block); }
          buffer += decoder.decode(); if (buffer.trim()) consume(buffer);
          if (!finished) throw new Error('The connection ended before the reply finished.');
        } finally { reader.releaseLock(); }
      }
      lastReply.current = full; if (!regenerate && memoryInput) await memory.learn(memoryInput); return true;
    } catch (e: any) {
      const stopped = controller.signal.aborted;
      if (!stopped && !wasLocal && accepted && away.current && id && await recover(id, next.length, controller.signal)) return true;
      setError(stopped ? 'Generation stopped.' : e.message || 'Unable to generate a reply.');
      if (accepted) { if (full) updateAssistant({ content: full, failed: true }); else setMessages(next); }
      else setMessages(previous);
      return false;
    } finally { working.current = false; setStreaming(false); abort.current = null; if (!wasLocal) { void qc.invalidateQueries({ queryKey: ['conversations'] }); void qc.invalidateQueries({ queryKey: ['plan'] }); } }
  };
  return { lastReply, limitHit, clearLimit, cid, local, messages, title, modelId, changeModel, modelSaving, loading, streaming, error, setError, loaded, send: (text: string, images?: string[], page?: WebContext, memoryInput?: string) => run(text, false, images, page, memoryInput ?? (images?.length || page ? undefined : text)), regenerate: (page?: WebContext) => run('', true, [], page), stop: () => abort.current?.abort(), retryLoad: () => setReload(n => n + 1) };
}

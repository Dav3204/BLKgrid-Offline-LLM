import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { fetch as streamFetch } from 'expo/fetch';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/src/auth/auth-context';
import { Engine, usePrefs } from '@/src/state/prefs';
import { useLibrary } from '@/src/local/library';
import { ChatMessage, LocalConversation } from '@/src/local/types';
import { localReply } from '@/src/local/runtime';
import { engineParams } from '@/src/local/tuning';
import { canonicalModel } from '@/src/models';
import { API_URL } from '@/src/config';

// routeId 'new' is an unsaved chat: the conversation is created on first send.
export function useConversation(routeId: string) {
  const isNew = routeId === 'new';
  const auth = useAuth(); const { prefs, setPrefs } = usePrefs(); const library = useLibrary(); const qc = useQueryClient();
  const libraryRef = useRef(library); libraryRef.current = library;
  const prefsRef = useRef(prefs); prefsRef.current = prefs;
  const [cid, setCid] = useState<string | null>(isNew ? null : routeId); const cidRef = useRef(cid);
  const [messages, setMessages] = useState<ChatMessage[]>([]); const [title, setTitle] = useState('New Chat'); const [savedModel, setSavedModel] = useState('');
  const [loading, setLoading] = useState(!isNew); const [streaming, setStreaming] = useState(false); const [error, setError] = useState(''); const [reload, setReload] = useState(0); const [loaded, setLoaded] = useState(isNew);
  const [modelSaving, setModelSaving] = useState(false);
  const abort = useRef<AbortController | null>(null); const working = useRef(false);
  const { authFetch } = auth;
  const local = cid ? cid.startsWith('local-chat-') : prefs.engine === 'on_device' || auth.localOnly;
  // An unsaved chat follows the model chosen in the picker.
  const modelId = cid ? savedModel : local ? (library.models.find(m => m.id === prefs.modelId) || library.models[0])?.id || '' : prefs.modelId;

  useEffect(() => {
    if (isNew || !library.ready) return; let alive = true; setLoading(true); setError(''); setLoaded(false);
    (async () => {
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
    })();
    return () => { alive = false; };
  }, [routeId, isNew, authFetch, library.ready, reload]);
  useEffect(() => () => abort.current?.abort(), []);
  // "Run in background" off: leaving the app stops the reply.
  useEffect(() => { const sub = AppState.addEventListener('change', next => { if (next === 'background' && !prefsRef.current.backgroundRun) abort.current?.abort(); }); return () => sub.remove(); }, []);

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
  const run = async (text: string, regenerate: boolean) => {
    if (working.current || modelSaving || !loaded || !modelId) return false;
    const previous = messages.filter(m => !m.failed);
    const lastUser = previous.map(m => m.role).lastIndexOf('user');
    const content = regenerate ? previous[lastUser]?.content : text.trim();
    if (!content) return false;
    working.current = true; setStreaming(true); setError('');
    const controller = new AbortController(); abort.current = controller;
    const assistant: ChatMessage = { id: `assistant-${Date.now()}`, role: 'assistant', content: '' };
    const next: ChatMessage[] = regenerate ? previous.slice(0, lastUser + 1) : [...previous, { id: `user-${Date.now()}`, role: 'user', content }];
    const nextTitle = title === 'New Chat' ? content.slice(0, 48) : title;
    const tuning = { cpuPower: prefs.cpuPower, performance: prefs.performance, speed: prefs.speed };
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
        full = await localReply(file, next, prefs.systemPrompt, prefs.temperature, tuning, token => { full += token; updateAssistant({ content: full }); }, controller.signal);
        updateAssistant({ content: full });
        await saveLocal(id!, model, [...next, { ...assistant, content: full }], nextTitle);
      } else {
        if (!id) {
          const created = await authFetch('/api/conversations', { method: 'POST', body: JSON.stringify({ title: 'New Chat', model_id: model, engine: 'cloud' }) });
          const json = await created.json(); if (!created.ok) throw new Error(json.detail || 'Could not start a chat.');
          adopt(json.id);
        }
        const res = await streamFetch(`${API_URL}/api/conversations/${id}/stream`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` }, body: JSON.stringify({ content, model_id: model, engine: 'cloud', temperature: prefs.temperature, system_prompt: prefs.systemPrompt || null, regenerate, history_limit: engineParams(tuning).history }), signal: controller.signal });
        if (res.status === 401) { await auth.signOut(); throw new Error('Your session expired. Please sign in again.'); }
        if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not send this message.'); }
        if (!res.body) throw new Error('Streaming is unavailable. Please try again.');
        accepted = true; setTitle(nextTitle);
        const reader = res.body.getReader(); const decoder = new TextDecoder(); let buffer = ''; let finished = false;
        const consume = (block: string) => {
          const event = block.match(/^event:\s*(.+)$/m)?.[1]; const dataLine = block.split('\n').filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');
          if (!dataLine) return; const data = JSON.parse(dataLine);
          if (event === 'error') throw new Error(data.message || 'Generation failed.');
          if (event === 'delta') { full += data.content; updateAssistant({ content: full }); }
          if (event === 'image') { finalImage = data.image_id; updateAssistant({ image_id: finalImage }); }
          if (event === 'sources') { finalSources = data.citations || []; updateAssistant({ citations: finalSources }); }
          if (event === 'done') { finished = true; full = data.content; finalImage = data.image_id; finalSources = data.citations || []; updateAssistant({ content: full, image_id: finalImage, citations: finalSources }); }
        };
        try {
          for (;;) { const { value, done } = await reader.read(); if (done) break; buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n'); const blocks = buffer.split('\n\n'); buffer = blocks.pop() || ''; for (const block of blocks) consume(block); }
          buffer += decoder.decode(); if (buffer.trim()) consume(buffer);
          if (!finished) throw new Error('The connection ended before the reply finished.');
        } finally { reader.releaseLock(); }
      }
      return true;
    } catch (e: any) {
      const stopped = controller.signal.aborted;
      setError(stopped ? 'Generation stopped.' : e.message || 'Unable to generate a reply.');
      if (accepted) { if (full) updateAssistant({ content: full, failed: true }); else setMessages(next); }
      else setMessages(previous);
      return false;
    } finally { working.current = false; setStreaming(false); abort.current = null; if (!wasLocal) void qc.invalidateQueries({ queryKey: ['conversations'] }); }
  };
  return { cid, local, messages, title, modelId, changeModel, modelSaving, loading, streaming, error, setError, loaded, send: (text: string) => run(text, false), regenerate: () => run('', true), stop: () => abort.current?.abort(), retryLoad: () => setReload(n => n + 1) };
}

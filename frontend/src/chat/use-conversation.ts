import { useEffect, useRef, useState } from 'react';
import { fetch as streamFetch } from 'expo/fetch';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/src/auth/auth-context';
import { usePrefs } from '@/src/state/prefs';
import { useLibrary } from '@/src/local/library';
import { ChatMessage, LocalConversation } from '@/src/local/types';
import { localReply } from '@/src/local/runtime';
import { canonicalModel } from '@/src/models';
import { API_URL } from '@/src/config';

export function useConversation(id: string) {
  const local = id.startsWith('local-chat-'); const auth = useAuth(); const { prefs } = usePrefs(); const library = useLibrary(); const qc = useQueryClient();
  const libraryRef = useRef(library); libraryRef.current = library;
  const [messages, setMessages] = useState<ChatMessage[]>([]); const [title, setTitle] = useState('New Chat'); const [modelId, setModelId] = useState('');
  const [loading, setLoading] = useState(true); const [streaming, setStreaming] = useState(false); const [error, setError] = useState(''); const [reload, setReload] = useState(0); const [loaded, setLoaded] = useState(false);
  const [modelSaving, setModelSaving] = useState(false);
  const abort = useRef<AbortController | null>(null); const working = useRef(false);
  const { authFetch } = auth;
  useEffect(() => {
    if (!library.ready) return; let alive = true; setLoading(true); setError(''); setLoaded(false);
    (async () => {
      try {
        if (local) {
          const conv = libraryRef.current.chats.find(c => c.id === id); if (!conv) throw new Error('This local conversation was not found.');
          if (alive) { setMessages(conv.messages); setTitle(conv.title); setModelId(conv.model_id); }
        } else {
          const res = await authFetch(`/api/conversations/${id}/messages`); const data = await res.json();
          if (!res.ok) throw new Error(data.detail || 'Could not load this conversation.');
          if (alive) { setMessages(data.messages); setTitle(data.conversation.title); setModelId(canonicalModel(data.conversation.model_id)); }
        }
        if (alive) setLoaded(true);
      } catch (e: any) { if (alive) setError(e.message); } finally { if (alive) setLoading(false); }
    })();
    return () => { alive = false; abort.current?.abort(); };
  }, [id, local, authFetch, library.ready, reload]);

  const saveLocal = async (next: ChatMessage[], nextTitle: string) => {
    const chat: LocalConversation = { id, title: nextTitle, model_id: modelId, engine: 'on_device', updated_at: new Date().toISOString(), last_preview: next[next.length - 1]?.content.slice(0, 120) || '', messages: next };
    await libraryRef.current.saveChat(chat);
  };
  const changeModel = async (nextId: string) => {
    if (working.current || modelSaving) return false;
    setModelSaving(true); setError('');
    try {
      if (local) {
        const conv = libraryRef.current.chats.find(c => c.id === id);
        if (!conv || !libraryRef.current.models.some(m => m.id === nextId)) throw new Error('This local model is no longer available.');
        await libraryRef.current.saveChat({ ...conv, model_id: nextId, updated_at: new Date().toISOString() });
      } else {
        const res = await authFetch(`/api/conversations/${id}/model`, { method: 'PATCH', body: JSON.stringify({ model_id: nextId }) });
        const data = await res.json(); if (!res.ok) throw new Error(data.detail || 'Could not save your model choice.');
        void qc.invalidateQueries({ queryKey: ['conversations'] });
      }
      setModelId(nextId); return true;
    } catch (e: any) { setError(e.message); return false; } finally { setModelSaving(false); }
  };
  const send = async (text: string) => {
    if (!text.trim() || working.current || modelSaving || !loaded || !modelId) return false;
    working.current = true; setStreaming(true); setError('');
    const controller = new AbortController(); abort.current = controller;
    const userMessage: ChatMessage = { id: `user-${Date.now()}`, role: 'user', content: text.trim() };
    const assistant: ChatMessage = { id: `assistant-${Date.now()}`, role: 'assistant', content: '' };
    const previous = messages.filter(m => !m.failed); const next = [...previous, userMessage];
    const nextTitle = title === 'New Chat' ? text.slice(0, 48) : title;
    let accepted = false; let full = ''; let finalImage: string | null = null; let finalSources: string[] = [];
    const updateAssistant = (patch: Partial<ChatMessage>) => setMessages(current => current.map(m => m.id === assistant.id ? { ...m, ...patch } : m));
    try {
      if (local) {
        const model = libraryRef.current.models.find(m => m.id === modelId); if (!model) throw new Error('Import this model again, or choose another local model.');
        // localReply is the only inference path here; there is no cloud fallback.
        setMessages([...next, assistant]);
        await saveLocal(next, nextTitle); accepted = true; setTitle(nextTitle);
        full = await localReply(model, next, prefs.systemPrompt, prefs.temperature, token => { full += token; updateAssistant({ content: full }); }, controller.signal);
        updateAssistant({ content: full });
        await saveLocal([...next, { ...assistant, content: full }], nextTitle);
      } else {
        const res = await streamFetch(`${API_URL}/api/conversations/${id}/stream`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.token}` }, body: JSON.stringify({ content: text.trim(), model_id: modelId, engine: 'cloud', temperature: prefs.temperature, system_prompt: prefs.systemPrompt || null }), signal: controller.signal });
        if (res.status === 401) { await auth.signOut(); throw new Error('Your session expired. Please sign in again.'); }
        if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not send this message.'); }
        if (!res.body) throw new Error('Streaming is unavailable. Please try again.');
        accepted = true; setTitle(nextTitle); setMessages([...next, assistant]);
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
      if (accepted) { updateAssistant({ content: full, failed: true }); if (!full) setMessages(next); }
      else setMessages(previous);
      return false;
    } finally { working.current = false; setStreaming(false); abort.current = null; if (!local) void qc.invalidateQueries({ queryKey: ['conversations'] }); }
  };
  const remove = async () => {
    if (local) await library.removeChat(id);
    else { const res = await authFetch(`/api/conversations/${id}`, { method: 'DELETE' }); if (!res.ok) throw new Error('Could not delete this conversation.'); void qc.invalidateQueries({ queryKey: ['conversations'] }); }
  };
  return { local, messages, title, modelId, changeModel, modelSaving, loading, streaming, error, setError, loaded, send, remove, stop: () => abort.current?.abort(), retryLoad: () => setReload(n => n + 1) };
}
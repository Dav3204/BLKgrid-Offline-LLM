import React, { createContext, useContext, useEffect, useState } from 'react';
import { secureStorage } from '@/src/vault';
import { LocalConversation, LocalModel } from './types';
import { deleteModelFile } from './model-files';
import { unloadModel } from './runtime';

// Offline voice parts: a listening model, the chat model's audio file, a voice model and its companion file.
export type VoiceSlot = 'listen' | 'audio' | 'voice' | 'vocoder';
type VoiceParts = Partial<Record<VoiceSlot, LocalModel>>;
type Library = { models: LocalModel[]; chats: LocalConversation[]; voice?: VoiceParts };
type Context = Library & { voice: VoiceParts; setVoicePart: (slot: VoiceSlot, model: LocalModel | null) => Promise<void>; ready: boolean; addModel: (model: LocalModel) => Promise<void>; renameModel: (id: string, name: string) => Promise<void>; removeModel: (id: string) => Promise<void>; saveChat: (chat: LocalConversation) => Promise<void>; removeChat: (id: string) => Promise<void> };
const LibraryContext = createContext<Context | null>(null);
const KEY = 'device_library_v1';
let current: Library = { models: [], chats: [] };
let writes = Promise.resolve();

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<Library>(current);
  const [ready, setReady] = useState(false);
  useEffect(() => { secureStorage.get(KEY).then(raw => { if (raw) current = JSON.parse(raw); setState(current); }).catch(() => {}).finally(() => setReady(true)); }, []);
  const update = (fn: (value: Library) => Library) => {
    const operation = writes.then(async () => { const next = fn(current); await secureStorage.set(KEY, JSON.stringify(next)); current = next; setState(next); });
    writes = operation.catch(() => {}); return operation;
  };
  return <LibraryContext.Provider value={{ ...state, voice: state.voice || {}, ready,
    setVoicePart: async (slot, model) => { const old = current.voice?.[slot]; await update(s => { const voice = { ...s.voice }; if (model) voice[slot] = model; else delete voice[slot]; return { ...s, voice }; }); if (old) await deleteModelFile(old).catch(() => {}); },
    addModel: model => update(s => ({ ...s, models: [...s.models, model] })),
    renameModel: (id, name) => update(s => ({ ...s, models: s.models.map(m => m.id === id ? { ...m, name } : m) })),
    removeModel: async id => { const model = current.models.find(m => m.id === id); if (model) { await unloadModel(); await deleteModelFile(model); await update(s => ({ ...s, models: s.models.filter(m => m.id !== id) })); } },
    saveChat: chat => update(s => ({ ...s, chats: [chat, ...s.chats.filter(c => c.id !== chat.id)] })),
    removeChat: id => update(s => ({ ...s, chats: s.chats.filter(c => c.id !== id) })),
  }}>{children}</LibraryContext.Provider>;
}
export function useLibrary() { const ctx = useContext(LibraryContext); if (!ctx) throw new Error('LibraryProvider missing'); return ctx; }
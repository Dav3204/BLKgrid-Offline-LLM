import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import * as Crypto from 'expo-crypto';
import { useAuth } from '@/src/auth/auth-context';
import { secureStorage } from '@/src/vault';
import { automaticCandidates, containsCredential, MAX_MEMORIES, MemoryItem, memoryContext } from './rules';

type Record = { owner: string; enabled: boolean; items: MemoryItem[] };
type State = Record & { ready: boolean; error: string; notice: string; context: string; setEnabled: (enabled: boolean) => Promise<void>; learn: (text: string) => Promise<void>; save: (text: string, id?: string) => Promise<void>; remove: (id: string) => Promise<void>; clear: () => Promise<void> };
const Context = createContext<State | null>(null);
const blank = (owner: string): Record => ({ owner, enabled: false, items: [] });
const key = (owner: string) => `memories_${owner}`;

export function MemoryProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth(); const owner = user?.user_id || '';
  const [value, setValue] = useState<Record>(blank(owner)); const ref = useRef(value); const ownerRef = useRef(owner);
  const [ready, setReady] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    let alive = true; ownerRef.current = owner; ref.current = blank(owner);
    Promise.resolve().then(async () => {
      if (!alive) return null; setReady(false); setError(''); setNotice(''); setValue(blank(owner));
      return owner ? secureStorage.get(key(owner)) : null;
    }).then(raw => {
      if (!alive) return; const saved = raw ? JSON.parse(raw) : null;
      const data: Record = saved?.owner === owner && Array.isArray(saved.items) ? { owner, enabled: saved.enabled === true, items: saved.items.filter((i: MemoryItem) => typeof i.id === 'string' && typeof i.key === 'string' && typeof i.text === 'string' && i.text.length <= 240 && typeof i.updatedAt === 'string').slice(0, MAX_MEMORIES) } : blank(owner);
      ref.current = data; setValue(data);
    }).catch(() => { if (alive) setError('Memories could not be opened. Nothing new will be remembered until you reopen this screen.'); }).finally(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, [owner]);
  const mutate = (update: (old: Record) => Record) => {
    const task = queue.current.catch(() => {}).then(async () => {
      if (!ready || !owner || ownerRef.current !== owner || error) throw new Error('Your memories could not be opened. Reopen the app before changing them.');
      const next = update(ref.current); await secureStorage.set(key(owner), JSON.stringify(next));
      if (ownerRef.current === owner) { ref.current = next; setValue(next); setError(''); }
    });
    queue.current = task.catch(() => {}); return task;
  };
  const learn = async (input: string) => {
    if (!ready || !ref.current.enabled || ownerRef.current !== owner) return;
    const candidates = automaticCandidates(input); if (!candidates.length) return;
    try { await mutate(old => {
      if (!old.enabled) return old; const items = [...old.items]; let count = 0;
      for (const candidate of candidates) {
        const index = items.findIndex(item => item.key === candidate.key || item.text.toLowerCase() === candidate.text.toLowerCase());
        if (index >= 0 && items[index].text === candidate.text) continue;
        if (index < 0 && items.length >= MAX_MEMORIES) continue;
        const memory: MemoryItem = { ...candidate, id: index >= 0 ? items[index].id : Crypto.randomUUID(), origin: 'automatic', updatedAt: new Date().toISOString() };
        if (index >= 0) items[index] = memory; else items.push(memory); count += 1;
      }
      if (count) setNotice(`${count === 1 ? 'A useful detail was' : `${count} useful details were`} remembered. Review it in Memory.`);
      return { ...old, items };
    }); } catch { if (ownerRef.current === owner) setError('This reply was not added to memory because secure storage was unavailable.'); }
  };
  const save = (text: string, id?: string) => mutate(old => {
    const cleaned = text.trim(); if (!cleaned || cleaned.length > 240) throw new Error('Use 1–240 characters for a memory.');
    if (containsCredential(cleaned)) throw new Error('Do not store passwords, keys, account numbers or contact details as memories.');
    if (!id && old.items.length >= MAX_MEMORIES) throw new Error('Memory is full. Remove an item before adding another.');
    const item: MemoryItem = { id: id || Crypto.randomUUID(), key: `manual:${id || cleaned.toLowerCase()}`, text: cleaned, origin: 'manual', updatedAt: new Date().toISOString() };
    return { ...old, items: id ? old.items.map(previous => previous.id === id ? item : previous) : [...old.items, item] };
  });
  const data = value.owner === owner ? value : blank(owner);
  return <Context.Provider value={{ ...data, ready, error, notice, context: data.enabled ? memoryContext(data.items) : '', learn, save, setEnabled: enabled => mutate(old => ({ ...old, enabled })), remove: id => mutate(old => ({ ...old, items: old.items.filter(item => item.id !== id) })), clear: () => mutate(old => ({ ...old, items: [], enabled: false })) }}>{children}</Context.Provider>;
}
export function useMemory() { const value = useContext(Context); if (!value) throw new Error('MemoryProvider missing'); return value; }
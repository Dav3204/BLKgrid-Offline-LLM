import { AppState } from 'react-native';
import { useAuth } from '@/src/auth/auth-context';
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { useLibrary } from './library';
import { deleteModelFile, downloadModelFile } from './model-files';
import { LocalModel } from './types';
import { Recommended } from '@/src/recommend';
import { usePrefs } from '@/src/state/prefs';
import { tapSuccess } from '@/src/haptics';

export type DownloadJob = { received: number; total: number; error?: string };
type Ctx = { jobs: Record<string, DownloadJob>; start: (item: Recommended) => void; cancel: (id: string) => void };
const DownloadsContext = createContext<Ctx | null>(null);

// Lives above the screens so a download keeps going while you move around the app.
export function DownloadsProvider({ children }: { children: React.ReactNode }) {
  const library = useLibrary(); const { prefs, setPrefs } = usePrefs(); const { authFetch, localOnly } = useAuth();
  const notify = useRef({ on: false, authFetch }); notify.current = { on: prefs.notifications && !localOnly, authFetch };
  const libraryRef = useRef(library); libraryRef.current = library;
  const [jobs, setJobs] = useState<Record<string, DownloadJob>>({});
  const controllers = useRef<Record<string, AbortController>>({});
  const set = (id: string, job: DownloadJob | null) => setJobs(current => { const next = { ...current }; if (job) next[id] = job; else delete next[id]; return next; });

  const start = useCallback(async (item: Recommended) => {
    if (controllers.current[item.id]) return;
    const controller = new AbortController(); controllers.current[item.id] = controller;
    set(item.id, { received: 0, total: item.bytes });
    let last = 0; let model: LocalModel | null = null;
    try {
      model = await downloadModelFile(item.url, item.fileName, item.bytes, `local-model-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, (received, total) => {
        const time = Date.now(); if (time - last < 250) return; last = time; set(item.id, { received, total });
      }, controller.signal);
      await libraryRef.current.addModel({ ...model, name: item.name });
      setPrefs({ modelId: model.id, engine: 'on_device' });
      set(item.id, null); tapSuccess();
      // Finished while the app was not on screen: send a notification.
      if (notify.current.on && AppState.currentState !== 'active') notify.current.authFetch('/api/notify/download', { method: 'POST', body: JSON.stringify({ name: item.name }) }).catch(() => {});
    } catch (e: any) {
      if (model) await deleteModelFile(model).catch(() => {});
      if (controller.signal.aborted) set(item.id, null);
      else set(item.id, { received: 0, total: item.bytes, error: /storage|GGUF|incomplete/i.test(e?.message || '') ? e.message : 'The download didn’t finish. Check your connection, then try again.' });
    } finally { delete controllers.current[item.id]; }
  }, [setPrefs]);
  const cancel = useCallback((id: string) => { controllers.current[id]?.abort(); }, []);
  const value = useMemo(() => ({ jobs, start, cancel }), [jobs, start, cancel]);
  return <DownloadsContext.Provider value={value}>{children}</DownloadsContext.Provider>;
}

export function useDownloads() {
  const ctx = useContext(DownloadsContext);
  if (!ctx) throw new Error('useDownloads must be used inside DownloadsProvider');
  return ctx;
}

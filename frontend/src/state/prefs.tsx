import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export type Engine = "cloud" | "on_device";

export type Prefs = {
  engine: Engine;
  modelId: string;
  temperature: number;
  systemPrompt: string;
};

const DEFAULT_PREFS: Prefs = {
  engine: "cloud",
  modelId: "llama-3.2-1b",
  temperature: 0.7,
  systemPrompt: "",
};

const KEY = "prefs_v1";

type Ctx = { prefs: Prefs; setPrefs: (next: Partial<Prefs>) => void; ready: boolean };
const PrefsContext = createContext<Ctx | null>(null);

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) setPrefsState({ ...DEFAULT_PREFS, ...JSON.parse(raw) });
      } catch {}
      setReady(true);
    })();
  }, []);

  const setPrefs = useCallback((next: Partial<Prefs>) => {
    setPrefsState((prev) => {
      const merged = { ...prev, ...next };
      AsyncStorage.setItem(KEY, JSON.stringify(merged)).catch(() => {});
      return merged;
    });
  }, []);

  const value = useMemo(() => ({ prefs, setPrefs, ready }), [prefs, setPrefs, ready]);
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}

export function usePrefs() {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePrefs must be used inside PrefsProvider");
  return ctx;
}

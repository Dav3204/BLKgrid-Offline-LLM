import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppearanceMode, setAppearance } from "@/src/theme";
import { setHapticsEnabled } from "@/src/haptics";

export type Engine = "cloud" | "on_device";

export type Prefs = {
  engine: Engine;
  modelId: string;
  temperature: number;
  systemPrompt: string;
  appearance: AppearanceMode;
  textSize: 0 | 1 | 2;
  haptics: boolean;
  suggestions: boolean;
  // 0–100 sliders. See src/local/tuning.ts for what each one controls.
  cpuPower: number;
  performance: number;
  speed: number;
  backgroundRun: boolean;
  introSeen: boolean;
  // Version of the Terms of Service the user agreed to, and when.
  termsAccepted: string | null;
  termsAcceptedAt: string | null;
  onboarded: boolean;
  recommendedId: string | null;
};

export const DEFAULT_PREFS: Prefs = {
  engine: "cloud",
  modelId: "gpt-5.4-mini",
  temperature: 0.7,
  systemPrompt: "",
  appearance: "dark",
  textSize: 1,
  haptics: true,
  suggestions: true,
  cpuPower: 50,
  performance: 50,
  speed: 50,
  backgroundRun: false,
  introSeen: false,
  termsAccepted: null,
  termsAcceptedAt: null,
  onboarded: false,
  recommendedId: null,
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
        if (raw) {
          const stored = { ...DEFAULT_PREFS, ...JSON.parse(raw) };
          const aliases: Record<string, string> = { 'llama-3.2-1b': 'gpt-5.4-mini', 'phi-3-mini': 'gpt-5.4', 'gemma-2b': 'gemini-flash', 'claude-haiku': 'claude-sonnet' };
          stored.modelId = aliases[stored.modelId] || stored.modelId;
          if (stored.modelId.startsWith('custom-')) stored.modelId = DEFAULT_PREFS.modelId;
          stored.engine = stored.modelId.startsWith('local-model-') ? 'on_device' : 'cloud';
          setAppearance(stored.appearance);
          setHapticsEnabled(stored.haptics);
          setPrefsState(stored);
        }
      } catch {}
      setReady(true);
    })();
  }, []);

  const setPrefs = useCallback((next: Partial<Prefs>) => {
    if (next.appearance) setAppearance(next.appearance);
    if (next.haptics !== undefined) setHapticsEnabled(next.haptics);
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

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { secureStorage } from "@/src/vault";
import { detectedMemoryGb } from "@/src/local/tuning";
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
  // On-device engine controls.
  memoryGb: number;
  contextSize: number;
  replyLength: number;
  focus: number;
  repeatPenalty: number;
  keepLoaded: boolean;
  lockMemory: boolean;
  // Who is using the app, from the first-launch age question.
  ageGroup: 'adult' | 'teen' | null;
  guardianName: string | null;
  // Invite code opened from a link before signing in; claimed after sign-in.
  pendingInvite: string | null;
  signedInBefore: boolean;
  notifications: boolean;
  // Voice mode: the speaking voice, and whether a pause in speech sends the message.
  voice: 'alloy' | 'ash' | 'coral' | 'sage';
  handsFree: boolean;
  voiceSpeed: 1 | 1.15 | 1.3 | 1.5;
  voicePause: 550 | 900 | 1400;
  // Agreed that messages to cloud models are sent to the AI company that runs the model.
  aiConsent: boolean;
  browserConsent: boolean;
  introSeen: boolean;
  // Version of the Terms of Service the user agreed to, and when.
  termsAccepted: string | null;
  termsAcceptedAt: string | null;
  onboarded: boolean;
  recommendedId: string | null;
};

export const DEFAULT_PREFS: Prefs = {
  engine: "cloud",
  modelId: "blk-lite-gpt",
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
  memoryGb: 0,
  contextSize: 4096,
  replyLength: 1024,
  focus: 0.95,
  repeatPenalty: 1.1,
  keepLoaded: true,
  lockMemory: false,
  ageGroup: null,
  guardianName: null,
  pendingInvite: null,
  signedInBefore: false,
  notifications: false,
  voice: "alloy",
  handsFree: true,
  voiceSpeed: 1.15,
  voicePause: 550,
  aiConsent: false,
  browserConsent: false,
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
        const raw = await secureStorage.get(KEY);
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
      // First run: size the engine for this phone's memory (8 GB assumed when unknown).
      setPrefsState(current => current.memoryGb ? current : { ...current, memoryGb: detectedMemoryGb() || 8 });
      setReady(true);
    })();
  }, []);

  const setPrefs = useCallback((next: Partial<Prefs>) => {
    if (next.appearance) setAppearance(next.appearance);
    if (next.haptics !== undefined) setHapticsEnabled(next.haptics);
    setPrefsState((prev) => {
      const merged = { ...prev, ...next };
      secureStorage.set(KEY, JSON.stringify(merged)).catch(() => {});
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

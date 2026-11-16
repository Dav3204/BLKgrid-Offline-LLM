import { Platform } from 'react-native';
import * as Device from 'expo-device';

// Turns the Settings controls into real engine parameters for on-device models.
export type Tuning = { cpuPower: number; performance: number; speed: number; contextSize: number; replyLength: number; focus: number; repeatPenalty: number; lockMemory: boolean; memoryGb: number };

export const MEMORY_TIERS = [4, 8, 12, 16];
export const CONTEXT_SIZES = [2048, 4096, 8192, 16384];
export const MAX_THREADS = 10;
export const REPLY_LENGTHS = [256, 512, 1024, 2048, 4096];

// Memory reported by the phone, rounded to the nearest tier. 0 = unknown.
export function detectedMemoryGb() {
  const bytes = Platform.OS === 'web' ? null : Device.totalMemory;
  if (!bytes) return 0;
  const gb = bytes / 1073741824;
  return gb >= 13.5 ? 16 : gb >= 10.5 ? 12 : gb >= 5.5 ? 8 : 4;
}
// Largest context window that is sensible for the phone's memory.
export const maxContextFor = (memoryGb: number) => (memoryGb >= 16 ? 16384 : memoryGb >= 12 ? 8192 : memoryGb >= 8 ? 4096 : 2048);

const level = (value: number) => (value > 66 ? 2 : value > 33 ? 1 : 0);

export function engineParams(t: Tuning) {
  return {
    // CPU power: how many processor threads the model may use.
    threads: Math.max(1, Math.min(MAX_THREADS, Math.round((t.cpuPower / 100) * MAX_THREADS))),
    // Performance: graphics acceleration (iOS) and how much is processed per step.
    gpuLayers: Platform.OS === 'ios' ? Math.round((t.performance / 100) * 99) : 0,
    batch: [128, 256, 512][level(t.performance)],
    context: Math.min(t.contextSize, maxContextFor(t.memoryGb)),
    maxReply: t.replyLength,
    // Speed: faster keeps fewer earlier messages in mind.
    history: [24, 12, 6][level(t.speed)],
    topP: t.focus,
    repeatPenalty: t.repeatPenalty,
    lockMemory: t.lockMemory,
  };
}

export type Preset = Pick<Tuning, 'cpuPower' | 'performance' | 'speed' | 'contextSize' | 'replyLength'> & { keepLoaded: boolean };
export const presets: Record<'saver' | 'balanced' | 'max', (memoryGb: number) => Preset> = {
  saver: () => ({ cpuPower: 25, performance: 20, speed: 80, contextSize: 2048, replyLength: 256, keepLoaded: false }),
  balanced: memoryGb => ({ cpuPower: 50, performance: 50, speed: 50, contextSize: Math.min(4096, maxContextFor(memoryGb)), replyLength: 1024, keepLoaded: true }),
  max: memoryGb => ({ cpuPower: 100, performance: 100, speed: 20, contextSize: maxContextFor(memoryGb), replyLength: memoryGb >= 12 ? 4096 : 2048, keepLoaded: true }),
};

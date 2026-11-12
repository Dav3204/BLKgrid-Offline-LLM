import { Platform } from 'react-native';

// Turns the three Settings sliders (0–100) into real engine parameters.
export type Tuning = { cpuPower: number; performance: number; speed: number };

const level = (value: number) => (value > 66 ? 2 : value > 33 ? 1 : 0);

export function engineParams({ cpuPower, performance, speed }: Tuning) {
  const fast = level(speed);
  return {
    // CPU power: how many processor threads the on-device model may use.
    threads: Math.max(1, Math.min(8, Math.round((cpuPower / 100) * 8))),
    // Performance: graphics acceleration (iOS) and how much is processed per step.
    gpuLayers: Platform.OS === 'ios' ? Math.round((performance / 100) * 99) : 0,
    batch: [64, 128, 256][level(performance)],
    // Speed: faster means a shorter memory window and shorter replies.
    context: [4096, 2048, 1024][fast],
    maxReply: [1024, 512, 256][fast],
    history: [20, 12, 6][fast],
  };
}

import * as Haptics from 'expo-haptics';

let enabled = true;
export const setHapticsEnabled = (value: boolean) => { enabled = value; };
export const tap = () => { if (enabled) Haptics.selectionAsync().catch(() => {}); };
export const tapSuccess = () => { if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); };

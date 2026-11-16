import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';

export type PushState = 'granted' | 'denied' | 'blocked' | 'unavailable';
type AuthFetch = (path: string, init?: RequestInit) => Promise<Response>;

// Sends this device's native push token to the backend. Called on every app
// open once the user has turned notifications on, because tokens can change.
async function register(authFetch: AuthFetch, userId: string): Promise<PushState> {
  try {
    const token = await Notifications.getDevicePushTokenAsync();
    const res = await authFetch('/api/register-push', { method: 'POST', body: JSON.stringify({ user_id: userId, platform: Platform.OS, device_token: token.data }) });
    return res.ok ? 'granted' : 'unavailable';
  } catch { return 'unavailable'; } // Expo Go, simulators and unsigned builds have no push token.
}

export async function registerIfAllowed(authFetch: AuthFetch, userId: string): Promise<PushState> {
  if (Platform.OS === 'web' || !Device.isDevice) return 'unavailable';
  const { status, canAskAgain } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') return canAskAgain ? 'denied' : 'blocked';
  return register(authFetch, userId);
}

// Asks for permission (only when the user has just switched notifications on).
export async function enablePush(authFetch: AuthFetch, userId: string): Promise<PushState> {
  if (Platform.OS === 'web' || !Device.isDevice) return 'unavailable';
  let { status, canAskAgain } = await Notifications.getPermissionsAsync();
  if (status !== 'granted' && canAskAgain) ({ status, canAskAgain } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return canAskAgain ? 'denied' : 'blocked';
  return register(authFetch, userId);
}

import * as Crypto from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { secureStorage } from '@/src/vault';
import { API_URL } from '@/src/config';
import type { AuthUser } from './auth-context';

const KEY = 'auth_session_snapshot';
const digest = (token: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, token);
export class SessionError extends Error { constructor(public status: number, message: string) { super(message); } }
export async function saveSession(token: string, user: AuthUser) {
  await secureStorage.set(KEY, JSON.stringify({ user, fingerprint: await digest(token) }));
  await AsyncStorage.removeItem('cached_user');
}
export async function clearSession() { await secureStorage.remove(KEY); await AsyncStorage.removeItem('cached_user'); }
export async function cachedSession(token: string): Promise<AuthUser | null> {
  try {
    const raw = await secureStorage.get(KEY);
    if (raw) { const saved = JSON.parse(raw); return saved.fingerprint === await digest(token) && typeof saved.user?.user_id === 'string' ? saved.user : null; }
    // Migrate the previous app's last-signed-in profile, only with an existing keychain token.
    const legacy = await AsyncStorage.getItem('cached_user');
    if (!legacy) return null; const user = JSON.parse(legacy);
    if (typeof user?.user_id !== 'string') return null;
    await saveSession(token, user); return user;
  } catch { return null; }
}
export async function verifySession(token: string): Promise<AuthUser> {
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetch(`${API_URL}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` }, signal: controller.signal });
    if (!response.ok) throw new SessionError(response.status, response.status === 401 ? 'Your online session expired. Sign in again, or continue with on-device mode.' : 'Your account is temporarily unreachable. Saved on-device access is still available.');
    const user = await response.json();
    if (typeof user?.user_id !== 'string') throw new Error('The saved account could not be verified.');
    return user;
  } finally { clearTimeout(timer); }
}

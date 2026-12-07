import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { tokenStore } from './token-store';
import { API_URL } from '@/src/config';
import { queryClient } from '@/src/query-client';

WebBrowser.maybeCompleteAuthSession();
export type AuthUser = { user_id: string; name?: string | null; email?: string | null; auth_provider?: string };
type AuthState = { status: 'loading' | 'authenticated' | 'unauthenticated'; user: AuthUser | null; token: string | null; localOnly: boolean };
type AuthContextValue = AuthState & { error: string | null; signInWithGoogle: () => Promise<void>; signInWithApple: (token: string, name?: string | null, email?: string | null) => Promise<void>; signInDev: (name?: string) => Promise<void>; useOffline: () => Promise<void>; signOut: () => Promise<void>; authFetch: (path: string, init?: RequestInit) => Promise<Response> };
const AuthContext = createContext<AuthContextValue | null>(null);
const empty: AuthState = { status: 'unauthenticated', user: null, token: null, localOnly: false };
const offline: AuthState = { status: 'authenticated', user: { user_id: 'this-device', name: 'On this device', auth_provider: 'local' }, token: null, localOnly: true };
const exchanges = new Map<string, Promise<{ session_token: string; user: AuthUser }>>();
function sessionId(url: string | null) { const match = url?.match(/[?#&]session_id=([^&#]+)/); return match ? decodeURIComponent(match[1]) : null; }
async function checked(res: Response) { if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error(typeof data.detail === 'string' ? data.detail : 'Unable to connect. Please try again.'); } return res.json(); }

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ ...empty, status: 'loading' });
  const [error, setError] = useState<string | null>(null);
  const finishLogin = useCallback(async (token: string, user?: AuthUser) => {
    const me = user || await checked(await fetch(`${API_URL}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } }));
    await tokenStore.set(token); await AsyncStorage.removeItem('local_only_mode');
    queryClient.clear(); setError(null); setState({ status: 'authenticated', user: me, token, localOnly: false });
  }, []);
  const processCallback = useCallback(async (url: string | null) => {
    const id = sessionId(url); if (!id) return false;
    if (!exchanges.has(id)) exchanges.set(id, (async () => checked(await fetch(`${API_URL}/api/auth/session`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session_id: id }) })))());
    const result = await exchanges.get(id)!;
    await finishLogin(result.session_token, result.user);
    if (Platform.OS === 'web') { const address = new URL(window.location.href); address.searchParams.delete('session_id'); const hash = new URLSearchParams(address.hash.slice(1)); hash.delete('session_id'); address.hash = hash.toString(); window.history.replaceState(window.history.state, '', address.toString()); }
    return true;
  }, [finishLogin]);

  useEffect(() => {
    const listener = Linking.addEventListener('url', ({ url }) => { processCallback(url).catch(e => { setError(e.message); setState(empty); }); });
    (async () => {
      try {
        const url = Platform.OS === 'web' ? window.location.href : await Linking.getInitialURL();
        if (await processCallback(url)) return;
        if (await AsyncStorage.getItem('local_only_mode')) { setState(offline); return; }
        const token = await tokenStore.get(); if (token) { await finishLogin(token); return; }
        setState(empty);
      } catch (e: any) { setError(e.message); setState(empty); }
    })();
    return () => listener.remove();
  }, [finishLogin, processCallback]);

  const signInWithGoogle = useCallback(async () => {
    setError(null);
    // On a phone, Google returns to our own https page first, which then hands the result to the app.
    const appUrl = Linking.createURL('/');
    const redirect = Platform.OS === 'web' ? `${window.location.origin}/` : `${API_URL}/api/auth/return?to=${encodeURIComponent(appUrl)}`;
    const url = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirect)}`;
    if (Platform.OS === 'web') { window.location.assign(url); return; }
    let captured: string | null = null;
    const listener = Linking.addEventListener('url', event => { captured = event.url; });
    try {
      const result = await WebBrowser.openAuthSessionAsync(url, appUrl);
      const callback = result.type === 'success' ? result.url : captured || await Linking.getInitialURL();
      await processCallback(callback);
    } finally { listener.remove(); }
  }, [processCallback]);

  const signInWithApple = useCallback(async (identityToken: string, name?: string | null, email?: string | null) => {
    const data = await checked(await fetch(`${API_URL}/api/auth/apple`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ identity_token: identityToken, full_name: name, email }) }));
    await finishLogin(data.session_token);
  }, [finishLogin]);
  const signInDev = useCallback(async (name = 'Guest') => {
    const data = await checked(await fetch(`${API_URL}/api/auth/dev`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }));
    await finishLogin(data.session_token);
  }, [finishLogin]);
  const useOffline = useCallback(async () => { await AsyncStorage.setItem('local_only_mode', '1'); await tokenStore.clear(); queryClient.clear(); setError(null); setState(offline); }, []);
  const signOut = useCallback(async () => {
    if (state.token) void fetch(`${API_URL}/api/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${state.token}` } }).catch(() => {});
    await tokenStore.clear(); await AsyncStorage.removeItem('local_only_mode'); queryClient.clear(); setState(empty); setError(null);
  }, [state.token]);
  const authFetch = useCallback(async (path: string, init: RequestInit = {}) => {
    if (!state.token) throw new Error('Sign in or continue as a guest to use cloud features.');
    const headers = new Headers(init.headers); headers.set('Authorization', `Bearer ${state.token}`);
    if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
    const res = await fetch(`${API_URL}${path}`, { ...init, headers });
    if (res.status === 401) { await tokenStore.clear(); queryClient.clear(); setState(empty); }
    return res;
  }, [state.token]);
  const value = useMemo(() => ({ ...state, error, signInWithGoogle, signInWithApple, signInDev, useOffline, signOut, authFetch }), [state, error, signInWithGoogle, signInWithApple, signInDev, useOffline, signOut, authFetch]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() { const ctx = useContext(AuthContext); if (!ctx) throw new Error('AuthProvider missing'); return ctx; }
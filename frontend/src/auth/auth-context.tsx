import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { tokenStore } from "./token-store";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;

export type AuthUser = {
  user_id: string;
  apple_sub: string;
  name?: string | null;
  email?: string | null;
};

type AuthState = {
  status: "loading" | "authenticated" | "unauthenticated";
  user: AuthUser | null;
  token: string | null;
};

type AuthContextValue = AuthState & {
  signInWithApple: (identityToken: string, fullName?: string | null, email?: string | null) => Promise<void>;
  signInDev: (name?: string) => Promise<void>;
  signOut: () => Promise<void>;
  authFetch: (path: string, init?: RequestInit) => Promise<Response>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading", user: null, token: null });

  const loadMe = useCallback(async (token: string) => {
    const resp = await fetch(`${BASE}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
    if (!resp.ok) throw new Error("unauthorized");
    return (await resp.json()) as AuthUser;
  }, []);

  useEffect(() => {
    (async () => {
      const stored = await tokenStore.get();
      if (!stored) {
        setState({ status: "unauthenticated", user: null, token: null });
        return;
      }
      try {
        const me = await loadMe(stored);
        setState({ status: "authenticated", user: me, token: stored });
      } catch {
        await tokenStore.clear();
        setState({ status: "unauthenticated", user: null, token: null });
      }
    })();
  }, [loadMe]);

  const finishLogin = useCallback(async (token: string) => {
    await tokenStore.set(token);
    const me = await loadMe(token);
    setState({ status: "authenticated", user: me, token });
  }, [loadMe]);

  const signInWithApple = useCallback(
    async (identityToken: string, fullName?: string | null, email?: string | null) => {
      const resp = await fetch(`${BASE}/api/auth/apple`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identity_token: identityToken, full_name: fullName, email }),
      });
      if (!resp.ok) {
        const msg = await resp.text();
        throw new Error(`Apple sign-in failed: ${msg}`);
      }
      const data = (await resp.json()) as { session_token: string; user_id: string };
      await finishLogin(data.session_token);
    },
    [finishLogin],
  );

  const signInDev = useCallback(
    async (name?: string) => {
      const resp = await fetch(`${BASE}/api/auth/dev`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name ?? "Guest" }),
      });
      if (!resp.ok) throw new Error("Dev sign-in failed");
      const data = (await resp.json()) as { session_token: string };
      await finishLogin(data.session_token);
    },
    [finishLogin],
  );

  const signOut = useCallback(async () => {
    const token = state.token;
    try {
      if (token) {
        await fetch(`${BASE}/api/auth/logout`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      }
    } catch {}
    await tokenStore.clear();
    setState({ status: "unauthenticated", user: null, token: null });
  }, [state.token]);

  const authFetch = useCallback(
    async (path: string, init: RequestInit = {}) => {
      const token = state.token;
      const headers = new Headers(init.headers || {});
      if (token) headers.set("Authorization", `Bearer ${token}`);
      if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
      const resp = await fetch(`${BASE}${path}`, { ...init, headers });
      if (resp.status === 401) {
        await tokenStore.clear();
        setState({ status: "unauthenticated", user: null, token: null });
      }
      return resp;
    },
    [state.token],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, signInWithApple, signInDev, signOut, authFetch }),
    [state, signInWithApple, signInDev, signOut, authFetch],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const KEY = "session_token";

// SecureStore is native-only. On web we fall back to localStorage.
export const tokenStore = {
  async get(): Promise<string | null> {
    if (Platform.OS === "web") {
      try { return globalThis.localStorage?.getItem(KEY) ?? null; } catch { return null; }
    }
    return SecureStore.getItemAsync(KEY);
  },
  async set(token: string) {
    if (Platform.OS === "web") {
      try { globalThis.localStorage?.setItem(KEY, token); } catch {}
      return;
    }
    await SecureStore.setItemAsync(KEY, token);
  },
  async clear() {
    if (Platform.OS === "web") {
      try { globalThis.localStorage?.removeItem(KEY); } catch {}
      return;
    }
    await SecureStore.deleteItemAsync(KEY);
  },
};

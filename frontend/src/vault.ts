// On-device encryption for everything the app stores on the phone.
// AES-256-GCM; the key lives in the phone's secure hardware-backed keystore.
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { gcm } from '@noble/ciphers/aes.js';

const PREFIX = 'v1:'; const KEY_NAME = 'blkgrid_vault_key';
const toHex = (bytes: Uint8Array) => Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string) => Uint8Array.from(hex.match(/.{2}/g) || [], h => parseInt(h, 16));
const toBase64 = (bytes: Uint8Array) => { let out = ''; for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(out); };
const fromBase64 = (text: string) => Uint8Array.from(atob(text), ch => ch.charCodeAt(0));

let keyPromise: Promise<Uint8Array | null> | null = null;
// Browsers have no secure keystore, so the preview keeps its key in browser storage.
const keyStore = Platform.OS === 'web'
  ? { get: () => AsyncStorage.getItem(KEY_NAME), set: (v: string) => AsyncStorage.setItem(KEY_NAME, v) }
  : { get: () => SecureStore.getItemAsync(KEY_NAME), set: (v: string) => SecureStore.setItemAsync(KEY_NAME, v, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }) };

function key() {
  keyPromise ??= (async () => {
    try {
      const saved = await keyStore.get();
      if (saved) return fromHex(saved);
      const fresh = Crypto.getRandomBytes(32); await keyStore.set(toHex(fresh)); return fresh;
    } catch { return null; } // Never silently save private data as plaintext.
  })();
  return keyPromise;
}

export async function sealText(text: string) {
  const k = await key(); if (!k) throw new Error('Secure storage is unavailable. Private data was not saved.');
  const nonce = Crypto.getRandomBytes(12); const sealed = gcm(k, nonce).encrypt(new TextEncoder().encode(text));
  const out = new Uint8Array(12 + sealed.length); out.set(nonce); out.set(sealed, 12);
  return PREFIX + toBase64(out);
}

// Values saved before encryption was added are returned unchanged.
export async function openText(stored: string) {
  if (!stored.startsWith(PREFIX)) return stored;
  const k = await key(); if (!k) throw new Error('Encryption key unavailable');
  const bytes = fromBase64(stored.slice(PREFIX.length));
  return new TextDecoder().decode(gcm(k, bytes.subarray(0, 12)).decrypt(bytes.subarray(12)));
}

export const secureStorage = {
  get: async (name: string) => { const raw = await AsyncStorage.getItem(name); return raw === null ? null : openText(raw); },
  set: async (name: string, value: string) => AsyncStorage.setItem(name, await sealText(value)),
  remove: (name: string) => AsyncStorage.removeItem(name),
};

// Your provider API keys live only on this device, encrypted. They are sent
// with a request to the matching provider and are never saved on our servers.
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from './auth/auth-context';
import { secureStorage } from './vault';

export type Provider = 'openai' | 'anthropic' | 'gemini' | 'perplexity';
export type ProviderKeyStatus = { provider: Provider; label: string; configured: boolean; verified: boolean; last_four: string | null; updated_at: string | null };
export const providerDetails: Record<Provider, { label: string; models: string }> = {
  openai: { label: 'OpenAI', models: 'GPT text models, pictures and voice' },
  anthropic: { label: 'Anthropic', models: 'Claude text models' },
  gemini: { label: 'Google Gemini', models: 'Gemini text & image models' },
  perplexity: { label: 'Perplexity', models: 'Sonar web search' },
};
const providers = Object.keys(providerDetails) as Provider[];
type Saved = { key: string; verified: boolean; updated_at: string };

const slot = (userId: string, provider: Provider) => `blkgrid_key_${provider}_${userId.replace(/[^A-Za-z0-9._-]/g, '_')}`;
// Phone: the secure keystore. Browser preview: encrypted browser storage.
const store = Platform.OS === 'web'
  ? { get: (name: string) => secureStorage.get(name), set: (name: string, value: string) => secureStorage.set(name, value), remove: (name: string) => secureStorage.set(name, '') }
  : { get: (name: string) => SecureStore.getItemAsync(name), set: (name: string, value: string) => SecureStore.setItemAsync(name, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY }), remove: (name: string) => SecureStore.deleteItemAsync(name) };

async function read(userId: string, provider: Provider): Promise<Saved | null> {
  try { const raw = await store.get(slot(userId, provider)); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export const getProviderKey = async (userId: string, provider: string) => (await read(userId, provider as Provider))?.key ?? null;
export const saveProviderKey = (userId: string, provider: Provider, key: string, verified: boolean) => store.set(slot(userId, provider), JSON.stringify({ key, verified, updated_at: new Date().toISOString() } satisfies Saved));
export const removeProviderKey = (userId: string, provider: Provider) => store.remove(slot(userId, provider));
export async function removeAllProviderKeys(userId: string) { for (const provider of providers) await removeProviderKey(userId, provider).catch(() => {}); }

export function useProviderKeys() {
  const { status, localOnly, user } = useAuth();
  return useQuery({ queryKey: ['provider-keys', user?.user_id], enabled: status === 'authenticated' && !localOnly && !!user, staleTime: Infinity, queryFn: async (): Promise<ProviderKeyStatus[]> => Promise.all(providers.map(async provider => {
    const saved = await read(user!.user_id, provider);
    return { provider, label: providerDetails[provider].label, configured: !!saved, verified: !!saved?.verified, last_four: saved ? saved.key.slice(-4) : null, updated_at: saved?.updated_at ?? null };
  })) });
}

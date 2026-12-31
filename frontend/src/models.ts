import { useQuery } from '@tanstack/react-query';
import { useAuth } from './auth/auth-context';
import { useProviderKeys } from './cloud-keys';
import { readCustomModels } from './custom-models';
export type CloudModel = { id: string; name: string; vendor: string; kind: 'chat' | 'search' | 'image'; key_provider: string; description: string; available: boolean; builtin?: boolean; unavailable_reason?: string };
// The server is told which providers this device holds a key for, never the keys themselves.
export function useCloudModels(enabled = true) {
  const { status, localOnly, offlineSession, user, authFetch } = useAuth(); const keys = useProviderKeys();
  const held = (keys.data || []).filter(k => k.configured).map(k => k.provider).join(',');
  return useQuery({ queryKey: ['models', user?.user_id, held], enabled: enabled && status === 'authenticated' && !localOnly && !offlineSession && !keys.isLoading, staleTime: 0, queryFn: async (): Promise<CloudModel[]> => { const res = await authFetch('/api/models', { headers: { 'X-Key-Providers': held } }); if (!res.ok) throw new Error('Models could not be loaded. Check your connection.'); const custom = await readCustomModels(user!.user_id);
    // Models the user set up themselves are listed from this device only.
    return [...(await res.json()).models, ...custom.map((m): CloudModel => ({ id: `custom:${m.id}`, name: m.name, vendor: 'your custom', kind: 'chat', key_provider: 'custom', description: m.model, available: true }))]; } });
}
export const canonicalModel = (id: string) => ({ 'llama-3.2-1b': 'gpt-5.4-mini', 'phi-3-mini': 'gpt-5.4', 'gemma-2b': 'gemini-flash', 'claude-haiku': 'claude-sonnet' }[id] || id);

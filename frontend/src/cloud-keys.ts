import { useQuery } from '@tanstack/react-query';
import { useAuth } from './auth/auth-context';
export type Provider = 'openai' | 'anthropic' | 'gemini' | 'perplexity';
export type ProviderKeyStatus = { provider: Provider; label: string; configured: boolean; verified: boolean; last_four: string | null; updated_at: string | null };
export const providerDetails: Record<Provider, { label: string; models: string }> = {
  openai: { label: 'OpenAI', models: 'GPT text models' },
  anthropic: { label: 'Anthropic', models: 'Claude text models' },
  gemini: { label: 'Google Gemini', models: 'Gemini text & image models' },
  perplexity: { label: 'Perplexity', models: 'Sonar web search' },
};
export function useProviderKeys() {
  const { authFetch, status, localOnly, user } = useAuth();
  return useQuery({ queryKey: ['provider-keys', user?.user_id], enabled: status === 'authenticated' && !localOnly, queryFn: async (): Promise<ProviderKeyStatus[]> => {
    const res = await authFetch('/api/provider-keys'); if (!res.ok) throw new Error('Could not load your key settings.'); return (await res.json()).providers;
  } });
}
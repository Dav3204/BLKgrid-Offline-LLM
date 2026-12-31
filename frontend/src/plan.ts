import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/src/auth/auth-context';
import { useSubscription } from '@/src/subscription';
import { secureStorage } from '@/src/vault';

export type Credits = { lifetime: boolean; access_code: boolean; can_invite: boolean; free_limit: number; used: number; remaining: number; resets_at: string };

// Free plan: two built-in lite models with a daily allowance. Premium: everything.
// Premium comes from a store purchase or from an access code applied to the account.
export function usePlan() {
  const { isSubscribed, cacheReady } = useSubscription(); const { status, localOnly, offlineSession, user, authFetch } = useAuth(); const qc = useQueryClient();
  const plan = useQuery({ queryKey: ['plan', user?.user_id], enabled: status === 'authenticated' && !localOnly && !offlineSession, retry: false, staleTime: 30 * 1000, queryFn: async (): Promise<Credits> => { const res = await authFetch('/api/plan'); if (!res.ok) throw new Error('Could not load your plan.'); const data = await res.json(); secureStorage.set(`plan_${user?.user_id}`, JSON.stringify(data)).catch(() => {}); return data; } });
  // The last plan seen is kept on the phone, so Premium still works with no connection.
  const saved = useQuery({ queryKey: ['plan-saved', user?.user_id], enabled: status === 'authenticated' && !localOnly, queryFn: async (): Promise<Credits | null> => { const key = `plan_${user?.user_id}`; const raw = await secureStorage.get(key); if (raw) await secureStorage.set(key, raw); return raw ? JSON.parse(raw) : null; } });
  const known = plan.data ?? saved.data ?? undefined;
  const viaCode = !localOnly && !!known?.access_code;
  // Lifetime bought with PayPal is recorded on the account by the server.
  const lifetime = !localOnly && !!known?.lifetime;
  const premium = isSubscribed || viaCode || lifetime;
  const redeem = useCallback(async (code: string) => {
    const res = await authFetch('/api/plan/redeem', { method: 'POST', body: JSON.stringify({ code }) });
    if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error(typeof data.detail === 'string' ? data.detail : 'That code could not be applied.'); }
    await qc.invalidateQueries({ queryKey: ['plan'] });
  }, [authFetch, qc]);
  return { lifetime, refresh: plan.refetch, canInvite: !localOnly && !!plan.data?.can_invite, ready: localOnly || (cacheReady && (plan.isFetched || saved.isFetched)), premium, viaCode, credits: premium ? undefined : plan.data, redeem };
}

export const resetLabel = (iso?: string) => iso ? new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : 'midnight UTC';

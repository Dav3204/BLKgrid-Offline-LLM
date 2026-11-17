import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/src/auth/auth-context';
import { useSubscription } from '@/src/subscription';

export type Credits = { lifetime: boolean; access_code: boolean; can_invite: boolean; free_limit: number; used: number; remaining: number; resets_at: string };

// Free plan: two built-in lite models with a daily allowance. Premium: everything.
// Premium comes from a store purchase or from an access code applied to the account.
export function usePlan() {
  const { isSubscribed } = useSubscription(); const { status, localOnly, user, authFetch } = useAuth(); const qc = useQueryClient();
  const plan = useQuery({ queryKey: ['plan', user?.user_id], enabled: status === 'authenticated' && !localOnly, staleTime: 30 * 1000, queryFn: async (): Promise<Credits> => { const res = await authFetch('/api/plan'); if (!res.ok) throw new Error('Could not load your plan.'); return res.json(); } });
  const viaCode = !localOnly && !!plan.data?.access_code;
  // Lifetime bought with PayPal is recorded on the account by the server.
  const lifetime = !localOnly && !!plan.data?.lifetime;
  const premium = isSubscribed || viaCode || lifetime;
  const redeem = useCallback(async (code: string) => {
    const res = await authFetch('/api/plan/redeem', { method: 'POST', body: JSON.stringify({ code }) });
    if (!res.ok) { const data = await res.json().catch(() => ({})); throw new Error(typeof data.detail === 'string' ? data.detail : 'That code could not be applied.'); }
    await qc.invalidateQueries({ queryKey: ['plan'] });
  }, [authFetch, qc]);
  return { lifetime, refresh: plan.refetch, canInvite: !localOnly && !!plan.data?.can_invite, ready: localOnly || plan.isFetched, premium, viaCode, credits: premium ? undefined : plan.data, redeem };
}

export const resetLabel = (iso?: string) => iso ? new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : 'midnight UTC';

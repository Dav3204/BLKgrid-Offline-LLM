import { useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/src/auth/auth-context';
import { useLibrary } from '@/src/local/library';

export type ChatSummary = { id: string; title: string; last_preview: string; updated_at: string; model_id: string; engine: string };

// Cloud and on-device conversations, newest first.
export function useChats(enabled = true) {
  const { authFetch, localOnly, offlineSession, user } = useAuth(); const library = useLibrary(); const qc = useQueryClient();
  const query = useQuery({ queryKey: ['conversations', user?.user_id], enabled: enabled && !localOnly && !offlineSession && !!user, queryFn: async (): Promise<ChatSummary[]> => { const res = await authFetch('/api/conversations'); if (!res.ok) throw new Error('Could not load your cloud conversations.'); return (await res.json()).conversations; } });
  const all = useMemo<ChatSummary[]>(() => [...(localOnly ? [] : query.data || []), ...library.chats].sort((a, b) => b.updated_at.localeCompare(a.updated_at)), [query.data, library.chats, localOnly]);
  const remove = async (id: string) => {
    if (id.startsWith('local-chat-')) await library.removeChat(id);
    else { const res = await authFetch(`/api/conversations/${id}`, { method: 'DELETE' }); if (!res.ok) throw new Error('Could not delete this conversation.'); await qc.invalidateQueries({ queryKey: ['conversations'] }); }
  };
  return { all, loading: query.isLoading && !localOnly && !offlineSession, error: offlineSession ? null : query.error, refetch: query.refetch, remove };
}

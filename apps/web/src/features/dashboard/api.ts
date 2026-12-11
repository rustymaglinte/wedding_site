import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { MeDto, UpdateMembershipInput } from '@wedding/shared';
import { api } from '../../lib/api';
import { meKey } from '../../lib/auth';

/**
 * Updates the signed-in member's own preferences for a wedding. Optimistic: the
 * checkbox changes immediately and rolls back if saving fails.
 */
export function useUpdateMembership(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateMembershipInput) =>
      api<{ notifyOnRsvp: boolean }>(`/api/admin/weddings/${weddingId}/membership`, {
        method: 'PATCH',
        body: input,
      }),
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: meKey });
      const previous = qc.getQueryData<MeDto | null>(meKey);
      if (previous) {
        qc.setQueryData<MeDto>(meKey, {
          ...previous,
          weddings: previous.weddings.map((w) => (w.id === weddingId ? { ...w, ...input } : w)),
        });
      }
      return { previous };
    },
    onError: (_err, _input, ctx) => {
      if (ctx?.previous) qc.setQueryData(meKey, ctx.previous);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: meKey }),
  });
}

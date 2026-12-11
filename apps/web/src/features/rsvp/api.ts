import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { InvitationViewDto, SubmitRsvpInput } from '@wedding/shared';
import { api } from '../../lib/api';

const base = (slug: string) => `/api/public/weddings/${encodeURIComponent(slug)}`;
export const invitationKey = (slug: string) => ['invitation', slug] as const;

/**
 * The guest's unlocked invitation, if their invite cookie is still valid.
 * Resolves to null (not an error) when they haven't entered a code yet.
 */
export function useInvitation(slug: string) {
  return useQuery({
    queryKey: invitationKey(slug),
    queryFn: ({ signal }) => api<InvitationViewDto | null>(`${base(slug)}/invitation`, { signal }),
    staleTime: Infinity,
  });
}

export function useVerifyCode(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) =>
      api<InvitationViewDto>(`${base(slug)}/invitations/verify`, {
        method: 'POST',
        body: { code },
      }),
    onSuccess: (view) => queryClient.setQueryData(invitationKey(slug), view),
  });
}

export function useSubmitRsvp(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SubmitRsvpInput) =>
      api<InvitationViewDto>(`${base(slug)}/rsvp`, { method: 'PUT', body: input }),
    onSuccess: (view) => queryClient.setQueryData(invitationKey(slug), view),
  });
}

export function useLeaveInvitation(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api<void>(`${base(slug)}/invitation`, { method: 'DELETE' }),
    onSuccess: () => queryClient.setQueryData(invitationKey(slug), null),
  });
}

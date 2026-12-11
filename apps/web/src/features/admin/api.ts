import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AddMemberInput,
  AdminMediaDto,
  EntourageInput,
  EventsInput,
  PartyInput,
  StoryInput,
  WeddingContentDto,
  AdminInvitationDto,
  CreateInvitationInput,
  CreateStaffInput,
  CreateWeddingInput,
  ImportInvitationsInput,
  InvitationListDto,
  MemberDto,
  UpdateInvitationInput,
  UpdateUserInput,
  UpdateWeddingInput,
  UserDto,
  WeddingDetailDto,
  WeddingSummaryDto,
} from '@wedding/shared';
import { ApiError, api } from '../../lib/api';

const W = (id: string) => `/api/admin/weddings/${encodeURIComponent(id)}`;

export const adminKeys = {
  weddings: ['admin', 'weddings'] as const,
  wedding: (id: string) => ['admin', 'wedding', id] as const,
  invitations: (id: string) => ['admin', 'wedding', id, 'invitations'] as const,
  members: (id: string) => ['admin', 'wedding', id, 'members'] as const,
  users: ['admin', 'users'] as const,
};

// ── Weddings ─────────────────────────────────────────────────────────────────

export const useWeddings = () =>
  useQuery({
    queryKey: adminKeys.weddings,
    queryFn: ({ signal }) => api<WeddingSummaryDto[]>('/api/admin/weddings', { signal }),
  });

export const useWeddingDetail = (id: string) =>
  useQuery({
    queryKey: adminKeys.wedding(id),
    queryFn: ({ signal }) => api<WeddingDetailDto>(W(id), { signal }),
  });

export function useCreateWedding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateWeddingInput) =>
      api<WeddingDetailDto>('/api/admin/weddings', { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.weddings }),
  });
}

export function useUpdateWedding(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateWeddingInput) =>
      api<WeddingDetailDto>(W(id), { method: 'PATCH', body: input }),
    onSuccess: (wedding) => {
      qc.setQueryData(adminKeys.wedding(id), wedding);
      void qc.invalidateQueries({ queryKey: adminKeys.weddings });
      // The public page may have changed too.
      void qc.invalidateQueries({ queryKey: ['wedding'] });
    },
  });
}

export function useDeleteWedding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api<void>(W(id), { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.weddings }),
  });
}

// ── Invitations ──────────────────────────────────────────────────────────────

export const useInvitations = (weddingId: string) =>
  useQuery({
    queryKey: adminKeys.invitations(weddingId),
    queryFn: ({ signal }) => api<InvitationListDto>(`${W(weddingId)}/invitations`, { signal }),
  });

/** Every invitation change refreshes the list (stats) and the weddings overview. */
function useInvitationMutation<TInput, TResult>(
  weddingId: string,
  fn: (input: TInput) => Promise<TResult>,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: adminKeys.invitations(weddingId) });
      void qc.invalidateQueries({ queryKey: adminKeys.weddings });
    },
  });
}

export const useCreateInvitation = (weddingId: string) =>
  useInvitationMutation(weddingId, (input: CreateInvitationInput) =>
    api<AdminInvitationDto>(`${W(weddingId)}/invitations`, { method: 'POST', body: input }),
  );

export const useImportInvitations = (weddingId: string) =>
  useInvitationMutation(weddingId, (input: ImportInvitationsInput) =>
    api<{ created: number }>(`${W(weddingId)}/invitations/import`, { method: 'POST', body: input }),
  );

export const useUpdateInvitation = (weddingId: string) =>
  useInvitationMutation(weddingId, ({ id, ...input }: UpdateInvitationInput & { id: string }) =>
    api<AdminInvitationDto>(`${W(weddingId)}/invitations/${id}`, { method: 'PATCH', body: input }),
  );

export const useRegenerateCode = (weddingId: string) =>
  useInvitationMutation(weddingId, (id: string) =>
    api<AdminInvitationDto>(`${W(weddingId)}/invitations/${id}/regenerate-code`, {
      method: 'POST',
    }),
  );

export const useDeleteInvitation = (weddingId: string) =>
  useInvitationMutation(weddingId, (id: string) =>
    api<void>(`${W(weddingId)}/invitations/${id}`, { method: 'DELETE' }),
  );

export const invitationsCsvUrl = (weddingId: string) => `${W(weddingId)}/invitations.csv`;

// ── Couple access ────────────────────────────────────────────────────────────

export const useMembers = (weddingId: string) =>
  useQuery({
    queryKey: adminKeys.members(weddingId),
    queryFn: ({ signal }) => api<MemberDto[]>(`${W(weddingId)}/members`, { signal }),
  });

export function useAddMember(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AddMemberInput) =>
      api<MemberDto>(`${W(weddingId)}/members`, { method: 'POST', body: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.members(weddingId) }),
  });
}

export function useRemoveMember(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) =>
      api<void>(`${W(weddingId)}/members/${memberId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.members(weddingId) }),
  });
}

// ── Agency team ──────────────────────────────────────────────────────────────

export const useUsers = () =>
  useQuery({
    queryKey: adminKeys.users,
    queryFn: ({ signal }) => api<UserDto[]>('/api/admin/users', { signal }),
  });

function useUserMutation<TInput, TResult>(fn: (input: TInput) => Promise<TResult>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: adminKeys.users }),
  });
}

export const useCreateStaff = () =>
  useUserMutation((input: CreateStaffInput) =>
    api<UserDto>('/api/admin/users', { method: 'POST', body: input }),
  );

export const useUpdateUser = () =>
  useUserMutation(({ id, ...input }: UpdateUserInput & { id: string }) =>
    api<UserDto>(`/api/admin/users/${id}`, { method: 'PATCH', body: input }),
  );

export const useDeleteUser = () =>
  useUserMutation((id: string) => api<void>(`/api/admin/users/${id}`, { method: 'DELETE' }));

// ── Site content & photos ────────────────────────────────────────────────────

export const contentKey = (id: string) => ['admin', 'wedding', id, 'content'] as const;
export const mediaKey = (id: string) => ['admin', 'wedding', id, 'media'] as const;

export const useContent = (weddingId: string) =>
  useQuery({
    queryKey: contentKey(weddingId),
    queryFn: ({ signal }) => api<WeddingContentDto>(`${W(weddingId)}/content`, { signal }),
  });

type Section = 'events' | 'story' | 'party' | 'entourage';
type SectionInput = {
  events: EventsInput;
  story: StoryInput;
  party: PartyInput;
  entourage: EntourageInput;
};

/** Saves one content section; refreshes content, photo usage and the public page. */
export function useSaveSection<S extends Section>(weddingId: string, section: S) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SectionInput[S]) =>
      api<WeddingContentDto>(`${W(weddingId)}/content/${section}`, { method: 'PUT', body: input }),
    onSuccess: (content) => {
      qc.setQueryData(contentKey(weddingId), content);
      void qc.invalidateQueries({ queryKey: mediaKey(weddingId) });
      void qc.invalidateQueries({ queryKey: adminKeys.weddings });
      void qc.invalidateQueries({ queryKey: ['wedding'] });
    },
  });
}

export const useMedia = (weddingId: string) =>
  useQuery({
    queryKey: mediaKey(weddingId),
    queryFn: ({ signal }) => api<AdminMediaDto[]>(`${W(weddingId)}/media`, { signal }),
  });

/** Uploads one photo (multipart). The server resizes it and strips location data. */
export function useUploadMedia(weddingId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData();
      body.append('file', file);
      const response = await fetch(`${W(weddingId)}/media`, {
        method: 'POST',
        body,
        credentials: 'same-origin',
      });
      const data = (await response.json().catch(() => ({}))) as AdminMediaDto & { error?: string };
      if (!response.ok) throw new ApiError(response.status, data.error ?? 'Upload failed');
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: mediaKey(weddingId) }),
  });
}

function useMediaMutation<TInput, TResult>(
  weddingId: string,
  fn: (input: TInput) => Promise<TResult>,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: mediaKey(weddingId) });
      void qc.invalidateQueries({ queryKey: contentKey(weddingId) });
      void qc.invalidateQueries({ queryKey: adminKeys.wedding(weddingId) });
      void qc.invalidateQueries({ queryKey: ['wedding'] });
    },
  });
}

export const useUpdateMediaAlt = (weddingId: string) =>
  useMediaMutation(weddingId, ({ id, alt }: { id: string; alt: string }) =>
    api<AdminMediaDto>(`${W(weddingId)}/media/${id}`, { method: 'PATCH', body: { alt } }),
  );

export const useDeleteMedia = (weddingId: string) =>
  useMediaMutation(weddingId, (id: string) =>
    api<void>(`${W(weddingId)}/media/${id}`, { method: 'DELETE' }),
  );

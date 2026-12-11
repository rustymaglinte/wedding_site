import { useQuery } from '@tanstack/react-query';
import type { PublicWeddingDto } from '@wedding/shared';
import { api } from '../../lib/api';

export const weddingKey = (slug: string) => ['wedding', slug] as const;

export function useWedding(slug: string) {
  return useQuery({
    queryKey: weddingKey(slug),
    queryFn: ({ signal }) =>
      api<PublicWeddingDto>(`/api/public/weddings/${encodeURIComponent(slug)}`, { signal }),
  });
}

import { useOutletContext } from 'react-router';
import type { MeDto, MemberRole, WeddingDetailDto } from '@wedding/shared';

export interface DashboardContext {
  wedding: WeddingDetailDto;
  /** The viewer's role here; staff previewing the dashboard count as 'STAFF'. */
  role: MemberRole | 'STAFF';
  /** The signed-in member's own settings (null for staff). */
  membership: MeDto['weddings'][number] | null;
}

export const useDashboard = () => useOutletContext<DashboardContext>();

import { useOutletContext } from 'react-router';
import type { WeddingDetailDto } from '@wedding/shared';

/** Provided by WeddingLayout to its tab pages. */
export interface WeddingContext {
  wedding: WeddingDetailDto;
}

export const useWeddingContext = () => useOutletContext<WeddingContext>();

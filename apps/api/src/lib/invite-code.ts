import { randomInt } from 'node:crypto';
import { INVITE_CODE_ALPHABET } from '@wedding/shared';

/**
 * Generates a code like `K7MQ-3XRP`. 31^8 ≈ 8.5e11 combinations; combined with
 * per-IP rate limiting on verification this makes guessing impractical.
 */
export function generateInviteCode(): string {
  const pick = () => INVITE_CODE_ALPHABET[randomInt(INVITE_CODE_ALPHABET.length)];
  const group = () => Array.from({ length: 4 }, pick).join('');
  return `${group()}-${group()}`;
}

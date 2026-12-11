/** Formats typing into the ABCD-2345 shape: upper-case, valid characters only, auto hyphen. */
export function formatCodeInput(raw: string): string {
  const chars = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  return chars.length > 4 ? `${chars.slice(0, 4)}-${chars.slice(4)}` : chars;
}

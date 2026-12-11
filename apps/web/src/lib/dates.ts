/**
 * Date helpers that always format in the *wedding's* timezone, so a guest
 * abroad sees the same date and time as the printed invitation.
 */

const LOCALE = 'en-GB';

/** "31 December 2026" */
export function formatLongDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'long', timeZone }).format(new Date(iso));
}

/** "Thursday, 31 December 2026" */
export function formatFullDate(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: 'full', timeZone }).format(new Date(iso));
}

/** "9:00 am" */
export function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  }).format(new Date(iso));
}

/** Calendar day (Y, M, D) of an instant, as seen in the given timezone. */
function calendarDay(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    timeZone,
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get('year'), get('month') - 1, get('day'));
}

/**
 * Whole calendar days from `now` until the event, in the wedding's timezone.
 * 0 on the day itself, negative once it has passed.
 */
export function daysUntil(iso: string, timeZone: string, now: Date = new Date()): number {
  const diff = calendarDay(new Date(iso), timeZone) - calendarDay(now, timeZone);
  return Math.round(diff / 86_400_000);
}

export function countdownLabel(days: number): string | null {
  if (days > 1) return `${days} days to go`;
  if (days === 1) return 'Tomorrow!';
  if (days === 0) return 'Today is the day!';
  return null;
}

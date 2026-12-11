import type { PublicWeddingDto } from '@wedding/shared';
import { formatLongDate } from '../../../lib/dates';

const AGENCY_NAME = import.meta.env.VITE_AGENCY_NAME ?? 'Wedding Agency';

export function Footer({ wedding }: { wedding: PublicWeddingDto }) {
  const event = wedding.events[0];
  return (
    <footer className="bg-ink px-6 py-12 text-center text-accent-ink">
      <p className="font-script text-4xl">
        {wedding.partner1} &amp; {wedding.partner2}
      </p>
      {event && (
        <p className="mt-2 font-display text-sm tracking-wide text-white/75">
          {formatLongDate(event.startsAt, wedding.timezone)}
        </p>
      )}
      <p className="mt-8 text-xs tracking-wide text-white/60">Website by {AGENCY_NAME}</p>
    </footer>
  );
}

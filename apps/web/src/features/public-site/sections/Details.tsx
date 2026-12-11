import type { EventDto, PublicWeddingDto } from '@wedding/shared';
import { formatFullDate, formatLongDate, formatTime } from '../../../lib/dates';
import { downloadIcs } from '../../../lib/ics';

/** When & where: one card per event, with directions and add-to-calendar. */
export function Details({ wedding }: { wedding: PublicWeddingDto }) {
  if (wedding.events.length === 0) return null;
  const names = `${wedding.partner1} & ${wedding.partner2}`;

  return (
    <section
      id="details"
      aria-labelledby="details-title"
      className="bg-ivory px-6 py-20 sm:px-12 sm:py-24"
    >
      <div className="mx-auto max-w-5xl text-center">
        <h2 id="details-title" className="font-script text-5xl sm:text-6xl">
          When &amp; Where
        </h2>
        {wedding.rsvpDeadline && (
          <p className="mt-4 text-muted">
            Kindly reply by {formatLongDate(wedding.rsvpDeadline, wedding.timezone)}
          </p>
        )}

        <ul className="mt-12 flex flex-wrap justify-center gap-8">
          {wedding.events.map((event) => (
            <li key={event.id} className="w-full max-w-md">
              <EventCard event={event} timezone={wedding.timezone} names={names} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function EventCard({
  event,
  timezone,
  names,
}: {
  event: EventDto;
  timezone: string;
  names: string;
}) {
  // Use the planner's map link, or fall back to a map search for the venue.
  const mapHref =
    event.mapUrl ??
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      [event.venue, event.address].filter(Boolean).join(', '),
    )}`;

  const addToCalendar = () =>
    downloadIcs(`${names} - ${event.name}.ics`.replace(/[^\w .&-]/g, ''), {
      uid: `${event.id}@wedding`,
      title: `${names} — ${event.name}`,
      start: new Date(event.startsAt),
      end: event.endsAt ? new Date(event.endsAt) : undefined,
      location: [event.venue, event.address].filter(Boolean).join(', '),
      url: window.location.href.split('#')[0],
    });

  return (
    <article className="h-full rounded-2xl bg-surface px-8 py-10 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
      <h3 className="font-display text-2xl">{event.name}</h3>
      <p className="mt-5 text-lg">
        <time dateTime={event.startsAt}>{formatFullDate(event.startsAt, timezone)}</time>
      </p>
      <p className="text-lg">
        {formatTime(event.startsAt, timezone)}
        {event.endsAt && ` – ${formatTime(event.endsAt, timezone)}`}
      </p>
      <p className="mt-5 font-display text-lg">{event.venue}</p>
      {event.address && <p className="mt-1 text-muted">{event.address}</p>}

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {mapHref && (
          <a
            href={mapHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center rounded-2xl border border-ink px-5 text-sm font-semibold transition-colors hover:bg-ink hover:text-accent-ink"
          >
            Get directions<span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
        <button
          type="button"
          onClick={addToCalendar}
          className="inline-flex h-11 items-center rounded-2xl bg-accent px-5 text-sm font-semibold text-accent-ink transition-colors hover:bg-ink/80"
        >
          Add to calendar
        </button>
      </div>
    </article>
  );
}

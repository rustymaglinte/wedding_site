import type { PublicWeddingDto } from '@wedding/shared';
import { countdownLabel, daysUntil, formatLongDate, formatTime } from '../../../lib/dates';

export function Hero({ wedding }: { wedding: PublicWeddingDto }) {
  const event = wedding.events[0];
  const countdown = event ? countdownLabel(daysUntil(event.startsAt, wedding.timezone)) : null;

  return (
    <section
      id="home"
      aria-label="Welcome"
      className="relative isolate flex min-h-[40rem] flex-col overflow-hidden bg-panel-alt text-white h-svh max-h-[56rem]"
    >
      {wedding.heroImage && (
        <img
          src={wedding.heroImage.url}
          alt=""
          width={wedding.heroImage.width ?? undefined}
          height={wedding.heroImage.height ?? undefined}
          fetchPriority="high"
          className="absolute inset-0 -z-20 size-full object-cover object-center"
        />
      )}
      {/* Darken the top (navbar), centre (names) and bottom-left (details) for legible white text. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_bottom,rgba(28,27,25,0.45)_0%,rgba(28,27,25,0.12)_30%,rgba(28,27,25,0.12)_55%,rgba(28,27,25,0.5)_100%)]"
      />

      <div className="flex flex-1 flex-col items-center justify-center px-6 pt-16 text-center [text-shadow:0_1px_12px_rgba(0,0,0,0.25)]">
        {wedding.headline && (
          <p className="font-display text-xl tracking-wide sm:text-3xl">{wedding.headline}</p>
        )}
        <h1 className="mt-2 font-script text-[clamp(4.5rem,13vw,8.5rem)] leading-[1.15] text-white/95">
          {wedding.partner1} <span className="whitespace-nowrap">&amp; {wedding.partner2}</span>
        </h1>
      </div>

      {event && (
        <div className="px-6 pb-12 font-display [text-shadow:0_1px_10px_rgba(0,0,0,0.3)] sm:px-12 sm:pb-16">
          <p className="text-3xl sm:text-4xl">Join us!</p>
          <p className="mt-2 text-xl sm:text-2xl">{event.venue}</p>
          <p className="mt-1 text-base sm:text-lg">
            <time dateTime={event.startsAt}>
              {formatLongDate(event.startsAt, wedding.timezone)},{' '}
              {formatTime(event.startsAt, wedding.timezone)}
            </time>
          </p>
          {countdown && (
            <p className="mt-4 inline-block rounded-full border border-white/60 px-4 py-1 font-sans text-sm tracking-wide">
              {countdown}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

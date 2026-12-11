import { useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import type { MediaDto } from '@wedding/shared';

function usePrefersReducedMotion() {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setReduced(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

interface CarouselProps {
  images: MediaDto[];
  label: string;
  /** Milliseconds per slide when auto-advancing. */
  interval?: number;
}

/**
 * Cross-fading photo carousel. Auto-advances, but pauses while hovered or
 * focused, and never auto-advances for people who prefer reduced motion
 * (WCAG 2.2.2). Slides change via labelled buttons and dots.
 */
export function Carousel({ images, label, interval = 4500 }: CarouselProps) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reducedMotion = usePrefersReducedMotion();
  const count = images.length;
  const autoplay = !paused && !reducedMotion && count > 1;

  const go = useCallback((next: number) => setIndex(((next % count) + count) % count), [count]);

  useEffect(() => {
    if (!autoplay) return;
    const id = window.setInterval(() => setIndex((i) => (i + 1) % count), interval);
    return () => window.clearInterval(id);
  }, [autoplay, count, interval]);

  const first = images[0];
  if (!first) return null;

  return (
    <section
      aria-roledescription="carousel"
      aria-label={label}
      className="group relative w-full"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false);
      }}
    >
      <div
        className="photo-frame relative aspect-[3/2] w-full overflow-hidden"
        aria-live={autoplay ? 'off' : 'polite'}
      >
        {images.map((image, i) => (
          <div
            key={image.url}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            aria-hidden={i !== index}
            className={clsx(
              'absolute inset-0 transition-opacity duration-1000 ease-in-out',
              i === index ? 'opacity-100' : 'opacity-0',
            )}
          >
            <img
              src={image.url}
              alt={image.alt}
              width={image.width ?? undefined}
              height={image.height ?? undefined}
              loading="lazy"
              className="size-full object-cover"
            />
          </div>
        ))}
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            onClick={() => go(index - 1)}
            className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/25 text-white opacity-80 transition hover:bg-black/40 group-hover:opacity-100"
          >
            <span className="sr-only">Previous photo</span>
            <Chevron direction="left" />
          </button>
          <button
            type="button"
            onClick={() => go(index + 1)}
            className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/25 text-white opacity-80 transition hover:bg-black/40 group-hover:opacity-100"
          >
            <span className="sr-only">Next photo</span>
            <Chevron direction="right" />
          </button>
          <div className="absolute inset-x-0 bottom-4 flex justify-center gap-1">
            {images.map((image, i) => (
              <button
                key={image.url}
                type="button"
                onClick={() => go(i)}
                aria-current={i === index}
                className="grid h-8 w-10 place-items-center"
              >
                <span className="sr-only">Show photo {i + 1}</span>
                <span
                  aria-hidden="true"
                  className={clsx(
                    'h-[3px] w-8 rounded-full transition-colors',
                    i === index ? 'bg-white' : 'bg-white/50',
                  )}
                />
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d={direction === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}
      />
    </svg>
  );
}

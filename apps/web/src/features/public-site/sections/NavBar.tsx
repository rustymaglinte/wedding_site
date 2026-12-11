import { useEffect, useState } from 'react';
import clsx from 'clsx';

export interface NavItem {
  href: string;
  label: string;
}

/** True once the page has scrolled past `offset` pixels. */
function useScrolledPast(offset = 24) {
  const [scrolled, setScrolled] = useState(() => window.scrollY > offset);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > offset);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [offset]);
  return scrolled;
}

/**
 * Fixed navbar: transparent with light text over the hero, solid white with
 * dark text once scrolled (as in the design reference). On small screens the
 * links collapse into an accessible disclosure menu.
 */
export function NavBar({ items }: { items: NavItem[] }) {
  const scrolled = useScrolledPast();
  const [open, setOpen] = useState(false);
  const solid = scrolled || open;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const close = () => setOpen(false);

  return (
    <header
      className={clsx(
        'fixed inset-x-0 top-0 z-40 font-display transition-colors duration-300',
        solid ? 'bg-surface/95 text-ink shadow-sm backdrop-blur' : 'bg-transparent text-white',
      )}
    >
      <nav
        aria-label="Main"
        className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-8"
      >
        <button
          type="button"
          className="-ml-2 inline-flex size-11 items-center justify-center rounded-md md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((v) => !v)}
        >
          <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
          <svg
            viewBox="0 0 24 24"
            className="size-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            {open ? (
              <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
            ) : (
              <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
            )}
          </svg>
        </button>

        <ul className="hidden items-center gap-6 text-sm md:flex lg:gap-8 lg:text-[0.95rem]">
          {items.map((item) => (
            <li key={item.href}>
              <a href={item.href} className="py-2 underline-offset-8 hover:underline">
                {item.label}
              </a>
            </li>
          ))}
        </ul>

        <a
          href="#rsvp"
          onClick={close}
          className={clsx(
            'ml-auto inline-flex h-11 items-center rounded-2xl px-6 text-sm font-bold tracking-wide transition-colors',
            solid
              ? 'bg-accent text-accent-ink hover:bg-ink/80'
              : 'bg-white text-ink hover:bg-white/80',
          )}
        >
          RSVP
        </a>
      </nav>

      {open && (
        <ul id="mobile-menu" className="border-t border-frame px-4 pb-4 md:hidden">
          {items.map((item) => (
            <li key={item.href}>
              <a href={item.href} onClick={close} className="block py-3 text-base">
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}

import { useEffect } from 'react';
import { useParams } from 'react-router';
import { themeCssVars, themePreset } from '@wedding/shared';
import { ApiError } from '../../lib/api';
import { LoadingPage, StatusPage } from '../../pages/StatusPages';
import { RsvpSection } from '../rsvp/RsvpSection';
import { useWedding } from './api';
import { BridalParty } from './sections/BridalParty';
import { Details } from './sections/Details';
import { Footer } from './sections/Footer';
import { Hero } from './sections/Hero';
import { NavBar, type NavItem } from './sections/NavBar';
import { Sponsors } from './sections/Sponsors';
import { Story } from './sections/Story';

/** A wedding site, by `/w/:slug` or (on a couple's own domain) the `slug` prop. */
export function WeddingPage({ slug: slugProp }: { slug?: string }) {
  const params = useParams();
  const slug = slugProp ?? params.slug ?? '';
  const { data: wedding, error, isPending, refetch } = useWedding(slug);

  const names = wedding ? `${wedding.partner1} & ${wedding.partner2}` : null;
  useEffect(() => {
    if (names) document.title = `${names} — Wedding`;
  }, [names]);

  if (isPending) return <LoadingPage />;

  if (error) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <StatusPage title="Wedding not found">
          <p>We couldn’t find this wedding. Please check the link on your invitation.</p>
        </StatusPage>
      );
    }
    return (
      <StatusPage title="Something went wrong">
        <p>{error.message}</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="mt-6 rounded-full bg-accent px-6 py-3 font-display text-sm text-accent-ink"
        >
          Try again
        </button>
      </StatusPage>
    );
  }

  // Only link to sections that have content.
  const navItems: NavItem[] = [
    { href: '#home', label: 'Home' },
    wedding.story.length > 0 && { href: '#story', label: 'Our Story' },
    wedding.events.length > 0 && { href: '#details', label: 'When & Where' },
    wedding.party.length > 0 && { href: '#party', label: 'Bridal Party' },
    wedding.entourage.length > 0 && { href: '#sponsors', label: 'Sponsors & Guests' },
  ].filter((item): item is NavItem => Boolean(item));

  // The theme's colours become CSS variables that every section's classes read.
  const theme = themePreset(wedding.theme.preset);

  return (
    <div data-theme={theme.id} style={themeCssVars(theme.id)} className="bg-surface text-ink">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-surface focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <NavBar items={navItems} />
      <main id="main">
        <Hero wedding={wedding} />
        <Story blocks={wedding.story} />
        <Details wedding={wedding} />
        <BridalParty groups={wedding.party} />
        <Sponsors groups={wedding.entourage} background={wedding.entourageImage} />
        <RsvpSection wedding={wedding} />
      </main>
      <Footer wedding={wedding} />
    </div>
  );
}

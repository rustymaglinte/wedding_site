import { useEffect } from 'react';
import clsx from 'clsx';
import { Link, NavLink, Outlet, useParams } from 'react-router';
import { FormAlert } from '../../components/ui/form';
import { ApiError } from '../../lib/api';
import { useWeddingDetail } from './api';
import { WeddingStatusBadge } from './ui';
import type { WeddingContext } from './wedding-context';

/** Header + tabs shared by every page of one wedding. */
export function WeddingLayout() {
  const { weddingId = '' } = useParams();
  const wedding = useWeddingDetail(weddingId);

  const names = wedding.data ? `${wedding.data.partner1} & ${wedding.data.partner2}` : '';
  useEffect(() => {
    if (names) document.title = `${names} · Admin`;
  }, [names]);

  if (wedding.isPending) return <p className="text-muted">Loading…</p>;
  if (wedding.error) {
    return (
      <FormAlert>
        {wedding.error instanceof ApiError && wedding.error.status === 404
          ? 'This wedding doesn’t exist (it may have been deleted).'
          : wedding.error.message}
      </FormAlert>
    );
  }

  const w = wedding.data;
  const tabs = [
    { to: '', label: 'Guests & RSVPs', end: true },
    { to: 'details', label: 'Details', end: false },
    { to: 'content', label: 'Content', end: false },
    { to: 'photos', label: 'Photos', end: false },
    { to: 'theme', label: 'Theme', end: false },
    { to: 'access', label: 'Couple access', end: false },
  ];

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted">
        <Link to="/admin" className="hover:text-ink hover:underline">
          Weddings
        </Link>{' '}
        / <span className="text-ink">{names}</span>
      </nav>

      <div className="mb-6 flex flex-wrap items-center gap-4">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{names}</h1>
        <WeddingStatusBadge status={w.status} />
        <a
          href={`/w/${w.slug}`}
          target="_blank"
          rel="noreferrer"
          className="ml-auto text-sm font-semibold underline-offset-4 hover:underline"
        >
          {w.status === 'PUBLISHED' ? 'View site' : 'Preview site'} ↗
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>

      <nav
        aria-label="Wedding sections"
        className="relative mb-8 flex gap-1 overflow-x-auto border-b border-frame"
      >
        {tabs.map((tab) => (
          <NavLink
            key={tab.label}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              clsx(
                '-mb-px whitespace-nowrap border-b-2 px-4 py-3 text-sm font-semibold transition-colors',
                isActive ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink',
              )
            }
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>

      <Outlet context={{ wedding: w } satisfies WeddingContext} />
    </>
  );
}

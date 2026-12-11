import { useEffect } from 'react';
import clsx from 'clsx';
import { Link, Navigate, NavLink, Outlet, useLocation, useParams } from 'react-router';
import { AGENCY_NAME } from '../../lib/brand';
import { isStaffRole, useMe } from '../../lib/auth';
import { countdownLabel, daysUntil, formatLongDate } from '../../lib/dates';
import { LoadingPage, StatusPage } from '../../pages/StatusPages';
import { useWeddingDetail, useWeddings } from '../admin/api';
import { UserMenu } from '../admin/AdminLayout';
import type { DashboardContext } from './context';

/** Guard: any signed-in user. */
export function RequireUser() {
  const me = useMe();
  const location = useLocation();
  if (me.isPending) return <LoadingPage />;
  if (!me.data) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname)}`} replace />;
  }
  return <Outlet />;
}

/** /dashboard: send the couple straight to their wedding (or let them pick one). */
export function DashboardHome() {
  const me = useMe();
  if (!me.data) return null;
  const { weddings } = me.data;
  if (weddings.length === 1) return <Navigate to={`/dashboard/${weddings[0]!.id}`} replace />;
  if (weddings.length === 0) {
    if (isStaffRole(me.data.role)) return <Navigate to="/admin" replace />;
    return (
      <StatusPage title="Almost there">
        <p>
          Your account isn’t linked to a wedding yet. Please ask {AGENCY_NAME} to give you access.
        </p>
      </StatusPage>
    );
  }
  return (
    <StatusPage title="Your weddings">
      <ul className="space-y-3">
        {weddings.map((w) => (
          <li key={w.id}>
            <Link
              to={`/dashboard/${w.id}`}
              className="text-lg font-semibold text-ink underline underline-offset-4"
            >
              {w.partner1} &amp; {w.partner2}
            </Link>
          </li>
        ))}
      </ul>
    </StatusPage>
  );
}

/** The couple's view of one wedding: header with date and countdown, and tabs. */
export function DashboardLayout() {
  const { weddingId = '' } = useParams();
  const me = useMe();
  const wedding = useWeddingDetail(weddingId);
  const summaries = useWeddings();
  const summary = summaries.data?.find((w) => w.id === weddingId);

  const names = wedding.data ? `${wedding.data.partner1} & ${wedding.data.partner2}` : '';
  useEffect(() => {
    if (names) document.title = `${names} · RSVPs`;
  }, [names]);

  if (wedding.isPending || !me.data) return <LoadingPage />;
  if (wedding.error) {
    return (
      <StatusPage title="Not available">
        <p>
          You don’t have access to this wedding. Check that you’re signed in with the right email.
        </p>
      </StatusPage>
    );
  }

  const membership = me.data.weddings.find((w) => w.id === weddingId) ?? null;
  const role: DashboardContext['role'] = membership?.role ?? 'STAFF';
  const w = wedding.data;
  const days = summary?.firstEventAt ? daysUntil(summary.firstEventAt, w.timezone) : null;
  const countdown = days !== null ? countdownLabel(days) : null;

  const tabs = [
    { to: '', label: 'Replies', end: true },
    { to: 'messages', label: 'Messages', end: false },
    { to: 'settings', label: 'Settings', end: false },
  ];

  return (
    <div className="min-h-svh bg-ivory text-ink">
      <header className="border-b border-frame bg-surface">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6">
          <span className="font-display text-sm tracking-wide text-muted">{AGENCY_NAME}</span>
          {isStaffRole(me.data.role) && (
            <Link
              to={`/admin/weddings/${weddingId}`}
              className="text-sm font-semibold underline-offset-4 hover:underline"
            >
              ← Back to admin
            </Link>
          )}
          <UserMenu email={me.data.email} />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-script text-5xl leading-tight sm:text-6xl">{names}</h1>
            <p className="mt-2 text-muted">
              {summary?.firstEventAt
                ? formatLongDate(summary.firstEventAt, w.timezone)
                : 'Date to be announced'}
              {countdown && (
                <span className="ml-3 rounded-full border border-rule/50 px-3 py-0.5 text-sm">
                  {countdown}
                </span>
              )}
            </p>
            {w.rsvpDeadline && (
              <p className="mt-1 text-sm text-muted">
                RSVP deadline: {formatLongDate(w.rsvpDeadline, w.timezone)}
              </p>
            )}
          </div>
          <a
            href={`/w/${w.slug}`}
            target="_blank"
            rel="noreferrer"
            className="text-sm font-semibold underline-offset-4 hover:underline"
          >
            View your website ↗<span className="sr-only"> (opens in a new tab)</span>
          </a>
        </div>

        {w.status !== 'PUBLISHED' && (
          <p className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
            Your website isn’t live yet, so guests can’t RSVP. {AGENCY_NAME} will publish it when
            it’s ready.
          </p>
        )}

        <nav aria-label="Dashboard" className="mb-8 flex gap-1 border-b border-frame">
          {tabs.map((tab) => (
            <NavLink
              key={tab.label}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                clsx(
                  '-mb-px border-b-2 px-4 py-3 text-sm font-semibold transition-colors',
                  isActive ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink',
                )
              }
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>

        <Outlet context={{ wedding: w, role, membership } satisfies DashboardContext} />
      </div>
    </div>
  );
}

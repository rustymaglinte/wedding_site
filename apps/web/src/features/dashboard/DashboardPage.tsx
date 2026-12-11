import { Navigate } from 'react-router';
import { homeFor, isStaffRole, useMe } from '../../lib/auth';
import { AuthShell } from '../auth/AuthShell';
import { LoadingPage } from '../../pages/StatusPages';
import { UserMenu } from '../admin/AdminLayout';

/** Couple dashboard placeholder until Phase 4 (RSVP summary, guest list, export). */
export function DashboardPage() {
  const me = useMe();
  if (me.isPending) return <LoadingPage />;
  if (!me.data) return <Navigate to="/login?next=/dashboard" replace />;
  if (isStaffRole(me.data.role)) return <Navigate to={homeFor(me.data)} replace />;

  return (
    <AuthShell title="Welcome!">
      <p className="leading-relaxed text-muted">
        Your RSVP dashboard is almost ready. Soon you’ll be able to follow replies, meals and
        messages here.
      </p>
      {me.data.weddings.length > 0 && (
        <ul className="mt-6 space-y-2">
          {me.data.weddings.map((w) => (
            <li key={w.id}>
              <a href={`/w/${w.slug}`} className="font-semibold underline underline-offset-4">
                {w.partner1} &amp; {w.partner2}’s website ↗
              </a>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-8 border-t border-frame pt-4">
        <UserMenu email={me.data.email} />
      </div>
    </AuthShell>
  );
}

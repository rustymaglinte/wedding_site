import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { AGENCY_NAME } from '../../lib/brand';
import { isStaffRole, signOut, useMe } from '../../lib/auth';
import { LoadingPage } from '../../pages/StatusPages';

/** Guard for everything under /admin: requires a signed-in staff member. */
export function RequireStaff() {
  const me = useMe();
  const location = useLocation();

  if (me.isPending) return <LoadingPage />;
  if (!me.data) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (!isStaffRole(me.data.role)) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

/** Header + navigation around admin pages (rendered inside RequireStaff). */
export function AdminLayout() {
  const me = useMe();
  if (!me.data) return null; // RequireStaff guarantees a user

  const navItems = [
    { to: '/admin', label: 'Weddings', end: true },
    ...(me.data.role === 'ADMIN' ? [{ to: '/admin/team', label: 'Team', end: false }] : []),
  ];

  return (
    <div className="min-h-svh bg-[#faf9f7] text-ink">
      <header className="border-b border-frame bg-surface">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-4 sm:px-6">
          <NavLink to="/admin" className="font-display text-lg tracking-wide">
            {AGENCY_NAME}
          </NavLink>
          <nav aria-label="Admin" className="flex gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  clsx(
                    'rounded-lg px-3 py-2 text-sm font-semibold transition-colors',
                    isActive ? 'bg-panel text-ink' : 'text-muted hover:text-ink',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <UserMenu email={me.data.email} />
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
        <Outlet />
      </main>
    </div>
  );
}

export function UserMenu({ email }: { email: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return (
    <div className="ml-auto flex items-center gap-4 text-sm">
      <span className="hidden text-muted sm:inline">{email}</span>
      <button
        type="button"
        className="font-semibold underline-offset-4 hover:underline"
        onClick={async () => {
          await signOut();
          queryClient.clear();
          navigate('/login', { replace: true });
        }}
      >
        Sign out
      </button>
    </div>
  );
}

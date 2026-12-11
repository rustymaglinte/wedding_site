import type { ReactNode } from 'react';
import { isRouteErrorResponse, useRouteError } from 'react-router';
import { reportError } from '../lib/monitoring';

export function StatusPage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="grid min-h-svh place-items-center bg-ivory px-6 text-center">
      <div className="max-w-md">
        <h1 className="font-script text-5xl text-ink sm:text-6xl">{title}</h1>
        {children && <div className="mt-6 leading-relaxed text-muted">{children}</div>}
      </div>
    </main>
  );
}

export function LoadingPage() {
  return (
    <main className="grid min-h-svh place-items-center bg-ivory" aria-busy="true">
      <p className="font-script text-4xl text-muted motion-safe:animate-pulse">Loading…</p>
    </main>
  );
}

export function NotFoundPage() {
  return (
    <StatusPage title="Page not found">
      <p>The page you’re looking for doesn’t exist. Please check the link on your invitation.</p>
    </StatusPage>
  );
}

export function RouteErrorPage() {
  const error = useRouteError();
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFoundPage />;
  reportError(error);
  return (
    <StatusPage title="Something went wrong">
      <p>Please refresh the page. If the problem continues, try again in a few minutes.</p>
    </StatusPage>
  );
}

import { useEffect, type ReactNode } from 'react';
import { AGENCY_NAME } from '../../lib/brand';

export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · ${AGENCY_NAME}`;
  }, [title]);

  return (
    <main className="grid min-h-svh place-items-center bg-ivory px-4 py-12">
      <div className="w-full max-w-sm">
        <p className="mb-6 text-center font-display text-lg tracking-wide">{AGENCY_NAME}</p>
        <div className="rounded-2xl bg-surface p-8 shadow-sm">
          <h1 className="mb-6 text-2xl font-semibold">{title}</h1>
          {children}
        </div>
      </div>
    </main>
  );
}

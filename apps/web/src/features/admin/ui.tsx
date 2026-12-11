import { useEffect, useRef, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import type { RsvpStatus, WeddingStatus } from '@wedding/shared';
import { Button } from '../../components/ui/form';
import { RSVP_STATUS_LABEL } from './labels';

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <section className={clsx('rounded-2xl border border-frame bg-surface p-6', className)}>
      {children}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-2xl border border-frame bg-surface px-5 py-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
      <p className="mt-1 text-3xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

const badgeTones = {
  neutral: 'bg-panel text-ink',
  green: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  red: 'bg-rose-50 text-rose-800 ring-rose-600/20',
  blue: 'bg-sky-50 text-sky-800 ring-sky-600/20',
} as const;

export function Badge({
  tone = 'neutral',
  children,
}: {
  tone?: keyof typeof badgeTones;
  children: ReactNode;
}) {
  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ring-black/5',
        badgeTones[tone],
      )}
    >
      {children}
    </span>
  );
}

const weddingStatus: Record<WeddingStatus, { tone: keyof typeof badgeTones; label: string }> = {
  DRAFT: { tone: 'amber', label: 'Draft' },
  PUBLISHED: { tone: 'green', label: 'Published' },
  ARCHIVED: { tone: 'neutral', label: 'Archived' },
};
export const WeddingStatusBadge = ({ status }: { status: WeddingStatus }) => (
  <Badge tone={weddingStatus[status].tone}>{weddingStatus[status].label}</Badge>
);

const rsvpTone: Record<RsvpStatus, keyof typeof badgeTones> = {
  attending: 'green',
  declined: 'red',
  partial: 'blue',
  pending: 'neutral',
};
export const RsvpStatusBadge = ({ status }: { status: RsvpStatus }) => (
  <Badge tone={rsvpTone[status]}>{RSVP_STATUS_LABEL[status]}</Badge>
);

/**
 * Modal built on the native <dialog>: focus trapping, Esc to close and inert
 * background come from the browser. Deliberately no click-outside-to-close, so a
 * stray click can't throw away a half-filled form.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: 'md' | 'lg' | 'xl';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="dialog-title"
      className={clsx(
        'm-auto w-[calc(100%-2rem)] rounded-2xl bg-surface p-0 text-ink shadow-xl backdrop:bg-black/40',
        { md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-5xl' }[size],
      )}
    >
      {open && (
        <div className="p-6 sm:p-8">
          <div className="mb-6 flex items-start justify-between gap-4">
            <h2 id="dialog-title" className="text-xl font-semibold">
              {title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="-m-2 grid size-10 place-items-center rounded-full text-muted hover:bg-panel"
            >
              <span className="sr-only">Close</span>
              <svg
                viewBox="0 0 24 24"
                className="size-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** A button that asks "Are you sure?" in a dialog before running a destructive action. */
export function ConfirmButton({
  label,
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  className,
}: {
  label: ReactNode;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  onConfirm: () => Promise<unknown> | void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={className}>
        {label}
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title}>
        <div className="leading-relaxed text-muted">{message}</div>
        <div className="mt-8 flex justify-end gap-3">
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="danger"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
                setOpen(false);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Working…' : confirmLabel}
          </Button>
        </div>
      </Dialog>
    </>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-rule/50 px-6 py-14 text-center">
      <p className="font-semibold">{title}</p>
      {children && <div className="mx-auto mt-2 max-w-md text-sm text-muted">{children}</div>}
    </div>
  );
}

/** Copies text and briefly shows "Copied". */
export function CopyButton({
  text,
  label = 'Copy',
  className,
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }}
    >
      <span aria-live="polite">{copied ? 'Copied!' : label}</span>
    </button>
  );
}

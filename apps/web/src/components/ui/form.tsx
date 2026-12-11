import { forwardRef, useId, type ComponentPropsWithoutRef, type ReactNode } from 'react';
import clsx from 'clsx';

const controlClass =
  'block w-full rounded-lg border border-rule/60 bg-surface px-4 py-3 text-base text-ink placeholder:text-muted/70 transition-colors focus:border-ink focus:outline-none focus:ring-1 focus:ring-ink aria-[invalid=true]:border-danger';

interface FieldProps {
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
  className?: string;
}

/** Label + control + hint/error, wired together with ids for screen readers. */
export function Field({ label, error, hint, children, className }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block font-display text-sm tracking-wide">
        {label}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {hint && (
        <p id={hintId} className="mt-2 text-sm text-muted">
          {hint}
        </p>
      )}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  );
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-2 text-sm font-medium text-danger">
      {children}
    </p>
  );
}

export const TextInput = forwardRef<HTMLInputElement, ComponentPropsWithoutRef<'input'>>(
  function TextInput({ className, ...props }, ref) {
    return <input ref={ref} className={clsx(controlClass, className)} {...props} />;
  },
);

export const Select = forwardRef<HTMLSelectElement, ComponentPropsWithoutRef<'select'>>(
  function Select({ className, ...props }, ref) {
    return (
      <select ref={ref} className={clsx(controlClass, 'appearance-auto', className)} {...props} />
    );
  },
);

export const TextArea = forwardRef<HTMLTextAreaElement, ComponentPropsWithoutRef<'textarea'>>(
  function TextArea({ className, ...props }, ref) {
    return <textarea ref={ref} className={clsx(controlClass, 'min-h-28', className)} {...props} />;
  },
);

export function Button({
  className,
  variant = 'primary',
  ...props
}: ComponentPropsWithoutRef<'button'> & { variant?: 'primary' | 'link' }) {
  return (
    <button
      className={clsx(
        variant === 'primary'
          ? 'inline-flex h-12 items-center justify-center rounded-2xl bg-accent px-8 font-display text-sm font-bold tracking-wide text-accent-ink transition-colors hover:bg-ink/80 disabled:cursor-not-allowed disabled:opacity-60'
          : 'text-sm underline underline-offset-4 hover:text-muted',
        className,
      )}
      {...props}
    />
  );
}

/** Screen-reader + visual error summary for API errors. */
export function FormAlert({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
    >
      {children}
    </div>
  );
}

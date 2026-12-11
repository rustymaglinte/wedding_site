import clsx from 'clsx';

const buttonBase =
  'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60';

const buttonVariants = {
  /** Wedding-site call to action (display font). */
  primary: `${buttonBase} rounded-2xl bg-accent font-display font-bold tracking-wide text-accent-ink hover:bg-ink/80`,
  /** Admin primary action. */
  solid: `${buttonBase} bg-accent text-accent-ink hover:bg-ink/80`,
  secondary: `${buttonBase} border border-rule/60 bg-surface text-ink hover:bg-ivory`,
  danger: `${buttonBase} bg-danger text-white hover:bg-danger/85`,
  link: 'text-sm underline underline-offset-4 hover:text-muted',
} as const;

const buttonSizes = { md: 'h-12 px-6 text-sm', sm: 'h-9 px-3 text-sm' } as const;

export type ButtonVariant = keyof typeof buttonVariants;
export type ButtonSize = keyof typeof buttonSizes;

export function buttonClass(variant: ButtonVariant = 'solid', size: ButtonSize = 'md') {
  return clsx(buttonVariants[variant], variant !== 'link' && buttonSizes[size]);
}

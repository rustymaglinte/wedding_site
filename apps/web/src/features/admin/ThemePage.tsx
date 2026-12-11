import clsx from 'clsx';
import { THEME_PRESETS, themeCssVars, themePreset, type ThemePreset } from '@wedding/shared';
import { FormAlert } from '../../components/ui/form';
import { useUpdateWedding } from './api';
import { useWeddingContext } from './wedding-context';

/** Pick the site's colour theme. Each card is a live mini-preview in that theme. */
export function ThemePage() {
  const { wedding } = useWeddingContext();
  const update = useUpdateWedding(wedding.id);
  const current = themePreset(wedding.theme.preset).id;

  return (
    <>
      <p className="mb-6 max-w-2xl text-sm leading-relaxed text-muted">
        Choose the colours for {wedding.partner1} &amp; {wedding.partner2}’s site. Every theme is
        checked for readable contrast. Changes go live as soon as you pick one.{' '}
        <a
          href={`/w/${wedding.slug}`}
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-ink underline underline-offset-4"
        >
          Open the site ↗
        </a>
      </p>
      {update.error && <FormAlert>{update.error.message}</FormAlert>}

      <fieldset>
        <legend className="sr-only">Theme</legend>
        <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {Object.values(THEME_PRESETS).map((preset) => (
            <li key={preset.id}>
              <label
                className={clsx(
                  'block cursor-pointer overflow-hidden rounded-2xl border-2 bg-surface transition',
                  current === preset.id ? 'border-ink shadow-md' : 'border-frame hover:border-rule',
                  'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ink has-[:focus-visible]:ring-offset-2',
                )}
              >
                <input
                  type="radio"
                  name="theme"
                  value={preset.id}
                  checked={current === preset.id}
                  disabled={update.isPending}
                  onChange={() => update.mutate({ theme: { preset: preset.id } })}
                  className="sr-only"
                />
                <ThemePreview preset={preset} names={`${wedding.partner1} & ${wedding.partner2}`} />
                <div className="border-t border-frame p-4">
                  <p className="flex items-center justify-between font-semibold">
                    {preset.name}
                    {current === preset.id && (
                      <span className="text-xs font-semibold text-emerald-700">In use</span>
                    )}
                  </p>
                  <p className="mt-1 text-sm text-muted">{preset.description}</p>
                </div>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
    </>
  );
}

/** A miniature of the site (RSVP card on the soft background) rendered in the preset's colours. */
function ThemePreview({ preset, names }: { preset: ThemePreset; names: string }) {
  return (
    <div style={themeCssVars(preset.id)} className="bg-ivory p-5" aria-hidden="true">
      <p className="truncate text-center font-script text-3xl text-ink">{names}</p>
      <div className="mt-3 rounded-xl bg-surface p-3 text-center">
        <p className="font-display text-xs tracking-wide text-ink">Kindly reply</p>
        <p className="mt-1 text-[0.7rem] text-muted">by 24 December</p>
        <span className="mt-2 inline-block rounded-lg bg-accent px-3 py-1 text-[0.7rem] font-semibold text-accent-ink">
          RSVP
        </span>
      </div>
      <div className="mt-3 flex gap-1.5">
        {[
          preset.colors.panel,
          preset.colors.panelAlt,
          preset.colors.rule,
          preset.colors.accent,
        ].map((c) => (
          <span key={c} className="h-3 flex-1 rounded-full" style={{ backgroundColor: c }} />
        ))}
      </div>
    </div>
  );
}

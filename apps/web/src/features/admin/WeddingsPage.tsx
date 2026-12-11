import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createWeddingSchema, type CreateWeddingInput } from '@wedding/shared';
import { Button, Field, FormAlert, TextInput } from '../../components/ui/form';
import { ApiError } from '../../lib/api';
import { formatLongDate } from '../../lib/dates';
import { useCreateWedding, useWeddings } from './api';
import { TimezoneSelect } from './TimezoneSelect';
import { Dialog, EmptyState, PageHeader, WeddingStatusBadge } from './ui';

export function WeddingsPage() {
  const weddings = useWeddings();
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    document.title = 'Weddings · Admin';
  }, []);

  return (
    <>
      <PageHeader
        title="Weddings"
        description="Every couple’s site, guest list and replies."
        actions={
          <Button variant="solid" onClick={() => setCreating(true)}>
            New wedding
          </Button>
        }
      />

      {weddings.isPending ? (
        <p className="text-muted">Loading…</p>
      ) : weddings.error ? (
        <FormAlert>{weddings.error.message}</FormAlert>
      ) : weddings.data.length === 0 ? (
        <EmptyState title="No weddings yet">
          Create the first one to start adding guests.
        </EmptyState>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {weddings.data.map((w) => {
            const { stats } = w;
            const replied = stats.invitations
              ? Math.round((stats.responded / stats.invitations) * 100)
              : 0;
            return (
              <li key={w.id}>
                <Link
                  to={`/admin/weddings/${w.id}`}
                  className="block h-full rounded-2xl border border-frame bg-surface p-6 transition-shadow hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-lg font-semibold">
                      {w.partner1} &amp; {w.partner2}
                    </h2>
                    <WeddingStatusBadge status={w.status} />
                  </div>
                  <p className="mt-1 text-sm text-muted">
                    {w.firstEventAt ? formatLongDate(w.firstEventAt, w.timezone) : 'No date yet'} ·
                    /w/{w.slug}
                  </p>
                  <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
                    <div>
                      <dt className="text-xs text-muted">Invitations</dt>
                      <dd className="text-xl font-semibold tabular-nums">{stats.invitations}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Attending</dt>
                      <dd className="text-xl font-semibold tabular-nums">{stats.attending}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Replied</dt>
                      <dd className="text-xl font-semibold tabular-nums">{replied}%</dd>
                    </div>
                  </dl>
                  <div
                    className="mt-4 h-1.5 overflow-hidden rounded-full bg-panel"
                    aria-hidden="true"
                  >
                    <div className="h-full rounded-full bg-ink" style={{ width: `${replied}%` }} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={creating} onClose={() => setCreating(false)} title="New wedding">
        <CreateWeddingForm onDone={() => setCreating(false)} />
      </Dialog>
    </>
  );
}

const slugify = (value: string) =>
  value
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function CreateWeddingForm({ onDone }: { onDone: () => void }) {
  const create = useCreateWedding();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    setValue,
    control,
    formState: { errors, dirtyFields },
  } = useForm<CreateWeddingInput>({
    resolver: zodResolver(createWeddingSchema),
    defaultValues: { partner1: '', partner2: '', slug: '', timezone: 'Asia/Manila' },
  });

  // Suggest the address from the names until it's edited by hand.
  const [p1, p2, slug] = useWatch({ control, name: ['partner1', 'partner2', 'slug'] });
  useEffect(() => {
    if (!dirtyFields.slug) setValue('slug', slugify([p1, p2].filter(Boolean).join(' and ')));
  }, [p1, p2, dirtyFields.slug, setValue]);

  const onSubmit = handleSubmit((values) =>
    create.mutate(values, {
      onSuccess: (wedding) => {
        onDone();
        navigate(`/admin/weddings/${wedding.id}`);
      },
    }),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {create.error && (
        <FormAlert>
          {create.error instanceof ApiError ? create.error.message : 'Could not create'}
        </FormAlert>
      )}
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="First partner" error={errors.partner1?.message}>
          {({ id, describedBy, invalid }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              {...register('partner1')}
            />
          )}
        </Field>
        <Field label="Second partner" error={errors.partner2?.message}>
          {({ id, describedBy, invalid }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              {...register('partner2')}
            />
          )}
        </Field>
      </div>
      <Field
        label="Website address"
        error={errors.slug?.message}
        hint={`Guests will visit ${window.location.origin}/w/${slug || '…'}`}
      >
        {({ id, describedBy, invalid }) => (
          <TextInput
            id={id}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            {...register('slug')}
          />
        )}
      </Field>
      <Field
        label="Wedding timezone"
        error={errors.timezone?.message}
        hint="Dates and the RSVP deadline use this timezone."
      >
        {({ id, describedBy, invalid }) => (
          <TimezoneSelect
            id={id}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            {...register('timezone')}
          />
        )}
      </Field>
      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="solid" disabled={create.isPending}>
          {create.isPending ? 'Creating…' : 'Create wedding'}
        </Button>
      </div>
    </form>
  );
}

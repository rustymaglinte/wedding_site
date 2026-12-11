import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  domainSchema,
  slugSchema,
  timezoneSchema,
  WEDDING_STATUSES,
  type WeddingDetailDto,
} from '@wedding/shared';
import { Button, Field, FormAlert, Select, TextArea, TextInput } from '../../components/ui/form';
import { ApiError } from '../../lib/api';
import { useMe } from '../../lib/auth';
import { runtimeConfig } from '../../lib/runtime-config';
import { isoToZonedLocal, timeZoneLabel, zonedLocalToIso } from '../../lib/zoned-time';
import { useDeleteWedding, useUpdateWedding } from './api';
import { TimezoneSelect } from './TimezoneSelect';
import { Card, ConfirmButton } from './ui';
import { useWeddingContext } from './wedding-context';

const formSchema = z.object({
  partner1: z.string().trim().min(1, 'Required').max(120),
  partner2: z.string().trim().min(1, 'Required').max(120),
  slug: slugSchema,
  /** '' = no custom domain. */
  customDomain: z.union([z.literal(''), domainSchema]),
  headline: z.string().trim().max(200),
  status: z.enum(WEDDING_STATUSES),
  timezone: timezoneSchema,
  /** datetime-local value in the wedding's timezone, or '' for no deadline. */
  rsvpDeadline: z.string(),
  /** One meal option per line. */
  mealOptions: z.string(),
});
type FormValues = z.infer<typeof formSchema>;

/** The agency's own host, which custom domains point at. */
const primaryHostname = () =>
  runtimeConfig.primaryUrl ? new URL(runtimeConfig.primaryUrl).host : window.location.host;

const STATUS_HELP: Record<(typeof WEDDING_STATUSES)[number], string> = {
  DRAFT: 'Only your team can preview the site. Guests can’t open it or RSVP.',
  PUBLISHED: 'The site is live and guests can RSVP.',
  ARCHIVED: 'The wedding is over. The site is offline; replies are kept.',
};

const toFormValues = (w: WeddingDetailDto): FormValues => ({
  partner1: w.partner1,
  partner2: w.partner2,
  slug: w.slug,
  customDomain: w.customDomain ?? '',
  headline: w.headline ?? '',
  status: w.status,
  timezone: w.timezone,
  rsvpDeadline: w.rsvpDeadline ? isoToZonedLocal(w.rsvpDeadline, w.timezone) : '',
  mealOptions: w.mealOptions.join('\n'),
});

export function WeddingDetailsPage() {
  const { wedding } = useWeddingContext();
  const update = useUpdateWedding(wedding.id);
  const [saved, setSaved] = useState(false);
  const me = useMe();

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors, isDirty },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema), values: toFormValues(wedding) });

  const [timezone, status, slug] = useWatch({ control, name: ['timezone', 'status', 'slug'] });

  const onSubmit = handleSubmit((v) => {
    setSaved(false);
    update.mutate(
      {
        partner1: v.partner1,
        partner2: v.partner2,
        slug: v.slug,
        customDomain: v.customDomain || null,
        headline: v.headline || null,
        status: v.status,
        timezone: v.timezone,
        // The deadline is entered as wall-clock time in the wedding's timezone.
        rsvpDeadline: v.rsvpDeadline ? zonedLocalToIso(v.rsvpDeadline, v.timezone) : null,
        mealOptions: [
          ...new Set(
            v.mealOptions
              .split('\n')
              .map((m) => m.trim())
              .filter(Boolean),
          ),
        ],
      },
      {
        onSuccess: (w) => {
          reset(toFormValues(w));
          setSaved(true);
        },
      },
    );
  });

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <form onSubmit={onSubmit} noValidate className="space-y-8">
        {update.error && (
          <FormAlert>
            {update.error instanceof ApiError ? update.error.message : 'Could not save'}
          </FormAlert>
        )}

        <Card className="space-y-6">
          <h2 className="text-lg font-semibold">The couple</h2>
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
            label="Headline above the names"
            error={errors.headline?.message}
            hint="e.g. “Witness the union of”"
          >
            {({ id, describedBy, invalid }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                {...register('headline')}
              />
            )}
          </Field>
        </Card>

        <Card className="space-y-6">
          <h2 className="text-lg font-semibold">Website</h2>
          <Field
            label="Web address"
            error={errors.slug?.message}
            hint={
              <>
                {window.location.host}/w/<strong>{slug}</strong>
                {slug !== wedding.slug &&
                  ' · Changing this breaks links and QR codes already shared.'}
              </>
            }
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
            label="Custom domain (optional)"
            error={errors.customDomain?.message}
            hint={
              <>
                The couple’s own address, e.g. <strong>angelinaandbrad.com</strong>. Point the
                domain’s DNS (CNAME) at {primaryHostname()} and add it to the hosting service.
                Invite links and QR codes then use this domain. See the deployment guide.
              </>
            }
          >
            {({ id, describedBy, invalid }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                placeholder="angelinaandbrad.com"
                autoComplete="off"
                spellCheck={false}
                {...register('customDomain')}
              />
            )}
          </Field>
          <Field label="Status" hint={STATUS_HELP[status]}>
            {({ id, describedBy }) => (
              <Select id={id} aria-describedby={describedBy} {...register('status')}>
                <option value="DRAFT">Draft</option>
                <option value="PUBLISHED">Published</option>
                <option value="ARCHIVED">Archived</option>
              </Select>
            )}
          </Field>
        </Card>

        <Card className="space-y-6">
          <h2 className="text-lg font-semibold">RSVP</h2>
          <Field label="Wedding timezone" error={errors.timezone?.message}>
            {({ id, describedBy, invalid }) => (
              <TimezoneSelect
                id={id}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                {...register('timezone')}
              />
            )}
          </Field>
          <Field
            label="RSVP deadline"
            hint={`In the wedding’s time (${timeZoneLabel(timezone)}). Leave empty for no deadline.`}
          >
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                type="datetime-local"
                aria-describedby={describedBy}
                {...register('rsvpDeadline')}
              />
            )}
          </Field>
          <Field
            label="Meal options"
            hint="One per line. Leave empty if guests don’t choose a meal."
          >
            {({ id, describedBy }) => (
              <TextArea
                id={id}
                rows={4}
                aria-describedby={describedBy}
                placeholder={'Beef\nFish\nVegetarian'}
                {...register('mealOptions')}
              />
            )}
          </Field>
        </Card>

        <div className="flex items-center justify-end gap-4">
          {saved && !isDirty && (
            <p role="status" className="text-sm text-emerald-700">
              Saved
            </p>
          )}
          <Button type="submit" variant="solid" disabled={update.isPending || !isDirty}>
            {update.isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </div>
      </form>

      <aside className="space-y-6">
        {me.data?.role === 'ADMIN' && <DangerZone wedding={wedding} />}
      </aside>
    </div>
  );
}

function DangerZone({ wedding }: { wedding: WeddingDetailDto }) {
  const remove = useDeleteWedding();
  const navigate = useNavigate();
  return (
    <Card className="border-rose-200">
      <h2 className="font-semibold text-danger">Delete wedding</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Permanently deletes the site, guest list and every reply. To take a site offline but keep
        the data, set it to Archived instead.
      </p>
      <ConfirmButton
        label="Delete wedding…"
        className="mt-4 text-sm font-semibold text-danger underline-offset-4 hover:underline"
        title={`Delete ${wedding.partner1} & ${wedding.partner2}?`}
        message="This permanently deletes the website, all invitations and all replies. This can’t be undone."
        confirmLabel="Delete permanently"
        onConfirm={async () => {
          await remove.mutateAsync(wedding.id);
          navigate('/admin', { replace: true });
        }}
      />
    </Card>
  );
}

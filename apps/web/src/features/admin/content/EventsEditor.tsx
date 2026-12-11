import { useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { WeddingContentDto } from '@wedding/shared';
import { Field, TextInput } from '../../../components/ui/form';
import { ApiError } from '../../../lib/api';
import { isoToZonedLocal, timeZoneLabel, zonedLocalToIso } from '../../../lib/zoned-time';
import { useSaveSection } from '../api';
import { Card } from '../ui';
import { ListControls, SaveBar } from './ListControls';

const schema = z.object({
  events: z.array(
    z
      .object({
        eventId: z.string().optional(), // not `id`: reserved by useFieldArray
        name: z.string().trim().min(1, 'Required').max(80),
        startsAt: z.string().min(1, 'Required'),
        endsAt: z.string(),
        venue: z.string().trim().min(1, 'Required').max(160),
        address: z.string().trim().max(300),
        mapUrl: z.union([
          z.literal(''),
          z.url({ protocol: /^https?$/, message: 'Enter a full https:// link' }),
        ]),
      })
      .refine((e) => !e.endsAt || e.endsAt > e.startsAt, {
        message: 'Must be after the start',
        path: ['endsAt'],
      }),
  ),
});
type Values = z.infer<typeof schema>;

const toValues = (events: WeddingContentDto['events'], tz: string): Values => ({
  events: events.map((e) => ({
    eventId: e.id,
    name: e.name,
    startsAt: isoToZonedLocal(e.startsAt, tz),
    endsAt: e.endsAt ? isoToZonedLocal(e.endsAt, tz) : '',
    venue: e.venue,
    address: e.address ?? '',
    mapUrl: e.mapUrl ?? '',
  })),
});

export function EventsEditor({
  weddingId,
  timezone,
  events,
}: {
  weddingId: string;
  timezone: string;
  events: WeddingContentDto['events'];
}) {
  const save = useSaveSection(weddingId, 'events');
  const [saved, setSaved] = useState(false);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: toValues(events, timezone),
  });
  const list = useFieldArray({ control: form.control, name: 'events' });
  const values = useWatch({ control: form.control, name: 'events' });
  const errors = form.formState.errors.events;

  const onSubmit = form.handleSubmit((v) => {
    setSaved(false);
    save.mutate(
      {
        events: v.events.map((e) => ({
          id: e.eventId,
          name: e.name,
          startsAt: zonedLocalToIso(e.startsAt, timezone),
          endsAt: e.endsAt ? zonedLocalToIso(e.endsAt, timezone) : null,
          venue: e.venue,
          address: e.address,
          mapUrl: e.mapUrl,
        })),
      },
      {
        onSuccess: (content) => {
          form.reset(toValues(content.events, timezone));
          setSaved(true);
        },
      },
    );
  });

  return (
    <Card>
      <form onSubmit={onSubmit} noValidate>
        <h2 className="text-lg font-semibold">When &amp; where</h2>
        <p className="mt-1 text-sm text-muted">
          Ceremony, reception and anything else guests should know about. Times are in the wedding’s
          timezone ({timeZoneLabel(timezone)}). The first event is shown in the hero.
        </p>

        <ol className="mt-6 space-y-4">
          {list.fields.map((field, i) => (
            <li key={field.id} className="rounded-2xl border border-frame p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <p className="font-semibold">{values[i]?.name || `Event ${i + 1}`}</p>
                <ListControls
                  index={i}
                  count={list.fields.length}
                  label={`event ${i + 1}`}
                  onMove={list.move}
                  onRemove={() => list.remove(i)}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name" error={errors?.[i]?.name?.message}>
                  {({ id, invalid }) => (
                    <TextInput
                      id={id}
                      aria-invalid={invalid}
                      placeholder="Ceremony"
                      {...form.register(`events.${i}.name`)}
                    />
                  )}
                </Field>
                <Field label="Venue" error={errors?.[i]?.venue?.message}>
                  {({ id, invalid }) => (
                    <TextInput
                      id={id}
                      aria-invalid={invalid}
                      {...form.register(`events.${i}.venue`)}
                    />
                  )}
                </Field>
                <Field label="Starts" error={errors?.[i]?.startsAt?.message}>
                  {({ id, invalid }) => (
                    <TextInput
                      id={id}
                      type="datetime-local"
                      aria-invalid={invalid}
                      {...form.register(`events.${i}.startsAt`)}
                    />
                  )}
                </Field>
                <Field label="Ends (optional)" error={errors?.[i]?.endsAt?.message}>
                  {({ id, invalid }) => (
                    <TextInput
                      id={id}
                      type="datetime-local"
                      aria-invalid={invalid}
                      {...form.register(`events.${i}.endsAt`)}
                    />
                  )}
                </Field>
                <Field label="Address (optional)" className="sm:col-span-2">
                  {({ id }) => <TextInput id={id} {...form.register(`events.${i}.address`)} />}
                </Field>
                <Field
                  label="Map link (optional)"
                  error={errors?.[i]?.mapUrl?.message}
                  hint="Leave empty to link to a map search for the venue."
                  className="sm:col-span-2"
                >
                  {({ id, describedBy, invalid }) => (
                    <TextInput
                      id={id}
                      type="url"
                      aria-describedby={describedBy}
                      aria-invalid={invalid}
                      placeholder="https://maps.app.goo.gl/…"
                      {...form.register(`events.${i}.mapUrl`)}
                    />
                  )}
                </Field>
              </div>
            </li>
          ))}
        </ol>

        <button
          type="button"
          className="mt-4 text-sm font-semibold underline-offset-4 hover:underline"
          onClick={() =>
            list.append({ name: '', startsAt: '', endsAt: '', venue: '', address: '', mapUrl: '' })
          }
        >
          + Add event
        </button>

        <SaveBar
          dirty={form.formState.isDirty}
          pending={save.isPending}
          saved={saved}
          error={
            save.error
              ? save.error instanceof ApiError
                ? save.error.message
                : 'Could not save'
              : null
          }
        />
      </form>
    </Card>
  );
}

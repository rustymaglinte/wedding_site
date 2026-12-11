import { useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { WeddingContentDto } from '@wedding/shared';
import { Field, TextArea, TextInput } from '../../../components/ui/form';
import { ApiError } from '../../../lib/api';
import { useSaveSection } from '../api';
import { Card } from '../ui';
import { ListControls, SaveBar } from './ListControls';

const schema = z.object({
  groups: z.array(
    z.object({
      groupId: z.string().optional(),
      title: z.string().trim().min(1, 'Required').max(160),
      /** One name per line. */
      names: z
        .string()
        .refine((v) => v.split('\n').every((n) => n.trim().length <= 160), 'Names are too long'),
    }),
  ),
});
type Values = z.infer<typeof schema>;

const toValues = (entourage: WeddingContentDto['entourage']): Values => ({
  groups: entourage.map((g) => ({ groupId: g.id, title: g.title, names: g.members.join('\n') })),
});

export function SponsorsEditor({
  weddingId,
  entourage,
}: {
  weddingId: string;
  entourage: WeddingContentDto['entourage'];
}) {
  const save = useSaveSection(weddingId, 'entourage');
  const [saved, setSaved] = useState(false);
  const form = useForm<Values>({ resolver: zodResolver(schema), values: toValues(entourage) });
  const list = useFieldArray({ control: form.control, name: 'groups' });
  const groups = useWatch({ control: form.control, name: 'groups' });
  const errors = form.formState.errors.groups;

  const onSubmit = form.handleSubmit((v) => {
    setSaved(false);
    save.mutate(
      {
        groups: v.groups.map((g) => ({
          id: g.groupId,
          title: g.title,
          members: g.names
            .split('\n')
            .map((n) => n.trim())
            .filter(Boolean),
        })),
      },
      {
        onSuccess: (content) => {
          form.reset(toValues(content.entourage));
          setSaved(true);
        },
      },
    );
  });

  return (
    <Card>
      <form onSubmit={onSubmit} noValidate>
        <h2 className="text-lg font-semibold">Sponsors &amp; entourage</h2>
        <p className="mt-1 text-sm text-muted">
          Principal sponsors, secondary sponsors, bearers… Names show in two columns in the order
          entered.
        </p>

        <ol className="mt-6 space-y-4">
          {list.fields.map((field, i) => (
            <li key={field.id} className="rounded-2xl border border-frame p-5">
              <div className="mb-4 flex items-end justify-between gap-3">
                <Field label="Heading" error={errors?.[i]?.title?.message} className="flex-1">
                  {({ id, invalid }) => (
                    <TextInput
                      id={id}
                      aria-invalid={invalid}
                      placeholder="To Stand as Principal Witnesses to our Vows"
                      {...form.register(`groups.${i}.title`)}
                    />
                  )}
                </Field>
                <ListControls
                  index={i}
                  count={list.fields.length}
                  label={`group ${groups[i]?.title || i + 1}`}
                  onMove={list.move}
                  onRemove={() => list.remove(i)}
                />
              </div>
              <Field label="Names, one per line" error={errors?.[i]?.names?.message}>
                {({ id, invalid }) => (
                  <TextArea
                    id={id}
                    rows={4}
                    aria-invalid={invalid}
                    {...form.register(`groups.${i}.names`)}
                  />
                )}
              </Field>
            </li>
          ))}
        </ol>

        <button
          type="button"
          className="mt-4 text-sm font-semibold underline-offset-4 hover:underline"
          onClick={() => list.append({ title: '', names: '' })}
        >
          + Add group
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

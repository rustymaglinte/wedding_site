import { useState } from 'react';
import {
  useFieldArray,
  useForm,
  useWatch,
  type Control,
  type UseFormReturn,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { AdminMediaDto, WeddingContentDto } from '@wedding/shared';
import { Field, TextInput } from '../../../components/ui/form';
import { ApiError } from '../../../lib/api';
import { useSaveSection } from '../api';
import { MediaPicker, Thumb } from '../media/MediaPicker';
import { Card } from '../ui';
import { ListControls, SaveBar } from './ListControls';

const schema = z.object({
  groups: z.array(
    z.object({
      groupId: z.string().optional(),
      title: z.string().trim().min(1, 'Required').max(80),
      members: z.array(
        z.object({
          memberId: z.string().optional(),
          name: z.string().trim().min(1, 'Required').max(120),
          role: z.string().trim().max(80),
          bio: z.string().trim().max(500),
          photoId: z.string().nullable(),
        }),
      ),
    }),
  ),
});
type Values = z.infer<typeof schema>;

const toValues = (party: WeddingContentDto['party']): Values => ({
  groups: party.map((g) => ({
    groupId: g.id,
    title: g.title,
    members: g.members.map((m) => ({
      memberId: m.id,
      name: m.name,
      role: m.role ?? '',
      bio: m.bio ?? '',
      photoId: m.photoId,
    })),
  })),
});

export function PartyEditor({
  weddingId,
  party,
  media,
}: {
  weddingId: string;
  party: WeddingContentDto['party'];
  media: Map<string, AdminMediaDto>;
}) {
  const save = useSaveSection(weddingId, 'party');
  const [saved, setSaved] = useState(false);
  const form = useForm<Values>({ resolver: zodResolver(schema), values: toValues(party) });
  const groups = useFieldArray({ control: form.control, name: 'groups' });
  const titles = useWatch({ control: form.control, name: 'groups' });

  const onSubmit = form.handleSubmit((v) => {
    setSaved(false);
    save.mutate(
      {
        groups: v.groups.map((g) => ({
          id: g.groupId,
          title: g.title,
          members: g.members.map(({ memberId, ...m }) => ({ id: memberId, ...m })),
        })),
      },
      {
        onSuccess: (content) => {
          form.reset(toValues(content.party));
          setSaved(true);
        },
      },
    );
  });

  return (
    <Card>
      <form onSubmit={onSubmit} noValidate>
        <h2 className="text-lg font-semibold">Bridal party</h2>
        <p className="mt-1 text-sm text-muted">
          Photo cards grouped under a heading, e.g. “The Bridesmaids” and “The Groomsmen”.
        </p>

        <ol className="mt-6 space-y-6">
          {groups.fields.map((field, g) => (
            <li key={field.id} className="rounded-2xl border border-frame bg-ivory/40 p-5">
              <div className="mb-4 flex items-end justify-between gap-3">
                <Field
                  label="Group heading"
                  error={form.formState.errors.groups?.[g]?.title?.message}
                  className="flex-1"
                >
                  {({ id, invalid }) => (
                    <TextInput
                      id={id}
                      aria-invalid={invalid}
                      placeholder="The Bridesmaids"
                      {...form.register(`groups.${g}.title`)}
                    />
                  )}
                </Field>
                <ListControls
                  index={g}
                  count={groups.fields.length}
                  label={`group ${titles[g]?.title || g + 1}`}
                  onMove={groups.move}
                  onRemove={() => groups.remove(g)}
                />
              </div>
              <Members
                form={form}
                control={form.control}
                groupIndex={g}
                weddingId={weddingId}
                media={media}
              />
            </li>
          ))}
        </ol>

        <button
          type="button"
          className="mt-4 text-sm font-semibold underline-offset-4 hover:underline"
          onClick={() => groups.append({ title: '', members: [] })}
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

function Members({
  form,
  control,
  groupIndex,
  weddingId,
  media,
}: {
  form: UseFormReturn<Values>;
  control: Control<Values>;
  groupIndex: number;
  weddingId: string;
  media: Map<string, AdminMediaDto>;
}) {
  const members = useFieldArray({ control, name: `groups.${groupIndex}.members` });
  const values = useWatch({ control, name: `groups.${groupIndex}.members` }) ?? [];
  const [picking, setPicking] = useState<number | null>(null);
  const errors = form.formState.errors.groups?.[groupIndex]?.members;

  return (
    <>
      <ul className="space-y-3">
        {members.fields.map((field, m) => {
          const photoId = values[m]?.photoId ?? null;
          const label = values[m]?.name || `person ${m + 1}`;
          return (
            <li
              key={field.id}
              className="flex flex-col gap-4 rounded-xl border border-frame bg-surface p-4 sm:flex-row"
            >
              <div className="shrink-0">
                <Thumb
                  media={photoId ? media.get(photoId) : undefined}
                  className="h-24 w-32 rounded-lg"
                />
                <div className="mt-1 flex gap-3 text-xs font-semibold">
                  <button
                    type="button"
                    className="underline-offset-4 hover:underline"
                    onClick={() => setPicking(m)}
                  >
                    {photoId ? 'Change' : 'Add photo'}
                    <span className="sr-only"> for {label}</span>
                  </button>
                  {photoId && (
                    <button
                      type="button"
                      className="text-muted underline-offset-4 hover:underline"
                      onClick={() =>
                        form.setValue(`groups.${groupIndex}.members.${m}.photoId`, null, {
                          shouldDirty: true,
                        })
                      }
                    >
                      Remove<span className="sr-only"> photo of {label}</span>
                    </button>
                  )}
                </div>
              </div>
              <div className="grid flex-1 gap-3 sm:grid-cols-2">
                <Field label="Name" error={errors?.[m]?.name?.message}>
                  {({ id, invalid }) => (
                    <TextInput
                      id={id}
                      aria-invalid={invalid}
                      {...form.register(`groups.${groupIndex}.members.${m}.name`)}
                    />
                  )}
                </Field>
                <Field label="Role (optional)">
                  {({ id }) => (
                    <TextInput
                      id={id}
                      placeholder="Maid of Honor"
                      {...form.register(`groups.${groupIndex}.members.${m}.role`)}
                    />
                  )}
                </Field>
                <Field label="Short bio (optional)" className="sm:col-span-2">
                  {({ id }) => (
                    <TextInput
                      id={id}
                      {...form.register(`groups.${groupIndex}.members.${m}.bio`)}
                    />
                  )}
                </Field>
              </div>
              <ListControls
                index={m}
                count={members.fields.length}
                label={label}
                onMove={members.move}
                onRemove={() => members.remove(m)}
              />
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="mt-3 text-sm font-semibold underline-offset-4 hover:underline"
        onClick={() => members.append({ name: '', role: '', bio: '', photoId: null })}
      >
        + Add person
      </button>

      <MediaPicker
        weddingId={weddingId}
        open={picking !== null}
        initial={picking !== null && values[picking]?.photoId ? [values[picking]!.photoId!] : []}
        onClose={() => setPicking(null)}
        onSelect={([id]) =>
          picking !== null &&
          form.setValue(`groups.${groupIndex}.members.${picking}.photoId`, id ?? null, {
            shouldDirty: true,
          })
        }
      />
    </>
  );
}

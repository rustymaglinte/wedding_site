import { useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { AdminMediaDto, WeddingContentDto } from '@wedding/shared';
import { Field, TextArea, TextInput } from '../../../components/ui/form';
import { ApiError } from '../../../lib/api';
import { useSaveSection } from '../api';
import { MediaPicker, Thumb } from '../media/MediaPicker';
import { Card } from '../ui';
import { ListControls, SaveBar } from './ListControls';

const schema = z.object({
  blocks: z.array(
    z.object({
      blockId: z.string().optional(),
      title: z.string().trim().min(1, 'Required').max(120),
      body: z.string().trim().max(4000),
      imageIds: z.array(z.string()),
    }),
  ),
});
type Values = z.infer<typeof schema>;

const toValues = (story: WeddingContentDto['story']): Values => ({
  blocks: story.map((b) => ({ blockId: b.id, title: b.title, body: b.body, imageIds: b.imageIds })),
});

export function StoryEditor({
  weddingId,
  story,
  media,
}: {
  weddingId: string;
  story: WeddingContentDto['story'];
  media: Map<string, AdminMediaDto>;
}) {
  const save = useSaveSection(weddingId, 'story');
  const [saved, setSaved] = useState(false);
  const [picking, setPicking] = useState<number | null>(null);
  const form = useForm<Values>({ resolver: zodResolver(schema), values: toValues(story) });
  const list = useFieldArray({ control: form.control, name: 'blocks' });
  const blocks = useWatch({ control: form.control, name: 'blocks' });
  const errors = form.formState.errors.blocks;

  const onSubmit = form.handleSubmit((v) => {
    setSaved(false);
    save.mutate(
      { blocks: v.blocks.map(({ blockId, ...b }) => ({ id: blockId, ...b })) },
      {
        onSuccess: (content) => {
          form.reset(toValues(content.story));
          setSaved(true);
        },
      },
    );
  });

  return (
    <Card>
      <form onSubmit={onSubmit} noValidate>
        <h2 className="text-lg font-semibold">Our story</h2>
        <p className="mt-1 text-sm text-muted">
          Each part shows a title, text and photos. Several photos become a slideshow; a part with
          only a title and one photo shows as a captioned picture.
        </p>

        <ol className="mt-6 space-y-4">
          {list.fields.map((field, i) => {
            const imageIds = blocks[i]?.imageIds ?? [];
            return (
              <li key={field.id} className="rounded-2xl border border-frame p-5">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <p className="font-semibold">{blocks[i]?.title || `Part ${i + 1}`}</p>
                  <ListControls
                    index={i}
                    count={list.fields.length}
                    label={`story part ${i + 1}`}
                    onMove={list.move}
                    onRemove={() => list.remove(i)}
                  />
                </div>
                <div className="grid gap-4">
                  <Field label="Title" error={errors?.[i]?.title?.message}>
                    {({ id, invalid }) => (
                      <TextInput
                        id={id}
                        aria-invalid={invalid}
                        placeholder="Where it all began…"
                        {...form.register(`blocks.${i}.title`)}
                      />
                    )}
                  </Field>
                  <Field label="Text (optional)" error={errors?.[i]?.body?.message}>
                    {({ id, invalid }) => (
                      <TextArea
                        id={id}
                        rows={4}
                        aria-invalid={invalid}
                        {...form.register(`blocks.${i}.body`)}
                      />
                    )}
                  </Field>
                  <div>
                    <p className="mb-2 font-display text-sm tracking-wide">Photos</p>
                    {imageIds.length > 0 ? (
                      <ul className="flex flex-wrap gap-2">
                        {imageIds.map((id, n) => (
                          <li key={id} className="relative">
                            <Thumb media={media.get(id)} className="h-20 w-28 rounded-lg" />
                            <span className="absolute left-1 top-1 rounded bg-black/60 px-1.5 text-xs text-white">
                              {n + 1}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted">No photos.</p>
                    )}
                    <button
                      type="button"
                      className="mt-2 text-sm font-semibold underline-offset-4 hover:underline"
                      onClick={() => setPicking(i)}
                    >
                      {imageIds.length ? 'Change photos' : 'Add photos'}
                      <span className="sr-only"> for story part {i + 1}</span>
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>

        <button
          type="button"
          className="mt-4 text-sm font-semibold underline-offset-4 hover:underline"
          onClick={() => list.append({ title: '', body: '', imageIds: [] })}
        >
          + Add story part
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

      <MediaPicker
        weddingId={weddingId}
        multiple
        open={picking !== null}
        initial={picking !== null ? (blocks[picking]?.imageIds ?? []) : []}
        onClose={() => setPicking(null)}
        onSelect={(ids) =>
          picking !== null &&
          form.setValue(`blocks.${picking}.imageIds`, ids, { shouldDirty: true })
        }
      />
    </Card>
  );
}

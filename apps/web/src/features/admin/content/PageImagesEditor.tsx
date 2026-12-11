import { useState } from 'react';
import type { AdminMediaDto, WeddingDetailDto } from '@wedding/shared';
import { FormAlert } from '../../../components/ui/form';
import { useUpdateWedding } from '../api';
import { MediaPicker, Thumb } from '../media/MediaPicker';
import { Card } from '../ui';

type Slot = 'heroImageId' | 'entourageImageId';

const SLOTS: { key: Slot; label: string; hint: string }[] = [
  {
    key: 'heroImageId',
    label: 'Hero photo',
    hint: 'The full-screen photo behind the names. Landscape works best.',
  },
  {
    key: 'entourageImageId',
    label: 'Sponsors background',
    hint: 'A soft, light photo works best behind the names.',
  },
];

/** The two page-level photos; each saves immediately when chosen. */
export function PageImagesEditor({
  wedding,
  media,
}: {
  wedding: WeddingDetailDto;
  media: Map<string, AdminMediaDto>;
}) {
  const update = useUpdateWedding(wedding.id);
  const [picking, setPicking] = useState<Slot | null>(null);

  return (
    <Card>
      <h2 className="text-lg font-semibold">Page photos</h2>
      {update.error && (
        <div className="mt-4">
          <FormAlert>{update.error.message}</FormAlert>
        </div>
      )}
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        {SLOTS.map((slot) => {
          const current = wedding[slot.key];
          return (
            <div key={slot.key}>
              <p className="font-semibold">{slot.label}</p>
              <p className="mb-3 text-sm text-muted">{slot.hint}</p>
              <Thumb
                media={current ? media.get(current) : undefined}
                className="aspect-[3/2] w-full rounded-xl"
              />
              <div className="mt-3 flex gap-4 text-sm font-semibold">
                <button
                  type="button"
                  className="underline-offset-4 hover:underline"
                  onClick={() => setPicking(slot.key)}
                >
                  {current ? 'Change' : 'Choose photo'}
                  <span className="sr-only"> for {slot.label}</span>
                </button>
                {current && (
                  <button
                    type="button"
                    className="text-muted underline-offset-4 hover:text-ink hover:underline"
                    onClick={() => update.mutate({ [slot.key]: null })}
                  >
                    Remove<span className="sr-only"> {slot.label}</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <MediaPicker
        weddingId={wedding.id}
        open={picking !== null}
        title={SLOTS.find((s) => s.key === picking)?.label}
        initial={picking && wedding[picking] ? [wedding[picking]!] : []}
        onClose={() => setPicking(null)}
        onSelect={([id]) => picking && update.mutate({ [picking]: id ?? null })}
      />
    </Card>
  );
}

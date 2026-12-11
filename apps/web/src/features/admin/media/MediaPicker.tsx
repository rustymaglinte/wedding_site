import { useRef, useState, type ChangeEvent } from 'react';
import clsx from 'clsx';
import { IMAGE_UPLOAD_TYPES, type AdminMediaDto } from '@wedding/shared';
import { Button, FormAlert } from '../../../components/ui/form';
import { useMedia } from '../api';
import { useUploader } from './use-uploader';
import { Dialog } from '../ui';

export function Thumb({
  media,
  className,
}: {
  media: AdminMediaDto | undefined;
  className?: string;
}) {
  if (!media) {
    return (
      <div className={clsx('grid place-items-center bg-panel text-xs text-muted', className)}>
        No photo
      </div>
    );
  }
  return (
    <img
      src={media.url}
      alt={media.alt}
      loading="lazy"
      className={clsx('object-cover', className)}
    />
  );
}

export function UploadButton({
  weddingId,
  multiple = true,
  onUploaded,
  label = 'Upload photos',
}: {
  weddingId: string;
  multiple?: boolean;
  onUploaded?: (media: AdminMediaDto[]) => void;
  label?: string;
}) {
  const { uploadFiles, progress, errors } = useUploader(weddingId);
  const input = useRef<HTMLInputElement>(null);

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = ''; // allow choosing the same file again
    if (files.length) onUploaded?.(await uploadFiles(files));
  }

  return (
    <div>
      <input
        ref={input}
        type="file"
        accept={IMAGE_UPLOAD_TYPES.join(',')}
        multiple={multiple}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void onChange(e)}
      />
      <Button
        type="button"
        variant="solid"
        size="sm"
        disabled={!!progress}
        onClick={() => input.current?.click()}
      >
        {progress ? `Uploading ${progress.done + 1} of ${progress.total}…` : label}
      </Button>
      {errors.length > 0 && (
        <div className="mt-3">
          <FormAlert>
            <ul>
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </FormAlert>
        </div>
      )}
    </div>
  );
}

/**
 * Dialog to choose photos from the wedding's library (or upload new ones).
 * `multiple` keeps selection order, which becomes display order.
 */
export function MediaPicker({
  weddingId,
  open,
  onClose,
  onSelect,
  multiple = false,
  initial = [],
  title = multiple ? 'Choose photos' : 'Choose a photo',
}: {
  weddingId: string;
  open: boolean;
  onClose: () => void;
  onSelect: (ids: string[]) => void;
  multiple?: boolean;
  initial?: string[];
  title?: string;
}) {
  return (
    <Dialog open={open} onClose={onClose} title={title} size="xl">
      {open && (
        <PickerBody
          weddingId={weddingId}
          multiple={multiple}
          initial={initial}
          onCancel={onClose}
          onDone={(ids) => {
            onSelect(ids);
            onClose();
          }}
        />
      )}
    </Dialog>
  );
}

function PickerBody({
  weddingId,
  multiple,
  initial,
  onCancel,
  onDone,
}: {
  weddingId: string;
  multiple: boolean;
  initial: string[];
  onCancel: () => void;
  onDone: (ids: string[]) => void;
}) {
  const media = useMedia(weddingId);
  const [selected, setSelected] = useState<string[]>(initial);

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : multiple ? [...s, id] : [id]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {multiple ? 'Select photos in the order they should appear.' : 'Select one photo.'}
        </p>
        <UploadButton
          weddingId={weddingId}
          multiple={multiple}
          label="Upload new"
          onUploaded={(uploaded) =>
            setSelected((s) =>
              multiple ? [...s, ...uploaded.map((m) => m.id)] : uploaded.slice(-1).map((m) => m.id),
            )
          }
        />
      </div>

      {media.isPending ? (
        <p className="text-muted">Loading photos…</p>
      ) : media.data?.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-rule/50 px-6 py-10 text-center text-muted">
          No photos yet. Upload some to get started.
        </p>
      ) : (
        <ul className="relative grid max-h-[55vh] grid-cols-2 gap-3 overflow-y-auto p-1 sm:grid-cols-3 lg:grid-cols-5">
          {media.data?.map((m) => {
            const position = selected.indexOf(m.id);
            const isSelected = position >= 0;
            return (
              <li key={m.id}>
                <button
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => toggle(m.id)}
                  className={clsx(
                    'relative block w-full overflow-hidden rounded-xl ring-offset-2 transition',
                    isSelected ? 'ring-4 ring-ink' : 'hover:opacity-90',
                  )}
                >
                  <Thumb media={m} className="aspect-[4/3] w-full" />
                  <span className="sr-only">{m.alt || 'Untitled photo'}</span>
                  {isSelected && (
                    <span className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-ink text-sm font-bold text-white">
                      {multiple ? position + 1 : '✓'}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex justify-end gap-3 border-t border-frame pt-5">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" variant="solid" onClick={() => onDone(selected)}>
          {multiple
            ? `Use ${selected.length} photo${selected.length === 1 ? '' : 's'}`
            : 'Use photo'}
        </Button>
      </div>
    </div>
  );
}

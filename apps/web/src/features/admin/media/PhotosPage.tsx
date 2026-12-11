import { useState } from 'react';
import type { AdminMediaDto } from '@wedding/shared';
import { FormAlert, TextInput } from '../../../components/ui/form';
import { useDeleteMedia, useMedia, useUpdateMediaAlt } from '../api';
import { Badge, ConfirmButton, EmptyState } from '../ui';
import { useWeddingContext } from '../wedding-context';
import { Thumb, UploadButton } from './MediaPicker';

/** The wedding's photo library: upload, describe (alt text), see where each is used, delete. */
export function PhotosPage() {
  const { wedding } = useWeddingContext();
  const media = useMedia(wedding.id);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl text-sm leading-relaxed text-muted">
          <p>
            Photos are resized for the web and their location data is removed on upload. JPG, PNG or
            WebP, up to 15 MB each.
          </p>
          <p className="mt-1">
            Add a short description to each one. It’s read aloud to guests using screen readers.
          </p>
        </div>
        <UploadButton weddingId={wedding.id} />
      </div>

      {media.isPending ? (
        <p className="text-muted">Loading photos…</p>
      ) : media.error ? (
        <FormAlert>{media.error.message}</FormAlert>
      ) : media.data.length === 0 ? (
        <EmptyState title="No photos yet">
          Upload the couple’s photos, then use them in the Content tab.
        </EmptyState>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {media.data.map((m) => (
            <PhotoCard key={m.id} weddingId={wedding.id} media={m} />
          ))}
        </ul>
      )}
    </>
  );
}

function PhotoCard({ weddingId, media }: { weddingId: string; media: AdminMediaDto }) {
  const updateAlt = useUpdateMediaAlt(weddingId);
  const remove = useDeleteMedia(weddingId);
  const [alt, setAlt] = useState(media.alt);
  const changed = alt.trim() !== media.alt;

  return (
    <li className="overflow-hidden rounded-2xl border border-frame bg-surface">
      <a href={media.url} target="_blank" rel="noreferrer" className="block">
        <Thumb media={media} className="aspect-[4/3] w-full" />
        <span className="sr-only">Open full size (new tab)</span>
      </a>
      <div className="space-y-3 p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (changed) updateAlt.mutate({ id: media.id, alt: alt.trim() });
          }}
          className="flex gap-2"
        >
          <TextInput
            aria-label="Photo description"
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
            placeholder="Describe the photo"
            className="py-2 text-sm"
            maxLength={300}
          />
          {changed && (
            <button
              type="submit"
              className="shrink-0 rounded-lg px-3 text-sm font-semibold hover:bg-panel"
              disabled={updateAlt.isPending}
            >
              Save
            </button>
          )}
        </form>
        {!media.alt && !changed && (
          <p className="text-xs font-semibold text-amber-800">Needs a description</p>
        )}

        <div className="flex flex-wrap gap-1.5">
          {media.usedIn.length ? (
            media.usedIn.map((u) => (
              <Badge key={u} tone="blue">
                {u}
              </Badge>
            ))
          ) : (
            <span className="text-xs text-muted">Not used yet</span>
          )}
        </div>

        <div className="flex items-center justify-between text-xs text-muted">
          <span>
            {media.width && media.height ? `${media.width} × ${media.height}` : 'Original size'}
          </span>
          <ConfirmButton
            label={
              <>
                Delete<span className="sr-only"> photo {media.alt}</span>
              </>
            }
            className="font-semibold text-danger underline-offset-4 hover:underline"
            title="Delete this photo?"
            message={
              media.usedIn.length ? (
                <>
                  It will be removed from: <strong>{media.usedIn.join(', ')}</strong>. This can’t be
                  undone.
                </>
              ) : (
                'This can’t be undone.'
              )
            }
            onConfirm={() => remove.mutateAsync(media.id)}
          />
        </div>
      </div>
    </li>
  );
}

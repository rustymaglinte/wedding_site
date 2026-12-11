import { useState } from 'react';
import { IMAGE_UPLOAD_TYPES, MAX_UPLOAD_BYTES, type AdminMediaDto } from '@wedding/shared';
import { ApiError } from '../../../lib/api';
import { useUploadMedia } from '../api';

/** Uploads chosen files one after another; reports progress and per-file errors. */
export function useUploader(weddingId: string) {
  const upload = useUploadMedia(weddingId);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  async function uploadFiles(files: File[]): Promise<AdminMediaDto[]> {
    setErrors([]);
    setProgress({ done: 0, total: files.length });
    const uploaded: AdminMediaDto[] = [];
    for (const [i, file] of files.entries()) {
      try {
        if (file.size > MAX_UPLOAD_BYTES) throw new Error('is larger than 15 MB');
        if (!IMAGE_UPLOAD_TYPES.includes(file.type))
          throw new Error('isn’t a JPG, PNG or WebP photo');
        uploaded.push(await upload.mutateAsync(file));
      } catch (err) {
        const message = err instanceof ApiError ? err.message : (err as Error).message;
        setErrors((e) => [...e, `${file.name}: ${message}`]);
      }
      setProgress({ done: i + 1, total: files.length });
    }
    setProgress(null);
    return uploaded;
  }

  return { uploadFiles, progress, errors };
}

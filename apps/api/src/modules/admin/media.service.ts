import { randomBytes } from 'node:crypto';
import sharp, { type Sharp } from 'sharp';
import type { AdminMediaDto } from '@wedding/shared';
import { badRequest, notFound } from '../../lib/errors';
import type { Db } from '../../lib/prisma';
import type { Storage } from '../../lib/storage';

/** Longest edge after processing. Plenty for full-width heroes on large screens. */
const MAX_DIMENSION = 2000;

/**
 * Normalises an uploaded photo: decodes it (rejecting anything that isn't a real
 * image), applies the camera's rotation, downsizes it, converts to WebP and
 * drops all metadata — including the GPS location phones embed in photos.
 */
export async function processImage(input: Buffer) {
  let pipeline: Sharp;
  try {
    pipeline = sharp(input, { failOn: 'error', limitInputPixels: 80_000_000 });
    const meta = await pipeline.metadata();
    if (!meta.format || !['jpeg', 'png', 'webp'].includes(meta.format)) {
      throw new Error(`unsupported format ${meta.format}`);
    }
  } catch {
    throw badRequest('That file isn’t a supported photo. Please upload a JPG, PNG or WebP image.');
  }
  const { data, info } = await pipeline
    .rotate() // honour EXIF orientation, then metadata is dropped by default
    .resize({
      width: MAX_DIMENSION,
      height: MAX_DIMENSION,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** "Couple on the beach.JPG" → "Couple on the beach" (a starting point for alt text). */
const altFromFilename = (name: string) =>
  name
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);

export class MediaService {
  constructor(
    private readonly db: Db,
    private readonly storage: Storage,
  ) {}

  async list(weddingId: string): Promise<AdminMediaDto[]> {
    const wedding = await this.db.wedding.findUnique({
      where: { id: weddingId },
      select: {
        heroImageId: true,
        entourageImageId: true,
        media: {
          orderBy: { createdAt: 'desc' },
          include: {
            storyImages: { select: { storyBlock: { select: { title: true } } } },
            partyMembers: { select: { name: true } },
          },
        },
      },
    });
    if (!wedding) throw notFound('Wedding not found');

    return wedding.media.map((m) => ({
      id: m.id,
      url: m.url,
      alt: m.alt,
      width: m.width,
      height: m.height,
      usedIn: [
        ...(wedding.heroImageId === m.id ? ['Hero'] : []),
        ...(wedding.entourageImageId === m.id ? ['Sponsors background'] : []),
        ...m.storyImages.map((s) => `Story: ${s.storyBlock.title}`),
        ...m.partyMembers.map((p) => `Bridal party: ${p.name}`),
      ],
      createdAt: m.createdAt.toISOString(),
    }));
  }

  async upload(weddingId: string, file: { buffer: Buffer; originalname: string }, alt?: string) {
    const wedding = await this.db.wedding.findUnique({
      where: { id: weddingId },
      select: { id: true },
    });
    if (!wedding) throw notFound('Wedding not found');

    const image = await processImage(file.buffer);
    const key = `weddings/${weddingId}/${randomBytes(12).toString('hex')}.webp`;
    const { url } = await this.storage.put(key, image.data, 'image/webp');

    try {
      const media = await this.db.mediaAsset.create({
        data: {
          weddingId,
          storageKey: key,
          url,
          alt: alt?.trim() || altFromFilename(file.originalname),
          width: image.width,
          height: image.height,
        },
      });
      return (await this.list(weddingId)).find((m) => m.id === media.id)!;
    } catch (err) {
      await this.storage.delete(key).catch(() => undefined); // don't leave orphans
      throw err;
    }
  }

  async updateAlt(weddingId: string, mediaId: string, alt: string) {
    await this.find(weddingId, mediaId);
    await this.db.mediaAsset.update({ where: { id: mediaId }, data: { alt } });
    return (await this.list(weddingId)).find((m) => m.id === mediaId)!;
  }

  /** Deletes the photo everywhere: it disappears from the story/party and hero is cleared. */
  async delete(weddingId: string, mediaId: string) {
    const media = await this.find(weddingId, mediaId);
    await this.db.mediaAsset.delete({ where: { id: mediaId } });
    if (media.storageKey) await this.storage.delete(media.storageKey).catch(() => undefined);
  }

  private async find(weddingId: string, mediaId: string) {
    const media = await this.db.mediaAsset.findFirst({ where: { id: mediaId, weddingId } });
    if (!media) throw notFound('Photo not found');
    return media;
  }
}

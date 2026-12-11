import { z } from 'zod';

/**
 * Editable site content. Each section is saved as a whole list ("replace"):
 * items keep their `id` (omitted for new ones), list order becomes display
 * order, and items left out are deleted.
 */

const id = z.string().min(1).optional();
const text = (max: number) => z.string().trim().min(1, 'Required').max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);
const isoDate = z.iso.datetime({ offset: true });

export const eventsSchema = z.object({
  events: z
    .array(
      z
        .object({
          id,
          name: text(80),
          startsAt: isoDate,
          endsAt: isoDate.nullish().transform((v) => v ?? null),
          venue: text(160),
          address: optionalText(300),
          mapUrl: z
            .union([z.literal(''), z.url({ protocol: /^https?$/ })])
            .nullish()
            .transform((v) => v || null),
        })
        .refine((e) => !e.endsAt || e.endsAt > e.startsAt, {
          message: 'The end must be after the start',
          path: ['endsAt'],
        }),
    )
    .max(10),
});
export type EventsInput = z.input<typeof eventsSchema>;

export const storySchema = z.object({
  blocks: z
    .array(
      z.object({
        id,
        title: text(120),
        body: z.string().trim().max(4000),
        /** Photo ids in display order: one shows framed, several make a carousel. */
        imageIds: z.array(z.string().min(1)).max(12),
      }),
    )
    .max(20),
});
export type StoryInput = z.input<typeof storySchema>;

export const partySchema = z.object({
  groups: z
    .array(
      z.object({
        id,
        title: text(80),
        members: z
          .array(
            z.object({
              id,
              name: text(120),
              role: optionalText(80),
              bio: optionalText(500),
              photoId: z
                .string()
                .min(1)
                .nullish()
                .transform((v) => v ?? null),
            }),
          )
          .max(30),
      }),
    )
    .max(10),
});
export type PartyInput = z.input<typeof partySchema>;

export const entourageSchema = z.object({
  groups: z
    .array(
      z.object({
        id,
        title: text(160),
        /** Names in display order. */
        members: z.array(text(160)).max(60),
      }),
    )
    .max(30),
});
export type EntourageInput = z.input<typeof entourageSchema>;

export const updateMediaSchema = z.object({ alt: z.string().trim().max(300) });
export type UpdateMediaInput = z.input<typeof updateMediaSchema>;

// ── Responses ─────────────────────────────────────────────────────────────────

export interface AdminMediaDto {
  id: string;
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
  /** Where it's used, e.g. ["Hero", "Story: Where it all began"]. */
  usedIn: string[];
  createdAt: string;
}

export interface WeddingContentDto {
  heroImageId: string | null;
  entourageImageId: string | null;
  events: {
    id: string;
    name: string;
    startsAt: string;
    endsAt: string | null;
    venue: string;
    address: string | null;
    mapUrl: string | null;
  }[];
  story: { id: string; title: string; body: string; imageIds: string[] }[];
  party: {
    id: string;
    title: string;
    members: {
      id: string;
      name: string;
      role: string | null;
      bio: string | null;
      photoId: string | null;
    }[];
  }[];
  entourage: { id: string; title: string; members: string[] }[];
}

/** Accepted upload types (validated again server-side by decoding the image). */
export const IMAGE_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

import type { z } from 'zod';
import type {
  entourageSchema,
  eventsSchema,
  partySchema,
  storySchema,
  WeddingContentDto,
} from '@wedding/shared';
import { badRequest, notFound } from '../../lib/errors';
import type { Db } from '../../lib/prisma';

type EventsInput = z.output<typeof eventsSchema>;
type StoryInput = z.output<typeof storySchema>;
type PartyInput = z.output<typeof partySchema>;
type EntourageInput = z.output<typeof entourageSchema>;

/** Throws unless every submitted id is one that already exists in this list. */
function assertKnownIds(submitted: (string | undefined)[], existing: string[], what: string) {
  const known = new Set(existing);
  for (const id of submitted) {
    if (id && !known.has(id)) throw badRequest(`Unknown ${what} id: ${id}`);
  }
}

/** Ids in `existing` that are no longer in `submitted` (to delete). */
const removedIds = (existing: string[], submitted: (string | undefined)[]) => {
  const keep = new Set(submitted.filter(Boolean));
  return existing.filter((id) => !keep.has(id));
};

export class ContentService {
  constructor(private readonly db: Db) {}

  async get(weddingId: string): Promise<WeddingContentDto> {
    const w = await this.db.wedding.findUnique({
      where: { id: weddingId },
      include: {
        events: { orderBy: { sortOrder: 'asc' } },
        storyBlocks: {
          orderBy: { sortOrder: 'asc' },
          include: { images: { orderBy: { sortOrder: 'asc' }, select: { mediaId: true } } },
        },
        partyGroups: {
          orderBy: { sortOrder: 'asc' },
          include: { members: { orderBy: { sortOrder: 'asc' } } },
        },
        entourageGroups: {
          orderBy: { sortOrder: 'asc' },
          include: { members: { orderBy: { sortOrder: 'asc' } } },
        },
      },
    });
    if (!w) throw notFound('Wedding not found');
    return {
      heroImageId: w.heroImageId,
      entourageImageId: w.entourageImageId,
      events: w.events.map((e) => ({
        id: e.id,
        name: e.name,
        startsAt: e.startsAt.toISOString(),
        endsAt: e.endsAt?.toISOString() ?? null,
        venue: e.venue,
        address: e.address,
        mapUrl: e.mapUrl,
      })),
      story: w.storyBlocks.map((b) => ({
        id: b.id,
        title: b.title,
        body: b.body,
        imageIds: b.images.map((i) => i.mediaId),
      })),
      party: w.partyGroups.map((g) => ({
        id: g.id,
        title: g.title,
        members: g.members.map((m) => ({
          id: m.id,
          name: m.name,
          role: m.role,
          bio: m.bio,
          photoId: m.photoId,
        })),
      })),
      entourage: w.entourageGroups.map((g) => ({
        id: g.id,
        title: g.title,
        members: g.members.map((m) => m.name),
      })),
    };
  }

  async saveEvents(weddingId: string, { events }: EventsInput) {
    const existing = await this.ids('event', weddingId);
    assertKnownIds(
      events.map((e) => e.id),
      existing,
      'event',
    );

    await this.db.$transaction(async (tx) => {
      await tx.event.deleteMany({
        where: {
          id: {
            in: removedIds(
              existing,
              events.map((e) => e.id),
            ),
          },
        },
      });
      for (const [sortOrder, { id, startsAt, endsAt, ...fields }] of events.entries()) {
        const data = {
          ...fields,
          startsAt: new Date(startsAt),
          endsAt: endsAt ? new Date(endsAt) : null,
          sortOrder,
        };
        if (id) await tx.event.update({ where: { id }, data });
        else await tx.event.create({ data: { ...data, weddingId } });
      }
    });
    return this.get(weddingId);
  }

  async saveStory(weddingId: string, { blocks }: StoryInput) {
    const existing = await this.ids('storyBlock', weddingId);
    assertKnownIds(
      blocks.map((b) => b.id),
      existing,
      'story block',
    );
    await this.assertOwnMedia(
      weddingId,
      blocks.flatMap((b) => b.imageIds),
    );

    await this.db.$transaction(async (tx) => {
      await tx.storyBlock.deleteMany({
        where: {
          id: {
            in: removedIds(
              existing,
              blocks.map((b) => b.id),
            ),
          },
        },
      });
      for (const [sortOrder, { id, imageIds, ...fields }] of blocks.entries()) {
        const images = {
          create: [...new Set(imageIds)].map((mediaId, i) => ({ mediaId, sortOrder: i })),
        };
        if (id) {
          await tx.storyBlockImage.deleteMany({ where: { storyBlockId: id } });
          await tx.storyBlock.update({ where: { id }, data: { ...fields, sortOrder, images } });
        } else {
          await tx.storyBlock.create({ data: { ...fields, sortOrder, weddingId, images } });
        }
      }
    });
    return this.get(weddingId);
  }

  async saveParty(weddingId: string, { groups }: PartyInput) {
    await this.assertWedding(weddingId);
    const existingGroups = await this.db.partyGroup.findMany({
      where: { weddingId },
      select: { id: true, members: { select: { id: true } } },
    });
    assertKnownIds(
      groups.map((g) => g.id),
      existingGroups.map((g) => g.id),
      'party group',
    );
    const membersByGroup = new Map(existingGroups.map((g) => [g.id, g.members.map((m) => m.id)]));
    for (const g of groups) {
      // A member id must belong to the same (existing) group it's submitted under.
      assertKnownIds(
        g.members.map((m) => m.id),
        g.id ? (membersByGroup.get(g.id) ?? []) : [],
        'party member',
      );
    }
    await this.assertOwnMedia(
      weddingId,
      groups.flatMap((g) => g.members.map((m) => m.photoId)),
    );

    await this.db.$transaction(async (tx) => {
      await tx.partyGroup.deleteMany({
        where: {
          id: {
            in: removedIds(
              existingGroups.map((g) => g.id),
              groups.map((g) => g.id),
            ),
          },
        },
      });
      for (const [sortOrder, group] of groups.entries()) {
        let groupId = group.id;
        if (groupId) {
          await tx.partyGroup.update({
            where: { id: groupId },
            data: { title: group.title, sortOrder },
          });
          await tx.partyMember.deleteMany({
            where: {
              id: {
                in: removedIds(
                  membersByGroup.get(groupId) ?? [],
                  group.members.map((m) => m.id),
                ),
              },
            },
          });
        } else {
          groupId = (
            await tx.partyGroup.create({ data: { weddingId, title: group.title, sortOrder } })
          ).id;
        }
        for (const [i, { id, ...member }] of group.members.entries()) {
          if (id) await tx.partyMember.update({ where: { id }, data: { ...member, sortOrder: i } });
          else await tx.partyMember.create({ data: { ...member, groupId, sortOrder: i } });
        }
      }
    });
    return this.get(weddingId);
  }

  /** Sponsors/entourage: simple lists of names, rewritten on save. */
  async saveEntourage(weddingId: string, { groups }: EntourageInput) {
    const existing = await this.ids('entourageGroup', weddingId);
    assertKnownIds(
      groups.map((g) => g.id),
      existing,
      'group',
    );

    await this.db.$transaction(async (tx) => {
      await tx.entourageGroup.deleteMany({
        where: {
          id: {
            in: removedIds(
              existing,
              groups.map((g) => g.id),
            ),
          },
        },
      });
      for (const [sortOrder, { id, title, members }] of groups.entries()) {
        const create = members.map((name, i) => ({ name, sortOrder: i }));
        if (id) {
          await tx.entourageMember.deleteMany({ where: { groupId: id } });
          await tx.entourageGroup.update({
            where: { id },
            data: { title, sortOrder, members: { create } },
          });
        } else {
          await tx.entourageGroup.create({
            data: { weddingId, title, sortOrder, members: { create } },
          });
        }
      }
    });
    return this.get(weddingId);
  }

  /** Photos must come from this wedding's own library. */
  async assertOwnMedia(weddingId: string, mediaIds: (string | null | undefined)[]) {
    const ids = [...new Set(mediaIds.filter((id): id is string => Boolean(id)))];
    if (ids.length === 0) return;
    const found = await this.db.mediaAsset.count({ where: { id: { in: ids }, weddingId } });
    if (found !== ids.length) throw badRequest('One or more photos don’t belong to this wedding');
  }

  private async assertWedding(weddingId: string) {
    const wedding = await this.db.wedding.findUnique({
      where: { id: weddingId },
      select: { id: true },
    });
    if (!wedding) throw notFound('Wedding not found');
  }

  private async ids(model: 'event' | 'storyBlock' | 'entourageGroup', weddingId: string) {
    await this.assertWedding(weddingId);
    const where = { where: { weddingId }, select: { id: true } };
    const rows =
      model === 'event'
        ? await this.db.event.findMany(where)
        : model === 'storyBlock'
          ? await this.db.storyBlock.findMany(where)
          : await this.db.entourageGroup.findMany(where);
    return rows.map((r) => r.id);
  }
}

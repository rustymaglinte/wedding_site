import type {
  CreateWeddingSchemaOutput,
  UpdateWeddingSchemaOutput,
  WeddingDetailDto,
  WeddingSummaryDto,
} from './types';
import { conflict, notFound } from '../../lib/errors';
import type { Db } from '../../lib/prisma';
import type { Storage } from '../../lib/storage';
import type { Prisma } from '../../generated/prisma/client';
import { ContentService } from './content.service';
import { computeStats } from './stats';

type WeddingRow = Prisma.WeddingGetPayload<object>;

export function toWeddingDetail(w: WeddingRow): WeddingDetailDto {
  return {
    id: w.id,
    slug: w.slug,
    partner1: w.partner1,
    partner2: w.partner2,
    headline: w.headline,
    status: w.status,
    timezone: w.timezone,
    rsvpDeadline: w.rsvpDeadline?.toISOString() ?? null,
    mealOptions: w.mealOptions,
    theme: (w.theme ?? {}) as Record<string, unknown>,
    heroImageId: w.heroImageId,
    entourageImageId: w.entourageImageId,
    customDomain: w.customDomain,
    createdAt: w.createdAt.toISOString(),
    updatedAt: w.updatedAt.toISOString(),
  };
}

export class WeddingsService {
  private readonly content: ContentService;
  constructor(
    private readonly db: Db,
    private readonly storage?: Storage,
    private readonly options: { primaryHost?: string | null; onDomainChange?: () => void } = {},
  ) {
    this.content = new ContentService(db);
  }

  /** All weddings (staff), or only the given ids (couples). Newest activity first. */
  async list(onlyIds?: string[]): Promise<WeddingSummaryDto[]> {
    const weddings = await this.db.wedding.findMany({
      where: onlyIds ? { id: { in: onlyIds } } : undefined,
      orderBy: { updatedAt: 'desc' },
      include: {
        events: { orderBy: { sortOrder: 'asc' }, take: 1, select: { startsAt: true } },
        invitations: {
          select: {
            guests: { select: { isPlusOne: true, rsvp: { select: { attending: true } } } },
          },
        },
      },
    });
    return weddings.map((w) => ({
      id: w.id,
      slug: w.slug,
      partner1: w.partner1,
      partner2: w.partner2,
      status: w.status,
      timezone: w.timezone,
      firstEventAt: w.events[0]?.startsAt.toISOString() ?? null,
      stats: computeStats(w.invitations),
      updatedAt: w.updatedAt.toISOString(),
    }));
  }

  async get(id: string): Promise<WeddingDetailDto> {
    const wedding = await this.db.wedding.findUnique({ where: { id } });
    if (!wedding) throw notFound('Wedding not found');
    return toWeddingDetail(wedding);
  }

  async create(input: CreateWeddingSchemaOutput): Promise<WeddingDetailDto> {
    await this.assertSlugFree(input.slug);
    const wedding = await this.db.wedding.create({
      data: { ...input, theme: { preset: 'ivory' }, status: 'DRAFT' },
    });
    return toWeddingDetail(wedding);
  }

  async update(id: string, input: UpdateWeddingSchemaOutput): Promise<WeddingDetailDto> {
    const existing = await this.db.wedding.findUnique({ where: { id }, select: { slug: true } });
    if (!existing) throw notFound('Wedding not found');
    if (input.slug && input.slug !== existing.slug) await this.assertSlugFree(input.slug);
    await this.content.assertOwnMedia(id, [input.heroImageId, input.entourageImageId]);
    if (input.customDomain) await this.assertDomainFree(id, input.customDomain);

    const { rsvpDeadline, theme, ...rest } = input;
    const wedding = await this.db.wedding.update({
      where: { id },
      data: {
        ...rest,
        ...(rsvpDeadline !== undefined && {
          rsvpDeadline: rsvpDeadline ? new Date(rsvpDeadline) : null,
        }),
        ...(theme !== undefined && { theme: theme as Prisma.InputJsonValue }),
      },
    });
    if (input.customDomain !== undefined || input.slug || input.status)
      this.options.onDomainChange?.();
    return toWeddingDetail(wedding);
  }

  /** Deletes the wedding and everything in it, including uploaded photo files. */
  async delete(id: string): Promise<void> {
    const files = await this.db.mediaAsset.findMany({
      where: { weddingId: id, storageKey: { not: null } },
      select: { storageKey: true },
    });
    await this.db.wedding.delete({ where: { id } });
    await Promise.all(files.map((f) => this.storage?.delete(f.storageKey!).catch(() => undefined)));
  }

  private async assertDomainFree(weddingId: string, domain: string) {
    if (domain === this.options.primaryHost) {
      throw conflict('That’s the agency’s own domain. Use the couple’s own domain instead.');
    }
    const taken = await this.db.wedding.findUnique({
      where: { customDomain: domain },
      select: { id: true },
    });
    if (taken && taken.id !== weddingId)
      throw conflict(`${domain} is already used by another wedding`);
  }

  private async assertSlugFree(slug: string) {
    const taken = await this.db.wedding.findUnique({ where: { slug }, select: { id: true } });
    if (taken) throw conflict(`The address /w/${slug} is already used by another wedding`);
  }
}

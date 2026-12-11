import clsx from 'clsx';
import type { StoryBlockDto } from '@wedding/shared';
import { Carousel } from '../components/Carousel';

/**
 * The couple's story. A block with several photos shows a carousel beside the
 * text; a block with one photo shows it framed, with the title as a caption
 * when the block has no body text (as in the design reference).
 */
export function Story({ blocks }: { blocks: StoryBlockDto[] }) {
  if (blocks.length === 0) return null;

  return (
    <section
      id="story"
      aria-label="Our story"
      className="mx-auto max-w-7xl px-6 py-20 sm:px-12 sm:py-24"
    >
      <div className="space-y-16 lg:space-y-20">
        {blocks.map((block, i) => (
          <StoryRow key={block.id} block={block} index={i} />
        ))}
      </div>
    </section>
  );
}

function StoryRow({ block, index }: { block: StoryBlockDto; index: number }) {
  const hasBody = block.body.trim().length > 0;
  const [firstImage] = block.images;

  // Caption style: a small framed photo with the title beside it.
  if (!hasBody) {
    return (
      <figure className="flex flex-col items-center gap-6 sm:flex-row sm:gap-12">
        {firstImage && (
          <div className="photo-frame w-full max-w-sm overflow-hidden sm:w-1/3 lg:w-1/4">
            <img
              src={firstImage.url}
              alt={firstImage.alt}
              width={firstImage.width ?? undefined}
              height={firstImage.height ?? undefined}
              loading="lazy"
              className="aspect-[3/2] w-full object-cover transition-transform duration-700 motion-safe:hover:scale-105"
            />
          </div>
        )}
        <figcaption className="font-display text-xl tracking-wide sm:text-2xl">
          {block.title}
        </figcaption>
      </figure>
    );
  }

  const imageFirst = index % 2 === 1;
  return (
    <article className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
      <div className={clsx(imageFirst && 'lg:order-2')}>
        <h2 className="font-script text-5xl leading-tight sm:text-6xl">{block.title}</h2>
        <p className="mt-6 max-w-prose text-lg leading-[1.8] text-ink/85">{block.body}</p>
      </div>
      {block.images.length > 1 ? (
        <Carousel images={block.images} label={`Photos: ${block.title}`} />
      ) : (
        firstImage && (
          <div className="photo-frame overflow-hidden">
            <img
              src={firstImage.url}
              alt={firstImage.alt}
              loading="lazy"
              className="aspect-[3/2] w-full object-cover"
            />
          </div>
        )
      )}
    </article>
  );
}

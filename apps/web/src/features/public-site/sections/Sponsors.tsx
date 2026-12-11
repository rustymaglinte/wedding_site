import clsx from 'clsx';
import type { EntourageGroupDto, MediaDto } from '@wedding/shared';

/** Principal sponsors and the rest of the entourage, over a soft background photo. */
export function Sponsors({
  groups,
  background,
}: {
  groups: EntourageGroupDto[];
  background: MediaDto | null;
}) {
  if (groups.length === 0) return null;

  return (
    <section
      id="sponsors"
      aria-labelledby="sponsors-title"
      className="relative isolate overflow-hidden bg-panel px-6 py-20 sm:py-24"
    >
      {background && (
        <>
          <img
            src={background.url}
            alt=""
            loading="lazy"
            className="absolute inset-0 -z-20 size-full object-cover"
          />
          {/* A light veil keeps the dark text readable over the photo. */}
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-white/45" />
        </>
      )}

      <h2 id="sponsors-title" className="sr-only">
        Sponsors and guests
      </h2>
      <div className="mx-auto max-w-4xl space-y-12 text-center">
        {groups.map((group) => (
          <div key={group.id}>
            <h3 className="font-script text-3xl leading-snug sm:text-4xl">{group.title}</h3>
            <ul
              className={clsx(
                'mt-5 grid gap-x-12 gap-y-2 font-display text-base sm:text-lg',
                group.members.length > 1 && 'sm:grid-cols-2',
              )}
            >
              {group.members.map((member) => (
                <li key={member.id}>{member.name}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

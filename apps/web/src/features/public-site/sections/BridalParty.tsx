import clsx from 'clsx';
import type { PartyGroupDto, PartyMemberDto } from '@wedding/shared';

/**
 * Bridal party as photo cards in soft rounded panels (alternating tones, as in
 * the design reference). A responsive grid replaces the reference's staggered
 * rows, so there are no empty gaps on any screen size.
 */
export function BridalParty({ groups }: { groups: PartyGroupDto[] }) {
  if (groups.length === 0) return null;

  return (
    <section
      id="party"
      aria-label="Bridal party"
      className="mx-auto max-w-7xl space-y-8 px-4 pb-20 sm:px-12 sm:pb-24"
    >
      {groups.map((group, i) => (
        <div
          key={group.id}
          className={clsx(
            'rounded-2xl px-4 pb-14 pt-10 sm:px-8',
            i % 2 === 0 ? 'bg-panel' : 'bg-panel-alt',
          )}
        >
          <h2 className="ruled-title font-script text-4xl sm:text-5xl">{group.title}</h2>
          <ul
            className={clsx(
              'mx-auto mt-10 grid justify-center gap-6 sm:grid-cols-2',
              group.members.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3',
            )}
          >
            {group.members.map((member) => (
              <li key={member.id} className="flex justify-center">
                <MemberCard member={member} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function MemberCard({ member }: { member: PartyMemberDto }) {
  return (
    <article className="w-full max-w-xs overflow-hidden rounded-lg bg-surface shadow-sm transition-transform duration-500 motion-safe:hover:-translate-y-1 motion-safe:hover:shadow-md">
      {member.photo ? (
        <img
          src={member.photo.url}
          alt={member.photo.alt}
          loading="lazy"
          className="aspect-[4/3] w-full object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className="grid aspect-[4/3] place-items-center bg-frame font-script text-5xl text-muted"
        >
          {member.name.charAt(0)}
        </div>
      )}
      <div className="px-5 py-5 text-center">
        <h3 className="font-display text-base leading-snug">{member.name}</h3>
        {member.role && (
          <p className="mt-1 text-sm uppercase tracking-[0.12em] text-muted">{member.role}</p>
        )}
        {member.bio && <p className="mt-3 text-sm leading-relaxed text-ink/80">{member.bio}</p>}
      </div>
    </article>
  );
}

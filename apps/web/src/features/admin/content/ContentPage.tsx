import { useMemo } from 'react';
import { FormAlert } from '../../../components/ui/form';
import { useContent, useMedia } from '../api';
import { useWeddingContext } from '../wedding-context';
import { EventsEditor } from './EventsEditor';
import { PageImagesEditor } from './PageImagesEditor';
import { PartyEditor } from './PartyEditor';
import { SponsorsEditor } from './SponsorsEditor';
import { StoryEditor } from './StoryEditor';

const SECTIONS = [
  { id: 'photos', label: 'Page photos' },
  { id: 'events', label: 'When & where' },
  { id: 'story', label: 'Our story' },
  { id: 'party', label: 'Bridal party' },
  { id: 'sponsors', label: 'Sponsors' },
];

/** Everything shown on the public site, section by section. Each section saves on its own. */
export function ContentPage() {
  const { wedding } = useWeddingContext();
  const content = useContent(wedding.id);
  const mediaList = useMedia(wedding.id);
  const media = useMemo(
    () => new Map((mediaList.data ?? []).map((m) => [m.id, m])),
    [mediaList.data],
  );

  if (content.isPending) return <p className="text-muted">Loading content…</p>;
  if (content.error) return <FormAlert>{content.error.message}</FormAlert>;
  const c = content.data;

  return (
    <div className="grid gap-8 lg:grid-cols-[12rem_1fr]">
      <nav aria-label="Content sections" className="hidden lg:block">
        <ul className="sticky top-6 space-y-1 text-sm">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#content-${s.id}`}
                className="block rounded-lg px-3 py-2 text-muted hover:bg-panel hover:text-ink"
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="min-w-0 space-y-8">
        <div id="content-photos" className="scroll-mt-6">
          <PageImagesEditor wedding={wedding} media={media} />
        </div>
        <div id="content-events" className="scroll-mt-6">
          <EventsEditor weddingId={wedding.id} timezone={wedding.timezone} events={c.events} />
        </div>
        <div id="content-story" className="scroll-mt-6">
          <StoryEditor weddingId={wedding.id} story={c.story} media={media} />
        </div>
        <div id="content-party" className="scroll-mt-6">
          <PartyEditor weddingId={wedding.id} party={c.party} media={media} />
        </div>
        <div id="content-sponsors" className="scroll-mt-6">
          <SponsorsEditor weddingId={wedding.id} entourage={c.entourage} />
        </div>
      </div>
    </div>
  );
}

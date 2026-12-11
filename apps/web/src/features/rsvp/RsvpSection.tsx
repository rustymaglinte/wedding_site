import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import type { InvitationViewDto, PublicWeddingDto } from '@wedding/shared';
import { Button } from '../../components/ui/form';
import { ApiError } from '../../lib/api';
import { formatLongDate } from '../../lib/dates';
import { weddingPath } from '../../lib/runtime-config';
import { useInvitation, useVerifyCode } from './api';
import { CodeForm } from './CodeForm';
import { RsvpForm } from './RsvpForm';

/**
 * RSVP flow: enter invite code → answer for each guest → thank you.
 * Invite links (/w/:slug/rsvp?code=ABCD-2345) skip the first step.
 */
export function RsvpSection({ wedding }: { wedding: PublicWeddingDto }) {
  const { slug } = wedding;
  const invitation = useInvitation(slug);
  const verify = useVerifyCode(slug);
  const [submitted, setSubmitted] = useState(false);
  const [linkError, setLinkError] = useState<string>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const sectionRef = useRef<HTMLElement>(null);
  const linkCode = searchParams.get('code') ?? '';
  const handledLink = useRef(false);

  // Invite link: verify the code once, then tidy the URL (the code shouldn't linger in history).
  useEffect(() => {
    if (handledLink.current || !linkCode || invitation.isPending) return;
    handledLink.current = true;
    sectionRef.current?.scrollIntoView({ block: 'start' });
    const done = () => navigate({ pathname: weddingPath(slug), hash: 'rsvp' }, { replace: true });
    verify.mutate(linkCode, {
      onSuccess: done,
      onError: (err) => {
        setLinkError(
          err instanceof ApiError ? err.message : 'We couldn’t open that invitation link.',
        );
        done();
      },
    });
  }, [linkCode, invitation.isPending, navigate, slug, verify]);

  const names = `${wedding.partner1} and ${wedding.partner2}`;
  const view = invitation.data;

  return (
    <section
      id="rsvp"
      ref={sectionRef}
      aria-labelledby="rsvp-title"
      className="bg-ivory px-4 py-20 sm:px-6 sm:py-24"
    >
      <div className="mx-auto max-w-3xl">
        <header className="mb-10 text-center">
          <h2 id="rsvp-title" className="font-script text-5xl leading-tight sm:text-6xl">
            {names}’s Wedding
          </h2>
          <p className="mt-3 font-display tracking-wide">Kindly reply</p>
          {wedding.rsvpDeadline && wedding.rsvpOpen && (
            <p className="mt-1 text-sm text-muted">
              by {formatLongDate(wedding.rsvpDeadline, wedding.timezone)}
            </p>
          )}
        </header>

        <div aria-live="polite">
          {invitation.isPending || verify.isPending ? (
            <p className="text-center text-muted">Loading your invitation…</p>
          ) : !view ? (
            !wedding.rsvpOpen ? (
              <Closed deadline={wedding.rsvpDeadline} timezone={wedding.timezone} />
            ) : (
              <CodeForm slug={slug} initialCode={linkCode} initialError={linkError} />
            )
          ) : submitted ? (
            <ThankYou view={view} onEdit={() => setSubmitted(false)} />
          ) : !view.rsvpOpen ? (
            <>
              <Closed deadline={view.rsvpDeadline} timezone={wedding.timezone} />
              {view.respondedAt && <Summary view={view} />}
            </>
          ) : (
            <RsvpForm
              slug={slug}
              invitation={view}
              timezone={wedding.timezone}
              onSubmitted={() => {
                setSubmitted(true);
                sectionRef.current?.scrollIntoView({ block: 'start' });
              }}
            />
          )}
        </div>
      </div>
    </section>
  );
}

function ThankYou({ view, onEdit }: { view: InvitationViewDto; onEdit: () => void }) {
  const attending = view.guests.some((g) => g.rsvp?.attending);
  return (
    <div className="text-center">
      <p role="status" className="font-script text-5xl sm:text-6xl">
        Thank you very much!
      </p>
      <p className="mx-auto mt-4 max-w-md leading-relaxed text-muted">
        {attending
          ? 'We can’t wait to celebrate with you.'
          : 'We’re sorry you can’t make it. Thank you for letting us know.'}
      </p>
      <Summary view={view} />
      <Button type="button" variant="link" className="mt-8" onClick={onEdit}>
        Change my response
      </Button>
    </div>
  );
}

function Summary({ view }: { view: InvitationViewDto }) {
  return (
    <ul className="mx-auto mt-8 max-w-md divide-y divide-frame rounded-2xl bg-surface text-left">
      {view.guests.map((guest) => (
        <li key={guest.id} className="flex items-center justify-between gap-4 px-6 py-4">
          <span className="font-display">{guest.name}</span>
          <span className="text-right text-sm text-muted">
            {guest.rsvp ? (guest.rsvp.attending ? 'Attending' : 'Not attending') : 'No reply'}
            {guest.rsvp?.mealChoice && ` · ${guest.rsvp.mealChoice}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Closed({ deadline, timezone }: { deadline: string | null; timezone: string }) {
  return (
    <p className="text-center leading-relaxed text-muted">
      RSVPs closed{deadline ? ` on ${formatLongDate(deadline, timezone)}` : ''}. If you need to
      change your plans, please contact the couple directly.
    </p>
  );
}

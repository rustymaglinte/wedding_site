import { useMemo, useState } from 'react';
import { FormAlert } from '../../components/ui/form';
import { AGENCY_NAME } from '../../lib/brand';
import { formatLongDate } from '../../lib/dates';
import { useInvitations } from '../admin/api';
import { GuestList } from '../admin/guests/GuestsPage';
import { Card, EmptyState } from '../admin/ui';
import { useUpdateMembership } from './api';
import { useDashboard } from './context';

/** Replies: stats, meals and the guest list. Owners manage guests; viewers only look. */
export function RepliesPage() {
  const { wedding, role } = useDashboard();
  return (
    <GuestList
      wedding={wedding}
      permissions={{ edit: role !== 'VIEWER', delete: role === 'STAFF' }}
      notice={
        role === 'VIEWER' && (
          <p className="mb-6 text-sm text-muted">
            You can follow replies here. Only the couple can change the guest list.
          </p>
        )
      }
    />
  );
}

/** Every message guests wrote with their RSVP, newest first. */
export function MessagesPage() {
  const { wedding } = useDashboard();
  const list = useInvitations(wedding.id);
  const messages = useMemo(
    () =>
      (list.data?.invitations ?? [])
        .flatMap((inv) => inv.messages.map((m) => ({ ...m, household: inv.householdName })))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [list.data],
  );

  if (list.isPending) return <p className="text-muted">Loading messages…</p>;
  if (list.error) return <FormAlert>{list.error.message}</FormAlert>;
  if (messages.length === 0) {
    return (
      <EmptyState title="No messages yet">
        Guests can leave you a note when they RSVP. Their messages will appear here.
      </EmptyState>
    );
  }
  return (
    <ul className="mx-auto max-w-3xl space-y-4">
      {messages.map((m) => (
        <li key={m.id}>
          <Card>
            <p className="whitespace-pre-line text-lg leading-relaxed">“{m.body}”</p>
            <p className="mt-3 text-sm text-muted">
              <strong className="text-ink">{m.household}</strong> ·{' '}
              {formatLongDate(m.createdAt, wedding.timezone)}
            </p>
          </Card>
        </li>
      ))}
    </ul>
  );
}

/** The member's own settings. */
export function SettingsPage() {
  const { wedding, membership } = useDashboard();
  const update = useUpdateMembership(wedding.id);
  // Local state so the checkbox responds instantly; reverted if saving fails.
  const [notify, setNotify] = useState(membership?.notifyOnRsvp ?? true);

  function toggleNotify(value: boolean) {
    setNotify(value);
    update.mutate({ notifyOnRsvp: value }, { onError: () => setNotify(!value) });
  }

  return (
    <div className="max-w-2xl space-y-6">
      <Card>
        <h2 className="text-lg font-semibold">Email notifications</h2>
        {membership ? (
          <>
            <div className="mt-4 flex items-start gap-3">
              <input
                id="notify-on-rsvp"
                type="checkbox"
                aria-describedby="notify-on-rsvp-help"
                className="mt-1 size-4 accent-[var(--w-ink)]"
                checked={notify}
                onChange={(e) => toggleNotify(e.target.checked)}
              />
              <div>
                <label htmlFor="notify-on-rsvp" className="font-semibold">
                  Email me when a guest replies
                </label>
                <p id="notify-on-rsvp-help" className="text-sm text-muted">
                  Including when someone changes their answer. You’ll see who’s coming, their meals
                  and any message.
                </p>
              </div>
            </div>
            {update.error && (
              <div className="mt-4">
                <FormAlert>{update.error.message}</FormAlert>
              </div>
            )}
          </>
        ) : (
          <p className="mt-2 text-sm text-muted">
            You’re viewing this dashboard as agency staff. Notification settings belong to each
            member of the couple’s side.
          </p>
        )}
      </Card>
      <Card>
        <h2 className="text-lg font-semibold">Need a change to your website?</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Your story, photos, schedule and design are looked after by {AGENCY_NAME}. Just let your
          planner know what you’d like changed.
        </p>
      </Card>
    </div>
  );
}

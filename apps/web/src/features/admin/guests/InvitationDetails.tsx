import type { AdminInvitationDto } from '@wedding/shared';
import { Button } from '../../../components/ui/form';
import { formatLongDate } from '../../../lib/dates';
import { useDeleteInvitation, useRegenerateCode } from '../api';
import { inviteUrl, useQrDataUrl } from '../invite-link';
import { ConfirmButton, CopyButton, RsvpStatusBadge } from '../ui';

interface Props {
  weddingId: string;
  site: { slug: string; customDomain: string | null };
  timezone: string;
  invitation: AdminInvitationDto;
  permissions: { edit: boolean; delete: boolean };
  onEdit: () => void;
  onClose: () => void;
}

/** One household: invite link + QR, everyone's answers, messages, and actions. */
export function InvitationDetails({
  weddingId,
  site,
  timezone,
  invitation,
  permissions,
  onEdit,
  onClose,
}: Props) {
  const regenerate = useRegenerateCode(weddingId);
  const remove = useDeleteInvitation(weddingId);
  const link = inviteUrl(site, invitation.code);
  const qr = useQrDataUrl(link);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <RsvpStatusBadge status={invitation.status} />
        {invitation.email && <span className="text-sm text-muted">{invitation.email}</span>}
        {invitation.respondedAt && (
          <span className="text-sm text-muted">
            Replied {formatLongDate(invitation.respondedAt, timezone)}
          </span>
        )}
      </div>

      <section className="flex flex-col gap-6 rounded-2xl bg-ivory p-5 sm:flex-row sm:items-center">
        {qr ? (
          <img
            src={qr}
            alt={`QR code for the ${invitation.householdName} invite link`}
            className="size-36 shrink-0 rounded-lg bg-white p-1"
          />
        ) : (
          <div className="size-36 shrink-0 rounded-lg bg-white" aria-hidden="true" />
        )}
        <div className="min-w-0 space-y-3">
          <p>
            <span className="block text-xs font-semibold uppercase tracking-wider text-muted">
              Invite code
            </span>
            <span className="font-mono text-2xl tracking-widest">{invitation.code}</span>
          </p>
          <p className="break-all text-sm text-muted">{link}</p>
          <div className="flex flex-wrap gap-2">
            <CopyButton
              text={link}
              label="Copy link"
              className="h-9 rounded-xl border border-rule/60 bg-surface px-3 text-sm font-semibold hover:bg-panel"
            />
            <CopyButton
              text={invitation.code}
              label="Copy code"
              className="h-9 rounded-xl border border-rule/60 bg-surface px-3 text-sm font-semibold hover:bg-panel"
            />
            {qr && (
              <a
                href={qr}
                download={`qr-${invitation.code}.png`}
                className="inline-flex h-9 items-center rounded-xl border border-rule/60 bg-surface px-3 text-sm font-semibold hover:bg-panel"
              >
                Download QR
              </a>
            )}
          </div>
        </div>
      </section>

      <section>
        <h3 className="mb-3 font-semibold">Guests</h3>
        <ul className="divide-y divide-frame rounded-2xl border border-frame">
          {invitation.guests.map((g) => (
            <li
              key={g.id}
              className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3"
            >
              <span>
                {g.name}
                {g.isPlusOne && <span className="ml-2 text-xs text-muted">(plus-one)</span>}
              </span>
              <span className="text-sm text-muted">
                {g.rsvp ? (g.rsvp.attending ? 'Attending' : 'Not attending') : 'No reply yet'}
                {g.rsvp?.mealChoice && ` · ${g.rsvp.mealChoice}`}
                {g.rsvp?.dietaryNotes && ` · ⚠ ${g.rsvp.dietaryNotes}`}
              </span>
            </li>
          ))}
        </ul>
        {invitation.allowPlusOne && !invitation.guests.some((g) => g.isPlusOne) && (
          <p className="mt-2 text-sm text-muted">A plus-one is allowed but hasn’t been added.</p>
        )}
      </section>

      {invitation.messages.length > 0 && (
        <section>
          <h3 className="mb-3 font-semibold">Messages</h3>
          <ul className="space-y-3">
            {invitation.messages.map((m) => (
              <li key={m.id} className="rounded-2xl bg-ivory px-4 py-3">
                <p className="whitespace-pre-line">{m.body}</p>
                <p className="mt-1 text-xs text-muted">{formatLongDate(m.createdAt, timezone)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(permissions.edit || permissions.delete) && (
        <div className="flex flex-wrap items-center gap-3 border-t border-frame pt-6">
          {permissions.edit && (
            <>
              <Button type="button" variant="solid" size="sm" onClick={onEdit}>
                Edit invitation
              </Button>
              <ConfirmButton
                label="New code"
                className="h-9 rounded-xl border border-rule/60 px-3 text-sm font-semibold hover:bg-panel"
                title="Issue a new code?"
                message={
                  <>
                    <strong>{invitation.code}</strong> will stop working immediately, including any
                    printed cards or links already sent. Replies so far are kept.
                  </>
                }
                confirmLabel="Issue new code"
                onConfirm={() => regenerate.mutateAsync(invitation.id)}
              />
            </>
          )}
          {permissions.delete && (
            <ConfirmButton
              label="Delete"
              className="ml-auto h-9 rounded-xl px-3 text-sm font-semibold text-danger hover:bg-rose-50"
              title={`Delete ${invitation.householdName}?`}
              message="This removes the invitation, its guests and their replies. This can’t be undone."
              onConfirm={async () => {
                await remove.mutateAsync(invitation.id);
                onClose();
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

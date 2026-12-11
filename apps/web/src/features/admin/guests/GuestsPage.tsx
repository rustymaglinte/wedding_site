import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { AdminInvitationDto, RsvpStatus, WeddingDetailDto } from '@wedding/shared';
import { buttonClass } from '../../../components/ui/button-styles';
import { Button, FormAlert, Select, TextInput } from '../../../components/ui/form';
import { invitationsCsvUrl, useInvitations } from '../api';
import { inviteUrl } from '../invite-link';
import { RSVP_STATUS_LABEL } from '../labels';
import { CopyButton, Dialog, EmptyState, RsvpStatusBadge, Stat } from '../ui';
import { useWeddingContext } from '../wedding-context';
import { ImportGuests } from './ImportGuests';
import { InvitationDetails } from './InvitationDetails';
import { InvitationForm } from './InvitationForm';

type Panel =
  | { kind: 'add' }
  | { kind: 'import' }
  | { kind: 'view'; id: string }
  | { kind: 'edit'; id: string }
  | null;

const matches = (inv: AdminInvitationDto, q: string) =>
  !q ||
  [inv.householdName, inv.code, inv.email ?? '', ...inv.guests.map((g) => g.name)]
    .join(' ')
    .toLowerCase()
    .includes(q.toLowerCase());

export interface GuestListPermissions {
  /** Add, import and edit invitations; issue new codes. */
  edit: boolean;
  /** Delete invitations (agency only). */
  delete: boolean;
}

/** The admin's Guests & RSVPs tab: the shared list with full permissions. */
export function GuestsPage() {
  const { wedding } = useWeddingContext();
  return (
    <GuestList
      wedding={wedding}
      permissions={{ edit: true, delete: true }}
      notice={
        wedding.status !== 'PUBLISHED' && (
          <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
            This wedding is a <strong>{wedding.status.toLowerCase()}</strong>, so guests can’t open
            the site or RSVP yet. Publish it from{' '}
            <Link to="details" className="font-semibold underline underline-offset-4">
              Details
            </Link>{' '}
            when it’s ready.
          </div>
        )
      }
    />
  );
}

/**
 * Reply stats, meal counts and the searchable guest list with invite codes.
 * Shared by the agency admin and the couple dashboard; `permissions` decides
 * which actions are offered (the API enforces the same rules).
 */
export function GuestList({
  wedding,
  permissions,
  notice,
}: {
  wedding: WeddingDetailDto;
  permissions: GuestListPermissions;
  notice?: ReactNode;
}) {
  const list = useInvitations(wedding.id);
  const [panel, setPanel] = useState<Panel>(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<RsvpStatus | ''>('');

  const invitations = list.data?.invitations;
  const filtered = useMemo(
    () => (invitations ?? []).filter((i) => matches(i, query) && (!status || i.status === status)),
    [invitations, query, status],
  );
  const selected = panel && 'id' in panel ? invitations?.find((i) => i.id === panel.id) : undefined;
  const close = () => setPanel(null);

  if (list.isPending) return <p className="text-muted">Loading guests…</p>;
  if (list.error) return <FormAlert>{list.error.message}</FormAlert>;
  const { stats, meals } = list.data;
  const mealSummary = Object.entries(meals)
    .sort(([, a], [, b]) => b - a)
    .map(([meal, n]) => `${n} ${meal}`)
    .join(' · ');

  return (
    <>
      {notice}

      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="Invitations" value={stats.invitations} hint={`${stats.responded} replied`} />
        <Stat label="Guests" value={stats.guests} />
        <Stat label="Attending" value={stats.attending} hint={mealSummary || undefined} />
        <Stat label="Declined" value={stats.declined} />
        <Stat label="No reply" value={stats.pending} />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-1 flex-wrap gap-3">
          <div className="w-full sm:w-72">
            <TextInput
              type="search"
              aria-label="Search guests"
              placeholder="Search household, guest, code…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="py-2"
            />
          </div>
          <div className="w-full sm:w-48">
            <Select
              aria-label="Filter by reply"
              value={status}
              onChange={(e) => setStatus(e.target.value as RsvpStatus | '')}
              className="py-2"
            >
              <option value="">All replies</option>
              {(Object.keys(RSVP_STATUS_LABEL) as RsvpStatus[]).map((s) => (
                <option key={s} value={s}>
                  {RSVP_STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={invitationsCsvUrl(wedding.id)}
            className={buttonClass('secondary', 'sm')}
            download
          >
            Export CSV
          </a>
          {stats.invitations > 0 && (
            <Link to="print" target="_blank" className={buttonClass('secondary', 'sm')}>
              Print code cards
            </Link>
          )}
          {permissions.edit && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setPanel({ kind: 'import' })}>
                Import spreadsheet
              </Button>
              <Button variant="solid" size="sm" onClick={() => setPanel({ kind: 'add' })}>
                Add invitation
              </Button>
            </>
          )}
        </div>
      </div>

      {stats.invitations === 0 ? (
        <EmptyState title="No guests yet">
          Add invitations one by one, or import the couple’s guest list from a spreadsheet. Each
          household gets its own code and link.
        </EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState title="No matches">Try a different search or filter.</EmptyState>
      ) : (
        <div className="relative overflow-x-auto rounded-2xl border border-frame bg-surface">
          <table className="w-full min-w-[44rem] text-left text-sm">
            <caption className="sr-only">Invitations ({filtered.length})</caption>
            <thead className="border-b border-frame text-xs uppercase tracking-wider text-muted">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Household
                </th>
                <th scope="col" className="px-4 py-3">
                  Guests
                </th>
                <th scope="col" className="px-4 py-3">
                  Code
                </th>
                <th scope="col" className="px-4 py-3">
                  Reply
                </th>
                <th scope="col" className="px-4 py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-frame">
              {filtered.map((inv) => (
                <tr key={inv.id} className="align-top hover:bg-ivory/60">
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setPanel({ kind: 'view', id: inv.id })}
                      className="text-left font-semibold underline-offset-4 hover:underline"
                    >
                      {inv.householdName}
                    </button>
                    {inv.email && <span className="block text-xs text-muted">{inv.email}</span>}
                    {inv.messages.length > 0 && (
                      <span className="mt-1 block text-xs text-muted">
                        💬 {inv.messages.length} message{inv.messages.length > 1 && 's'}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <ul className="space-y-0.5">
                      {inv.guests.map((g) => (
                        <li key={g.id} className="flex items-center gap-2">
                          <GuestDot attending={g.rsvp?.attending} />
                          <span>
                            {g.name}
                            {g.isPlusOne && <span className="text-muted"> (+1)</span>}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <span className="font-mono tracking-wider">{inv.code}</span>
                    <CopyButton
                      text={inviteUrl(wedding.slug, inv.code)}
                      label="Copy link"
                      className="block text-xs font-semibold text-muted underline-offset-4 hover:text-ink hover:underline"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <RsvpStatusBadge status={inv.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    {permissions.edit && (
                      <button
                        type="button"
                        onClick={() => setPanel({ kind: 'edit', id: inv.id })}
                        className="text-sm font-semibold text-muted underline-offset-4 hover:text-ink hover:underline"
                      >
                        Edit<span className="sr-only"> {inv.householdName}</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={panel?.kind === 'add'} onClose={close} title="Add invitation">
        <InvitationForm weddingId={wedding.id} onDone={close} />
      </Dialog>
      <Dialog open={panel?.kind === 'import'} onClose={close} title="Import guest list" size="xl">
        <ImportGuests weddingId={wedding.id} onDone={close} />
      </Dialog>
      <Dialog
        open={panel?.kind === 'edit' && !!selected}
        onClose={close}
        title={`Edit ${selected?.householdName ?? ''}`}
      >
        {selected && (
          <InvitationForm
            key={selected.id}
            weddingId={wedding.id}
            invitation={selected}
            onDone={close}
          />
        )}
      </Dialog>
      <Dialog
        open={panel?.kind === 'view' && !!selected}
        onClose={close}
        title={selected?.householdName ?? ''}
        size="lg"
      >
        {selected && (
          <InvitationDetails
            weddingId={wedding.id}
            slug={wedding.slug}
            timezone={wedding.timezone}
            invitation={selected}
            permissions={permissions}
            onEdit={() => setPanel({ kind: 'edit', id: selected.id })}
            onClose={close}
          />
        )}
      </Dialog>
    </>
  );
}

function GuestDot({ attending }: { attending: boolean | undefined }) {
  const label = attending === undefined ? 'No reply' : attending ? 'Attending' : 'Not attending';
  const color =
    attending === undefined ? 'bg-rule/40' : attending ? 'bg-emerald-500' : 'bg-rose-400';
  return (
    <span
      className={`inline-block size-2 shrink-0 rounded-full ${color}`}
      role="img"
      aria-label={label}
      title={label}
    />
  );
}

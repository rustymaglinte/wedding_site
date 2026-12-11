import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import QRCode from 'qrcode';
import { Button, FormAlert } from '../../../components/ui/form';
import { useInvitations, useWeddingDetail } from '../api';
import { inviteUrl } from '../invite-link';

/**
 * Printable sheet of invite cards (household, QR code, code, link) for the
 * stationer or for slipping into envelopes. Uses the browser's print dialog
 * ("Save as PDF" works too).
 */
export function PrintCardsPage() {
  const { weddingId = '' } = useParams();
  const wedding = useWeddingDetail(weddingId);
  const list = useInvitations(weddingId);
  const [qrs, setQrs] = useState<Record<string, string>>({});

  const slug = wedding.data?.slug;
  const invitations = useMemo(() => list.data?.invitations ?? [], [list.data]);

  useEffect(() => {
    if (!slug || invitations.length === 0) return;
    let cancelled = false;
    void Promise.all(
      invitations.map(
        async (inv) =>
          [
            inv.id,
            await QRCode.toDataURL(inviteUrl(slug, inv.code), { width: 300, margin: 1 }),
          ] as const,
      ),
    ).then((entries) => !cancelled && setQrs(Object.fromEntries(entries)));
    return () => {
      cancelled = true;
    };
  }, [slug, invitations]);

  useEffect(() => {
    if (wedding.data)
      document.title = `Invite cards · ${wedding.data.partner1} & ${wedding.data.partner2}`;
  }, [wedding.data]);

  if (wedding.error || list.error)
    return <FormAlert>{(wedding.error ?? list.error)!.message}</FormAlert>;
  if (!wedding.data || !list.data) return <p className="p-8 text-muted">Preparing cards…</p>;

  const w = wedding.data;
  const ready = invitations.every((inv) => qrs[inv.id]);
  const siteUrl = `${window.location.host}/w/${w.slug}`;

  return (
    <div className="bg-white text-ink">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-frame px-6 py-4 print:hidden">
        <p>
          <strong>{invitations.length}</strong> cards for {w.partner1} &amp; {w.partner2}. Tip:
          print on card stock and cut along the dotted lines.
        </p>
        <Button variant="solid" size="sm" disabled={!ready} onClick={() => window.print()}>
          {ready ? 'Print' : 'Generating QR codes…'}
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2">
        {invitations.map((inv) => (
          <article
            key={inv.id}
            className="flex break-inside-avoid items-center gap-5 border border-dashed border-rule/60 p-6"
          >
            {qrs[inv.id] ? (
              <img src={qrs[inv.id]} alt="" className="size-32 shrink-0" />
            ) : (
              <div className="size-32 shrink-0 bg-panel" />
            )}
            <div className="min-w-0">
              <p className="font-script text-3xl leading-tight">
                {w.partner1} &amp; {w.partner2}
              </p>
              <p className="mt-2 font-display text-sm">{inv.householdName}</p>
              <p className="mt-3 text-xs text-muted">Scan to RSVP, or visit</p>
              <p className="text-sm font-semibold">{siteUrl}</p>
              <p className="mt-1 text-xs text-muted">
                and enter code{' '}
                <span className="font-mono text-base font-semibold tracking-widest text-ink">
                  {inv.code}
                </span>
              </p>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

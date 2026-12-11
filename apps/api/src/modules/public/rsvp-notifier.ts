import type { InvitationViewDto } from '@wedding/shared';
import { escapeHtml, type Mailer } from '../../lib/mailer';
import type { Db } from '../../lib/prisma';
import { computeStats } from '../admin/stats';

interface RsvpNotice {
  invitationId: string;
  view: InvitationViewDto;
  /** True when the household had already replied before (this is a change). */
  isUpdate: boolean;
  message?: string;
  /** Site origin for the dashboard link, e.g. https://weddings.example.com */
  baseUrl: string;
  agencyName: string;
}

function guestLine(g: InvitationViewDto['guests'][number]): string {
  if (!g.rsvp) return `${g.name}: no reply yet`;
  if (!g.rsvp.attending) return `${g.name}: not attending`;
  const details = [g.rsvp.mealChoice, g.rsvp.dietaryNotes && `dietary: ${g.rsvp.dietaryNotes}`]
    .filter(Boolean)
    .join(' · ');
  return `${g.name}${g.isPlusOne ? ' (plus-one)' : ''}: attending${details ? ` (${details})` : ''}`;
}

/**
 * Emails the couple (members who haven't opted out) when a household replies
 * or changes its reply. One email per recipient, so addresses aren't shared.
 */
export async function notifyCoupleOfRsvp(db: Db, mailer: Mailer, notice: RsvpNotice) {
  const invitation = await db.invitation.findUnique({
    where: { id: notice.invitationId },
    select: {
      householdName: true,
      wedding: {
        select: {
          id: true,
          partner1: true,
          partner2: true,
          members: { where: { notifyOnRsvp: true }, select: { user: { select: { email: true } } } },
          invitations: {
            select: {
              guests: { select: { isPlusOne: true, rsvp: { select: { attending: true } } } },
            },
          },
        },
      },
    },
  });
  if (!invitation || invitation.wedding.members.length === 0) return;

  const { wedding } = invitation;
  const stats = computeStats(wedding.invitations);
  const household = invitation.householdName;
  const subject = `${notice.isUpdate ? 'Updated RSVP' : 'New RSVP'}: ${household}`;
  const lines = notice.view.guests.map(guestLine);
  const totals = `So far: ${stats.attending} attending, ${stats.declined} not attending, ${stats.pending} awaiting a reply.`;
  const dashboardUrl = `${notice.baseUrl}/dashboard/${wedding.id}`;

  const text = [
    `${household} ${notice.isUpdate ? 'changed their reply' : 'replied'}:`,
    '',
    ...lines.map((l) => `• ${l}`),
    ...(notice.message ? ['', `Their message: “${notice.message}”`] : []),
    '',
    totals,
    '',
    `See all replies: ${dashboardUrl}`,
    '',
    `— ${notice.agencyName}. You can turn off these emails in your dashboard settings.`,
  ].join('\n');

  const html = `<!doctype html><html><body style="margin:0;background:#f7f4ef;font-family:Arial,sans-serif;color:#1c1b19">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:520px;background:#fff;border-radius:16px;padding:28px">
<tr><td style="font-size:13px;color:#5f5a53;padding-bottom:6px">${escapeHtml(`${wedding.partner1} & ${wedding.partner2}`)}</td></tr>
<tr><td style="font-size:20px;font-weight:bold;padding-bottom:16px">${escapeHtml(household)} ${notice.isUpdate ? 'changed their reply' : 'replied'}</td></tr>
<tr><td style="font-size:15px;line-height:1.7;padding-bottom:16px"><ul style="margin:0;padding-left:20px">${lines
    .map((l) => `<li>${escapeHtml(l)}</li>`)
    .join('')}</ul></td></tr>
${
  notice.message
    ? `<tr><td style="font-size:15px;line-height:1.6;padding:12px 16px;background:#f7f4ef;border-radius:12px">“${escapeHtml(notice.message)}”</td></tr><tr><td style="height:16px"></td></tr>`
    : ''
}
<tr><td style="font-size:14px;color:#5f5a53;padding-bottom:20px">${escapeHtml(totals)}</td></tr>
<tr><td style="padding-bottom:20px"><a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;background:#1c1b19;color:#fff;text-decoration:none;padding:12px 22px;border-radius:12px;font-weight:bold">See all replies</a></td></tr>
<tr><td style="font-size:12px;color:#5f5a53">Sent by ${escapeHtml(notice.agencyName)}. You can turn off these emails in your dashboard settings.</td></tr>
</table></td></tr></table></body></html>`;

  await Promise.all(
    wedding.members.map((m) => mailer.send({ to: m.user.email, subject, text, html })),
  );
}

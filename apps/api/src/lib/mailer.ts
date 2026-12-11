import { createTransport } from 'nodemailer';
import type { Env } from '../config/env';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  send(message: MailMessage): Promise<void>;
}

/** Development mailer: prints emails (incl. sign-in links) to the API console. */
export class ConsoleMailer implements Mailer {
  async send({ to, subject, text }: MailMessage) {
    console.log(`\n✉️  Email to ${to}: ${subject}\n${text}\n`);
  }
}

/** Test mailer: keeps sent messages in memory. */
export class MemoryMailer implements Mailer {
  readonly sent: MailMessage[] = [];
  async send(message: MailMessage) {
    this.sent.push(message);
  }
  get last(): MailMessage | undefined {
    return this.sent.at(-1);
  }
}

export class SmtpMailer implements Mailer {
  private readonly transport;
  constructor(
    serverUrl: string,
    private readonly from: string,
  ) {
    this.transport = createTransport(serverUrl);
  }
  async send(message: MailMessage) {
    const result = await this.transport.sendMail({ from: this.from, ...message });
    const failed = [...(result.rejected ?? []), ...(result.pending ?? [])].filter(Boolean);
    if (failed.length) throw new Error(`Email to ${failed.join(', ')} could not be sent`);
  }
}

export function createMailer(env: Env): Mailer {
  if (!env.EMAIL_SERVER) return new ConsoleMailer();
  return new SmtpMailer(
    env.EMAIL_SERVER,
    env.EMAIL_FROM ?? `${env.AGENCY_NAME} <no-reply@localhost>`,
  );
}

export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function signInEmail(url: string, agencyName: string): Omit<MailMessage, 'to'> {
  const agency = escapeHtml(agencyName);
  return {
    subject: `Your sign-in link for ${agencyName}`,
    text: `Sign in to ${agencyName}:\n${url}\n\nThis link expires in 24 hours and can be used once.\nIf you didn't request it, you can ignore this email.`,
    html: `<!doctype html><html><body style="margin:0;background:#f7f4ef;font-family:Arial,sans-serif;color:#1c1b19">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" style="max-width:480px;background:#fff;border-radius:16px;padding:32px">
<tr><td style="font-size:20px;font-weight:bold;padding-bottom:16px">${agency}</td></tr>
<tr><td style="font-size:16px;line-height:1.6;padding-bottom:24px">Click the button below to sign in. The link expires in 24 hours and can only be used once.</td></tr>
<tr><td style="padding-bottom:24px"><a href="${escapeHtml(url)}" style="display:inline-block;background:#1c1b19;color:#fff;text-decoration:none;padding:14px 28px;border-radius:12px;font-weight:bold">Sign in</a></td></tr>
<tr><td style="font-size:13px;color:#5f5a53">If you didn’t request this email, you can safely ignore it.</td></tr>
</table></td></tr></table></body></html>`,
  };
}

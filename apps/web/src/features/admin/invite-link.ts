import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

interface SiteRef {
  slug: string;
  customDomain?: string | null;
}

/** The wedding site's address, e.g. "angelinaandbrad.com" or "weddings.agency.com/w/slug". */
export function siteAddress(site: SiteRef): string {
  return site.customDomain ?? `${window.location.host}/w/${site.slug}`;
}

/**
 * The personal link printed/sent to a household; it opens the RSVP with the code
 * filled in. Uses the couple's own domain when they have one.
 */
export function inviteUrl(site: SiteRef, code: string): string {
  return site.customDomain
    ? `https://${site.customDomain}/rsvp?code=${code}`
    : `${window.location.origin}/w/${site.slug}/rsvp?code=${code}`;
}

/** PNG data URL of a QR code for `text` (generated in the browser; nothing is uploaded). */
export function useQrDataUrl(text: string | null, size = 240): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!text) return;
    let cancelled = false;
    QRCode.toDataURL(text, { width: size, margin: 1, errorCorrectionLevel: 'M' })
      .then((data) => !cancelled && setUrl(data))
      .catch(() => !cancelled && setUrl(null));
    return () => {
      cancelled = true;
    };
  }, [text, size]);
  return text ? url : null;
}

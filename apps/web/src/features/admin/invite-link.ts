import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** The personal link printed/sent to a household; it opens the RSVP with the code filled in. */
export function inviteUrl(slug: string, code: string): string {
  return `${window.location.origin}/w/${slug}/rsvp?code=${code}`;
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

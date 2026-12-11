import type * as SentryModule from '@sentry/react';
import { runtimeConfig } from './runtime-config';

let sentry: typeof SentryModule | null = null;

/**
 * Starts browser error tracking when the server provides a Sentry DSN. The SDK is
 * loaded on demand, so sites without monitoring don't download it at all.
 */
export async function initMonitoring(): Promise<void> {
  if (!runtimeConfig.sentryDsn) return;
  sentry = await import('@sentry/react');
  sentry.init({
    dsn: runtimeConfig.sentryDsn,
    environment: runtimeConfig.environment,
    tracesSampleRate: 0,
    // Guest names and messages stay out of error reports.
    beforeSend(event) {
      if (event.request) delete event.request.data;
      return event;
    },
  });
}

export function reportError(error: unknown): void {
  sentry?.captureException(error);
}

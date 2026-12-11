import * as Sentry from '@sentry/node';
import { createApp } from './app';
import { loadEnv } from './config/env';
import { createPrisma } from './lib/prisma';

const env = loadEnv();

// Error tracking: only when a DSN is configured. No request bodies or cookies are sent.
if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
    release: process.env.RAILWAY_GIT_COMMIT_SHA,
    tracesSampleRate: 0,
  });
}

const db = createPrisma(env.DATABASE_URL);
const app = createApp({ env, db });

const server = app.listen(env.PORT, () => {
  console.log(`${env.AGENCY_NAME} API listening on http://localhost:${env.PORT}`);
});

// Graceful shutdown: finish in-flight requests (Railway sends SIGTERM on redeploy).
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close(async () => {
      await Promise.allSettled([db.$disconnect(), Sentry.close(2000)]);
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref(); // don't hang forever
  });
}

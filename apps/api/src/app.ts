import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { ExpressAuth } from '@auth/express';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Env } from './config/env';
import { DomainResolver } from './lib/domains';
import { createMailer, type Mailer } from './lib/mailer';
import type { Db } from './lib/prisma';
import { createStorage, type Storage } from './lib/storage';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { createAdminRouter } from './modules/admin/admin.routes';
import { AUTH_BASE_PATH, createAuthConfig } from './modules/auth/auth.config';
import { loadUser } from './modules/auth/auth.middleware';
import { createPublicRouter } from './modules/public/public.routes';
import { PublicService } from './modules/public/public.service';
import { notifyCoupleOfRsvp } from './modules/public/rsvp-notifier';
import { createSpaRouter } from './modules/spa/spa';

export interface AppDeps {
  env: Env;
  db: Db;
  /** Defaults to SMTP (EMAIL_SERVER) or, in development, console output. */
  mailer?: Mailer;
  /** Defaults to local disk or S3/R2 per STORAGE_DRIVER. */
  storage?: Storage;
}

const origin = (url: string | undefined) => (url ? new URL(url).origin : undefined);

/** Accept an upstream request id (e.g. from the proxy) if it looks sane, else make one. */
const REQUEST_ID = /^[\w.:-]{8,100}$/;

export function createApp({
  env,
  db,
  mailer = createMailer(env),
  storage = createStorage(env),
}: AppDeps) {
  const app = express();
  const domains = new DomainResolver(db, env);

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Railway/Render terminate TLS at a proxy.

  app.use(
    pinoHttp({
      level: env.LOG_LEVEL ?? (env.NODE_ENV === 'test' ? 'silent' : 'info'),
      // Every request gets an id: in logs, in the X-Request-Id header, and in error reports.
      genReqId: (req, res) => {
        const incoming = req.headers['x-request-id'];
        const id =
          typeof incoming === 'string' && REQUEST_ID.test(incoming) ? incoming : randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url === '/healthz' },
      redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'],
    }),
  );

  // Content-Security-Policy: our own scripts/fonts only. Images may also come from the photo
  // bucket (R2/S3), and the browser may report errors to Sentry when it's configured.
  const photoOrigin = env.STORAGE_DRIVER === 's3' ? origin(env.S3_PUBLIC_URL) : undefined;
  const sentryOrigin = env.SENTRY_DSN ? `https://${new URL(env.SENTRY_DSN).host}` : undefined;
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'style-src': ["'self'", "'unsafe-inline'"], // React style props (theme variables)
          'font-src': ["'self'", 'data:'],
          'img-src': ["'self'", 'data:', ...(photoOrigin ? [photoOrigin] : [])],
          'connect-src': ["'self'", ...(sentryOrigin ? [sentryOrigin] : [])],
          // Only force HTTPS sub-requests in production (served over TLS). Over plain
          // HTTP (local preview, LAN testing) it would make every asset fail to load.
          'upgrade-insecure-requests': env.NODE_ENV === 'production' ? [] : null,
        },
      },
    }),
  );
  app.use(compression());
  // Admin requests may carry a whole guest list (spreadsheet import); everything else is small.
  app.use('/api/admin', express.json({ limit: '2mb' }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/healthz', async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ status: 'ok', version: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? 'dev' });
  });

  // A broad per-IP ceiling on the whole API (specific endpoints have tighter limits).
  app.use(
    '/api',
    rateLimit({
      windowMs: 5 * 60 * 1000,
      limit: env.API_RATE_LIMIT,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: 'Too many requests. Please slow down and try again in a few minutes.' },
    }),
  );

  // ── Auth.js: sign-in (email link / Google), callbacks, session, sign-out ──
  const authConfig = createAuthConfig({ env, db, mailer });
  app.use(
    `${AUTH_BASE_PATH}/signin`,
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 10,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      skip: (req) => req.method !== 'POST', // only throttle sending sign-in emails
      message: { error: 'Too many sign-in attempts. Please wait a few minutes.' },
    }),
  );
  app.use(AUTH_BASE_PATH, ExpressAuth(authConfig));

  const publicService = new PublicService(db);
  app.use(
    '/api/public',
    createPublicRouter(env, publicService, authConfig, (event) =>
      notifyCoupleOfRsvp(db, mailer, { ...event, agencyName: env.AGENCY_NAME }),
    ),
  );
  app.use('/api/admin', loadUser(authConfig), createAdminRouter(env, db, storage, domains));

  // Locally stored photos (in production with STORAGE_DRIVER=s3 they're served by the bucket).
  // Each upload has a unique name, so files can be cached forever.
  if (env.STORAGE_DRIVER === 'local') {
    app.use(
      '/uploads',
      express.static(path.resolve(env.UPLOAD_DIR), { immutable: true, maxAge: '1y', index: false }),
      notFoundHandler,
    );
  }
  app.use('/api', notFoundHandler);

  const spa = createSpaRouter(env, publicService, domains);
  if (spa) app.use(spa);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Env } from './config/env';
import type { Db } from './lib/prisma';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { createPublicRouter } from './modules/public/public.routes';
import { PublicService } from './modules/public/public.service';
import { createSpaRouter } from './modules/spa/spa';

export interface AppDeps {
  env: Env;
  db: Db;
}

export function createApp({ env, db }: AppDeps) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Railway/Render terminate TLS at a proxy.

  app.use(
    pinoHttp({
      level: env.LOG_LEVEL ?? (env.NODE_ENV === 'test' ? 'silent' : 'info'),
      // Don't log health checks; they're noisy.
      autoLogging: { ignore: (req) => req.url === '/healthz' },
      redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'],
    }),
  );
  // Default helmet CSP (self-only scripts, fonts and images). Fonts are self-hosted.
  // Inline styles are allowed for React `style` props (theme variables).
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'style-src': ["'self'", "'unsafe-inline'"],
          'font-src': ["'self'", 'data:'],
          // Only force HTTPS sub-requests in production (served over TLS). Over plain
          // HTTP (local preview, LAN testing) it would make every asset fail to load.
          'upgrade-insecure-requests': env.NODE_ENV === 'production' ? [] : null,
        },
      },
    }),
  );
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/healthz', async (_req, res) => {
    await db.$queryRaw`SELECT 1`;
    res.json({ status: 'ok' });
  });

  const publicService = new PublicService(db);
  app.use('/api/public', createPublicRouter(env, publicService));
  app.use('/api', notFoundHandler);

  const spa = createSpaRouter(env, publicService);
  if (spa) app.use(spa);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

import type { ErrorRequestHandler, RequestHandler } from 'express';
import * as Sentry from '@sentry/node';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import type { ApiErrorBody } from '@wedding/shared';
import { Prisma } from '../generated/prisma/client';
import { HttpError } from '../lib/errors';

export const notFoundHandler: RequestHandler = (_req, res) => {
  res.status(404).json({ error: 'Not found' } satisfies ApiErrorBody);
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (res.headersSent) return;

  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message } satisfies ApiErrorBody);
    return;
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    res.status(400).json({ error: 'Invalid request', details } satisfies ApiErrorBody);
    return;
  }

  if (err instanceof MulterError) {
    const tooBig = err.code === 'LIMIT_FILE_SIZE';
    res.status(tooBig ? 413 : 400).json({
      error: tooBig
        ? 'That photo is too large (max 15 MB).'
        : 'Upload failed. Please try one photo at a time.',
    } satisfies ApiErrorBody);
    return;
  }

  // Malformed JSON body from express.json()
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'Malformed JSON body' } satisfies ApiErrorBody);
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2025') {
      res.status(404).json({ error: 'Not found' } satisfies ApiErrorBody);
      return;
    }
    if (err.code === 'P2002') {
      res.status(409).json({ error: 'Already exists' } satisfies ApiErrorBody);
      return;
    }
  }

  req.log.error({ err }, 'Unhandled error');
  // Report unexpected errors (no-op unless SENTRY_DSN is set), tagged with the request id.
  Sentry.withScope((scope) => {
    scope.setTag('request_id', String(req.id));
    scope.setContext('request', { method: req.method, path: req.path });
    Sentry.captureException(err);
  });
  res.status(500).json({ error: 'Internal server error' } satisfies ApiErrorBody);
};

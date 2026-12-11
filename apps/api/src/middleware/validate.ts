import type { RequestHandler } from 'express';
import type { z } from 'zod';

/**
 * Validates and replaces `req.body` with the parsed value. Invalid input throws
 * a ZodError, which the error handler turns into a 400 with field details.
 */
export function validateBody<S extends z.ZodType>(schema: S): RequestHandler {
  return (req, _res, next) => {
    req.body = schema.parse(req.body ?? {});
    next();
  };
}

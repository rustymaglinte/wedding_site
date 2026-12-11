import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().url(),
  /** Signs session and invite cookies. */
  AUTH_SECRET: z.string().min(32, 'must be at least 32 characters (openssl rand -base64 32)'),
  /** Shown in the admin area and on emails. */
  AGENCY_NAME: z.string().min(1).default('Wedding Agency'),
  /** Public base URL, used for absolute links in link previews. */
  PUBLIC_URL: z.string().url().optional(),
  /** Directory containing the built SPA (apps/web/dist). Served when present. */
  WEB_DIST_DIR: z.string().optional(),
  /** Max invite-code attempts per IP per 15 minutes. */
  INVITE_VERIFY_LIMIT: z.coerce.number().int().positive().default(10),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional(),

  // ── Email (sign-in links) ──────────────────────────────────────────────────
  /** SMTP URL, e.g. smtp://resend:API_KEY@smtp.resend.com:587. Unset in development:
   *  sign-in links are printed to the API console instead. Required in production. */
  EMAIL_SERVER: z.string().url().optional(),
  EMAIL_FROM: z.string().min(3).optional(),

  // ── Google sign-in (optional; the button only shows when both are set) ────
  GOOGLE_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  if (parsed.data.NODE_ENV === 'production' && !parsed.data.EMAIL_SERVER) {
    throw new Error(
      'Invalid environment configuration:\n  EMAIL_SERVER: required in production (sign-in links are emailed)',
    );
  }
  return parsed.data;
}

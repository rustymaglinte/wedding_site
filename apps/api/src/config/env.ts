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

  // ── Photo storage ──────────────────────────────────────────────────────────
  /** `local`: disk (dev, or a persistent volume). `s3`: Cloudflare R2 / AWS S3 / compatible. */
  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  /** Directory for local uploads (served at /uploads). */
  UPLOAD_DIR: z.string().default('uploads'),
  S3_ENDPOINT: z.string().url().optional(), // e.g. https://<account>.r2.cloudflarestorage.com
  S3_REGION: z.string().default('auto'),
  S3_BUCKET: z.string().min(1).optional(),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  /** Public base URL of the bucket, e.g. https://photos.yourdomain.com */
  S3_PUBLIC_URL: z.string().url().optional(),

  // ── Monitoring ────────────────────────────────────────────────────────────
  /** Sentry DSN; error tracking is off when unset. Also handed to the browser app. */
  SENTRY_DSN: z.string().url().optional(),
  /** e.g. production / staging. Defaults to NODE_ENV. */
  SENTRY_ENVIRONMENT: z.string().optional(),
  /** Requests per IP per 5 minutes across the whole API (abuse guard). */
  API_RATE_LIMIT: z.coerce.number().int().positive().default(600),

  // ── Database backups (scripts/backup) ─────────────────────────────────────
  /** Private bucket for backups (never the public photo bucket). Uses the S3_* credentials. */
  BACKUP_S3_BUCKET: z.string().min(1).optional(),
  BACKUP_PREFIX: z.string().default('backups/'),
  BACKUP_RETENTION_DAYS: z.coerce.number().int().positive().default(30),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  const env = parsed.data;
  const problems: string[] = [];
  if (env.NODE_ENV === 'production') {
    if (!env.EMAIL_SERVER) {
      problems.push('EMAIL_SERVER: required in production (sign-in links are emailed)');
    }
    if (!env.PUBLIC_URL) {
      problems.push('PUBLIC_URL: required in production (links in emails, previews and exports)');
    }
  }
  if (env.STORAGE_DRIVER === 's3') {
    for (const key of [
      'S3_BUCKET',
      'S3_ACCESS_KEY_ID',
      'S3_SECRET_ACCESS_KEY',
      'S3_PUBLIC_URL',
    ] as const) {
      if (!env[key]) problems.push(`${key}: required when STORAGE_DRIVER=s3`);
    }
  }
  if (problems.length) {
    throw new Error(
      `Invalid environment configuration:\n${problems.map((p) => `  ${p}`).join('\n')}`,
    );
  }
  return env;
}

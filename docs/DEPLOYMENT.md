# Deployment guide

How to run the platform in production on **Railway**, with **Cloudflare R2** for photos and
backups, **Resend** for email, and (optionally) **Sentry** for error tracking. Every step below
was rehearsed locally with the production Docker image (S3-compatible storage, SMTP, backups,
restore and custom domains).

```
            ┌──────────────── Railway project ────────────────┐
 Guests ──▶ │  web service (Dockerfile)      PostgreSQL       │
 Couples    │   API + website, one port ───▶  database       │
 Staff      │  backup service (cron, same image) ─┐           │
            └─────────────────────────────────────┼───────────┘
                      │ photos (public)           │ backups (private)
                      ▼                           ▼
               Cloudflare R2: wedding-photos   wedding-backups
                      │ sign-in & RSVP emails
                      ▼
                    Resend (SMTP)          Sentry (errors, optional)
```

## 1. Accounts you need

| Service                                | What for                                        | Cost to start           |
| -------------------------------------- | ----------------------------------------------- | ----------------------- |
| [Railway](https://railway.com)         | Hosting + PostgreSQL                            | ~US$5/month (Hobby)     |
| [Resend](https://resend.com)           | Sign-in links, RSVP notifications               | Free tier (3,000/month) |
| [Cloudflare](https://cloudflare.com)   | R2 storage for photos and backups               | Free tier (10 GB)       |
| A domain                               | e.g. `youragency.com` (`app.` for the platform) | ~US$10–15/year          |
| [Sentry](https://sentry.io) (optional) | Error alerts                                    | Free tier               |
| Uptime monitor (optional)              | e.g. Better Stack or UptimeRobot                | Free tier               |

## 2. Email (Resend)

1. Add your domain in Resend and create the DNS records it shows (SPF, DKIM). Wait until it
   says **Verified**. Unverified domains end up in spam.
2. Create an API key (sending access).
3. You'll set:
   - `EMAIL_SERVER=smtp://resend:<API_KEY>@smtp.resend.com:587`
     (if the key contains special characters, URL-encode it)
   - `EMAIL_FROM=Your Agency <hello@youragency.com>`

## 3. Photo storage and backups (Cloudflare R2)

1. Create two buckets: **`wedding-photos`** and **`wedding-backups`**.
2. `wedding-photos` → Settings → **Public access**: connect a custom domain such as
   `photos.youragency.com` (or enable the r2.dev URL for testing). Leave
   **`wedding-backups` private**: it contains every guest's details.
3. R2 → **Manage API tokens** → create a token with **Object Read & Write** for both buckets.
4. You'll set:

   ```
   STORAGE_DRIVER=s3
   S3_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com
   S3_REGION=auto
   S3_BUCKET=wedding-photos
   S3_ACCESS_KEY_ID=<token access key>
   S3_SECRET_ACCESS_KEY=<token secret>
   S3_PUBLIC_URL=https://photos.youragency.com
   BACKUP_S3_BUCKET=wedding-backups
   ```

   Uploads go through the server (which resizes them and strips location data), so the bucket
   needs no CORS settings.

> **Alternative without R2:** attach a Railway **volume** to the web service at `/app/uploads`
> and keep `STORAGE_DRIVER=local`. Simpler, but backups then need another destination.

## 4. Railway

### Web service

1. **New project → Deploy from GitHub repo** → pick this repository. Railway reads
   `railway.json`: it builds the `Dockerfile`, runs database migrations before each release
   (`npm run db:deploy -w @wedding/api`), and health-checks `/healthz`.
2. **+ New → Database → PostgreSQL** (version 16 or 17).
3. Web service → **Variables**:

   | Variable                                               | Value                                                    |
   | ------------------------------------------------------ | -------------------------------------------------------- |
   | `DATABASE_URL`                                         | `${{Postgres.DATABASE_URL}}` (reference to the database) |
   | `NODE_ENV`                                             | `production`                                             |
   | `AUTH_SECRET`                                          | output of `openssl rand -base64 32` (never reuse dev's)  |
   | `PUBLIC_URL`                                           | `https://app.youragency.com`                             |
   | `AGENCY_NAME`                                          | your agency's name                                       |
   | `EMAIL_SERVER`, `EMAIL_FROM`                           | from step 2                                              |
   | `STORAGE_DRIVER`, `S3_*`, `BACKUP_S3_BUCKET`           | from step 3                                              |
   | `SENTRY_DSN` (optional)                                | from step 6                                              |
   | `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (optional) | Google sign-in, see below                                |

   The app refuses to start if production essentials are missing (email, public URL, bucket
   settings), and the error message lists exactly what to fix.

4. **Settings → Networking → Custom domain**: add `app.youragency.com` and create the CNAME
   record Railway shows. HTTPS certificates are automatic.
5. Deploy. Watch the deploy logs: migrations, then `API listening`.

### Create the first admin

Open the web service's **shell** in Railway (or use `railway ssh`) and run:

```bash
npm run admin:create -w @wedding/api -- you@youragency.com "Your Name"
```

Then sign in at `https://app.youragency.com/login` with that email. Add the rest of your team
from **Team** in the admin.

### Daily backups (cron service)

1. **+ New → GitHub repo** (the same repository) to create a second service, e.g. `backups`.
2. Settings → **Custom start command**: `npm run db:backup -w @wedding/api`
3. Settings → **Cron schedule**: `0 3 * * *` (03:00 UTC daily). Remove any healthcheck and domain.
4. Variables: `DATABASE_URL`, `NODE_ENV=production`, `AUTH_SECRET`, `PUBLIC_URL`,
   `EMAIL_SERVER`, the `S3_*` values and `BACKUP_S3_BUCKET` (the same as the web service; use
   Railway **shared variables** to avoid copying).
5. Backups older than `BACKUP_RETENTION_DAYS` (default 30) are deleted automatically.

Also enable Railway's own Postgres backups if your plan includes them. Two independent copies
are better than one.

**Restore** (test this once now, then every few months):

```bash
# download wedding-<timestamp>.dump from the wedding-backups bucket, then:
pg_restore --clean --if-exists --no-owner --dbname "$DATABASE_URL" wedding-<timestamp>.dump
```

A warning about `transaction_timeout` is harmless when the database is PostgreSQL 16 (the backup
tool is version 17).

## 5. Google sign-in (optional)

Google Cloud Console → APIs & Services → Credentials → **OAuth client ID** (Web application):

- Authorized JavaScript origin: `https://app.youragency.com`
- Authorized redirect URI: `https://app.youragency.com/auth/callback/google`

Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. The "Continue with Google" button appears
automatically; it only works for people already added by the agency.

## 6. Monitoring

- **Errors (Sentry):** create a project (platform: Node.js), copy its DSN into `SENTRY_DSN`.
  Server errors and browser crashes are reported, tagged with the request id; guest names and
  messages are not sent. Set alerts to email you.
- **Uptime:** point a monitor at `https://app.youragency.com/healthz` every 1–5 minutes. It
  checks the database too and returns the deployed commit (`version`).
- **Logs:** Railway → web service → Logs. Every request has an id (also in the `X-Request-Id`
  response header), so a guest's error report can be matched to the exact log line.

## 7. Couple custom domains (paid upgrade)

1. In the admin: wedding → **Details** → **Custom domain**, e.g. `angelinaandbrad.com`. Invite
   links and QR codes switch to it automatically (print cards _after_ setting it).
2. Railway → web service → **Custom domain** → add the same domain; it shows a CNAME target.
3. The couple (or you) add that record at their domain registrar. Bare domains like
   `angelinaandbrad.com` need a registrar that supports CNAME flattening/ALIAS records (e.g.
   Cloudflare); otherwise use `www.angelinaandbrad.com`.
4. Once Railway shows the certificate as issued, the site is live at the couple's domain.
   Sign-in and dashboards always stay on `app.youragency.com`.

## 8. Releasing updates

- Push to `main` → GitHub Actions runs format, lint, types, tests, a migration check, a
  security audit, browser tests and a Docker build → Railway deploys automatically.
- Migrations run **before** the new version starts, so the old version keeps serving until the
  new one is healthy. Keep migrations backward compatible (add columns before using them; remove
  them in a later release) so a rollback (Railway → Deployments → Redeploy previous) is safe.

## 9. Security checklist

- [ ] `AUTH_SECRET` is unique to production and stored only in Railway (rotating it signs
      everyone out).
- [ ] `wedding-backups` bucket is **not** public.
- [ ] Email domain verified in Resend (SPF/DKIM).
- [ ] Only people who need it are Admin; everyone else is Staff.
- [ ] A restore has been tested.
- [ ] CI is green (it fails on known vulnerabilities in production dependencies).

Built in: HTTPS-only cookies and HSTS in production, a strict Content-Security-Policy, rate
limits on sign-in, invite codes and the whole API, closed sign-up, origin checks on admin writes,
EXIF/GPS stripping on photos, and spreadsheet-formula escaping in exports.

## Running the production image locally

```bash
docker build -t wedding-platform .
docker run --rm -p 3000:3000 --env-file my-production-settings.txt wedding-platform
```

Use a settings file outside the repository; never commit real secrets.

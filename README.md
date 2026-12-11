# Wedding Platform

A done-for-you wedding website platform (working name: **Wedding Agency**). The agency builds and
edits each couple's site, couples see their RSVPs in a dashboard, and guests RSVP with a personal
invite code.

> **Status:** Phases 0–2 and 3a are complete (foundation, API + database, public site, sign-in +
> guest management). See the roadmap below.

## Repository layout

```
apps/web         Vite + React + TypeScript SPA (public wedding sites, admin, couple dashboard)
apps/api         Express + TypeScript API + Prisma; also serves the built SPA in production
  prisma/          schema, migrations, demo seed
  src/modules/     feature modules (routes → service → Prisma)
  test/            integration tests against a real Postgres
packages/shared  zod schemas and API types shared by web and api
```

## Getting started

Requirements: Node 22+, Docker (for Postgres).

```bash
npm install                                    # also generates the Prisma client
cp .env.example apps/api/.env                  # then set AUTH_SECRET (openssl rand -base64 32)
npm run db:up                                  # start Postgres in Docker
docker compose exec db psql -U wedding -c "CREATE DATABASE wedding_test;"   # once, for tests
npm run db:migrate -w @wedding/api             # apply migrations
npm run db:seed -w @wedding/api                # demo data: Angelina & Brad
npm run dev                                    # web :5173 (proxies /api), api :3000
```

The seed creates an agency admin (`ADMIN_EMAIL`) and the demo wedding at `/w/angelina-brad`
(always 31 December of the current year), with invite codes `ANGB-2345` (household of 2),
`BRAD-6789` (plus-one allowed) and `CTHD-2727`. Invite links look like
`/w/angelina-brad/rsvp?code=BRAD-6789`.

### Signing in to the admin

Open http://localhost:5173/admin and enter the `ADMIN_EMAIL` from `apps/api/.env` (the seed made
that address an admin). In development no email is sent: the sign-in link is printed in the terminal
running `npm run dev`. Sign-up is closed: only people added by the agency (Team page, or a wedding's
Couple access tab) can sign in.

The public site design follows the reference template (kept locally in the git-ignored
`template/` folder; staging: https://rustymaglinte.com/wedding1/).

## Scripts (run from the repo root)

| Command             | What it does                                          |
| ------------------- | ----------------------------------------------------- |
| `npm run dev`       | Start web and api in watch mode                       |
| `npm run lint`      | ESLint (TypeScript, React Hooks, jsx-a11y)            |
| `npm run typecheck` | `tsc --noEmit` in every workspace                     |
| `npm test`          | Vitest in every workspace (api tests need Postgres)   |
| `npm run test:e2e`  | Playwright against the production build + seeded DB   |
| `npm run build`     | Build web (`apps/web/dist`) and api (`apps/api/dist`) |
| `npm start`         | Run the production build: API + SPA on one port       |
| `npm run format`    | Prettier                                              |

Database scripts (`-w @wedding/api`): `db:migrate`, `db:deploy`, `db:seed`, `db:reset`,
`db:studio`.

CI (`.github/workflows/ci.yml`) runs format check, lint, typecheck, tests (with a Postgres
service) and build on every PR.

## Admin features

- **Weddings:** create, edit names/address/headline, timezone, RSVP deadline, meal options;
  Draft → Published → Archived (staff can preview drafts)
- **Guests & RSVPs:** reply stats and meal counts; add/edit households; spreadsheet (CSV) import
  with preview and validation; per-household invite code, link and QR code; issue a new code;
  printable code cards; CSV export with answers
- **Couple access:** give the couple (or parents) sign-in access to their wedding
- **Team (admins):** add staff/admins; you can't remove yourself, so there's always an admin

Roles: `ADMIN` (everything), `STAFF` (all weddings), `CLIENT` (the couple; dashboard in Phase 4).

## Environment variables (`apps/api/.env`)

| Variable                                    | Required   | Notes                                                  |
| ------------------------------------------- | ---------- | ------------------------------------------------------ |
| `DATABASE_URL`                              | yes        | Postgres connection string                             |
| `AUTH_SECRET`                               | yes        | 32+ random characters (`openssl rand -base64 32`)      |
| `AGENCY_NAME`                               | no         | Defaults to "Wedding Agency"                           |
| `ADMIN_EMAIL`                               | seed only  | Becomes the first admin when seeding                   |
| `EMAIL_SERVER`                              | production | SMTP URL for sign-in emails; printed to console in dev |
| `EMAIL_FROM`                                | no         | e.g. `Wedding Agency <hello@yourdomain.com>`           |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | no         | Enables "Continue with Google"                         |
| `PUBLIC_URL`                                | production | Used in link previews and exported invite links        |
| `INVITE_VERIFY_LIMIT`                       | no         | Invite-code attempts per IP per 15 min (default 10)    |

## Public API

| Method   | Path                                            | Notes                                  |
| -------- | ----------------------------------------------- | -------------------------------------- |
| `GET`    | `/api/public/weddings/:slug`                    | Published weddings only                |
| `POST`   | `/api/public/weddings/:slug/invitations/verify` | `{ code }`, rate-limited, sets cookie  |
| `GET`    | `/api/public/weddings/:slug/invitation`         | Unlocked invitation, or `null`         |
| `DELETE` | `/api/public/weddings/:slug/invitation`         | Clears invite cookie                   |
| `PUT`    | `/api/public/weddings/:slug/rsvp`               | Needs invite cookie; replaces answers  |
| `GET`    | `/w/:slug`                                      | SPA with per-wedding link-preview tags |
| `GET`    | `/healthz`                                      | Checks the database                    |

## Roadmap

0. **Foundation** ✅: monorepo, TypeScript, lint/format/test, CI, Docker Postgres
1. **API + DB** ✅: Prisma schema, seed, public wedding endpoint, invite-code RSVP, link previews
2. **Public site rebuild** ✅: template design, data-driven, themed, Tailwind, accessible RSVP flow
3. **Auth + agency admin**: 3a ✅ sign-in, roles, weddings, guests/codes/import/QR, access, team ·
   3b content editors (events, story, party, sponsors), photo uploads, theme picker
4. **Couple dashboard**: RSVP summary, guest table, CSV export, notifications
5. **Production hardening**: Railway deploy, backups, Sentry, custom domains

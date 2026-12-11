# Wedding Platform

A done-for-you wedding website platform (working name: **Wedding Agency**). The agency builds and
edits each couple's site, couples see their RSVPs in a dashboard, and guests RSVP with a personal
invite code.

> **Status:** Phases 0–2 are complete (foundation, API + database, public site). See the roadmap below.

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
3. **Auth + agency admin**: Auth.js (magic link + Google), wedding/guest management
4. **Couple dashboard**: RSVP summary, guest table, CSV export, notifications
5. **Production hardening**: Railway deploy, backups, Sentry, custom domains

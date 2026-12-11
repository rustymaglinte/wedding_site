# Wedding Platform

A done-for-you wedding website platform. The agency builds and edits each couple's site,
couples see their RSVPs in a dashboard, and guests RSVP with a personal invite code.

> **Status:** Phase 0 (foundation) is complete. See the roadmap below.

## Repository layout

```
apps/web         Vite + React + TypeScript SPA (public wedding sites, admin, couple dashboard)
apps/api         Express + TypeScript API; also serves the built SPA in production
packages/shared  zod schemas and types shared by web and api
```

## Getting started

Requirements: Node 22+, Docker (for Postgres).

```bash
npm install
cp .env.example apps/api/.env
npm run db:up          # start Postgres (used from Phase 1 onward)
npm run dev            # web on http://localhost:5173 (proxies /api to :3000), api on :3000
```

## Scripts (run from the repo root)

| Command             | What it does                                          |
| ------------------- | ----------------------------------------------------- |
| `npm run dev`       | Start web and api in watch mode                       |
| `npm run lint`      | ESLint (TypeScript, React Hooks, jsx-a11y)            |
| `npm run typecheck` | `tsc --noEmit` in every workspace                     |
| `npm test`          | Vitest in every workspace                             |
| `npm run build`     | Build web (`apps/web/dist`) and api (`apps/api/dist`) |
| `npm start`         | Run the production build: API + SPA on one port       |
| `npm run format`    | Prettier                                              |

CI (`.github/workflows/ci.yml`) runs format check, lint, typecheck, tests and build on every PR.

## Roadmap

0. **Foundation** ✅: monorepo, TypeScript, lint/format/test, CI, Docker Postgres
1. **API + DB**: Prisma schema, seed, public wedding endpoint, invite-code RSVP
2. **Public site rebuild**: data-driven, themed, Tailwind, accessible RSVP flow
3. **Auth + agency admin**: Auth.js (magic link + Google), wedding/guest management
4. **Couple dashboard**: RSVP summary, guest table, CSV export, notifications
5. **Production hardening**: Railway deploy, backups, Sentry, custom domains

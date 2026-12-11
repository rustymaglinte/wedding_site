# syntax=docker/dockerfile:1.7
#
# Production image: one Node process serves the API and the built website.
#   docker build -t wedding-platform .
#   docker run -p 3000:3000 --env-file .env.production wedding-platform
#
# Railway uses this automatically (see railway.json). Migrations run as a
# pre-deploy step: `npm run db:deploy -w @wedding/api`.

ARG NODE_VERSION=24

# ── Build: install everything, compile web + api ─────────────────────────────
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Manifests first so dependency install is cached between code changes.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
# The api's postinstall runs `prisma generate`, which needs the schema.
COPY apps/api/prisma apps/api/prisma
COPY apps/api/prisma.config.ts apps/api/
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build \
 # Fetch Prisma's migration engine now, so deploys never download it at runtime.
 && cd apps/api && npx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script > /dev/null \
 && cd /app && npm prune --omit=dev --no-audit --no-fund

# ── Runtime: production dependencies + build output only ─────────────────────
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    WEB_DIST_DIR=apps/web/dist \
    UPLOAD_DIR=/app/uploads
WORKDIR /app

# openssl: Prisma. postgresql-client-17 (from the PostgreSQL apt repo): pg_dump for
# backups; it must be at least as new as the database server.
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates curl gnupg \
 && install -d /usr/share/postgresql-common/pgdg \
 && curl -fsSL https://www.postgresql.org/media/keys/ACCC4CF8.asc -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc \
 && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main" > /etc/apt/sources.list.d/pgdg.list \
 && apt-get update \
 && apt-get install -y --no-install-recommends postgresql-client-17 \
 && apt-get purge -y curl gnupg && apt-get autoremove -y \
 && rm -rf /var/lib/apt/lists/*

COPY --from=build --chown=node:node /app/package.json /app/package-lock.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/packages/shared ./packages/shared
# The api folder: compiled server + backup script, Prisma schema/migrations/config and
# the generated client (used by `prisma migrate deploy` before each release).
COPY --from=build --chown=node:node /app/apps/api ./apps/api
COPY --from=build --chown=node:node /app/apps/web/package.json ./apps/web/
COPY --from=build --chown=node:node /app/apps/web/dist ./apps/web/dist

# Local photo storage (when not using S3/R2): mount a persistent volume here.
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://localhost:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/api/dist/server.js"]

# syntax=docker/dockerfile:1.7
# TableSync API. Build from the repository root:  docker build -f backend/Dockerfile --target runtime .
#   runtime  the API (small, non-root, production dependencies only)
#   tools    one-shot jobs: database migrations and first-run bootstrap (needs the Prisma CLI and tsx)
ARG NODE_IMAGE=node:24.15.0-slim

FROM ${NODE_IMAGE} AS base
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_FUND=false NPM_CONFIG_AUDIT=false \
    NPM_CONFIG_FETCH_TIMEOUT=60000 NPM_CONFIG_FETCH_RETRIES=5

# Dependency manifests first, so source changes do not reinstall packages. The npm cache is `sharing=locked`: installs that
# BuildKit would run in parallel against one cache can stall each other, so they take turns.
FROM base AS manifests
COPY backend/package.json backend/package-lock.json ./
COPY backend/apps/api/package.json apps/api/
COPY backend/packages/contracts/package.json packages/contracts/
COPY backend/packages/domain/package.json packages/domain/
COPY backend/packages/games/package.json packages/games/

FROM manifests AS deps
RUN --mount=type=cache,target=/root/.npm,sharing=locked npm ci

FROM manifests AS prod-deps
RUN --mount=type=cache,target=/root/.npm,sharing=locked npm ci --omit=dev

# Compile shared packages and the API. `prisma generate` only reads the schema, so a placeholder URL is enough here.
FROM deps AS build
COPY backend/tsconfig.base.json ./
COPY backend/packages packages
COPY backend/apps apps
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm run build

# --- one-shot database jobs ---------------------------------------------------------------------------------------------
FROM build AS tools
ENV HOME=/tmp
WORKDIR /app/apps/api
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

# --- the API ------------------------------------------------------------------------------------------------------------
FROM base AS runtime
ENV NODE_ENV=production
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/packages/contracts/package.json packages/contracts/package.json
COPY --from=build /app/packages/contracts/dist packages/contracts/dist
COPY --from=build /app/packages/domain/package.json packages/domain/package.json
COPY --from=build /app/packages/domain/dist packages/domain/dist
COPY --from=build /app/packages/games/package.json packages/games/package.json
COPY --from=build /app/packages/games/dist packages/games/dist
COPY --from=build /app/apps/api/package.json apps/api/package.json
COPY --from=build /app/apps/api/dist apps/api/dist
WORKDIR /app/apps/api
USER node
EXPOSE 3001
# The liveness route answers without touching the database, so a slow database never makes the API look dead.
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]

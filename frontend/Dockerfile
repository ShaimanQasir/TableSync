# syntax=docker/dockerfile:1.7
# TableSync web app. Build from the repository root:  docker build -f frontend/Dockerfile .
# The app imports the shared `@tablesync/contracts` package from backend/, so that package is compiled first.
ARG NODE_IMAGE=node:24.15.0-slim

FROM ${NODE_IMAGE} AS base
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_FUND=false NPM_CONFIG_AUDIT=false NEXT_TELEMETRY_DISABLED=1 \
    NPM_CONFIG_FETCH_TIMEOUT=60000 NPM_CONFIG_FETCH_RETRIES=5

# 1. Compile the contracts package with the backend's own lockfile (same pinned versions).
FROM base AS contracts
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
COPY backend/apps/api/package.json apps/api/
COPY backend/packages/contracts/package.json packages/contracts/
COPY backend/packages/domain/package.json packages/domain/
COPY backend/packages/games/package.json packages/games/
RUN npm ci --workspace=@tablesync/contracts --workspace=@tablesync/games
COPY backend/tsconfig.base.json ./
COPY backend/packages/contracts packages/contracts
COPY backend/packages/games packages/games
RUN npm run build --workspace=@tablesync/contracts && npm run build --workspace=@tablesync/games

# 2. Install and build the web app.
FROM base AS build
WORKDIR /app
COPY --from=contracts /app/backend /app/backend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# Fixed at build time: where `/v1/*` is forwarded if the app is reached without the reverse proxy.
ARG API_ORIGIN=http://api:3001
ARG NEXT_PUBLIC_SOCKET_URL=
# Versions the offline worker; pass the commit (CI does). Empty = a new id per build.
ARG BUILD_ID=
# Empty socket address = the page's own origin, which the reverse proxy forwards to the API (works for any domain).
ENV API_ORIGIN=${API_ORIGIN} NEXT_PUBLIC_SOCKET_URL=${NEXT_PUBLIC_SOCKET_URL} BUILD_ID=${BUILD_ID}
RUN npm run build

# 3. Run: only the traced standalone server, static assets and public files.
FROM base AS runtime
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/frontend/.next/standalone ./
COPY --from=build --chown=node:node /app/frontend/.next/static ./frontend/.next/static
COPY --from=build --chown=node:node /app/frontend/public ./frontend/public
WORKDIR /app/frontend
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/login').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]

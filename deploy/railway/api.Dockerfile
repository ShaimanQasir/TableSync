# syntax=docker/dockerfile:1.7
# Build from the repository root. Includes Prisma CLI and tsx for Railway's pre-deploy database job.
FROM node:24.15.0-slim
WORKDIR /app
ENV NPM_CONFIG_UPDATE_NOTIFIER=false NPM_CONFIG_FUND=false NPM_CONFIG_AUDIT=false
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY backend/package.json backend/package-lock.json ./
COPY backend/apps/api/package.json apps/api/
COPY backend/packages/contracts/package.json packages/contracts/
COPY backend/packages/domain/package.json packages/domain/
COPY backend/packages/games/package.json packages/games/
RUN npm ci
COPY backend/tsconfig.base.json ./
COPY backend/packages packages
COPY backend/apps apps
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm run build
ENV NODE_ENV=production HOME=/tmp
WORKDIR /app/apps/api
USER node
EXPOSE 3001
CMD ["node", "dist/main.js"]

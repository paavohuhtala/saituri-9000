# Alpine version is pinned on purpose: an OS bump under a floating tag can silently break native deps (e.g. Prisma engines)
FROM node:26-alpine3.24 AS base
# Keep in sync with packageManager in package.json
RUN npm install -g pnpm@12.25.1
WORKDIR /app

FROM base AS builder

# Copy static assets
COPY public public

# Install dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# Copy DB schema and source code, generate DB client and build
COPY tsconfig.json prisma.config.ts ./
COPY db db
COPY src src
RUN pnpm db:generate-client
RUN pnpm build

FROM base AS app

# Install curl
RUN apk add --no-cache curl

ENV NODE_ENV=production
ENV SAITURI_ENV=production

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Install only prod deps
RUN pnpm install --prod --frozen-lockfile --store-dir /tmp/pnpm-store \
  && rm -rf /tmp/pnpm-store /root/.cache

COPY --from=builder /app/build/ ./build/
COPY --from=builder /app/db/ ./db/
COPY --from=builder /app/prisma.config.ts ./
COPY --from=builder /app/dist/ ./dist/
COPY --from=builder /app/public/ ./public/

HEALTHCHECK --interval=10s --timeout=3s CMD curl --fail http://127.0.0.1:$PORT/api/health || exit 1

CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node build/backend/index.js"]

FROM oven/bun:1.3.5 AS dependencies

WORKDIR /app
COPY . .
RUN bun install --frozen-lockfile
RUN DATABASE_URL=postgresql://build:build@localhost/build DIRECT_URL=postgresql://build:build@localhost/build bun --filter @mali-opd/db db:generate
RUN bun --filter backend build

FROM node:24-bookworm-slim AS web-build

WORKDIR /app/apps/web
COPY --from=dependencies /app /app
ARG APP_ORIGIN
ENV NEXT_PUBLIC_SERVER_URL=$APP_ORIGIN NEXT_PUBLIC_API_URL=${APP_ORIGIN}/v1 NEXT_PUBLIC_WS_URL=$APP_ORIGIN NEXT_PUBLIC_STT_PROVIDER=whisper
RUN node node_modules/next/dist/bin/next build

FROM node:24-bookworm-slim AS runtime

WORKDIR /app
ARG VCS_REF=unknown
LABEL org.opencontainers.image.title="Mali OPD" \
	org.opencontainers.image.source="https://piang-cachyos.tailead846.ts.net:30444/ovenmakemeheat/mali-opd" \
	org.opencontainers.image.revision=$VCS_REF \
	org.opencontainers.image.description="Mali OPD self-hosted consultation application"
RUN apt-get update \
	&& apt-get install --no-install-recommends -y openssl \
	&& rm -rf /var/lib/apt/lists/* \
	&& rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY --from=dependencies /usr/local/bin/bun /usr/local/bin/bun
COPY --from=dependencies --chown=node:node /app/package.json /app/bun.lock ./
COPY --from=dependencies --chown=node:node /app/apps/backend/package.json ./apps/backend/package.json
COPY --from=dependencies --chown=node:node /app/apps/web/package.json /app/apps/web/package.json
COPY --from=dependencies --chown=node:node /app/apps/web/scripts/copy-vad-assets.mjs /app/apps/web/scripts/copy-vad-assets.mjs
COPY --from=dependencies --chown=node:node /app/packages/auth/package.json /app/packages/auth/package.json
COPY --from=dependencies --chown=node:node /app/packages/config/package.json /app/packages/config/package.json
COPY --from=dependencies --chown=node:node /app/packages/db/package.json /app/packages/db/package.json
COPY --from=dependencies --chown=node:node /app/packages/env/package.json /app/packages/env/package.json
COPY --from=dependencies --chown=node:node /app/packages/vad/package.json /app/packages/vad/package.json
RUN bun install --production --frozen-lockfile
COPY --from=dependencies --chown=node:node /app/apps/backend/dist /app/apps/backend/dist
COPY --from=dependencies /app/apps/backend/src/eval/fixtures /app/apps/backend/eval/fixtures
COPY --from=dependencies --chown=node:node /app/packages/db/prisma.config.ts /app/packages/db/prisma.config.ts
COPY --from=dependencies --chown=node:node /app/packages/db/prisma /app/packages/db/prisma
COPY --from=web-build --chown=node:node /app/apps/web/.next/standalone /app
COPY --from=web-build --chown=node:node /app/apps/web/.next/static /app/apps/web/.next/static
COPY --from=web-build --chown=node:node /app/apps/web/public /app/apps/web/public
USER node

ENV NODE_ENV=production
ENV APP_RELEASE_REF=${VCS_REF}
EXPOSE 3000 8000

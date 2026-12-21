FROM node:24-bookworm-slim AS build

WORKDIR /app
COPY . .
RUN node .yarn/releases/yarn-4.13.0.cjs install --immutable
RUN node .yarn/releases/yarn-4.13.0.cjs tsc
RUN node .yarn/releases/yarn-4.13.0.cjs build:backend

FROM node:24-bookworm-slim AS runtime

ARG VCS_REF=unknown
ENV NODE_ENV=production
LABEL org.opencontainers.image.title="Mali OPD Backstage Portal" \
  org.opencontainers.image.source="https://piang-cachyos.tailead846.ts.net:30444/ovenmakemeheat/mali-opd" \
  org.opencontainers.image.revision=$VCS_REF \
  org.opencontainers.image.description="Software catalog for the Mali OPD self-hosted platform"

USER node
WORKDIR /app

COPY --chown=node:node .yarn ./.yarn
COPY --chown=node:node .yarnrc.yml ./
COPY --chown=node:node backstage.json package.json yarn.lock ./
COPY --chown=node:node --from=build /app/packages/backend/dist/skeleton.tar.gz ./
RUN tar xzf skeleton.tar.gz && rm skeleton.tar.gz
RUN node .yarn/releases/yarn-4.13.0.cjs workspaces focus --all --production \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

COPY --chown=node:node --from=build /app/packages/backend/dist/bundle.tar.gz ./
COPY --chown=node:node app-config.yaml app-config.production.yaml catalog-info.yaml ./
RUN tar xzf bundle.tar.gz && rm bundle.tar.gz

EXPOSE 7007
CMD ["node", "packages/backend", "--config", "app-config.yaml", "--config", "app-config.production.yaml"]

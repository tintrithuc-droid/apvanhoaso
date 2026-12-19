# Dựng từ gốc kho: docker build -f apps/admin/Dockerfile --build-arg VITE_OIDC_AUTHORITY=... .
FROM node:22-alpine AS dung
RUN corepack enable
WORKDIR /src
ARG VITE_OIDC_AUTHORITY
ARG VITE_OIDC_CLIENT_ID=apvhs-admin
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/ui-tokens/package.json packages/ui-tokens/
COPY apps/admin/package.json apps/admin/
RUN pnpm install --frozen-lockfile --filter @apvhs/admin...
COPY packages/ui-tokens packages/ui-tokens
COPY apps/admin apps/admin
RUN pnpm --filter @apvhs/ui-tokens build && pnpm --filter @apvhs/admin exec vite build

FROM caddy:2-alpine
COPY apps/admin/Caddyfile /etc/caddy/Caddyfile
COPY --from=dung /src/apps/admin/dist /srv/quan-tri
EXPOSE 8080

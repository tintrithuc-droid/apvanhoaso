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
# Bỏ capability gắn sẵn trên tệp caddy để chạy được với cap_drop ALL, chạy bằng người dùng không đặc quyền.
RUN apk add --no-cache libcap && setcap -r /usr/bin/caddy && apk del libcap
COPY apps/admin/Caddyfile /etc/caddy/Caddyfile
COPY --from=dung /src/apps/admin/dist /srv/quan-tri
USER nobody
EXPOSE 8080

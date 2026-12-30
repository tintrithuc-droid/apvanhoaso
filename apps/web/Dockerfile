# Dựng từ gốc kho: docker build -f apps/web/Dockerfile .
# Một bản dựng dùng cho mọi xã phường. VITE_KIEU_BAN_DO: đường dẫn style.json của máy chủ bản đồ riêng (tùy chọn).
FROM node:22-alpine AS dung
ARG VITE_KIEU_BAN_DO=
ENV VITE_KIEU_BAN_DO=$VITE_KIEU_BAN_DO
RUN corepack enable
WORKDIR /src
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/ui-tokens/package.json packages/ui-tokens/
COPY packages/huong-dan/package.json packages/huong-dan/
COPY packages/sach/package.json packages/sach/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter @apvhs/web...
COPY packages/ui-tokens packages/ui-tokens
COPY packages/huong-dan packages/huong-dan
COPY packages/sach packages/sach
COPY apps/web apps/web
RUN pnpm --filter @apvhs/ui-tokens build && pnpm --filter @apvhs/huong-dan build && pnpm --filter @apvhs/web exec vite build

FROM caddy:2-alpine
RUN apk add --no-cache libcap && setcap -r /usr/bin/caddy && apk del libcap
COPY apps/web/Caddyfile /etc/caddy/Caddyfile
COPY --from=dung /src/apps/web/dist /srv
USER nobody
EXPOSE 8080

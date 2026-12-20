# Dựng từ gốc kho: docker build -f apps/api/Dockerfile .
FROM node:22-alpine AS dung
RUN corepack enable
WORKDIR /src
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @apvhs/api...
COPY apps/api apps/api
RUN pnpm --filter @apvhs/api build && pnpm --filter @apvhs/api deploy --prod --legacy /out

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=dung /out/node_modules node_modules
COPY --from=dung /out/package.json ./
COPY --from=dung /src/apps/api/dist dist
COPY --from=dung /src/apps/api/migrations migrations
COPY --from=dung /src/apps/api/seed seed
COPY --from=dung /src/apps/api/keycloak keycloak
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/api/v1/suc-khoe || exit 1
CMD ["node", "dist/server.js"]

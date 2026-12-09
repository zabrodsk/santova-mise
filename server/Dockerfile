# Build context = repository root (Railway: RAILWAY_DOCKERFILE_PATH=server/Dockerfile).
# bookworm, not alpine: better-sqlite3 needs glibc prebuilds.
FROM node:22-bookworm AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
# Vite vkládá token do bundlu při sestavení; Railway předá proměnnou služby jako build arg
ARG VITE_MAPBOX_TOKEN
ENV VITE_MAPBOX_TOKEN=$VITE_MAPBOX_TOKEN
RUN npm run build

FROM node:22-bookworm
ENV NODE_ENV=production
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY server/ ./
COPY --from=web /app/web/dist /app/web/dist
ENV WEB_DIST=/app/web/dist
EXPOSE 8787
CMD ["node_modules/.bin/tsx", "src/index.ts"]

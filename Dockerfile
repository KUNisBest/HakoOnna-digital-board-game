FROM node:24-bookworm AS build

WORKDIR /app

ENV NPM_CONFIG_AUDIT=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    npm_config_nodedir=/usr/local

# Install from the lockfile before copying the source so application-only edits
# do not invalidate the dependency layer. The npm cache mount also permits an
# offline rebuild when every locked package is already cached by BuildKit.
COPY package.json package-lock.json ./
COPY shared/package.json ./shared/package.json
COPY server/package.json ./server/package.json
COPY client/package.json ./client/package.json
RUN --mount=type=cache,target=/root/.npm \
    npm ci --include=dev
RUN node -e "const Database = require('better-sqlite3'); const db = new Database(':memory:'); db.prepare('SELECT 1').get(); db.close()"

COPY . .

# The checked-in optimized WebP files are build inputs. Do not invoke the
# local Chrome-based image optimizer in this reproducible Linux build.
RUN npm run typecheck
RUN npm run build:shared \
    && npm run build --workspace client \
    && npm run build --workspace server

# Remove TypeScript, Vite, tests, and other development-only packages. The
# native better-sqlite3 binary stays in the same Node 24/Debian ABI as the
# runtime stage.
RUN npm prune --omit=dev \
    && test ! -d node_modules/vite \
    && test ! -d node_modules/typescript \
    && test ! -d node_modules/drizzle-kit

FROM node:24-bookworm-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    HAKO_DATABASE_PATH=/app/data/hako-onna.sqlite \
    HAKO_BACKUP_DIR=/app/backups \
    TZ=Asia/Shanghai

COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules

COPY --from=build --chown=node:node /app/shared/package.json ./shared/package.json
COPY --from=build --chown=node:node /app/shared/dist ./shared/dist

COPY --from=build --chown=node:node /app/server/package.json ./server/package.json
COPY --from=build --chown=node:node /app/server/dist ./server/dist
COPY --from=build --chown=node:node /app/server/migrations ./server/migrations

COPY --from=build --chown=node:node /app/client/package.json ./client/package.json
COPY --from=build --chown=node:node /app/client/dist ./client/dist

# Source maps are not needed at runtime. Keeping source out of the production
# image also avoids shipping TypeScript source or build-only debug metadata.
RUN find ./server/dist ./shared/dist -type f \( -name "*.map" -o -name "*.d.ts" \) -delete \
    && mkdir -p /app/data /app/backups \
    && chown -R node:node /app/data /app/backups

USER node

EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=3s --start-period=45s --retries=6 \
    CMD node -e "fetch('http://127.0.0.1:3000/health').then(async r => { const body = await r.json(); if (!r.ok || body.ok !== true) process.exit(1); }).catch(() => process.exit(1))"

STOPSIGNAL SIGTERM

CMD ["node", "server/dist/index.js"]

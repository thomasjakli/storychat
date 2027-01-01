# Exact maintained Node 24 patch verified against the official-images manifest.
FROM node:24.22.2-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --include=optional
COPY vite.config.ts tsconfig.json ./
COPY frontend/ ./frontend/
COPY shared/ ./shared/
COPY public/ ./public/
RUN npm run build

FROM node:24.22.2-bookworm-slim AS runtime

# Linux runtime locks use flock; install explicitly instead of assuming a slim image includes it.
RUN apt-get update \
    && apt-get install -y --no-install-recommends util-linux \
    && rm -rf /var/lib/apt/lists/* \
    && command -v flock \
    && install -d -m 0700 -o 1000 -g 1000 \
       /var/lib/storychat/stories /var/lib/storychat/provider /var/lib/storychat/keys /var/lib/storychat/media

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --include=optional

# Exact runtime sources only. Private files must never enter the build context.
COPY speech-spike/ ./speech-spike/
RUN node speech-spike/prepare-assets.mjs /app/speech-assets

COPY app/server.ts app/config.ts app/model-output.ts app/generation.ts app/provider-contract.ts app/server-options.ts app/domain.ts app/story-state.ts app/context.ts app/timeline.ts app/narrative-time.ts app/recall.ts app/discovery.ts app/lore.ts app/store.ts app/provider.ts app/transfer.ts app/item-transfer.ts app/backup.ts app/media.ts app/media-transfer.ts ./app/
COPY provider/contracts.ts provider/vault-data.ts provider/auth.ts provider/cli.ts provider/connection.ts provider/errors.ts provider/handoff.ts provider/output.ts provider/provider.ts provider/runtime-lock.ts provider/stream.ts provider/vault.ts ./provider/
COPY public/ ./public/
COPY app/http/ ./app/http/
COPY shared/definitions.ts shared/discovery.ts shared/errors.ts shared/lore.ts ./shared/
COPY --from=build /app/dist/client ./dist/client
COPY deploy/healthcheck.mjs deploy/connect-chatgpt.sh ./deploy/

ENV STORYCHAT_SPEECH_ASSETS=/app/speech-assets \
    NODE_ENV=production \
    STORYCHAT_HOST=0.0.0.0 \
    PORT=8787 \
    STORYCHAT_DB=/var/lib/storychat/stories/storychat.sqlite \
    STORYCHAT_DATA_DIR=/var/lib/storychat/provider \
    STORYCHAT_KEY_DIR=/var/lib/storychat/keys \
    STORYCHAT_MEDIA_DIR=/var/lib/storychat/media

USER 1000:1000
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=7s --start-period=20s --retries=3 \
    CMD ["node", "/app/deploy/healthcheck.mjs"]
CMD ["node", "app/server.ts"]

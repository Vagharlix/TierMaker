# syntax=docker/dockerfile:1

# ---- build ------------------------------------------------------------------
# The build stage runs on the builder's own platform: the Nitro output is plain JavaScript,
# so a single build serves every target platform of the runtime stage (amd64, arm64).
FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS build
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /app

# Behind a TLS-intercepting proxy, pass its CA: --secret id=extra_ca,src=/path/to/ca.pem
# (HTTP(S)_PROXY build args are picked up automatically and not kept in the image.)

# Download dependencies from the lockfile alone, so this layer is reused until it changes.
COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    --mount=type=secret,id=extra_ca,required=false \
    if [ -s /run/secrets/extra_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/extra_ca; fi && \
    corepack enable && pnpm config set store-dir /pnpm/store && pnpm fetch --frozen-lockfile

COPY . .
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    corepack enable && pnpm config set store-dir /pnpm/store && \
    pnpm install --offline --frozen-lockfile && pnpm build

# ---- runtime ----------------------------------------------------------------
FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000
WORKDIR /app

# The Nitro output is self-contained: no node_modules needed at runtime.
COPY --from=build --chown=node:node /app/.output ./.output
# Cover image cache of /api/img (see nuxt.config.ts → nitro.storage).
RUN mkdir -p .data/img-cache && chown -R node:node .data
VOLUME ["/app/.data"]

USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", ".output/server/index.mjs"]

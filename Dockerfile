# syntax=docker/dockerfile:1

# ---- build stage ---------------------------------------------------------
FROM node:20-slim AS build
WORKDIR /app

# Prisma needs OpenSSL present at `prisma generate` time to pick the engine.
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

# Install deps against the lockfile first for better layer caching.
COPY package.json package-lock.json ./
RUN npm ci

# Generate the Prisma client, then compile the Nest app.
COPY prisma ./prisma
RUN npx prisma generate
COPY . .
RUN npm run build

# Drop dev dependencies but keep the generated Prisma client.
RUN npm prune --omit=dev

# ---- runtime stage -------------------------------------------------------
FROM node:20-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Prisma's query engine links against OpenSSL at runtime.
RUN apt-get update && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

# Run as the unprivileged user that the node image already provides.
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./package.json

USER node
EXPOSE 3000
CMD ["node", "dist/main"]

# syntax=docker/dockerfile:1.6

# ----- Stage 1: builder -----
FROM node:20-alpine AS builder
WORKDIR /app

# Copy monorepo manifests so `npm ci` installs all workspace deps from the
# single root lockfile. The dockerignore keeps node_modules out.
COPY package.json package-lock.json ./
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/

RUN npm ci --workspaces --include-workspace-root

COPY tsconfig.base.json ./
COPY apps/backend ./apps/backend

RUN npm run build --workspace apps/backend

# ----- Stage 2: runtime -----
FROM node:20-alpine AS runtime
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app

# Install only production dependencies for the backend workspace. Copying
# just the manifests keeps this layer stable across source edits.
COPY package.json package-lock.json ./
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/

RUN npm ci --workspaces --include-workspace-root --omit=dev \
    && npm cache clean --force

COPY --from=builder /app/apps/backend/dist ./apps/backend/dist

USER node
EXPOSE 3000
CMD ["node", "apps/backend/dist/server.js"]

# syntax=docker/dockerfile:1.6

# ----- Stage 1: builder -----
FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/

RUN npm ci --workspaces --include-workspace-root

COPY tsconfig.base.json ./
COPY apps/frontend ./apps/frontend

# Default VITE_API_BASE_URL for the baked-in bundle. The nginx runtime
# proxies /api to the backend service, so clients stay same-origin.
ENV VITE_API_BASE_URL=/api/v1
RUN npm run build --workspace apps/frontend

# ----- Stage 2: runtime (nginx) -----
FROM nginx:alpine AS runtime
COPY apps/frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/frontend/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

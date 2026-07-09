# =============================================================================
# Dockerfile — smart-siem-frontend (TanStack Start SSR)
#
# Multi-stage build:
#   base       — install all dependencies
#   build      — compile the application
#   production — minimal runtime image with only what's needed
# =============================================================================

# ── Stage 1: Base ────────────────────────────────────────────────────────────
FROM node:22-alpine AS base

WORKDIR /app

# Copy dependency manifests first (leverages Docker layer caching)
COPY package.json package-lock.json ./

# Install ALL dependencies (devDependencies required for build)
RUN npm ci

# ── Stage 2: Build ──────────────────────────────────────────────────────────
FROM base AS build

WORKDIR /app

# Copy the full source tree
COPY tsconfig.json tsr.config.json vite.config.ts eslint.config.js prettier.config.js ./
COPY public ./public
COPY src ./src

# Build-time environment variables (VITE_* vars are statically inlined by Vite)
# Override these with --build-arg when deploying to different environments:
#   docker build --build-arg VITE_API_URL=https://api.example.com ...
ARG VITE_API_URL=http://localhost:3000
ARG VITE_WS_URL=http://localhost:3000
ARG VITE_USE_DEMO_DATA=false
ENV VITE_API_URL=$VITE_API_URL \
    VITE_WS_URL=$VITE_WS_URL \
    VITE_USE_DEMO_DATA=$VITE_USE_DEMO_DATA

# Generate the router tree and build the app
RUN npm run build

# ── Stage 3: Production ─────────────────────────────────────────────────────
FROM node:22-alpine AS production

WORKDIR /app

# Use a non-root user for security
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 siem

# Copy production dependencies only
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && \
    npm cache clean --force

# Copy build output
COPY --from=build /app/dist ./dist

# Copy the production server entry point
COPY start.mjs ./

# Switch to non-root user
USER siem

# Port the SSR server listens on (can be overridden at runtime)
EXPOSE 3001

# Runtime environment variables
ENV NODE_ENV=production \
    PORT=3001 \
    HOST=0.0.0.0

# Health check — the SSR server responds to any request
HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
    CMD wget --no-verbose --tries=1 --spider http://localhost:3001/ || exit 1

# Start the SSR server
CMD ["node", "start.mjs"]

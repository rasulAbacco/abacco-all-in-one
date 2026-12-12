
# Abacco API / worker / cron / migrate image
# Runtime is distroless (no shell, no package manager, runs as non-root).

FROM node:22-bookworm AS build

WORKDIR /app

COPY package.json package-lock.json ./

# Install production dependencies
RUN npm ci --omit=dev --ignore-scripts

# Copy Prisma schemas
COPY prisma ./prisma

# Generate both Prisma clients
RUN npm run prisma:generate

# Create storage directory
RUN mkdir -p /app/storage

# Production runtime
FROM gcr.io/distroless/nodejs22-debian12:nonroot

ENV NODE_ENV=production

WORKDIR /app

COPY --from=build --chown=nonroot:nonroot /app/storage ./storage
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/generated ./generated

COPY package.json ./
COPY prisma ./prisma
COPY scripts ./scripts
COPY src ./src

EXPOSE 5001

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||5001)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]

CMD ["src/server.js"]

# syntax=docker/dockerfile:1.7
# Abacco API / worker / cron / migrate image: one image, several commands (see docker-compose.yml).
# Runtime is distroless (no shell, no package manager, runs as non-root); it ships libssl3 for Prisma.

FROM node:22-bookworm AS build
WORKDIR /app
COPY package.json package-lock.json ./
# Optional: behind a TLS-inspecting proxy pass its CA with --secret id=ca,src=<ca.pem> (nothing is kept in the image).
RUN --mount=type=secret,id=ca,required=false NODE_EXTRA_CA_CERTS=$( [ -f /run/secrets/ca ] && echo /run/secrets/ca ) npm ci --omit=dev --ignore-scripts
COPY prisma ./prisma
RUN --mount=type=secret,id=ca,required=false NODE_EXTRA_CA_CERTS=$( [ -f /run/secrets/ca ] && echo /run/secrets/ca ) sh -c 'npx prisma generate --schema prisma/main/schema && npx prisma generate --schema prisma/health/schema'
RUN mkdir -p /app/storage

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
# The base image's entrypoint is node: commands below are script paths.
CMD ["src/server.js"]

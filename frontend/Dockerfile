# syntax=docker/dockerfile:1.7
# Abacco web app: static build served by nginx, which also reverse-proxies the API on the same origin
# (refresh cookies are SameSite=Strict and scoped to /api/v1/auth, so same-origin is required).
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# Optional: behind a TLS-inspecting proxy pass its CA with --secret id=ca,src=<ca.pem> (nothing is kept in the image).
RUN --mount=type=secret,id=ca,required=false NODE_EXTRA_CA_CERTS=$( [ -f /run/secrets/ca ] && echo /run/secrets/ca ) npm ci --ignore-scripts
COPY . .
# Public build-time settings only (never secrets): hidden admin path and the local Bridge address.
ARG VITE_PLATFORM_PATH=/abacco-hq
ARG VITE_BRIDGE_URL=https://localhost:8443
ENV VITE_PLATFORM_PATH=$VITE_PLATFORM_PATH VITE_BRIDGE_URL=$VITE_BRIDGE_URL VITE_API_URL=
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
ENV API_UPSTREAM=http://api:5001 MEDIA_ORIGIN=""
EXPOSE 8080

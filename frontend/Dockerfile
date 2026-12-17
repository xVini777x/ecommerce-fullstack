# ---------- Build stage ----------
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---------- Runtime stage ----------
# nginx-unprivileged is designed to run as uid/gid 101 on port 8080.
FROM nginxinc/nginx-unprivileged:1.31-alpine AS runtime

# Apply latest Alpine security patches on top of the base image.
USER root
RUN apk upgrade --no-cache

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html

EXPOSE 8080

USER 101:101

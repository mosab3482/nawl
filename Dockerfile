FROM node:24-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:24-alpine
ENV NODE_ENV=production PORT=4100
WORKDIR /app
COPY package.json ./
COPY --from=dependencies /app/node_modules ./node_modules
COPY shared ./shared
COPY server/src ./server/src
COPY --from=build /app/web/dist ./web/dist
USER node
EXPOSE 4100
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s \
  CMD wget -qO- "http://127.0.0.1:$PORT/health/ready" || exit 1
# Node runs the TypeScript sources directly, and receives SIGTERM itself so that open requests can finish.
CMD ["node", "server/src/main.ts"]

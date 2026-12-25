FROM node:22-alpine AS builder
WORKDIR /app
COPY packages/shared ./packages/shared
COPY packages/service-core ./packages/service-core
COPY services/catalog-service ./services/catalog-service
RUN npm --prefix packages/shared install && npm --prefix packages/shared run build \
 && npm --prefix packages/service-core install && npm --prefix packages/service-core run build \
 && npm --prefix services/catalog-service install && npm --prefix services/catalog-service run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8084
COPY --from=builder /app/services/catalog-service/dist ./dist
COPY --from=builder /app/services/catalog-service/package.json ./
COPY --from=builder /app/services/catalog-service/node_modules ./node_modules
EXPOSE 8084
CMD ["node", "dist/index.js"]

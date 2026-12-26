FROM node:22-alpine AS builder
WORKDIR /app
COPY packages/shared ./packages/shared
COPY packages/service-core ./packages/service-core
COPY services/notification-service ./services/notification-service
RUN npm --prefix packages/shared install && npm --prefix packages/shared run build \
 && npm --prefix packages/service-core install && npm --prefix packages/service-core run build \
 && npm --prefix services/notification-service install && npm --prefix services/notification-service run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8088
COPY --from=builder /app/services/notification-service/dist ./dist
COPY --from=builder /app/services/notification-service/package.json ./
COPY --from=builder /app/services/notification-service/node_modules ./node_modules
EXPOSE 8088
CMD ["node", "dist/index.js"]

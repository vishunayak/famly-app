FROM node:22-alpine AS builder
WORKDIR /app
COPY packages/shared ./packages/shared
COPY packages/service-core ./packages/service-core
COPY services/recommendation-service ./services/recommendation-service
RUN npm --prefix packages/shared install && npm --prefix packages/shared run build \
 && npm --prefix packages/service-core install && npm --prefix packages/service-core run build \
 && npm --prefix services/recommendation-service install && npm --prefix services/recommendation-service run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8086
COPY --from=builder /app/services/recommendation-service/dist ./dist
COPY --from=builder /app/services/recommendation-service/package.json ./
COPY --from=builder /app/services/recommendation-service/node_modules ./node_modules
EXPOSE 8086
CMD ["node", "dist/index.js"]

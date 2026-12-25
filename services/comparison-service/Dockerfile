FROM node:22-alpine AS builder
WORKDIR /app
COPY packages/shared ./packages/shared
COPY packages/service-core ./packages/service-core
COPY services/comparison-service ./services/comparison-service
RUN npm --prefix packages/shared install && npm --prefix packages/shared run build \
 && npm --prefix packages/service-core install && npm --prefix packages/service-core run build \
 && npm --prefix services/comparison-service install && npm --prefix services/comparison-service run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8087
COPY --from=builder /app/services/comparison-service/dist ./dist
COPY --from=builder /app/services/comparison-service/package.json ./
COPY --from=builder /app/services/comparison-service/node_modules ./node_modules
EXPOSE 8087
CMD ["node", "dist/index.js"]

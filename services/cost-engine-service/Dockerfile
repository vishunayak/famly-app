FROM node:22-alpine AS builder
WORKDIR /app
COPY packages/shared ./packages/shared
COPY packages/service-core ./packages/service-core
COPY packages/flywheel-core ./packages/flywheel-core
COPY packages/cost-engine ./packages/cost-engine
COPY services/cost-engine-service ./services/cost-engine-service
RUN npm --prefix packages/shared install && npm --prefix packages/shared run build \
 && npm --prefix packages/service-core install && npm --prefix packages/service-core run build \
 && npm --prefix packages/flywheel-core install && npm --prefix packages/flywheel-core run build \
 && npm --prefix packages/cost-engine install && npm --prefix packages/cost-engine run build \
 && npm --prefix services/cost-engine-service install && npm --prefix services/cost-engine-service run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8094
COPY --from=builder /app/services/cost-engine-service/dist ./dist
COPY --from=builder /app/services/cost-engine-service/package.json ./
COPY --from=builder /app/services/cost-engine-service/node_modules ./node_modules
EXPOSE 8094
CMD ["node", "dist/index.js"]

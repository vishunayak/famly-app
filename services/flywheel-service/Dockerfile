FROM node:22-alpine AS builder
WORKDIR /app
COPY packages/shared ./packages/shared
COPY packages/service-core ./packages/service-core
COPY packages/flywheel-core ./packages/flywheel-core
COPY services/flywheel-service ./services/flywheel-service
RUN npm --prefix packages/shared install && npm --prefix packages/shared run build \
 && npm --prefix packages/service-core install && npm --prefix packages/service-core run build \
 && npm --prefix packages/flywheel-core install && npm --prefix packages/flywheel-core run build \
 && npm --prefix services/flywheel-service install && npm --prefix services/flywheel-service run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8095
COPY --from=builder /app/services/flywheel-service/dist ./dist
COPY --from=builder /app/services/flywheel-service/package.json ./
COPY --from=builder /app/services/flywheel-service/node_modules ./node_modules
EXPOSE 8095
CMD ["node", "dist/index.js"]

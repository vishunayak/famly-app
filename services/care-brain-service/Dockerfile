FROM node:22-alpine AS builder
WORKDIR /app
COPY packages/shared ./packages/shared
COPY packages/service-core ./packages/service-core
COPY packages/flywheel-core ./packages/flywheel-core
COPY packages/care-brain ./packages/care-brain
COPY services/care-brain-service ./services/care-brain-service
RUN npm --prefix packages/shared install && npm --prefix packages/shared run build \
 && npm --prefix packages/service-core install && npm --prefix packages/service-core run build \
 && npm --prefix packages/flywheel-core install && npm --prefix packages/flywheel-core run build \
 && npm --prefix packages/care-brain install && npm --prefix packages/care-brain run build \
 && npm --prefix services/care-brain-service install && npm --prefix services/care-brain-service run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8093
COPY --from=builder /app/services/care-brain-service/dist ./dist
COPY --from=builder /app/services/care-brain-service/package.json ./
COPY --from=builder /app/services/care-brain-service/node_modules ./node_modules
EXPOSE 8093
CMD ["node", "dist/index.js"]

FROM node:22-alpine AS builder
WORKDIR /app
COPY packages/shared ./packages/shared
COPY packages/service-core ./packages/service-core
COPY services/family-service ./services/family-service
RUN npm --prefix packages/shared install && npm --prefix packages/shared run build \
 && npm --prefix packages/service-core install && npm --prefix packages/service-core run build \
 && npm --prefix services/family-service install && npm --prefix services/family-service run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8081
COPY --from=builder /app/services/family-service/dist ./dist
COPY --from=builder /app/services/family-service/package.json ./
COPY --from=builder /app/services/family-service/node_modules ./node_modules
EXPOSE 8081
CMD ["node", "dist/index.js"]

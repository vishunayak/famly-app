FROM node:22-alpine AS builder
WORKDIR /app
COPY packages/shared ./packages/shared
COPY packages/service-core ./packages/service-core
COPY services/medical-service ./services/medical-service
RUN npm --prefix packages/shared install && npm --prefix packages/shared run build \
 && npm --prefix packages/service-core install && npm --prefix packages/service-core run build \
 && npm --prefix services/medical-service install && npm --prefix services/medical-service run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8082
COPY --from=builder /app/services/medical-service/dist ./dist
COPY --from=builder /app/services/medical-service/package.json ./
COPY --from=builder /app/services/medical-service/node_modules ./node_modules
EXPOSE 8082
CMD ["node", "dist/index.js"]

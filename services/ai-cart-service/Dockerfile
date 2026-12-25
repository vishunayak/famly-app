FROM node:22-alpine AS builder
WORKDIR /app
COPY packages/shared ./packages/shared
COPY packages/service-core ./packages/service-core
COPY services/ai-cart-service ./services/ai-cart-service
RUN npm --prefix packages/shared install && npm --prefix packages/shared run build \
 && npm --prefix packages/service-core install && npm --prefix packages/service-core run build \
 && npm --prefix services/ai-cart-service install && npm --prefix services/ai-cart-service run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8083
COPY --from=builder /app/services/ai-cart-service/dist ./dist
COPY --from=builder /app/services/ai-cart-service/package.json ./
COPY --from=builder /app/services/ai-cart-service/node_modules ./node_modules
EXPOSE 8083
CMD ["node", "dist/index.js"]

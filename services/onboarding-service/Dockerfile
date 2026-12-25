FROM node:22-alpine AS builder
WORKDIR /app
COPY packages/shared ./packages/shared
COPY packages/service-core ./packages/service-core
COPY services/onboarding-service ./services/onboarding-service
RUN npm --prefix packages/shared install && npm --prefix packages/shared run build \
 && npm --prefix packages/service-core install && npm --prefix packages/service-core run build \
 && npm --prefix services/onboarding-service install && npm --prefix services/onboarding-service run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8085
COPY --from=builder /app/services/onboarding-service/dist ./dist
COPY --from=builder /app/services/onboarding-service/package.json ./
COPY --from=builder /app/services/onboarding-service/node_modules ./node_modules
EXPOSE 8085
CMD ["node", "dist/index.js"]

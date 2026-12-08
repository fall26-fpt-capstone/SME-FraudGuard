FROM node:22-bookworm-slim AS build
ARG APP_PATH
WORKDIR /app
COPY ${APP_PATH}/package.json ${APP_PATH}/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY ${APP_PATH}/ ./
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app /app
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]


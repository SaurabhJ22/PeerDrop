FROM node:24-bookworm-slim AS build
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci --no-audit --no-fund
COPY client/index.html client/vite.config.js ./
COPY client/src ./src
COPY client/public ./public
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app/server
ENV NODE_ENV=production
COPY server/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY server/src ./src
COPY --from=build /app/client/dist /app/client/dist
USER node
EXPOSE 5000
CMD ["node", "src/index.js"]

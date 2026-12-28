FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
COPY prisma prisma
RUN npm ci
COPY apps apps
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && npm prune --omit=dev && chown -R node:node apps/web/.next
ENV NODE_ENV=production
USER node
CMD ["npm","run","web"]

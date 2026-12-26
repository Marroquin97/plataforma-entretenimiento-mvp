FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci
FROM node:22-alpine AS build
WORKDIR /app
ENV DATABASE_URL=postgresql://sandbox:sandbox@db:5432/entretenimiento?schema=public
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate && npm run build
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/server.mjs ./server.mjs
COPY --from=build /app/src/lib/crash-runtime.mjs ./src/lib/crash-runtime.mjs
COPY --from=build /app/src/lib/request-security.mjs ./src/lib/request-security.mjs
COPY --from=build /app/src/lib/rate-limit.mjs ./src/lib/rate-limit.mjs
COPY --from=build /app/src/lib/runtime-secrets.mjs ./src/lib/runtime-secrets.mjs
COPY --from=build /app/public ./public
COPY --from=build /app/prisma ./prisma
EXPOSE 3000
CMD ["node", "server.mjs"]

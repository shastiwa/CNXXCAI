# One image for the pilot and prod services (same image, different env). PostgreSQL build of the schema.
FROM node:22-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Generate the client from the PostgreSQL copy of the schema, then build. (Not `npm run build`: that would
# regenerate the SQLite client.)
RUN node scripts/make-pg-schema.mjs \
 && npx prisma generate --schema prisma/schema.postgres.prisma \
 && npx next build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=build /app /app
USER node
# Cloud Run sets PORT. Database changes run as a separate job (see docs/OPERATIONS.md), never at startup.
CMD ["sh", "-c", "exec npx next start -H 0.0.0.0 -p ${PORT:-8080}"]

# Imagen de producción (Railway, Render, Fly.io, VPS…)
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY scripts ./scripts
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends postgresql-client && rm -rf /var/lib/apt/lists/*
COPY --from=build /app ./
EXPOSE 3000
# Aplica migraciones, crea el administrador y los clientes iniciales (si faltan) y arranca
CMD ["sh", "-c", "npx tsx scripts/migrate.ts && (npx tsx scripts/seed.ts || echo 'Aviso: definí ADMIN_EMAIL y ADMIN_PASSWORD para crear el administrador') && npx next start -p ${PORT:-3000}"]

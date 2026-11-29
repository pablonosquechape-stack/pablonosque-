#!/usr/bin/env bash
# Respaldo completo: base de datos (pg_dump) + archivos (si STORAGE_DRIVER=local).
# Uso: npm run backup   (programarlo diario con cron, ej: 0 3 * * * cd /ruta/app && npm run backup)
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; [ -f .env ] && . ./.env; set +a
DEST="${BACKUP_DIR:-./backups}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"
STAMP="$(TZ=America/Argentina/Buenos_Aires date +%Y-%m-%d_%H%M)"
mkdir -p "$DEST"
echo "→ Base de datos…"
pg_dump --format=custom --no-owner --no-privileges "$DATABASE_URL" -f "$DEST/db_$STAMP.dump"
if [ "${STORAGE_DRIVER:-local}" = "local" ] && [ -d "${STORAGE_DIR:-./storage}" ]; then
  echo "→ Archivos…"
  tar -czf "$DEST/archivos_$STAMP.tar.gz" -C "$(dirname "${STORAGE_DIR:-./storage}")" "$(basename "${STORAGE_DIR:-./storage}")"
else
  echo "• Archivos en S3/Supabase Storage: activá el versionado/backup del bucket en el proveedor."
fi
find "$DEST" -type f \( -name 'db_*.dump' -o -name 'archivos_*.tar.gz' \) -mtime +"$KEEP_DAYS" -delete
echo "✔ Respaldo guardado en $DEST ($STAMP)"

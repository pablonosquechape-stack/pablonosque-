#!/usr/bin/env bash
# Restauración: bash scripts/restore.sh backups/db_FECHA.dump [backups/archivos_FECHA.tar.gz]
# ATENCIÓN: reemplaza los datos actuales de la base indicada en DATABASE_URL.
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; [ -f .env ] && . ./.env; set +a
[ $# -ge 1 ] || { echo "Uso: $0 <db.dump> [archivos.tar.gz]"; exit 1; }
read -r -p "Se van a REEMPLAZAR los datos de $DATABASE_URL. Escribí RESTAURAR para continuar: " ok
[ "$ok" = "RESTAURAR" ] || { echo "Cancelado"; exit 1; }
pg_restore --clean --if-exists --no-owner --no-privileges -d "$DATABASE_URL" "$1"
if [ $# -ge 2 ]; then
  tar -xzf "$2" -C "$(dirname "${STORAGE_DIR:-./storage}")"
fi
echo "✔ Restauración completa"

#!/usr/bin/env bash
set -euo pipefail

BACKUP_FILE="${1:-}"
DB_PATH="${DATABASE_FILE:-./data/bot.sqlite}"

if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
  echo "Uzycie: scripts/restore.sh backups/plik.sqlite.gz" >&2
  exit 1
fi

mkdir -p "$(dirname "$DB_PATH")"
cp "$DB_PATH" "$DB_PATH.before-restore-$(date -u +%Y%m%d-%H%M%S)" 2>/dev/null || true
gzip -dc "$BACKUP_FILE" > "$DB_PATH"
echo "Odtworzono baze do: $DB_PATH"

#!/usr/bin/env bash
set -euo pipefail

DB_PATH="${DATABASE_FILE:-./data/bot.sqlite}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
STAMP="$(date -u +%Y%m%d-%H%M%S)"

mkdir -p "$BACKUP_DIR"
if [ ! -f "$DB_PATH" ]; then
  echo "Baza nie istnieje: $DB_PATH" >&2
  exit 1
fi

sqlite3 "$DB_PATH" ".backup '$BACKUP_DIR/bot-$STAMP.sqlite'"
gzip "$BACKUP_DIR/bot-$STAMP.sqlite"
echo "Utworzono backup: $BACKUP_DIR/bot-$STAMP.sqlite.gz"

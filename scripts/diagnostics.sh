#!/usr/bin/env bash
set -euo pipefail

echo "== System =="
uname -a
echo "== Dysk =="
df -h .
echo "== Pamiec =="
free -h || true
echo "== Docker =="
docker --version || true
docker compose version || true
echo "== Kontenery =="
docker compose ps || true
echo "== Ostatnie logi =="
docker compose logs --tail=80 bot 2>/dev/null | sed -E 's/(token|secret|password)=([^ ]+)/\1=[UKRYTE]/gi' || true
echo "== Ostatni backup =="
ls -1t backups/*.gz 2>/dev/null | head -n 1 || echo "Brak backupow"

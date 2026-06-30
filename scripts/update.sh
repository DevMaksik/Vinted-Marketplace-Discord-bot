#!/usr/bin/env bash
set -euo pipefail

git pull --ff-only
scripts/backup.sh
docker compose build
docker compose run --rm bot npx prisma migrate deploy
docker compose up -d

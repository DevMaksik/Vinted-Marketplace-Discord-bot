#!/usr/bin/env bash
set -euo pipefail

docker compose pull || true
docker compose build
docker compose run --rm bot npx prisma migrate deploy
docker compose up -d
docker compose ps

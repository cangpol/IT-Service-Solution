#!/usr/bin/env bash
# Back up, pull the latest helpdesk code, rebuild and restart only this stack.
# Caddy and the other sites keep running.
#   /opt/upitra/IT-Service-Solution/deploy/update.sh
set -euo pipefail
cd "$(dirname "$0")"

# Skip the backup on the very first run, when there is no database yet.
if docker compose ps --status running -q helpdesk-db | grep -q .; then
  ./backup.sh
fi

git -C .. pull --ff-only origin main
docker compose build helpdesk-api helpdesk-web
docker compose up -d
docker image prune -f
docker compose ps -a

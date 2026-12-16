#!/usr/bin/env bash
# IT Helpdesk backup: PostgreSQL dump + ticket attachments and signatures,
# kept KEEP_DAYS days (default 14). Same folders as the shared backup
# (Website-Baru/deploy/scripts/backup.sh).
#
#   ./backup.sh
#   crontab: 0 3 * * * /opt/upitra/IT-Service-Solution/deploy/backup.sh >> /opt/upitra/backups/backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")"

BACKUP_DIR=${BACKUP_DIR:-/opt/upitra/backups}
KEEP_DAYS=${KEEP_DAYS:-14}
stamp=$(date +%Y%m%d-%H%M%S)

mkdir -p "$BACKUP_DIR/db" "$BACKUP_DIR/uploads"
umask 077   # backups contain personal data: owner-only

echo "[$(date -Is)] helpdesk backup start"

out="$BACKUP_DIR/db/helpdesk_${stamp}.dump"
docker compose exec -T helpdesk-db pg_dump -U helpdesk_user -Fc helpdesk_upitra > "$out.part"
mv "$out.part" "$out"
echo "  db helpdesk -> $out ($(du -h "$out" | cut -f1))"

name=upitra-helpdesk_uploads
if docker volume inspect "$name" >/dev/null 2>&1; then
  out="$BACKUP_DIR/uploads/helpdesk-uploads_${stamp}.tar.gz"
  docker run --rm -v "$name":/data:ro alpine:3 tar czf - -C /data . > "$out.part"
  mv "$out.part" "$out"
  echo "  files uploads -> $out ($(du -h "$out" | cut -f1))"
else
  echo "  skip $name (no such volume)"
fi

media=$(cd .. && pwd)/media
if [ -d "$media" ]; then
  out="$BACKUP_DIR/uploads/helpdesk-media_${stamp}.tar.gz"
  docker run --rm -v "$media":/data:ro alpine:3 tar czf - -C /data . > "$out.part"
  mv "$out.part" "$out"
  echo "  files media -> $out ($(du -h "$out" | cut -f1))"
fi

find "$BACKUP_DIR/db" "$BACKUP_DIR/uploads" -type f -name 'helpdesk*' -mtime +"$KEEP_DAYS" -print -delete

echo "[$(date -Is)] helpdesk backup done"

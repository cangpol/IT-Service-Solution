#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/helpdesk-v2}"
STAMP="$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

# Backup PostgreSQL
pg_dump "${DATABASE_URL:?DATABASE_URL wajib diisi}" -Fc -f "${BACKUP_DIR}/helpdesk_${STAMP}.dump"

# Backup file lampiran
tar -czf "${BACKUP_DIR}/uploads_${STAMP}.tar.gz" -C /opt/helpdesk-v2/backend uploads

# Hapus backup lebih lama dari 30 hari
find "$BACKUP_DIR" -type f -mtime +30 -delete
echo "Backup selesai: ${STAMP}"

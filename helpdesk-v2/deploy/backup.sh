#!/bin/sh
# Backup database + lampiran. Tanpa argumen: tiap 24 jam. "once": sekali lalu keluar.
# shortcut: tersimpan di server yang sama; salin folder backups/ ke penyimpanan lain.
set -u
umask 077
DIR=${BACKUP_DIR:-/backups}
UPLOADS=${UPLOAD_DIR:-/uploads}
KEEP=${BACKUP_KEEP_DAYS:-14}

backup() {
  stamp=$(date +%Y%m%d-%H%M%S)
  # Tulis ke .tmp dulu agar berkas setengah jadi tidak dikira backup utuh.
  pg_dump -Fc -f "$DIR/db-$stamp.dump.tmp" || return 1
  tar -C "$UPLOADS" -czf "$DIR/uploads-$stamp.tar.gz.tmp" . || return 1
  mv "$DIR/db-$stamp.dump.tmp" "$DIR/db-$stamp.dump" || return 1
  mv "$DIR/uploads-$stamp.tar.gz.tmp" "$DIR/uploads-$stamp.tar.gz" || return 1
  # Hapus yang lama hanya setelah backup baru berhasil.
  find "$DIR" \( -name 'db-*' -o -name 'uploads-*' \) -mtime +"$KEEP" -delete
  echo "Backup selesai: $stamp"
}

if [ "${1:-}" = once ]; then backup; exit $?; fi
while :; do
  backup || echo "BACKUP GAGAL" >&2
  sleep 86400
done

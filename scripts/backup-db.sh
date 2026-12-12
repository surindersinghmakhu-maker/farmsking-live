#!/usr/bin/env bash
# FarmsKing Automated Daily PostgreSQL Backup Script (Hostinger VPS)
# Install cron (runs daily at 03:00 AM IST / 21:30 UTC):
#   crontab -e
#   30 21 * * * /bin/bash /var/www/farmsking/scripts/backup-db.sh >> /var/log/farmsking-backup.log 2>&1

set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/farmsking-db}"
ENV_FILE="${ENV_FILE:-/var/www/farmsking/backend/.env}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TIMESTAMP="$(date +%Y-%m-%d_%H%M%S)"
OUT_FILE="${BACKUP_DIR}/farmsking_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}"

if [ ! -f "${ENV_FILE}" ]; then
  echo "[ERROR] Missing env file: ${ENV_FILE}" >&2
  exit 1
fi

# Extract DATABASE_URL safely without executing arbitrary shell code
DATABASE_URL="$(grep -E '^DATABASE_URL=' "${ENV_FILE}" | head -n1 | cut -d'=' -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//")"

if [ -z "${DATABASE_URL}" ]; then
  echo "[ERROR] DATABASE_URL not found in ${ENV_FILE}" >&2
  exit 1
fi

echo "[$(date -Is)] Starting PostgreSQL backup -> ${OUT_FILE}"
pg_dump "${DATABASE_URL}" --no-owner --no-privileges | gzip -9 > "${OUT_FILE}"
chmod 600 "${OUT_FILE}"

# Verify archive is non-empty and valid gzip
gzip -t "${OUT_FILE}"
SIZE_HUMAN="$(du -h "${OUT_FILE}" | cut -f1)"
echo "[$(date -Is)] Backup verified (${SIZE_HUMAN}): ${OUT_FILE}"

# Optional off-server sync via rclone (set RCLONE_REMOTE="gdrive:farmsking-backups" in env)
if [ -n "${RCLONE_REMOTE:-}" ] && command -v rclone >/dev/null 2>&1; then
  echo "[$(date -Is)] Syncing backup off-server to ${RCLONE_REMOTE}..."
  rclone copy "${OUT_FILE}" "${RCLONE_REMOTE}" --quiet
  echo "[$(date -Is)] Off-server sync complete."
fi

# Prune local backups older than RETENTION_DAYS
find "${BACKUP_DIR}" -type f -name "farmsking_*.sql.gz" -mtime +"${RETENTION_DAYS}" -delete
echo "[$(date -Is)] Backup job finished cleanly."

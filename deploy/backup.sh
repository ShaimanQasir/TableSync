#!/usr/bin/env bash
# Consistent database backup (PostgreSQL custom format) into deploy/backups/, while the stack keeps running.
#   bash deploy/backup.sh                    write a new backup, keep the newest 14
#   bash deploy/backup.sh restore FILE       replace the database with a backup (asks first; stop the API during the restore)
# Schedule the first form from cron on the server, and copy deploy/backups/ off the machine.
set -euo pipefail
cd "$(dirname "$0")/.."

env_value() { grep -E "^$1=" .env | head -1 | cut -d= -f2-; }
user="$(env_value POSTGRES_USER)"; db="$(env_value POSTGRES_DB)"
user="${user:-tablesync}"; db="${db:-tablesync}"

if [ "${1:-}" = restore ]; then
  file="${2:?usage: deploy/backup.sh restore FILE}"
  [ -f "$file" ] || { echo "No such file: $file" >&2; exit 1; }
  read -r -p "This REPLACES the database '$db' with $file. Type 'restore' to continue: " answer
  [ "$answer" = restore ] || { echo "Cancelled."; exit 1; }
  docker compose stop api web
  docker compose exec -T db pg_restore -U "$user" -d "$db" --clean --if-exists --no-owner < "$file"
  docker compose start api web
  echo "Restored from $file."
  exit 0
fi

mkdir -p deploy/backups
file="deploy/backups/tablesync-$(date +%Y%m%d-%H%M%S).dump"
docker compose exec -T db pg_dump -U "$user" -d "$db" --format=custom > "$file.partial"
mv "$file.partial" "$file"
echo "Wrote $file ($(du -h "$file" | cut -f1))"
# shellcheck disable=SC2012
ls -1t deploy/backups/*.dump | tail -n +15 | xargs -r rm --

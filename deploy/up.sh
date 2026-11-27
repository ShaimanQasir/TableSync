#!/usr/bin/env bash
# The one command: prepares .env if needed, builds every image, starts the stack, waits until it is healthy and verifies it.
#
#   bash deploy/up.sh                                          local, http://localhost
#   bash deploy/up.sh --url https://tables.example.com         production (HTTPS, automatic certificates)
#   bash deploy/up.sh --demo                                   also load the demo restaurant (not for production)
# Other options are passed to deploy/init-env.sh (--owner-email, --restaurant). Run it again at any time to upgrade.
set -euo pipefail
cd "$(dirname "$0")/.."

demo=false; init_args=()
while [ $# -gt 0 ]; do
  case "$1" in
    --demo) demo=true; shift ;;
    -h|--help) sed -n '2,8p' "$0"; exit 0 ;;
    *) init_args+=("$1"); shift ;;
  esac
done

command -v docker >/dev/null || { echo "Docker is not installed." >&2; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 is required (the 'docker compose' command)." >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo "The Docker daemon is not running (or this user may not use it)." >&2; exit 1; }

bash deploy/init-env.sh "${init_args[@]+"${init_args[@]}"}"

# Versions the web app's offline worker, so phones that installed the app pick up every deployment.
if [ -z "${BUILD_ID:-}" ]; then
  BUILD_ID="$(git rev-parse --short=12 HEAD 2>/dev/null || echo local)"
  # Uncommitted changes (or no git at all) still get an id of their own.
  git diff --quiet HEAD 2>/dev/null || BUILD_ID="$BUILD_ID-$(date +%s)"
  export BUILD_ID
fi

docker compose config -q
docker compose up -d --build --wait --remove-orphans
if [ "$demo" = true ]; then
  # The demo data job runs once and exits, which `up --wait` would report as a failure, so it is its own step.
  docker compose --profile demo up -d --wait mailpit
  docker compose --profile demo run --rm demo-seed
  grep -q '^MAIL_TRANSPORT=smtp' .env || echo "Tip: set MAIL_TRANSPORT=smtp and SMTP_URL=smtp://mailpit:1025 in .env to catch receipts at http://127.0.0.1:8025"
fi
bash deploy/verify.sh
echo
echo "Running at $(grep -E '^PUBLIC_WEB_URL=' .env | cut -d= -f2-)"

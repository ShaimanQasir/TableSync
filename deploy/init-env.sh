#!/usr/bin/env bash
# Creates .env from .env.example with freshly generated secrets. Never overwrites an existing .env (use --force to replace it).
#
#   bash deploy/init-env.sh                                   local, plain HTTP on http://localhost
#   bash deploy/init-env.sh --url http://localhost:8088       local on another port
#   bash deploy/init-env.sh --url https://tables.example.com  production with automatic HTTPS
# Options: --owner-email you@example.com   --restaurant "My Place"   --force
set -euo pipefail
cd "$(dirname "$0")/.."

url="http://localhost"; owner_email="owner@example.com"; restaurant=""; force=false
while [ $# -gt 0 ]; do
  case "$1" in
    --url) url="${2:?--url needs a value}"; shift 2 ;;
    --owner-email) owner_email="${2:?--owner-email needs a value}"; shift 2 ;;
    --restaurant) restaurant="${2:?--restaurant needs a value}"; shift 2 ;;
    --force) force=true; shift ;;
    -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
done

if [ -f .env ] && [ "$force" = false ]; then
  echo ".env already exists: leaving it untouched (use --force to replace it)."
  exit 0
fi

# Random hex: URL-safe, so it can sit inside connection strings.
secret() {
  if command -v openssl >/dev/null 2>&1; then openssl rand -hex "$1"; else head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; fi
}

case "$url" in
  https://*)
    host="${url#https://}"; host="${host%%/*}"
    [ -n "$host" ] && [ "${host#*:}" = "$host" ] || { echo "Use a plain domain for HTTPS, without a port: https://tables.example.com" >&2; exit 2; }
    site="$host"; secure=true; http_port=80; https_port=443 ;;
  http://*)
    host="${url#http://}"; host="${host%%/*}"
    # Plain HTTP never listens on the HTTPS port, so keep it off 443 (often taken on a developer machine).
    site=":80"; secure=false; https_port=8443
    [ "${host#*:}" != "$host" ] && http_port="${host##*:}" || http_port=80 ;;
  *) echo "--url must start with http:// or https://" >&2; exit 2 ;;
esac
url="${url%/}"

owner_password="$(secret 12)"

# Replace "KEY=anything" with "KEY=value" in .env (the value contains no characters special to sed: hex, URLs, plain words).
set_var() { sed -i.bak "s|^$1=.*|$1=$2|" .env && rm -f .env.bak; }

cp .env.example .env
chmod 600 .env
set_var PUBLIC_WEB_URL "$url"
set_var SITE_ADDRESS "$site"
set_var HTTP_PORT "$http_port"
set_var HTTPS_PORT "$https_port"
set_var COOKIE_SECURE "$secure"
set_var POSTGRES_PASSWORD "$(secret 24)"
set_var REDIS_PASSWORD "$(secret 24)"
set_var JWT_ACCESS_SECRET "$(secret 32)"
set_var JWT_GUEST_SECRET "$(secret 32)"
set_var REFRESH_TOKEN_PEPPER "$(secret 32)"
set_var BOOTSTRAP_OWNER_EMAIL "$owner_email"
set_var BOOTSTRAP_OWNER_PASSWORD "$owner_password"
[ -z "$restaurant" ] || set_var BOOTSTRAP_RESTAURANT_NAME "$restaurant"

echo "Created .env (readable only by you) with new random secrets."
echo "  Address        $url"
echo "  Owner sign-in  $owner_email  /  $owner_password   (shown once: change it in the app, then delete BOOTSTRAP_OWNER_PASSWORD from .env)"

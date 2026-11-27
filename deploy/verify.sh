#!/usr/bin/env bash
# Checks a running stack end to end and exits non-zero on the first kind of failure it cannot excuse:
#   1. every image the compose file needs exists locally
#   2. every service is running and healthy (one-shot jobs finished successfully)
#   3. the public address answers: web page, API health, reference data (proves migrations and bootstrap ran), WebSocket upgrade,
#      and the owner can sign in (when the bootstrap password is still in .env)
set -uo pipefail
cd "$(dirname "$0")/.."

compose() { docker compose "$@"; }
failures=0
ok()   { printf '  \033[32mOK\033[0m   %s\n' "$1"; }
bad()  { printf '  \033[31mFAIL\033[0m %s\n' "$1"; failures=$((failures + 1)); }
note() { printf '  \033[33mskip\033[0m %s\n' "$1"; }
env_value() { grep -E "^$1=" .env 2>/dev/null | head -1 | cut -d= -f2-; }

echo "Images"
while IFS= read -r image; do
  if docker image inspect "$image" >/dev/null 2>&1; then ok "$image"; else bad "$image is not present"; fi
done < <(compose config --images | sort -u)

echo "Services"
for service in $(compose config --services); do
  id="$(compose ps -a -q "$service" | head -1)"
  [ -n "$id" ] || { bad "$service has no container"; continue; }
  state="$(docker inspect -f '{{.State.Status}}' "$id")"
  health="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$id")"
  exit_code="$(docker inspect -f '{{.State.ExitCode}}' "$id")"
  restarts="$(docker inspect -f '{{.RestartCount}}' "$id")"
  if [ "$state" = exited ] && [ "$exit_code" = 0 ]; then ok "$service finished successfully (one-shot job)"
  elif [ "$state" = running ] && { [ "$health" = healthy ] || [ "$health" = none ]; }; then ok "$service is running (health: $health, restarts: $restarts)"
  else bad "$service is $state (health: $health, exit code: $exit_code)"; fi
done

echo "Public address"
site="$(env_value SITE_ADDRESS)"; public_url="$(env_value PUBLIC_WEB_URL)"; http_port="$(env_value HTTP_PORT)"; https_port="$(env_value HTTPS_PORT)"
if [ -n "$site" ] && [ "$site" != ":80" ]; then
  # A real domain: ask this machine directly, whatever DNS says yet, and accept a certificate still being issued.
  base="https://$site"; curl_opts=(-k --resolve "$site:${https_port:-443}:127.0.0.1")
else
  base="http://localhost:${http_port:-80}"; curl_opts=()
fi
get() { curl -sS --max-time 10 "${curl_opts[@]}" "$@"; }

[ "$(get -o /dev/null -w '%{http_code}' "$base/login" 2>/dev/null)" = 200 ] && ok "web app answers at $base" || bad "web app does not answer at $base"
manifest="$(get "$base/manifest.webmanifest" 2>/dev/null)"; worker="$(get -D - -o /dev/null "$base/sw.js" 2>/dev/null)"
case "$manifest$worker" in *'"start_url"'*[Cc]ache-[Cc]ontrol:\ no-cache*) ok "the app is installable and its offline worker is served uncached" ;; *) bad "app manifest or offline worker missing" ;; esac
ready="$(get "$base/health/ready" 2>/dev/null)"
case "$ready" in *'"database":"up"'*'"redis":"up"'*) ok "API is ready (database and Redis up)" ;; *) bad "API readiness failed: ${ready:-no answer}" ;; esac
reference="$(get "$base/v1/reference" 2>/dev/null)"
case "$reference" in *PEANUT*) ok "reference data is loaded (migrations and bootstrap ran)" ;; *) bad "reference data is missing" ;; esac
upgrade="$(get -D - -o /dev/null --max-time 4 -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' "$base/socket.io/?EIO=4&transport=websocket" 2>/dev/null | head -1)"
case "$upgrade" in *101*) ok "realtime WebSocket upgrade works through the proxy" ;; *) bad "WebSocket upgrade failed: ${upgrade:-no answer}" ;; esac

email="$(env_value BOOTSTRAP_OWNER_EMAIL)"; password="$(env_value BOOTSTRAP_OWNER_PASSWORD)"
if [ -n "$email" ] && [ -n "$password" ]; then
  login="$(get -X POST -H 'Content-Type: application/json' -H 'X-Client-Platform: web' -d "{\"email\":\"$email\",\"password\":\"$password\"}" "$base/v1/auth/login" 2>/dev/null)"
  case "$login" in
    *'"success":true'*) ok "owner can sign in" ;;
    *'"status":401'*) note "owner password in .env no longer matches (it was changed in the app)" ;;
    *) bad "owner sign-in failed: $(printf '%s' "$login" | head -c 160)" ;;
  esac
else
  note "owner sign-in check (no BOOTSTRAP_OWNER_PASSWORD in .env)"
fi

echo
if [ "$failures" -eq 0 ]; then printf '\033[32mAll checks passed.\033[0m\n'; else printf '\033[31m%d check(s) failed.\033[0m See: docker compose logs --tail 80\n' "$failures"; exit 1; fi

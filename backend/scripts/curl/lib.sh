#!/usr/bin/env bash
# Shared helpers for the curl API tests. Source this file from every test script.
#   req METHOD PATH [json]   -> sets STATUS, BODY, HEADERS_FILE
#   as NAME                  -> use the cached staff token of a demo user (owner, manager, waiter, kitchen, other)
#   expect_* / summary       -> assertions with a final pass/fail report

BASE="${BASE:-http://localhost:3001}"
DB_NAME="${DB_NAME:-tablesync}"   # the database the API under test uses (for the few checks made directly in SQL)
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RUN_DIR="${CURL_RUN_DIR:-$(mktemp -d)}"
mkdir -p "$RUN_DIR/tokens"
PASSWORD='Passw0rd!2026'
T=""            # bearer token used by req
PASS=0; FAIL=0; STATUS=""; BODY=""; HEADERS_FILE="$RUN_DIR/headers.$$"

uuid() { node -e "console.log(crypto.randomUUID())"; }
jv() { printf '%s' "$BODY" | node "$HERE/jq.mjs" "$1"; }          # value at a JSON path of the last response
jv_of() { printf '%s' "$1" | node "$HERE/jq.mjs" "$2"; }          # value at a JSON path of any string

req() {
  local method="$1" path="$2" data="${3:-}"; shift 3 2>/dev/null || shift $#
  rm -f "$RUN_DIR/body.$$"   # curl leaves the file untouched on a bodiless 304
  local args=(-s -o "$RUN_DIR/body.$$" -D "$HEADERS_FILE" -w '%{http_code}' -X "$method" "$BASE$path")
  [ -n "$T" ] && args+=(-H "Authorization: Bearer $T")
  if [ -n "$data" ]; then
    [[ " $* " == *"Content-Type"* ]] || args+=(-H 'Content-Type: application/json')
    args+=(--data-binary "$data")
  fi
  args+=("$@")
  STATUS=$(curl "${args[@]}")
  BODY=$(cat "$RUN_DIR/body.$$" 2>/dev/null)
  check_envelope "$method $path"
}

# Every API response (except a bodiless 304) must be {status, success, message, data}: status equal to the HTTP status,
# success true exactly when status < 400, a one-line message, and data present. Violations are logged and fail the suite.
ENVELOPE_BAD="$RUN_DIR/envelope.$$.bad"; ENVELOPE_CHECKED=0
ENVELOPE_PATTERN='^\{"status":([0-9]+),"success":(true|false),"message":"([^"\\]|\\.)*","data":.*\}$'
check_envelope() {
  [ "$STATUS" = 304 ] && return 0           # bodiless by HTTP rules
  [ "${1%% *}" = OPTIONS ] && return 0       # CORS preflight is answered by the CORS layer, not the API
  ENVELOPE_CHECKED=$((ENVELOPE_CHECKED+1))
  if [[ "$BODY" =~ $ENVELOPE_PATTERN ]] && [ "${BASH_REMATCH[1]}" = "$STATUS" ] &&
     { { [ "$STATUS" -lt 400 ] && [ "${BASH_REMATCH[2]}" = true ]; } || { [ "$STATUS" -ge 400 ] && [ "${BASH_REMATCH[2]}" = false ]; }; }; then
    local message=${BODY#*\"message\":\"}; message=${message%%\",\"data\":*}
    [[ "$message" != *'\n'* && ${#message} -ge 3 && ${#message} -le 200 ]] && return 0   # one short line
  fi
  echo "$1 -> HTTP $STATUS ${BODY:0:120}" >> "$ENVELOPE_BAD"
}
header() { grep -i "^$1:" "$HEADERS_FILE" | head -1 | sed -E "s/^[^:]+: *//" | tr -d '\r'; }

# Authentication ---------------------------------------------------------------
login_email() {
  local file="$RUN_DIR/tokens/$1"
  if [ -f "$file" ] && [ -z "$(find "$file" -mmin +10 2>/dev/null)" ]; then cat "$file"; return; fi
  local saved="$T"; T=""
  req POST /v1/auth/login "{\"email\":\"$1\",\"password\":\"$PASSWORD\"}"
  T="$saved"
  [ "$STATUS" = "200" ] || { echo "login failed for $1: $STATUS $BODY" >&2; exit 2; }
  jv .accessToken | tee "$file"
}
as() {
  case "$1" in
    owner|manager|waiter|kitchen) T=$(login_email "$1@democafe.test") ;;
    other) T=$(login_email "owner@otherbistro.test") ;;
    none) T="" ;;
    *) T="$1" ;;
  esac
}

# Assertions -------------------------------------------------------------------
pass() { PASS=$((PASS+1)); printf '  \033[32mPASS\033[0m %s\n' "$1"; }
fail() { FAIL=$((FAIL+1)); printf '  \033[31mFAIL\033[0m %s\n         %s\n' "$1" "$2"; }
section() { printf '\n\033[1m%s\033[0m\n' "$1"; }

expect_status() { [ "$STATUS" = "$1" ] && pass "$2 ($1)" || fail "$2" "expected HTTP $1, got $STATUS: ${BODY:0:300}"; }
expect_json() { local got; got=$(jv "$1"); [ "$got" = "$2" ] && pass "$3" || fail "$3" "expected $1 = '$2', got '$got'"; }
expect_json_match() { local got; got=$(jv "$1"); [[ "$got" =~ $2 ]] && pass "$3" || fail "$3" "expected $1 to match /$2/, got '$got'"; }
expect_code() { expect_header x-error-code "^$1\$" "$2 -> error code $1"; }
expect_header() { local got; got=$(header "$1"); [[ "$got" =~ $2 ]] && pass "$3" || fail "$3" "expected header $1 ~ /$2/, got '$got'"; }
expect_body_lacks() { [[ "$BODY" == *"$1"* ]] && fail "$2" "response unexpectedly contains '$1'" || pass "$2"; }
expect_body_has() { [[ "$BODY" == *"$1"* ]] && pass "$2" || fail "$2" "response lacks '$1': ${BODY:0:200}"; }
expect_eq() { [ "$1" = "$2" ] && pass "$3" || fail "$3" "expected '$2', got '$1'"; }
expect_le() { [ "$1" -le "$2" ] 2>/dev/null && pass "$3 ($1 <= $2)" || fail "$3" "expected $1 <= $2"; }

# HTTP status of one request, CR-free (curl on Windows writes CRLF with -w '\n').
status_of() { local method="$1" path="$2" token="$3" data="${4:-}"
  curl -s -o /dev/null -w '%{http_code}' -X "$method" "$BASE$path" -H "Authorization: Bearer $token" ${data:+-H 'Content-Type: application/json' -d "$data"}; }

# Fires N identical requests at once; prints the sorted list of status codes.
parallel() {
  local n="$1" method="$2" path="$3" data="$4"; shift 4
  local dir="$RUN_DIR/par.$$"; rm -rf "$dir"; mkdir -p "$dir"
  for i in $(seq 1 "$n"); do
    ( curl -s -o "$dir/body.$i" -w '%{http_code}' -X "$method" "$BASE$path" -H "Authorization: Bearer $T" \
        -H 'Content-Type: application/json' "$@" ${data:+-d "$data"} > "$dir/status.$i" ) &
  done
  wait
  for f in "$dir"/status.*; do cat "$f"; echo; done | sort | uniq -c | awk '{printf "%sx%s ", $1, $2}'
}

summary() {
  if [ -s "$ENVELOPE_BAD" ]; then
    FAIL=$((FAIL+1)); printf '  \033[31mFAIL\033[0m %d responses broke the {status, success, message, data} format:\n' "$(wc -l < "$ENVELOPE_BAD")"
    head -5 "$ENVELOPE_BAD" | sed 's/^/         /'
  else
    PASS=$((PASS+1)); printf '  \033[32mPASS\033[0m all %d responses used the {status, success, message, data} envelope\n' "$ENVELOPE_CHECKED"
  fi
  printf '\n\033[1mResult: %d passed, %d failed\033[0m\n' "$PASS" "$FAIL"
  [ "$FAIL" -eq 0 ]
}

# Demo data lookups (ids come from the API so the tests also prove the read endpoints) -------------
load_demo_ids() {
  as owner
  req GET /v1/auth/me;                       RESTAURANT=$(jv .memberships[0].restaurant.id)
  req GET "/v1/restaurants/$RESTAURANT/branches"
  CLIFTON=$(printf '%s' "$BODY" | node -e "const b=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(b.find(x=>x.name==='Clifton').id)")
  EXPRESS=$(printf '%s' "$BODY" | node -e "const b=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(b.find(x=>x.name==='Express Counter').id)")
  req GET "/v1/branches/$CLIFTON/floor"
  table_id() { printf '%s' "$BODY" | node -e "const f=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(f.areas.flatMap(a=>a.tables).find(t=>t.label==='$1').id)"; }
  TABLE_T1=$(table_id T1); TABLE_T2=$(table_id T2); TABLE_T3=$(table_id T3); TABLE_T4=$(table_id T4); TABLE_T5=$(table_id T5); TABLE_T6=$(table_id T6)
  req GET "/v1/restaurants/$RESTAURANT/dishes"
  dish_id() { printf '%s' "$BODY" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(d.find(x=>x.translations.some(t=>t.name==='$1')).id)"; }
  DISH_KARAHI=$(dish_id 'Chicken Karahi'); DISH_KABAB=$(dish_id 'Seekh Kabab'); DISH_NAAN=$(dish_id 'Garlic Naan')
  DISH_PEANUT=$(dish_id 'Peanut Chaat'); DISH_LEMONADE=$(dish_id 'Mint Lemonade'); DISH_BIRYANI=$(dish_id 'Chicken Biryani')
  DISH_SAUSAGE=$(dish_id 'Sausage and Eggs'); DISH_SALAD=$(dish_id 'Garden Salad'); DISH_KHEER=$(dish_id 'Kheer')
  export RESTAURANT CLIFTON EXPRESS TABLE_T1 TABLE_T2 TABLE_T3 TABLE_T4 TABLE_T5 TABLE_T6
  export DISH_KARAHI DISH_KABAB DISH_NAAN DISH_PEANUT DISH_LEMONADE DISH_BIRYANI DISH_SAUSAGE DISH_SALAD DISH_KHEER
}

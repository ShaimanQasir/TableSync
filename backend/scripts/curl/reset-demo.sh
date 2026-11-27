#!/usr/bin/env bash
# Returns the demo restaurant to its seeded baseline so suites never inherit leftovers from an interrupted run:
#  - closes every open table session (rejecting payments nobody confirmed) and resolves open calls, directly in the dev database
#  - archives throwaway tables and test menu items created by the suites, through the public API
# Development only: it talks to the local Docker database.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$HERE/lib.sh"

docker exec tablesync-db-1 psql -U tablesync -d "$DB_NAME" -q -c "
  UPDATE payments SET failed_at = now(), failure_reason = 'test cleanup' WHERE confirmed_at IS NULL AND failed_at IS NULL;
  UPDATE staff_calls SET resolved_at = now() WHERE resolved_at IS NULL;
  UPDATE table_sessions SET closed_at = now() WHERE closed_at IS NULL;
  UPDATE dining_tables SET archived_at = now() WHERE archived_at IS NULL AND label ~ '^[BRS][0-9]{5,}\$';" >/dev/null || echo "reset-demo: could not reach the database container" >&2

as manager
req GET /v1/auth/me; RESTAURANT=$(jv .memberships[0].restaurant.id)
list_ids() { # list endpoint, JS predicate over each item (x)
  req GET "$1"; printf '%s' "$BODY" | node -e "console.log(JSON.parse(require('fs').readFileSync(0,'utf8')).data.filter(x=>$2).map(x=>x.id).join(' '))"; }
for id in $(list_ids "/v1/restaurants/$RESTAURANT/dishes" "x.translations.some(t=>/^(Bulk|Test) dish/.test(t.name))"); do status_of DELETE "/v1/dishes/$id" "$T" >/dev/null; done
for id in $(list_ids "/v1/restaurants/$RESTAURANT/ingredients" "x.translations.some(t=>/^(Bulk [0-9]|Test oil|English only)/.test(t.name))"); do status_of DELETE "/v1/ingredients/$id" "$T" >/dev/null; done
echo "demo data reset"

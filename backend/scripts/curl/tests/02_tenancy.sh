#!/usr/bin/env bash
source "$(dirname "$0")/../lib.sh"
load_demo_ids
SUFFIX=$RANDOM$RANDOM

section "Restaurant: who may read and change it"
as waiter;  req GET "/v1/restaurants/$RESTAURANT"; expect_status 200 "waiter can read"; expect_json .slug demo-cafe "slug"
expect_json .localeCodes '["en","ur"]' "locales listed"; [ "$(jv .branches.length)" -ge 2 ] && pass "branches included" || fail "branches included" "$(jv .branches.length)"
req PATCH "/v1/restaurants/$RESTAURANT" '{"name":"Hacked"}'; expect_status 403 "waiter cannot rename"; expect_code FORBIDDEN "waiter cannot rename"
as manager; req PATCH "/v1/restaurants/$RESTAURANT" '{"name":"Hacked"}'; expect_status 403 "manager cannot rename"
as owner;   req PATCH "/v1/restaurants/$RESTAURANT" '{"name":"Demo Cafe Renamed"}'; expect_status 200 "owner renames"; expect_json .name "Demo Cafe Renamed" "new name"
req PATCH "/v1/restaurants/$RESTAURANT" '{"name":"Demo Cafe"}'; expect_status 200 "restore name"
req PATCH "/v1/restaurants/$RESTAURANT" '{"name":""}'; expect_status 400 "empty name rejected"
req PATCH "/v1/restaurants/$RESTAURANT" '{"slug":"x"}'; expect_status 400 "slug cannot be changed (unknown field)"

section "Tenant isolation: another restaurant's owner sees 404, never 403"
as other
req GET "/v1/restaurants/$RESTAURANT";               expect_status 404 "read foreign restaurant"
req GET "/v1/restaurants/$RESTAURANT/branches";      expect_status 404 "list foreign branches"
req GET "/v1/branches/$CLIFTON";                     expect_status 404 "read foreign branch"
req PATCH "/v1/branches/$CLIFTON" '{"taxRateBp":1}'; expect_status 404 "update foreign branch"
req GET "/v1/restaurants/$RESTAURANT/members";       expect_status 404 "list foreign members"
req GET "/v1/restaurants/$RESTAURANT/audit";         expect_status 404 "read foreign audit log"
req GET "/v1/branches/$CLIFTON/floor";               expect_status 404 "read foreign floor"
req GET "/v1/dishes/$DISH_KARAHI";                   expect_status 404 "read foreign dish"
req PUT "/v1/branches/$CLIFTON/stockouts/$DISH_KARAHI"; expect_status 404 "sold-out a foreign dish"
req POST "/v1/tables/$TABLE_T1/sessions";            expect_status 404 "open a foreign table"
expect_body_lacks "Demo Cafe" "error does not leak the restaurant name"

section "Branches"
as manager
req PATCH "/v1/branches/$CLIFTON" '{"taxRateBp":1700,"serviceChargeBp":600}'; expect_status 200 "manager updates rates"; expect_json .taxRateBp 1700 "rate saved"
req PATCH "/v1/branches/$CLIFTON" '{"taxRateBp":1600,"serviceChargeBp":500}'; expect_status 200 "restore rates"
req PATCH "/v1/branches/$CLIFTON" '{"taxRateBp":20000}'; expect_status 400 "tax above 100 percent"
req PATCH "/v1/branches/$CLIFTON" '{"wifiSsid":"only-name"}'; expect_status 400 "Wi-Fi name without password"
req PATCH "/v1/branches/$CLIFTON" '{"timezone":"Mars/Olympus"}'; expect_status 400 "invalid time zone"
req PATCH "/v1/branches/$CLIFTON" '{}'; expect_status 400 "empty update"
req PATCH "/v1/branches/$CLIFTON" '{"restaurantId":"'"$(uuid)"'"}'; expect_status 400 "cannot move a branch to another restaurant"
as waiter;  req PATCH "/v1/branches/$CLIFTON" '{"taxRateBp":1}'; expect_status 403 "waiter cannot update"
as manager; req POST "/v1/restaurants/$RESTAURANT/branches" '{"name":"Nope"}'; expect_status 403 "manager cannot create a branch"
as owner;   req POST "/v1/restaurants/$RESTAURANT/branches" "{\"name\":\"Pop-up $SUFFIX\",\"taxRateBp\":1600}"; expect_status 201 "owner creates a branch"
expect_json .timezone Asia/Karachi "timezone defaulted"; expect_json .autoApproveOrders false "auto-approve defaults to off"
req POST "/v1/restaurants/$RESTAURANT/branches" '{"name":"Clifton"}'; expect_status 409 "duplicate branch name"

section "Languages"
as manager
req POST "/v1/restaurants/$RESTAURANT/ingredients" "{\"translations\":[{\"locale\":\"en\",\"name\":\"English only $SUFFIX\"}]}"; EN_ONLY=$(jv .id)
req PUT "/v1/restaurants/$RESTAURANT/locales" '{"localeCodes":["en","ur"],"defaultLocaleCode":"ur"}'; expect_status 409 "default cannot change while an item lacks that translation"; expect_json_match '[0].missing.ingredients' '^[1-9]' "the response counts what is missing"
req DELETE "/v1/ingredients/$EN_ONLY" >/dev/null
req PUT "/v1/restaurants/$RESTAURANT/locales" '{"localeCodes":["en","ur"],"defaultLocaleCode":"ur"}'; expect_status 200 "switch default to Urdu once everything is translated"; expect_json .defaultLocaleCode ur "default is Urdu"
req PUT "/v1/restaurants/$RESTAURANT/locales" '{"localeCodes":["en","ur"],"defaultLocaleCode":"en"}'; expect_status 200 "switch back"
req PUT "/v1/restaurants/$RESTAURANT/locales" '{"localeCodes":["en","zz"],"defaultLocaleCode":"en"}'; expect_status 422 "unknown locale"; expect_code UNKNOWN_REFERENCE "unknown locale"
req PUT "/v1/restaurants/$RESTAURANT/locales" '{"localeCodes":["en"],"defaultLocaleCode":"ur"}'; expect_status 400 "default must be in the list"
req PUT "/v1/restaurants/$RESTAURANT/locales" '{"localeCodes":["en","en"],"defaultLocaleCode":"en"}'; expect_status 400 "duplicate locales"

section "Staff accounts"
NEW="cook-$SUFFIX@democafe.test"
as waiter;  req GET "/v1/restaurants/$RESTAURANT/members"; expect_status 403 "waiter cannot list staff"
as manager
req GET "/v1/restaurants/$RESTAURANT/members"; expect_status 200 "manager lists staff"; expect_body_lacks passwordHash "no hashes in the list"
req POST "/v1/restaurants/$RESTAURANT/members" "{\"email\":\"$NEW\",\"fullName\":\"New Cook\",\"password\":\"Sup3rSecret!pw\",\"role\":\"KITCHEN\"}"
expect_status 201 "manager adds a kitchen account"; expect_json .role KITCHEN "role"; NEW_ID=$(jv .userId)
req POST "/v1/restaurants/$RESTAURANT/members" "{\"email\":\"$NEW\",\"fullName\":\"New Cook\",\"password\":\"Sup3rSecret!pw\",\"role\":\"KITCHEN\"}"; expect_status 409 "already a member"
req POST "/v1/restaurants/$RESTAURANT/members" "{\"email\":\"boss-$SUFFIX@democafe.test\",\"fullName\":\"Boss\",\"password\":\"Sup3rSecret!pw\",\"role\":\"OWNER\"}"; expect_status 403 "manager cannot create an owner"
req POST "/v1/restaurants/$RESTAURANT/members" "{\"email\":\"weak-$SUFFIX@democafe.test\",\"fullName\":\"Weak\",\"password\":\"short\",\"role\":\"WAITER\"}"; expect_status 400 "weak password"
req POST "/v1/restaurants/$RESTAURANT/members" "{\"email\":\"bad-$SUFFIX@democafe.test\",\"fullName\":\"X\",\"password\":\"Sup3rSecret!pw\",\"role\":\"CHEF\"}"; expect_status 400 "unknown role"
req PATCH "/v1/restaurants/$RESTAURANT/members/$NEW_ID" '{"role":"WAITER"}'; expect_status 200 "manager changes kitchen to waiter"; expect_json .role WAITER "role updated"
req PATCH "/v1/restaurants/$RESTAURANT/members/$NEW_ID" '{"role":"MANAGER"}'; expect_status 403 "manager cannot promote to manager"
as other; req PATCH "/v1/restaurants/$RESTAURANT/members/$NEW_ID" '{"role":"WAITER"}'; expect_status 404 "foreign owner cannot change roles"

section "Membership changes take effect immediately (Redis principal cache invalidated)"
T=$(printf '%s' "$(curl -s -X POST "$BASE/v1/auth/login" -H 'Content-Type: application/json' -d "{\"email\":\"$NEW\",\"password\":\"Sup3rSecret!pw\"}")" | node "$HERE/jq.mjs" .accessToken)
req GET "/v1/restaurants/$RESTAURANT"; expect_status 200 "new staff member can use the restaurant"
as owner; req DELETE "/v1/restaurants/$RESTAURANT/members/$NEW_ID"; expect_status 200 "owner removes the member"
T=$(printf '%s' "$(curl -s -X POST "$BASE/v1/auth/login" -H 'Content-Type: application/json' -d "{\"email\":\"$NEW\",\"password\":\"Sup3rSecret!pw\"}")" | node "$HERE/jq.mjs" .accessToken)
req GET "/v1/restaurants/$RESTAURANT"; expect_status 403 "removed member loses access at once (cache invalidated)"
as owner; req DELETE "/v1/restaurants/$RESTAURANT/members/$NEW_ID"; expect_status 404 "removing twice"

section "A restaurant always keeps an owner (row-locked check)"
OWNER_ID=$(jv_of "$(curl -s "$BASE/v1/auth/me" -H "Authorization: Bearer $T")" .id)
as owner; req GET /v1/auth/me; OWNER_ID=$(jv .id)
req PATCH "/v1/restaurants/$RESTAURANT/members/$OWNER_ID" '{"role":"MANAGER"}'; expect_status 409 "sole owner cannot demote themselves"; expect_code LAST_OWNER "sole owner"
req DELETE "/v1/restaurants/$RESTAURANT/members/$OWNER_ID"; expect_status 409 "sole owner cannot be removed"; expect_code LAST_OWNER "removal"
CO="co-owner-$SUFFIX@democafe.test"
req POST "/v1/restaurants/$RESTAURANT/members" "{\"email\":\"$CO\",\"fullName\":\"Co Owner\",\"password\":\"Sup3rSecret!pw\",\"role\":\"OWNER\"}"; expect_status 201 "owner adds a second owner"; CO_ID=$(jv .userId)
CO_TOKEN=$(printf '%s' "$(curl -s -X POST "$BASE/v1/auth/login" -H 'Content-Type: application/json' -d "{\"email\":\"$CO\",\"password\":\"Sup3rSecret!pw\"}")" | node "$HERE/jq.mjs" .accessToken)
OWNER_TOKEN="$T"
# Both owners try to demote each other at the same moment: the lock lets exactly one win.
( curl -s -o "$RUN_DIR/r1" -w '%{http_code}' -X PATCH "$BASE/v1/restaurants/$RESTAURANT/members/$CO_ID" -H "Authorization: Bearer $OWNER_TOKEN" -H 'Content-Type: application/json' -d '{"role":"MANAGER"}' > "$RUN_DIR/s1" ) &
( curl -s -o "$RUN_DIR/r2" -w '%{http_code}' -X PATCH "$BASE/v1/restaurants/$RESTAURANT/members/$OWNER_ID" -H "Authorization: Bearer $CO_TOKEN" -H 'Content-Type: application/json' -d '{"role":"MANAGER"}' > "$RUN_DIR/s2" ) &
wait
outcome="$(cat "$RUN_DIR/s1")/$(cat "$RUN_DIR/s2")"; echo "         outcomes: $outcome"
[[ "$outcome" == "200/409" || "$outcome" == "409/200" ]] && pass "exactly one demotion wins, the other gets LAST_OWNER" || fail "mutual demotion race" "$outcome"
# Put the demo data back: make the seeded owner an owner again if they lost the race, then remove the co-owner.
as owner
req GET "/v1/restaurants/$RESTAURANT/members"
if [ "$(printf '%s' "$BODY" | node -e "const m=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(m.find(x=>x.userId==='$OWNER_ID').role)")" != "OWNER" ]; then
  T="$CO_TOKEN"; req PATCH "/v1/restaurants/$RESTAURANT/members/$OWNER_ID" '{"role":"OWNER"}'; expect_status 200 "co-owner restores the seeded owner"; as owner
  req DELETE "/v1/restaurants/$RESTAURANT/members/$CO_ID"; expect_status 200 "seeded owner removes the co-owner"
else
  req DELETE "/v1/restaurants/$RESTAURANT/members/$CO_ID"; expect_status 200 "co-owner removed"
fi
as owner; req GET /v1/auth/me; expect_json .memberships[0].role OWNER "seeded owner is an owner again"

section "Audit log"
as manager; req GET "/v1/restaurants/$RESTAURANT/audit?limit=3"; expect_status 200 "manager reads audit"; expect_json .items.length 3 "page size honoured"
expect_json_match .nextCursor '.{10,}' "next cursor present"; C=$(jv .nextCursor); FIRST=$(jv .items[0].id)
req GET "/v1/restaurants/$RESTAURANT/audit?limit=3&cursor=$C"; expect_status 200 "second page"
[ "$(jv .items[0].id)" != "$FIRST" ] && pass "pages do not overlap" || fail "pages do not overlap" "same first id"
req GET "/v1/restaurants/$RESTAURANT/audit?entityType=user&limit=50"; expect_status 200 "filter by entity type"; expect_body_has member. "member changes are audited"
as waiter; req GET "/v1/restaurants/$RESTAURANT/audit"; expect_status 403 "waiter cannot read audit"

summary

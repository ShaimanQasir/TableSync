#!/usr/bin/env bash
source "$(dirname "$0")/../lib.sh"
load_demo_ids
MENU="/v1/public/menu/demo-cafe?branchId=$CLIFTON"
floor_status() { as waiter; req GET "/v1/branches/$CLIFTON/floor"
  printf '%s' "$BODY" | node -e "const f=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(f.areas.flatMap(a=>a.tables).find(x=>x.label==='$1').status)"; }
close_if_open() { as waiter; req GET "/v1/branches/$CLIFTON/floor"
  local sid; sid=$(printf '%s' "$BODY" | node -e "const f=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(f.areas.flatMap(a=>a.tables).find(x=>x.label==='$1').sessionId||'')")
  [ -n "$sid" ] && status_of POST "/v1/sessions/$sid/close" "$T" >/dev/null; return 0; }
open_and_join() { # tableId qr name [extra-json-fields]
  as waiter; req POST "/v1/tables/$1/sessions"; SESS=$(jv .id); CODE=$(jv .joinCode)
  as none; req POST /v1/public/sessions/join "{\"qrToken\":\"$2\",\"joinCode\":\"$CODE\",\"deviceUuid\":\"$(uuid)\",\"displayName\":\"$3\"${4:+,$4}}"
  GTOKEN=$(jv .token); GID=$(jv .guest.id)
}
join_more() { as none; req POST /v1/public/sessions/join "{\"qrToken\":\"$1\",\"joinCode\":\"$CODE\",\"deviceUuid\":\"$(uuid)\",\"displayName\":\"$2\"}"; GTOKEN2=$(jv .token); GID2=$(jv .guest.id); }
one() { echo "[{\"dishId\":\"$1\",\"quantity\":${2:-1}}]"; }
order() { echo "{\"clientUuid\":\"$(uuid)\",\"items\":$1}"; }
ingredient_of() { req GET "$MENU"
  printf '%s' "$BODY" | node -e "const m=JSON.parse(require('fs').readFileSync(0,'utf8')).data;const d=m.categories.flatMap(c=>c.dishes).find(x=>x.name==='$1');console.log(d.ingredients.find(i=>i.name==='$2').$3)"; }
race() { # two background status codes -> sorted, space separated   usage: race "$(status_of ...)" is not possible, so callers write files
  printf '%s\n%s\n' "$(cat "$1")" "$(cat "$2")" | sort | tr '\n' ' '; }

close_if_open T4
as none
KABAB_ONION=$(ingredient_of "Seekh Kabab" "Onion" id); KARAHI_CHICKEN=$(ingredient_of "Chicken Karahi" "Chicken" id)
open_and_join "$TABLE_T4" DEMO-CLIFTON-T4 Ayesha '"allergens":["PEANUT"]'; A_TOKEN="$GTOKEN"; A_ID="$GID"; S4="$SESS"
join_more DEMO-CLIFTON-T4 Bilal;  B_TOKEN="$GTOKEN2"; B_ID="$GID2"
join_more DEMO-CLIFTON-T4 Carla;  C_TOKEN="$GTOKEN2"
join_more DEMO-CLIFTON-T4 Vikram; V_TOKEN="$GTOKEN2"
join_more DEMO-CLIFTON-T4 Wasim;  W_TOKEN="$GTOKEN2"

section "Submitting an order (guest)"
T="$A_TOKEN"; U1=$(uuid)
req POST /v1/guest/orders "{\"clientUuid\":\"$U1\",\"note\":\"less spicy\",\"items\":$(one "$DISH_KARAHI")}"
expect_status 201 "order accepted"; ORDER1=$(jv .id); ITEM1=$(jv .items[0].id)
expect_json .state PENDING_APPROVAL "waits for staff approval"; expect_json .totalMinor 145000 "total from the server-side price"; expect_json '.items[0].unitPriceMinor' 145000 "price snapshot"
expect_json '.items[0].state' QUEUED "item queued"; expect_json '.items[0].dishName' "Chicken Karahi" "dish name included"; expect_json .allergenWarnings '[]' "no warning for a safe dish"
req POST /v1/guest/orders "{\"clientUuid\":\"$U1\",\"items\":$(one "$DISH_BIRYANI" 3)}"
expect_status 200 "same clientUuid is a replay"; expect_json .id "$ORDER1" "the ORIGINAL order is returned, the new body is ignored"; expect_header idempotent-replayed true "replay is flagged"; expect_json @message "Order already received" "the message says it was a replay"; expect_json .items[0].quantity 1 "nothing was changed"

section "Concurrent identical submissions create exactly one order"
T="$C_TOKEN"; body="{\"clientUuid\":\"$(uuid)\",\"items\":$(one "$DISH_LEMONADE" 2)}"
result=$(parallel 8 POST /v1/guest/orders "$body"); echo "         outcomes: $result"
[[ "$result" == "1x201 7x200 " || "$result" == "7x200 1x201 " ]] && pass "8 simultaneous retries: one 201, seven 200" || fail "concurrent idempotency" "$result"
req GET "/v1/guest/orders?limit=50"; expect_eq "$(jv .items.length)" 1 "only one order exists for that guest"

section "Order validation"
T="$V_TOKEN"
req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":[]}"; expect_status 400 "no items"
req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":$(one "$DISH_KARAHI" 0)}"; expect_status 400 "zero quantity"
req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":$(one "$DISH_KARAHI" 51)}"; expect_status 400 "quantity above 50"
req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":[{\"dishId\":\"$DISH_KARAHI\",\"quantity\":1},{\"dishId\":\"$DISH_KARAHI\",\"quantity\":2}]}"; expect_status 400 "duplicate lines must be merged"
req POST /v1/guest/orders "{\"items\":$(one "$DISH_KARAHI")}"; expect_status 400 "clientUuid required"
req POST /v1/guest/orders "{\"clientUuid\":\"nope\",\"items\":$(one "$DISH_KARAHI")}"; expect_status 400 "clientUuid must be a UUID"
req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":[{\"dishId\":\"$DISH_KARAHI\",\"quantity\":1,\"priceMinor\":1}]}"; expect_status 400 "clients cannot send prices"
req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"guestId\":\"$B_ID\",\"items\":$(one "$DISH_KARAHI")}"; expect_status 400 "clients cannot order as someone else"
req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":$(one "$(uuid)")}"; expect_status 422 "unknown dish"; expect_code ITEM_UNAVAILABLE "unknown dish"
as other; ORS=$(jv_of "$(curl -s "$BASE/v1/auth/me" -H "Authorization: Bearer $T")" .memberships[0].restaurant.id); req GET "/v1/restaurants/$ORS/dishes"; FOREIGN_DISH=$(jv '[0].id')
T="$W_TOKEN"; req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":$(one "$FOREIGN_DISH")}"; expect_status 422 "a dish of another restaurant looks identical to an unknown dish"; expect_code ITEM_UNAVAILABLE "no cross-tenant leak"
as waiter; req PUT "/v1/branches/$CLIFTON/stockouts/$DISH_NAAN" >/dev/null
T="$W_TOKEN"; req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":[{\"dishId\":\"$DISH_KARAHI\",\"quantity\":1},{\"dishId\":\"$DISH_NAAN\",\"quantity\":1}]}"
expect_status 422 "sold-out dish rejects the whole order"; expect_body_has "$DISH_NAAN" "the unavailable dish is named"
req GET "/v1/guest/orders?limit=50"; expect_json .items.length 0 "all-or-nothing: nothing was saved"
as waiter; req DELETE "/v1/branches/$CLIFTON/stockouts/$DISH_NAAN" >/dev/null
T="$W_TOKEN"; req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":[{\"dishId\":\"$DISH_KARAHI\",\"quantity\":1,\"omissions\":[\"$KARAHI_CHICKEN\"]}]}"; expect_status 422 "a core ingredient cannot be omitted"; expect_code OMISSION_NOT_ALLOWED "core ingredient"
T="$A_TOKEN"; req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":[{\"dishId\":\"$DISH_KABAB\",\"quantity\":1,\"note\":\"well done\",\"omissions\":[\"$KABAB_ONION\"]}]}"; expect_status 201 "a removable ingredient can be omitted"
expect_json '.items[0].omissions' "[\"$KABAB_ONION\"]" "omission recorded"; ORDER_OMIT=$(jv .id)
section "Prices shown offline are checked, never silently changed"
T="$W_TOKEN"; req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":[{\"dishId\":\"$DISH_KARAHI\",\"quantity\":1,\"expectedUnitPriceMinor\":140000},{\"dishId\":\"$DISH_KABAB\",\"quantity\":1}]}"
expect_status 409 "an order built from an old price is refused"; expect_code PRICE_CHANGED "price changed"
expect_json '[0].prices' "[{\"dishId\":\"$DISH_KARAHI\",\"unitPriceMinor\":145000}]" "the current price of exactly the changed dish is returned"
req GET "/v1/guest/orders?limit=50"; expect_json .items.length 0 "nothing was saved"
req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":[{\"dishId\":\"$DISH_KARAHI\",\"quantity\":1,\"expectedUnitPriceMinor\":-1}]}"; expect_status 400 "a negative expected price is malformed"
B_CLIENT=$(uuid)
T="$B_TOKEN"; req POST /v1/guest/orders "{\"clientUuid\":\"$B_CLIENT\",\"items\":[{\"dishId\":\"$DISH_KARAHI\",\"quantity\":1,\"expectedUnitPriceMinor\":145000}]}"; expect_status 201 "second guest orders at the price shown"; ORDER_B=$(jv .id)
req POST /v1/guest/orders "{\"clientUuid\":\"$B_CLIENT\",\"items\":[{\"dishId\":\"$DISH_KARAHI\",\"quantity\":1,\"expectedUnitPriceMinor\":1}]}"; expect_status 200 "a retry of an accepted order is a replay, whatever it says about prices"; expect_json .id "$ORDER_B" "same order"

section "Allergen warnings are flagged, never silently dropped"
T="$A_TOKEN"; req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":$(one "$DISH_PEANUT")}"
expect_status 201 "peanut-allergic guest orders peanut chaat"; ORDER_PEANUT=$(jv .id)
expect_json '.allergenWarnings[0].allergens' '["PEANUT"]' "warning names the allergen"; expect_json '.items.length' 1 "the order itself is untouched"

section "Staff inbox"
as waiter; req GET "/v1/branches/$CLIFTON/orders?limit=2"; expect_status 200 "waiter reads pending orders"; expect_json .items.length 2 "page size honoured"; expect_json_match .nextCursor '.{10,}' "cursor for the next page"
CUR=$(jv .nextCursor); req GET "/v1/branches/$CLIFTON/orders?limit=2&cursor=$CUR"; expect_status 200 "second page"
req GET "/v1/branches/$CLIFTON/orders?limit=1"; Q1=$(header x-db-queries); req GET "/v1/branches/$CLIFTON/orders?limit=50"; Q50=$(header x-db-queries)
echo "         inbox queries: limit=1 -> $Q1, limit=50 -> $Q50"; expect_eq "$Q50" "$Q1" "inbox query count does not grow with the page size (no N+1)"
peanut=$(printf '%s' "$BODY" | node -e "const o=JSON.parse(require('fs').readFileSync(0,'utf8')).data.items.find(x=>x.id==='$ORDER_PEANUT');console.log(JSON.stringify([o.tableLabel,o.guest.displayName,o.guest.allergens,o.allergenWarnings.length]))")
expect_eq "$peanut" '["T4","Ayesha",["PEANUT"],1]' "inbox shows table, guest, allergy profile and the warning"
as kitchen; req GET "/v1/branches/$CLIFTON/orders"; expect_status 403 "kitchen has no inbox"
as other;   req GET "/v1/branches/$CLIFTON/orders"; expect_status 404 "foreign staff"
req POST "/v1/orders/$ORDER1/approve"; expect_status 404 "foreign staff cannot approve"

section "Approve and reject (atomic decisions)"
as waiter; req POST "/v1/orders/$ORDER1/approve"; expect_status 200 "approve"; expect_json .state APPROVED "approved"
req POST "/v1/orders/$ORDER1/approve"; expect_status 409 "approve twice"; expect_code ORDER_NOT_PENDING "approve twice"
req POST "/v1/orders/$ORDER1/reject" '{"reason":"changed my mind"}'; expect_status 409 "reject after approval"
req POST "/v1/orders/$ORDER_PEANUT/reject" '{"reason":"x"}'; expect_status 400 "reason too short"
req POST "/v1/orders/$ORDER_PEANUT/reject" '{"reason":"Contains peanuts, please choose another dish"}'; expect_status 200 "reject with a reason"; expect_json .state REJECTED "rejected"
T="$A_TOKEN"; req GET "/v1/guest/orders"; expect_body_has "Contains peanuts" "the guest sees why"
as waiter; WT=$T; ( status_of POST "/v1/orders/$ORDER_B/approve" "$WT" > "$RUN_DIR/d1" ) & ( status_of POST "/v1/orders/$ORDER_B/reject" "$WT" '{"reason":"kitchen is closed"}' > "$RUN_DIR/d2" ) & wait
result=$(race "$RUN_DIR/d1" "$RUN_DIR/d2"); echo "         outcomes: $result"; [[ "$result" == "200 409 " ]] && pass "approve and reject racing: exactly one decision wins" || fail "decision race" "$result"
req POST "/v1/orders/$ORDER_OMIT/approve" >/dev/null

section "Floor status follows the order lifecycle"
expect_eq "$(floor_status T4)" ORDERED "T4 is ORDERED once an order is approved"

section "Kitchen display"
as kitchen; req GET "/v1/branches/$CLIFTON/kds"; expect_status 200 "kitchen board"; [ "$(jv .queued.length)" -ge 2 ] && pass "approved items are queued (karahi, kabab, maybe more)" || fail "queued items" "$(jv .queued.length)"
expect_le "$(header x-db-queries)" 16 "board query count stays small and constant"
tk=$(printf '%s' "$BODY" | node -e "const k=JSON.parse(require('fs').readFileSync(0,'utf8')).data.queued.find(x=>x.dishName==='Seekh Kabab');console.log(JSON.stringify([k.tableLabel,k.guestName,k.omitted,k.note,k.overdue,k.guestAllergens,k.targetSeconds]))")
expect_eq "$tk" '["T4","Ayesha",["Onion"],"well done",false,["PEANUT"],720]' "ticket: table, guest, omitted onion, note, timer target, guest allergens"
expect_body_lacks "$ORDER_PEANUT" "rejected orders never reach the kitchen"
req GET "/v1/branches/$CLIFTON/kds?stationId=$(uuid)"; expect_status 200 "filter by an empty station"; expect_json .queued.length 0 "nothing at that station"
req GET "/v1/branches/$CLIFTON/kds?stationId=nope"; expect_status 400 "bad station id"
as waiter; req GET "/v1/branches/$CLIFTON/kds"; expect_status 200 "waiters can watch the board"
as other;  req GET "/v1/branches/$CLIFTON/kds"; expect_status 404 "foreign staff"

section "Kitchen transitions"
as waiter;  req POST "/v1/order-items/$ITEM1/start"; expect_status 403 "waiter cannot start cooking"
as other;   req POST "/v1/order-items/$ITEM1/start"; expect_status 404 "foreign staff"
as kitchen; KT=$T; req POST "/v1/order-items/$ITEM1/ready"; expect_status 409 "cannot be ready before it starts"; expect_code ILLEGAL_TRANSITION "ready before start"
req POST "/v1/order-items/$ITEM1/served"; expect_status 409 "cannot be served before it is ready"
result=$(parallel 5 POST "/v1/order-items/$ITEM1/start" ""); echo "         outcomes: $result"
[[ "$result" == "1x200 4x409 " || "$result" == "4x409 1x200 " ]] && pass "five kitchen screens tap start: exactly one wins" || fail "start race" "$result"
expect_eq "$(floor_status T4)" ORDERED "still ORDERED while cooking"
as kitchen; req POST "/v1/order-items/$ITEM1/ready"; expect_status 200 "ready"; expect_json .state READY "READY"
expect_eq "$(floor_status T4)" FOOD_READY "floor shows FOOD_READY"
as kitchen; req GET "/v1/branches/$CLIFTON/kds"; expect_json .ready.length 1 "ready lane shows it for pick-up"
as waiter; req POST "/v1/order-items/$ITEM1/served"; expect_status 200 "waiter marks served"; expect_json .state SERVED "SERVED"
req POST "/v1/order-items/$ITEM1/served"; expect_status 409 "served twice"
as kitchen; req GET "/v1/branches/$CLIFTON/kds"; expect_body_lacks "$ITEM1" "served items leave the board"
T="$A_TOKEN"; req GET "/v1/guest/orders"; expect_body_has SERVED "guest tracker shows SERVED"

section "The database refuses an impossible kitchen state even if the API were bypassed"
out=$(docker exec tablesync-db-1 psql -U tablesync -d "$DB_NAME" -c "UPDATE order_items SET ready_at = now() WHERE id = (SELECT id FROM order_items WHERE started_at IS NULL AND ready_at IS NULL LIMIT 1)" 2>&1)
[[ "$out" == *"ck_item_times"* ]] && pass "CHECK ck_item_times blocks ready-without-started" || fail "CHECK constraint" "$out"
out=$(docker exec tablesync-db-1 psql -U tablesync -d "$DB_NAME" -c "UPDATE order_items SET quantity = 99 WHERE id = (SELECT id FROM order_items LIMIT 1)" 2>&1)
[[ "$out" == *"ck_item_values"* ]] && pass "CHECK ck_item_values blocks quantity above 50" || fail "CHECK constraint" "$out"

section "Cancel versus start: a database row lock decides, never both"
T="$B_TOKEN"; req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":$(one "$DISH_SALAD")}"; ORDER_R=$(jv .id); ITEM_R=$(jv .items[0].id)
as waiter; req POST "/v1/orders/$ORDER_R/approve" >/dev/null
( status_of POST "/v1/guest/orders/$ORDER_R/cancel" "$B_TOKEN" > "$RUN_DIR/c1" ) & ( status_of POST "/v1/order-items/$ITEM_R/start" "$KT" > "$RUN_DIR/c2" ) & wait
cancel=$(cat "$RUN_DIR/c1"); start=$(cat "$RUN_DIR/c2"); echo "         cancel=$cancel start=$start"
[[ "$cancel/$start" == "200/409" || "$cancel/$start" == "409/200" ]] && pass "exactly one of cancel and start succeeds" || fail "cancel vs start" "$cancel/$start"

section "Cancelling an order"
T="$B_TOKEN"; req POST /v1/guest/orders "{\"clientUuid\":\"$(uuid)\",\"items\":$(one "$DISH_KHEER")}"; ORDER_C=$(jv .id)
T="$A_TOKEN"; req POST "/v1/guest/orders/$ORDER_C/cancel"; expect_status 404 "another guest's order looks nonexistent"
T="$B_TOKEN"; req POST "/v1/guest/orders/$ORDER_C/cancel"; expect_status 200 "owner cancels a pending order"; expect_json .state CANCELLED "cancelled"
req POST "/v1/guest/orders/$ORDER_C/cancel"; expect_status 409 "cancel twice"; expect_code ORDER_NOT_CANCELLABLE "cancel twice"
as waiter; req POST "/v1/orders/$ORDER_C/approve"; expect_status 409 "cannot approve a cancelled order"
T="$A_TOKEN"; req POST "/v1/guest/orders/$ORDER1/cancel"; expect_status 409 "cannot cancel once the kitchen started (and served)"
req GET "/v1/guest/orders?scope=table&limit=50"; expect_status 200 "table scope shows everyone's orders"; [ "$(jv .items.length)" -ge 6 ] && pass "table-wide list" || fail "table-wide list" "$(jv .items.length)"
req GET "/v1/guest/orders?scope=everyone"; expect_status 400 "unknown scope"

section "Voiding a line (managers)"
as kitchen; req GET "/v1/branches/$CLIFTON/kds"; VOID_ITEM=$(jv .queued[0].id)
as waiter;  req POST "/v1/order-items/$VOID_ITEM/void" '{"reason":"Guest changed their mind"}'; expect_status 403 "waiter cannot void"
as manager; req POST "/v1/order-items/$VOID_ITEM/void" '{"reason":"x"}'; expect_status 400 "reason required"
req POST "/v1/order-items/$VOID_ITEM/void" '{"reason":"Guest changed their mind"}'; expect_status 200 "manager voids"
req POST "/v1/order-items/$VOID_ITEM/void" '{"reason":"Guest changed their mind"}'; expect_status 409 "void twice"
as kitchen; req GET "/v1/branches/$CLIFTON/kds"; expect_body_lacks "$VOID_ITEM" "voided item leaves the kitchen"
as manager; req GET "/v1/restaurants/$RESTAURANT/audit?entityType=order_item&limit=5"; expect_body_has "item.void" "void is audited"

section "Staff take an order for a guest without a phone"
as waiter; req POST "/v1/sessions/$S4/guests" '{"displayName":"Grandma (no phone)"}'; WALKIN=$(jv .id)
req POST "/v1/guests/$WALKIN/orders" "$(order "$(one "$DISH_KHEER")")"; expect_status 201 "order placed on behalf"; expect_json .state APPROVED "approved immediately"
as other; req POST "/v1/guests/$WALKIN/orders" "$(order "$(one "$DISH_KHEER")")"; expect_status 404 "foreign staff"
as kitchen; req POST "/v1/guests/$WALKIN/orders" "$(order "$(one "$DISH_KHEER")")"; expect_status 403 "kitchen cannot place orders"

section "Branches with auto-approval skip the inbox"
as none; req POST /v1/public/sessions/join "{\"qrToken\":\"DEMO-EXPRESS-C2\",\"deviceUuid\":\"$(uuid)\",\"displayName\":\"Counter guest\"}"; CT=$(jv .token)
T="$CT"; req POST /v1/guest/orders "$(order "$(one "$DISH_LEMONADE")")"; expect_status 201 "counter order"; expect_json .state APPROVED "auto-approved"
as owner; req GET "/v1/branches/$EXPRESS/floor"; csid=$(jv .areas[0].tables[1].sessionId); req POST "/v1/sessions/$csid/close" >/dev/null

section "Calling staff"
T="$A_TOKEN"; req POST /v1/guest/calls '{"kind":"WATER","note":"table is wobbly"}'; expect_status 201 "water request"; CALL1=$(jv .id)
req POST /v1/guest/calls '{"kind":"WATER"}'; expect_status 200 "asking again collapses into the open call"; expect_json @message "Staff were already called" "the message says so"; expect_json .id "$CALL1" "same call returned"
req POST /v1/guest/calls '{"kind":"BILL"}'; expect_status 201 "bill request"; CALL2=$(jv .id)
req POST /v1/guest/calls '{"kind":"TELEPORT"}'; expect_status 400 "unknown kind"
req POST /v1/guest/calls '{"kind":"OTHER","note":""}'; expect_status 400 "empty note"
req GET /v1/guest/calls; expect_status 200 "guest sees own calls"; expect_json .length 2 "two calls"
as waiter; req GET "/v1/branches/$CLIFTON/calls"; expect_status 200 "waiter inbox"; expect_json .items.length 2 "two open calls"; expect_json '.items[0].tableLabel' T4 "table shown"
expect_eq "$(floor_status T4)" BILL_REQUESTED "BILL_REQUESTED outranks every other status"
as kitchen; req POST "/v1/calls/$CALL1/claim"; expect_status 403 "kitchen cannot claim"
as other;   req POST "/v1/calls/$CALL1/claim"; expect_status 404 "foreign staff"
WT=$(login_email waiter@democafe.test); MT=$(login_email manager@democafe.test)
( status_of POST "/v1/calls/$CALL1/claim" "$WT" > "$RUN_DIR/k1" ) & ( status_of POST "/v1/calls/$CALL1/claim" "$MT" > "$RUN_DIR/k2" ) & wait
claims=$(race "$RUN_DIR/k1" "$RUN_DIR/k2"); echo "         outcomes: $claims"
[[ "$claims" == "200 409 " ]] && pass "two waiters claim at once: exactly one wins" || fail "claim race" "$claims"
T="$WT"; req POST "/v1/calls/$CALL1/claim"; expect_code CALL_ALREADY_CLAIMED "claim again"
req POST "/v1/calls/$CALL1/resolve"; expect_status 200 "resolve"; expect_json_match .resolvedAt '^20' "resolved timestamp"
req POST "/v1/calls/$CALL1/resolve"; expect_status 409 "resolve twice"
req POST "/v1/calls/$CALL1/claim"; expect_status 409 "claim a resolved call"
req POST "/v1/calls/$CALL2/resolve"; expect_status 200 "resolve the bill request"
req GET "/v1/branches/$CLIFTON/calls?state=all"; [ "$(jv .items.length)" -ge 2 ] && pass "history available with state=all" || fail "history" "$(jv .items.length)"

section "Spam protection (Redis sliding window: 6 per minute per guest)"
T="$B_TOKEN"; for k in WATER CUTLERY ASSISTANCE BILL OTHER WATER WATER; do req POST /v1/guest/calls "{\"kind\":\"$k\"}"; done
expect_status 429 "7th call within a minute is throttled"; expect_code RATE_LIMITED "call spam"; expect_header retry-after "^[0-9]+$" "Retry-After"

section "Closing the table resolves what is left"
as waiter; req GET "/v1/branches/$CLIFTON/calls"; [ "$(jv .items.length)" -ge 1 ] && pass "open calls exist before closing" || fail "open calls before close" "$(jv .items.length)"
req POST "/v1/sessions/$S4/close"; expect_status 200 "waiter closes the table"
req GET "/v1/branches/$CLIFTON/calls"; expect_json .items.length 0 "closing the table resolved every open call"
expect_eq "$(floor_status T4)" FREE "table is FREE again"
as kitchen; req GET "/v1/branches/$CLIFTON/kds"; expect_body_lacks "Seekh Kabab" "closed tables leave the kitchen board"

summary

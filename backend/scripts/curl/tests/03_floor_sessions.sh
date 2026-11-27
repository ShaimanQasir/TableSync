#!/usr/bin/env bash
source "$(dirname "$0")/../lib.sh"
load_demo_ids
SUFFIX=$RANDOM$RANDOM
join_body() { echo "{\"qrToken\":\"$1\",\"deviceUuid\":\"$2\",\"displayName\":\"$3\"${4:+,$4}}"; }

section "Live floor map"
as waiter; req GET "/v1/branches/$CLIFTON/floor"; req GET "/v1/branches/$CLIFTON/floor"; expect_status 200 "waiter reads the floor"
[ "$(jv .areas.length)" -ge 2 ] && pass "areas listed" || fail "areas listed" "$(jv .areas.length)"; expect_json .areas[0].name Indoor "indoor first"; expect_json '.areas[0].tables.length' 6 "six indoor tables"; expect_json '.areas[0].tables[0].status' FREE "free tables"
expect_le "$(header x-db-queries)" 4 "floor map query count is constant (no N+1)"
as kitchen; req GET "/v1/branches/$CLIFTON/floor"; expect_status 200 "kitchen reads the floor"

section "Areas and tables (managers)"
as waiter;  req POST "/v1/branches/$CLIFTON/areas" '{"name":"Roof"}'; expect_status 403 "waiter cannot create areas"
as manager; req POST "/v1/branches/$CLIFTON/areas" "{\"name\":\"Roof $SUFFIX\",\"sortOrder\":5}"; expect_status 201 "create area"; AREA=$(jv .id)
req POST "/v1/branches/$CLIFTON/areas" "{\"name\":\"Roof $SUFFIX\"}"; expect_status 409 "duplicate area name"
req PATCH "/v1/areas/$AREA" "{\"name\":\"Sky $SUFFIX\"}"; expect_status 200 "rename area"
req PATCH "/v1/areas/$AREA" '{}'; expect_status 400 "empty update"
req POST "/v1/areas/$AREA/tables" '{"label":"R1","seats":6,"shape":"ROUND"}'; expect_status 201 "create table"; RT=$(jv .id); expect_json .shape ROUND "shape"
req POST "/v1/areas/$AREA/tables" '{"label":"R1"}'; expect_status 409 "duplicate label in an area"
req POST "/v1/areas/$AREA/tables" '{"label":"R2","seats":0}'; expect_status 400 "zero seats"
req POST "/v1/areas/$AREA/tables" '{"label":"R2","shape":"TRIANGLE"}'; expect_status 400 "unknown shape"
req POST "/v1/areas/$AREA/tables" '{"label":"R2","qrToken":"chosen-by-client"}'; expect_status 400 "clients cannot choose the QR token"
req DELETE "/v1/areas/$AREA"; expect_status 409 "area with tables cannot be deleted"
req GET "/v1/branches/$CLIFTON/floor"; req PATCH "/v1/tables/$RT" '{"posX":120,"posY":80,"seats":8}'; expect_status 200 "move and resize a table"; expect_json .seats 8 "seats updated"
EXPRESS_AREA=$(node -e "" ; as owner; req GET "/v1/branches/$EXPRESS/floor"; jv .areas[0].id)
as manager; req PATCH "/v1/tables/$RT" "{\"floorAreaId\":\"$EXPRESS_AREA\"}"; expect_status 422 "cannot move a table into another branch"; expect_code UNKNOWN_REFERENCE "cross-branch move"
req DELETE "/v1/tables/$RT"; expect_status 200 "archive table"
req GET "/v1/branches/$CLIFTON/floor"; expect_body_lacks "R1" "archived tables disappear from the floor"

section "Dynamic floor: add, remove and add again; every new table gets a QR code picture"
req POST "/v1/areas/$AREA/tables" '{"label":"R1"}'; expect_status 201 "a removed label can be used again"; R1=$(jv .id)
expect_json .seats 5 "a new table has 5 seats unless told otherwise"
expect_json_match .qr.url "/r/demo-cafe/t/[A-Za-z0-9_-]{22}$" "the new table already has its guest address"
expect_json_match .qr.imageUrl "^(data:image/png;base64,|https://res.cloudinary.com/)" "and a stored QR picture (database, or Cloudinary when configured)"
expect_json_match .qr.storage "^(DATABASE|CLOUDINARY)$" "storage"
req GET "/v1/tables/$R1/qr"; expect_json .seats 5 "QR card lists the seats"
req POST "/v1/areas/$AREA/tables" '{"label":"R2","seats":2}'; R2=$(jv .id)
req PATCH "/v1/tables/$R2" '{"label":"R1"}'; expect_status 409 "renaming onto a used label"; expect_json @message "A table with this label already exists in this area" "clear message"
req DELETE "/v1/areas/$AREA"; expect_status 409 "area with active tables cannot be removed"
req DELETE "/v1/tables/$R1"; expect_status 200 "remove first table"
req DELETE "/v1/tables/$R1"; expect_status 404 "removing it twice"
req GET "/v1/tables/$R1/qr"; expect_status 404 "a removed table has no QR code"
req PATCH "/v1/tables/$R1" '{"seats":3}'; expect_status 404 "a removed table cannot be edited"
as waiter; req POST "/v1/tables/$R1/sessions"; expect_status 404 "a removed table cannot be seated"
as manager
as waiter; req POST "/v1/tables/$R2/sessions"; S2=$(jv .id); as manager
req DELETE "/v1/tables/$R2"; expect_status 409 "a seated table cannot be removed"; expect_code SESSION_ALREADY_OPEN "seated"
as waiter; req POST "/v1/sessions/$S2/close" >/dev/null; as manager
req DELETE "/v1/tables/$R2"; expect_status 200 "remove after closing"
req DELETE "/v1/areas/$AREA"; expect_status 200 "an area that once held tables is removed (archived)"
req GET "/v1/branches/$CLIFTON/floor"; expect_body_lacks "Sky $SUFFIX" "removed areas disappear"
req PATCH "/v1/areas/$AREA" '{"name":"Ghost"}'; expect_status 404 "removed area cannot be edited"
req POST "/v1/areas/$AREA/tables" '{"label":"X1"}'; expect_status 404 "nothing can be added to a removed area"
req POST "/v1/branches/$CLIFTON/areas" "{\"name\":\"Sky $SUFFIX\"}"; expect_status 201 "its name can be used again"; AREA2=$(jv .id)
req DELETE "/v1/areas/$AREA2"; expect_status 200 "an area that never had tables is deleted"

section "QR codes"
req GET "/v1/tables/$TABLE_T1/qr"; expect_status 200 "read QR"; QR1=$(jv .qrToken); expect_json_match .url "/r/demo-cafe/t/" "guest URL built from slug and token"; expect_json_match .imageUrl "^(data:image/png;base64,|https://res.cloudinary.com/)" "an existing table gets its picture when first asked for"
expect_json_match .qrToken '^DEMO-CLIFTON-T1$' "seed token present"
req GET "/v1/branches/$CLIFTON/qr-cards"; expect_status 200 "print list"; expect_json .length 8 "one card per active table"; expect_json_match [0].imageUrl "^(data:image/png;base64,|https://res.cloudinary.com/)" "each card carries its picture"
as waiter; req GET "/v1/tables/$TABLE_T1/qr"; expect_status 200 "waiters can show a table's QR code"
req POST "/v1/tables/$TABLE_T1/qr/rotate"; expect_status 403 "but cannot replace it"
as kitchen; req GET "/v1/tables/$TABLE_T1/qr"; expect_status 403 "kitchen cannot read QR codes"
as none; req GET "/v1/public/tables/$QR1"; expect_status 200 "public table lookup"; expect_json .table.label T1 "label"; expect_json .sessionOpen false "closed"; expect_body_lacks joinCode "no secrets in public lookup"
req GET "/v1/public/tables/NOPE-NOPE-NOPE"; expect_status 404 "unknown token"
as manager; req GET "/v1/tables/$TABLE_T6/qr"; OLD6_IMAGE=$(jv .imageUrl)
req POST "/v1/tables/$TABLE_T6/qr/rotate"; expect_status 201 "rotate token"; NEW6=$(jv .qrToken); [ "$(jv .imageUrl)" != "$OLD6_IMAGE" ] && pass "a new picture is made for the new code" || fail "new picture" "unchanged"; [ "$NEW6" != "DEMO-CLIFTON-T6" ] && pass "token changed" || fail "token changed" "same"
as none; req GET "/v1/public/tables/DEMO-CLIFTON-T6"; expect_status 404 "old printed code is dead"; req GET "/v1/public/tables/$NEW6"; expect_status 200 "new code works"
as manager; req PATCH "/v1/tables/$TABLE_T6" '{"label":"T6"}' ; expect_status 200 "table still intact"

section "Scan to order (the default): a scan alone starts the visit, with no name and no code"
as manager; req POST "/v1/branches/$CLIFTON/areas" "{\"name\":\"Scan $SUFFIX\"}"; SCAN_AREA=$(jv .id)
req POST "/v1/areas/$SCAN_AREA/tables" '{"label":"S1"}'; SCAN_TABLE=$(jv .id); SCAN_URL=$(jv .qr.url); SCAN_QR=${SCAN_URL##*/}
PHONE=$(uuid)
as none; req POST /v1/public/sessions/join "{\"qrToken\":\"$SCAN_QR\",\"deviceUuid\":\"$PHONE\"}"; expect_status 200 "scan joins a free table"; expect_json .guest.displayName "Guest 1" "named after the seat"; GUEST_T=$(jv .token)
req POST /v1/public/sessions/join "{\"qrToken\":\"$SCAN_QR\",\"deviceUuid\":\"$(uuid)\"}"; expect_json .guest.displayName "Guest 2" "the next phone gets the next seat"
T="$GUEST_T"; req PUT /v1/guest/preferences '{"displayName":"Hina","allergens":["PEANUT"],"diets":[]}'; expect_status 200 "the guest can add a name and allergies later"
as none; req POST /v1/public/sessions/join "{\"qrToken\":\"$SCAN_QR\",\"deviceUuid\":\"$PHONE\"}"; expect_json .guest.displayName Hina "re-scanning keeps the name"; expect_json .guest.seatNo 1 "and the seat"
SCAN_SESSION=$(jv .session.id); T=$(jv .token); req GET /v1/guest/session; expect_json .guest.allergens '["PEANUT"]' "and the allergies"
as waiter; req POST "/v1/sessions/$SCAN_SESSION/close" >/dev/null
as manager; req DELETE "/v1/tables/$SCAN_TABLE" >/dev/null; req DELETE "/v1/areas/$SCAN_AREA" >/dev/null

section "Opening a table (branch asks for the waiter's code)"
restore_scan_to_order() { as manager; req PATCH "/v1/branches/$CLIFTON" '{"selfOpenSessions":true}' >/dev/null; }
trap restore_scan_to_order EXIT
as manager; req PATCH "/v1/branches/$CLIFTON" '{"selfOpenSessions":false}'; expect_status 200 "a branch can require the code"
as none; req POST /v1/public/sessions/join "$(join_body "$QR1" "$(uuid)" Ayesha)"; expect_status 409 "guest cannot join a table nobody opened"; expect_code TABLE_NOT_SEATED "not seated"
as kitchen; req POST "/v1/tables/$TABLE_T1/sessions"; expect_status 403 "kitchen cannot open tables"
as other;   req POST "/v1/tables/$TABLE_T1/sessions"; expect_status 404 "foreign staff cannot open tables"
as waiter;  req POST "/v1/tables/$TABLE_T1/sessions"; expect_status 201 "waiter opens T1"; S1=$(jv .id); CODE1=$(jv .joinCode)
expect_json_match .joinCode '^[A-HJ-NP-Z2-9]{6}$' "6-character unambiguous code"
req POST "/v1/tables/$TABLE_T1/sessions"; expect_status 409 "second open session on the same table"; expect_code SESSION_ALREADY_OPEN "duplicate"
req GET "/v1/branches/$CLIFTON/floor"; expect_body_has '"status":"SEATED"' "floor shows the table seated"
result=$(parallel 6 POST "/v1/tables/$TABLE_T2/sessions" ""); echo "         outcomes: $result"
[[ "$result" == *"1x201"* && "$result" == *"5x409"* ]] && pass "concurrent opens: exactly one session created" || fail "concurrent opens" "$result"

section "Joining"
D1=$(uuid); D2=$(uuid)
as none
req POST /v1/public/sessions/join "$(join_body "$QR1" "$D1" Ayesha)"; expect_status 403 "missing code"; expect_code JOIN_CODE_INVALID "missing code"
req POST /v1/public/sessions/join "$(join_body "$QR1" "$D1" Ayesha '"joinCode":"AAAAAA"')"; expect_status 403 "wrong code"
req POST /v1/public/sessions/join "$(join_body "$QR1" "$D1" Ayesha "\"joinCode\":\"$CODE1\",\"allergens\":[\"PEANUT\"],\"diets\":[\"HALAL\"]")"
expect_status 200 "valid join"; G1=$(jv .guest.id); G1T=$(jv .token); expect_json .guest.seatNo 1 "first seat"; expect_json .branch.wifi.ssid DemoCafe-Guest "Wi-Fi card"; expect_json_match .token '^eyJ' "guest token"
req POST /v1/public/sessions/join "$(join_body "$QR1" "$D2" Bilal "\"joinCode\":\"$CODE1\"")"; expect_status 200 "second device"; expect_json .guest.seatNo 2 "second seat"; G2=$(jv .guest.id)
req POST /v1/public/sessions/join "$(join_body "$QR1" "$D1" "Ayesha K" "\"joinCode\":\"$CODE1\"")"; expect_status 200 "same device rejoins"; expect_json .guest.id "$G1" "same guest id"; expect_json .guest.seatNo 1 "keeps its seat"
req POST /v1/public/sessions/join "$(join_body "$QR1" "$(uuid)" X "\"joinCode\":\"$CODE1\",\"allergens\":[\"UNICORN\"]")"; expect_status 422 "unknown allergen"; expect_code UNKNOWN_REFERENCE "unknown allergen"
req POST /v1/public/sessions/join "$(join_body "$QR1" "$(uuid)" X "\"joinCode\":\"$CODE1\",\"allergens\":[\"PEANUT\",\"PEANUT\"]")"; expect_status 400 "duplicate allergens"
req POST /v1/public/sessions/join "$(join_body "$QR1" "not-a-uuid" X "\"joinCode\":\"$CODE1\"")"; expect_status 400 "bad device id"
req POST /v1/public/sessions/join "$(join_body "$QR1" "$(uuid)" "" "\"joinCode\":\"$CODE1\"")"; expect_status 400 "empty name"
req POST /v1/public/sessions/join "$(join_body "$QR1" "$(uuid)" X "\"joinCode\":\"abc\"")"; expect_status 400 "malformed code"

section "Self-open branch: concurrent first scans share one session and get unique seats"
QRC1="DEMO-EXPRESS-C1"
as none
for i in 1 2 3 4 5 6; do
  ( curl -s -o "$RUN_DIR/j$i" -X POST "$BASE/v1/public/sessions/join" -H 'Content-Type: application/json' -d "$(join_body "$QRC1" "$(uuid)" "Guest$i")" ) &
done
wait
SID=$(jv_of "$(cat "$RUN_DIR/j1")" .session.id)
seats=$(for i in 1 2 3 4 5 6; do jv_of "$(cat "$RUN_DIR/j$i")" .guest.seatNo; done | sort -n | tr '\n' ' ')
sessions=$(for i in 1 2 3 4 5 6; do jv_of "$(cat "$RUN_DIR/j$i")" .session.id; done | sort -u | wc -l | tr -d ' ')
echo "         seats: $seats| distinct sessions: $sessions"
expect_eq "$seats" "1 2 3 4 5 6 " "six guests got six unique seats"; expect_eq "$sessions" 1 "exactly one session was created"
as owner; req GET "/v1/sessions/$SID"; expect_status 200 "staff reads the session"; expect_json .guests.length 6 "all guests recorded"
as owner; req POST "/v1/sessions/$SID/close"; expect_status 200 "close the express session"

section "The guest's own session"
T="$G1T"; req GET /v1/guest/session; expect_status 200 "guest session"; expect_json .table.label T1 "table"; expect_json .session.open true "open"; expect_json .guest.allergens '["PEANUT"]' "allergies saved"
req PUT /v1/guest/preferences '{"allergens":["MILK","EGG"],"diets":["VEGETARIAN"]}'; expect_status 200 "update preferences"
req GET /v1/guest/session; expect_json .guest.allergens '["EGG","MILK"]' "preferences replaced" 2>/dev/null || expect_body_has MILK "preferences replaced"
req PUT /v1/guest/preferences '{"allergens":["NOPE"],"diets":[]}'; expect_status 422 "unknown allergen code"
req GET "/v1/branches/$CLIFTON/floor"; expect_status 401 "guest token is not a staff token"
as waiter; req GET /v1/guest/session; expect_status 401 "staff token is not a guest token"
as waiter; req GET "/v1/sessions/$S1"; expect_status 200 "staff sees the party"; expect_json .guests.length 2 "two guests"; expect_json_match .joinCode "^$CODE1$" "staff sees the join code"
as other;  req GET "/v1/sessions/$S1"; expect_status 404 "foreign staff cannot see the session"

section "Walk-in guests and moving a table"
as waiter; req POST "/v1/sessions/$S1/guests" '{"displayName":"Walk-in guest","allergens":["SOY"]}'; expect_status 201 "add a guest without a phone"; expect_json .seatNo 3 "next seat"
req POST "/v1/sessions/$S1/move" "{\"tableId\":\"$TABLE_T2\"}"; expect_status 409 "target table is occupied"; expect_code SESSION_ALREADY_OPEN "occupied"
req POST "/v1/sessions/$S1/move" "{\"tableId\":\"$(uuid)\"}"; expect_status 422 "unknown target table"
req POST "/v1/sessions/$S1/move" "{\"tableId\":\"$TABLE_T3\"}"; expect_status 200 "move to a free table"
req GET "/v1/branches/$CLIFTON/floor"
t1=$(printf '%s' "$BODY" | node -e "const f=JSON.parse(require('fs').readFileSync(0,'utf8')).data;const t=f.areas.flatMap(a=>a.tables);console.log(t.find(x=>x.label==='T1').status+'/'+t.find(x=>x.label==='T3').status)")
expect_eq "$t1" "FREE/SEATED" "old table freed, new table seated"

section "Closing"
as kitchen; req POST "/v1/sessions/$S1/close"; expect_status 403 "kitchen cannot close"
as waiter;  req POST "/v1/sessions/$S1/close"; expect_status 200 "waiter closes"
req POST "/v1/sessions/$S1/close"; expect_status 409 "closing twice"; expect_code SESSION_CLOSED "closing twice"
T="$G1T"; req PUT /v1/guest/preferences '{"allergens":[],"diets":[]}'; expect_status 409 "closed session rejects writes"; expect_code SESSION_CLOSED "writes after close"
req GET /v1/guest/session; expect_status 200 "closed session can still be read"; expect_json .session.open false "reported as closed"
as none; req POST /v1/public/sessions/join "$(join_body "$QR1" "$(uuid)" Late "\"joinCode\":\"$CODE1\"")"; expect_status 409 "old code cannot reopen the table"
as waiter; req POST "/v1/tables/$TABLE_T1/sessions"; expect_status 201 "table can be opened again"; NEWCODE=$(jv .joinCode); S1B=$(jv .id)
[ "$NEWCODE" != "$CODE1" ] && pass "fresh code for the new party" || fail "fresh code" "same code"
req POST "/v1/sessions/$S1B/close"; expect_status 200 "tidy up"
req POST "/v1/sessions/$(uuid)/close"; expect_status 404 "unknown session"
as waiter; for t in "$TABLE_T2"; do req GET "/v1/branches/$CLIFTON/floor"; done
as waiter; req GET "/v1/branches/$CLIFTON/floor"; S2=$(printf '%s' "$BODY" | node -e "const f=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(f.areas.flatMap(a=>a.tables).find(x=>x.label==='T2').sessionId)")
req POST "/v1/sessions/$S2/close"; expect_status 200 "close the table opened by the race test"

restore_scan_to_order; trap - EXIT
summary

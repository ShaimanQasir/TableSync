#!/usr/bin/env bash
# The response contract: EVERY response is { status, success, message, data }.
# (lib.sh additionally verifies this on every single request of every suite.)
source "$(dirname "$0")/../lib.sh"
load_demo_ids
SUFFIX=$RANDOM$RANDOM
keys() { printf '%s' "$BODY" | node -e "console.log(Object.keys(JSON.parse(require('fs').readFileSync(0,'utf8'))).join(','))"; }
types() { printf '%s' "$BODY" | node -e "const b=JSON.parse(require('fs').readFileSync(0,'utf8'));console.log([typeof b.status,typeof b.success,typeof b.message,Array.isArray(b.data)?'array':typeof b.data].join(','))"; }

section "Success: four keys, in order, status repeated in the body"
as waiter; req GET "/v1/branches/$CLIFTON/floor"
expect_eq "$(keys)" "status,success,message,data" "exactly status, success, message, data"
expect_eq "$(types)" "number,boolean,string,object" "number, boolean, string, object"
expect_json @status 200 "status mirrors the HTTP status"; expect_json @success true "success is true"; expect_json @message "Floor map loaded" "a one-line message"
req GET "/v1/branches/$CLIFTON/orders"; expect_eq "$(types)" "number,boolean,string,object" "a paginated list is an object payload"
as manager; req GET "/v1/restaurants/$RESTAURANT/stations"; expect_eq "$(types)" "number,boolean,string,array" "a plain list is an array payload"; expect_json @message "Stations loaded" "list message"

section "Each HTTP method and status code"
as manager
req POST "/v1/branches/$CLIFTON/areas" "{\"name\":\"Envelope $SUFFIX\"}"; expect_json @status 201 "POST create: 201 in the body"; expect_json @message "Area created" "create message"; AREA=$(jv .id)
req PATCH "/v1/areas/$AREA" "{\"name\":\"Envelope B $SUFFIX\"}"; expect_json @status 200 "PATCH: 200"; expect_json @message "Area updated" "update message"
req GET "/v1/areas/$AREA" ; expect_json @status 404 "unknown method on a known path: 404 envelope"
req DELETE "/v1/areas/$AREA"; expect_status 200 "DELETE answers 200 (not an empty 204, so it can carry the envelope)"; expect_json @data "[]" "nothing to send: data is an empty array"; expect_json @message "Area deleted" "delete message"
req PUT "/v1/branches/$CLIFTON/stockouts/$DISH_NAAN" ""; expect_json @data "[]" "PUT with no payload: data is []"; expect_json @message "Dish marked sold out" "sold-out message"
req DELETE "/v1/branches/$CLIFTON/stockouts/$DISH_NAAN"; expect_json @data "[]" "DELETE with no payload: data is []"
req GET "/v1/restaurants/$RESTAURANT/branches"; expect_eq "$(types)" "number,boolean,string,array" "branches list"
as owner; req POST "/v1/restaurants/$RESTAURANT/branches" '{"name":"x"}' >/dev/null

section "State changes with nothing to return answer 200 and data []"
as manager; req GET "/v1/branches/$CLIFTON/floor"; AREA_IN=$(jv .areas[0].id)
req POST "/v1/areas/$AREA_IN/tables" "{\"label\":\"E$SUFFIX\"}"; ET=$(jv .id)
as waiter; req POST "/v1/tables/$ET/sessions"; SESS=$(jv .id); expect_json @status 201 "open table: 201"
req POST "/v1/sessions/$SESS/close"; expect_status 200 "close table: 200"; expect_json @data "[]" "data is an empty array"; expect_json @message "Table closed" "message"
as manager; req DELETE "/v1/tables/$ET"; expect_json @data "[]" "archive table: data []"

section "Errors: success false, a one-line message, details in data, the code in a header"
as none
req POST /v1/auth/login '{"email":"nope","password":"short","x":1}'
expect_eq "$(keys)" "status,success,message,data" "validation error has the same four keys"; expect_json @status 400 "status"; expect_json @success false "success is false"
expect_eq "$(types)" "number,boolean,string,array" "data is an array"; expect_code VALIDATION_FAILED "validation"
expect_eq "$(printf '%s' "$BODY" | node -e "const d=JSON.parse(require('fs').readFileSync(0,'utf8')).data;console.log(d.length>=3&&d.every(i=>typeof i.path==='string'&&typeof i.message==='string'))")" true "data lists every field problem as { path, message }"
req GET /v1/auth/me; expect_json @status 401 "401"; expect_json @success false "success false"; expect_json @data "[]" "no details: data is []"; expect_code UNAUTHENTICATED "401"
as waiter; req POST "/v1/restaurants/$RESTAURANT/stations" '{"name":"No"}'; expect_json @status 403 "403"; expect_code FORBIDDEN "403"; expect_json @data "[]" "data []"
as other; req GET "/v1/branches/$CLIFTON"; expect_json @status 404 "404 for another restaurant"; expect_json @success false "success false"; expect_code NOT_FOUND "404"
as waiter; req POST "/v1/tables/$TABLE_T6/sessions"; S6=$(jv .id); req POST "/v1/tables/$TABLE_T6/sessions"; expect_json @status 409 "409"; expect_code SESSION_ALREADY_OPEN "409"; req POST "/v1/sessions/$S6/close" >/dev/null
as manager; req POST "/v1/restaurants/$RESTAURANT/ingredients" '{"translations":[{"locale":"en","name":"x"}],"allergens":["UNICORN"]}'
expect_json @status 422 "422"; expect_code UNKNOWN_REFERENCE "422"; expect_json '[0].unknown' '["UNICORN"]' "business errors can put details in data"
as none; req POST /v1/auth/login '{"email":"envelope-'"$SUFFIX"'@test.test","password":"wrong-password"}' >/dev/null
for i in 1 2 3 4 5; do req POST /v1/auth/login '{"email":"envelope-'"$SUFFIX"'@test.test","password":"wrong-password"}' >/dev/null; done
expect_json @status 429 "429"; expect_code RATE_LIMITED "429"; expect_header retry-after "^[0-9]+$" "Retry-After header"; expect_json_match '[0].retryAfterSec' '^[0-9]+$' "retryAfterSec in data"
req POST /v1/auth/login "email=a" -H 'Content-Type: text/plain'; expect_json @status 415 "415"; expect_code UNSUPPORTED_MEDIA_TYPE "415"
req POST /v1/auth/login '{"email":'; expect_json @status 400 "malformed JSON"; expect_code MALFORMED_JSON "malformed JSON"
node -e "process.stdout.write(JSON.stringify({email:'a@b.co',password:'x'.repeat(300000)}))" > "$RUN_DIR/big.json"
STATUS=$(curl -s -o "$RUN_DIR/body.big" -D "$HEADERS_FILE" -w '%{http_code}' -X POST "$BASE/v1/auth/login" -H 'Content-Type: application/json' --data-binary "@$RUN_DIR/big.json"); BODY=$(cat "$RUN_DIR/body.big"); check_envelope "POST /v1/auth/login (oversized)"
expect_json @status 413 "413"; expect_code PAYLOAD_TOO_LARGE "413"; expect_json @success false "oversized body also uses the envelope"
req GET /v1/definitely-not-a-route; expect_json @status 404 "unknown route"; expect_json @message "Cannot GET /v1/definitely-not-a-route" "message"

section "The one bodiless response: 304 Not Modified"
req GET /v1/reference; ETAG=$(header etag); expect_json @status 200 "reference data"
req GET /v1/reference "" -H "If-None-Match: $ETAG"; expect_status 304 "conditional request"; expect_eq "$BODY" "" "a 304 has no body (HTTP forbids one)"

section "Health"
req GET /health/live; expect_json @message "Service is running" "live"; expect_json .status ok "payload"
req GET /health/ready; expect_json @status 200 "ready"; expect_json .checks.redis up "payload carries the checks"

summary

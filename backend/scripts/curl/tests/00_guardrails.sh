#!/usr/bin/env bash
source "$(dirname "$0")/../lib.sh"

section "Health probes"
req GET /health/live;  expect_status 200 "liveness"
req GET /health/ready; expect_status 200 "readiness"; expect_json .checks.database up "database up"; expect_json .checks.redis up "redis up"

section "Unknown routes and methods are rejected in the standard envelope"
req GET /v1/does-not-exist;  expect_status 404 "unknown route"; expect_code NOT_FOUND "unknown route"
expect_header content-type "application/json" "JSON content type"; expect_json @success false "success is false"; expect_json @status 404 "status repeated in the body"; expect_json @data "[]" "data is an empty array"
req DELETE /v1/reference;    expect_status 404 "method not allowed on a known path"
req GET /;                   expect_status 404 "root path"

section "Only JSON bodies are entertained"
req POST /v1/auth/login "email=a&password=b" -H 'Content-Type: application/x-www-form-urlencoded'; expect_status 415 "form body"; expect_code UNSUPPORTED_MEDIA_TYPE "form body"
req POST /v1/auth/login '{"email":'; expect_status 400 "malformed JSON"; expect_code MALFORMED_JSON "malformed JSON"
node -e "process.stdout.write(JSON.stringify({email:'a@b.co',password:'x'.repeat(300000)}))" > "$RUN_DIR/big.json"
STATUS=$(curl -s -o "$RUN_DIR/body.big" -D "$HEADERS_FILE" -w '%{http_code}' -X POST "$BASE/v1/auth/login" -H 'Content-Type: application/json' --data-binary "@$RUN_DIR/big.json"); BODY=$(cat "$RUN_DIR/body.big")
expect_status 413 "oversized body"; expect_code PAYLOAD_TOO_LARGE "oversized body"
req POST /v1/auth/login '[]'; expect_status 400 "array instead of object"
req POST /v1/auth/login '"text"'; expect_status 400 "bare JSON string rejected (strict parser)"

section "Strict request validation"
req POST /v1/auth/login '{"email":"owner@democafe.test","password":"Passw0rd!2026","isAdmin":true}'
expect_status 400 "unknown field rejected"; expect_body_has 'Unrecognized key' "names the unknown key"
req POST /v1/auth/login '{"email":"not-an-email","password":"Passw0rd!2026"}'
expect_status 400 "invalid email"; expect_json '[0].path' body.email "error path points at the field"
req POST /v1/auth/login '{"email":"a@b.co","password":"short"}'; expect_status 400 "password too short"
req POST /v1/auth/login '{"email":"a@b.co","password":12345678}'; expect_status 400 "wrong type"
req POST /v1/auth/login '{}'; expect_status 400 "missing fields"
req GET /v1/public/tables/bad; expect_status 400 "malformed QR token in path"
load_demo_ids; as owner
req GET /v1/branches/not-a-uuid/floor; expect_status 400 "non-UUID path parameter"; expect_json '[0].path' params.branchId "param error path"
req GET "/v1/restaurants/$RESTAURANT/audit?limit=abc"; expect_status 400 "non-numeric query value"
req GET "/v1/restaurants/$RESTAURANT/audit?limit=101"; expect_status 400 "limit above the maximum"
req GET "/v1/restaurants/$RESTAURANT/audit?foo=1"; expect_status 400 "unknown query parameter"
req GET "/v1/restaurants/$RESTAURANT/audit?cursor=not-a-cursor"; expect_status 400 "tampered pagination cursor"
req GET "/v1/restaurants/$(uuid)/audit"; expect_status 404 "unknown restaurant id is a 404, never a leak"

section "Security headers"
as none
req GET /v1/reference
expect_header x-content-type-options nosniff "nosniff"
expect_header strict-transport-security "max-age" "HSTS"
[ -z "$(header x-powered-by)" ] && pass "x-powered-by hidden" || fail "x-powered-by hidden" "header present"
expect_header x-request-id "^[0-9a-f-]{36}$" "request id generated"
req GET /v1/reference "" -H 'X-Request-Id: trace-abc-12345'
expect_header x-request-id "^trace-abc-12345$" "well-formed request id echoed"
req GET /v1/reference "" -H 'X-Request-Id: bad id with spaces!'
expect_header x-request-id "^[0-9a-f-]{36}$" "malformed request id replaced"

section "Authentication is required by default"
req GET /v1/auth/me; expect_status 401 "no token"; expect_code UNAUTHENTICATED "no token"
as "garbage.token.value"; req GET /v1/auth/me; expect_status 401 "garbage token"
as owner; good="$T"; as "${good%?}x"; req GET /v1/auth/me; expect_status 401 "tampered signature"
as none; req GET "/v1/branches/$(uuid)/floor"; expect_status 401 "protected route without token"

section "CORS"
req OPTIONS /v1/reference "" -H 'Origin: http://localhost:3000' -H 'Access-Control-Request-Method: GET'
expect_header access-control-allow-origin "http://localhost:3000" "allowed origin"
req OPTIONS /v1/reference "" -H 'Origin: http://evil.example' -H 'Access-Control-Request-Method: GET'
[ -z "$(header access-control-allow-origin)" ] && pass "foreign origin not allowed" || fail "foreign origin not allowed" "$(header access-control-allow-origin)"

summary

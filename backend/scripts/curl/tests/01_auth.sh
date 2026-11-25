#!/usr/bin/env bash
source "$(dirname "$0")/../lib.sh"

section "Login"
as none
req POST /v1/auth/login '{"email":"qa@democafe.test","password":"Passw0rd!2026"}'
WAITER_TOKEN=$(jv .accessToken); expect_status 200 "valid credentials"; expect_json_match .accessToken '^eyJ' "access token issued"
expect_json .expiresInSec 900 "15 minute access token"; expect_json_match .refreshToken '.{40,}' "mobile client gets refresh token in body"
expect_json .user.memberships[0].role WAITER "membership role returned"; expect_body_lacks passwordHash "no password hash leaks"
req POST /v1/auth/login '{"email":"QA@DemoCafe.test","password":"Passw0rd!2026"}'; expect_status 200 "email is case-insensitive"
req POST /v1/auth/login '{"email":"qa@democafe.test","password":"Passw0rd!2026"}' -H 'X-Client-Platform: web'
expect_status 200 "web client login"; expect_json .refreshToken "<undefined>" "web: refresh token not in body"
expect_header set-cookie "ts_refresh=.*HttpOnly" "web: refresh token is an httpOnly cookie"
req POST /v1/auth/login '{"email":"qa@democafe.test","password":"Passw0rd!2026"}' -H 'X-Client-Platform: toaster'; expect_status 400 "unknown client platform"

section "Bad credentials give one indistinguishable answer"
req POST /v1/auth/login '{"email":"qa@democafe.test","password":"wrong-password"}'; expect_status 401 "wrong password"; expect_code INVALID_CREDENTIALS "wrong password"; msg1=$(jv @message)
req POST /v1/auth/login '{"email":"nobody@democafe.test","password":"wrong-password"}'; expect_status 401 "unknown email"; expect_code INVALID_CREDENTIALS "unknown email"
expect_eq "$(jv @message)" "$msg1" "same message for unknown email and wrong password"
req POST /v1/auth/login '{"email":"former@democafe.test","password":"Passw0rd!2026"}'; expect_status 401 "deactivated account cannot sign in"

section "Current user"
T="$WAITER_TOKEN"; req GET /v1/auth/me; expect_status 200 "me"; expect_json .email qa@democafe.test "me returns the caller"

section "Refresh-token rotation"
as none
req POST /v1/auth/login '{"email":"kitchen@democafe.test","password":"Passw0rd!2026"}'; R1=$(jv .refreshToken)
req POST /v1/auth/refresh "{\"refreshToken\":\"$R1\"}"; expect_status 200 "refresh with valid token"; R2=$(jv .refreshToken)
[ "$R1" != "$R2" ] && pass "refresh token rotated" || fail "refresh token rotated" "same token returned"
req POST /v1/auth/refresh "{\"refreshToken\":\"$R1\"}"; expect_status 401 "old token is rejected"; expect_code TOKEN_REUSED "reuse detected"
req POST /v1/auth/refresh "{\"refreshToken\":\"$R2\"}"; expect_status 401 "reuse revokes the whole family (new token dead too)"
req POST /v1/auth/refresh '{}'; expect_status 401 "refresh without token"
req POST /v1/auth/refresh '{"refreshToken":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}'; expect_status 401 "unknown refresh token"

section "Concurrent use of one refresh token: exactly one winner"
req POST /v1/auth/login '{"email":"kitchen@democafe.test","password":"Passw0rd!2026"}'; R3=$(jv .refreshToken)
result=$(parallel 6 POST /v1/auth/refresh "{\"refreshToken\":\"$R3\"}")
echo "         outcomes: $result"
[[ "$result" == *"1x200"* ]] && pass "exactly one concurrent refresh succeeds" || fail "exactly one concurrent refresh succeeds" "$result"

section "Logout"
req POST /v1/auth/login '{"email":"kitchen@democafe.test","password":"Passw0rd!2026"}'; R4=$(jv .refreshToken)
req POST /v1/auth/logout "{\"refreshToken\":\"$R4\"}"; expect_status 200 "logout"; expect_json @data "[]" "nothing to send: data is an empty array"
req POST /v1/auth/refresh "{\"refreshToken\":\"$R4\"}"; expect_status 401 "token unusable after logout"
req POST /v1/auth/logout '{}'; expect_status 200 "logout is idempotent"

section "Brute-force protection (Redis sliding window, per IP + email)"
for i in 1 2 3 4 5 6; do req POST /v1/auth/login '{"email":"ratelimit@test.test","password":"wrong-password"}'; done
expect_status 429 "6th attempt within a minute is blocked"; expect_code RATE_LIMITED "blocked"; expect_header retry-after "^[0-9]+$" "Retry-After header"
req POST /v1/auth/login '{"email":"other-person@test.test","password":"wrong-password"}'; expect_status 401 "another email is not affected"

summary

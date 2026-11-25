# Identity (authentication)

Staff sign in with email and password and receive a short-lived access token plus a rotating refresh token. The same flow serves the web app
(refresh token in an httpOnly cookie) and the mobile app (refresh token in the response body). Guests never sign in; see [sessions.md](sessions.md).

**Tables** `users`, `auth_refresh_tokens` &nbsp;|&nbsp; **Code** `apps/api/src/modules/identity/`

## Endpoints

| Method | Path | Auth | Rate policy | Purpose |
|--------|------|------|-------------|---------|
| POST | `/v1/auth/login` | public | `login` (5/min per IP+email) | Sign in |
| POST | `/v1/auth/refresh` | public | `refresh` | Rotate the refresh token, get a new access token |
| POST | `/v1/auth/logout` | public | `refresh` | Revoke the session family |
| GET | `/v1/auth/me` | staff | default | The signed-in user and their restaurants |

### POST /v1/auth/login

Headers: `Content-Type: application/json`; optional `X-Client-Platform: web | mobile` (default `mobile`; any other value is `400`).

Body (strict):

| Field | Type | Rules |
|-------|------|-------|
| `email` | string | trimmed, lowercased, valid email, max 254 |
| `password` | string | 8 to 128 characters |

`200` response:

```json
{
  "user": { "id": "uuid", "email": "waiter@democafe.test", "fullName": "Demo Waiter",
            "memberships": [{ "role": "WAITER", "restaurant": { "id": "uuid", "name": "Demo Cafe", "slug": "demo-cafe" } }] },
  "accessToken": "eyJ...", "expiresInSec": 900, "refreshToken": "r7F..."   // refreshToken only for mobile
}
```

For `web` the refresh token is **not** in the body; it is set as `ts_refresh` (httpOnly, `SameSite=Lax`, path `/v1/auth`, 30 days, `Secure` in production).

Errors: `400` validation, `401 INVALID_CREDENTIALS` (identical for wrong password, unknown email and deactivated account; Argon2 is always
verified against a decoy hash so timing does not reveal which), `429` after 5 attempts in a minute for the same IP and email.

```bash
curl -X POST http://localhost:3001/v1/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"waiter@democafe.test","password":"Passw0rd!2026"}'
```

### POST /v1/auth/refresh

Body: `{ "refreshToken": "..." }` (mobile) or an empty object with the `ts_refresh` cookie (web). `200` returns a **new** `accessToken` and rotated refresh token
(same delivery rules as login). Errors: `401 UNAUTHENTICATED` (missing, unknown, expired token or deactivated user),
`401 TOKEN_REUSED` when an already-used token is presented: that proves theft, so every token of the same session family is revoked.
Two simultaneous refreshes with one token: exactly one succeeds (`revokeIfActive` is an atomic conditional update), the rest are treated as reuse.

### POST /v1/auth/logout

Body as for refresh. Always `200` with `data: []`, idempotent; revokes the whole family and clears the cookie.

### GET /v1/auth/me

`200` returns `{ id, email, fullName, memberships: [{ role, restaurant: { id, name, slug } }] }`. `401` when the token is missing or invalid.

## Behaviour and security notes

* Passwords: Argon2id. Refresh tokens: 256 random bits, stored only as an HMAC-SHA256 (server pepper) hash, 30-day expiry, one row per rotation, grouped by `family_id`.
* Access tokens carry only the user id; memberships are loaded from Redis/DB per request, so role changes and removals apply within the next request.
* The token types cannot be mixed: staff tokens fail on guest routes and vice versa (different secret and audience).
* Brute-force: Redis sliding window per IP and email; a different email from the same IP has its own budget.

## Tested by

`scripts/curl/tests/01_auth.sh` (34 checks: login variants, cookie vs body, indistinguishable errors, rotation, reuse revocation, the concurrent-refresh race, logout, brute-force limit)
and `00_guardrails.sh` (tampered tokens, 401 paths).

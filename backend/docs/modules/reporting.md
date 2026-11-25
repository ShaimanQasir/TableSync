# Reporting

Three management reports. Only **approved, uncancelled, unvoided** order lines count. Money is returned as integer paisa.

**Code** `modules/reporting/` (read-only SQL) &nbsp;|&nbsp; **Roles** OWNER and MANAGER &nbsp;|&nbsp; tenant-scoped (another restaurant: `404`, waiter or kitchen: `403`)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/v1/restaurants/:restaurantId/reports/sales?from&to` | Sales per branch per day |
| GET | `/v1/restaurants/:restaurantId/reports/best-sellers?from&to&limit` | Top dishes |
| GET | `/v1/restaurants/:restaurantId/reports/prep-times?from&to` | Average cooking time per dish vs its target |

## Query parameters (strict)

| Param | Rules |
|-------|-------|
| `from`, `to` | ISO dates `YYYY-MM-DD`, both required; `from` must not be after `to`; the range is at most 366 days (`400` otherwise); impossible dates such as `2026-13-45` are `400` |
| `limit` (best sellers) | integer 1..50, default 10 |

Unknown parameters (for example `format=csv`) are `400`. A day is the **branch's local calendar day** (its time zone), so a late-night order lands on the right date.

## Responses

**sales** `[ { "day": "2026-11-25", "branchId", "branchName", "orders": 7, "itemsSold": 19, "grossMinor": 1264200 } ]`
(`grossMinor` is food revenue before service charge and tax: quantity x the price snapshot).

**best-sellers** `[ { "dishId", "dishName", "quantity": 12, "revenueMinor": 468000 } ]` sorted by quantity then revenue. At most `limit` rows. Names use the restaurant's default language.

**prep-times** `[ { "dishId", "dishName", "station", "cooked": 4, "averageSeconds": 312, "targetSeconds": 1080 } ]` for items that were both started and marked ready, slowest first.

An empty period returns `[]`.

## Tested by
`07_recommendations_reports.sh` section "Management reports": integer money and counts, sorting and limit, date validation, RBAC and tenancy.

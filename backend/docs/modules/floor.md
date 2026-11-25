# Floor (areas, tables, QR codes, live map)

The physical layout of a branch: **areas** (Indoor, Terrace) containing **tables** with a position for the floor-map editor, and the QR code of each table.

**Tables** `floor_areas`, `dining_tables`, view `v_table_status` &nbsp;|&nbsp; **Code** `modules/floor/`

## Endpoints

| Method | Path | Roles | Purpose |
|--------|------|-------|---------|
| GET | `/v1/branches/:branchId/floor` | any staff | Areas, active tables and each table's live status |
| GET | `/v1/branches/:branchId/qr-cards` | OWNER, MANAGER | One printable card per active table |
| POST | `/v1/branches/:branchId/areas` | OWNER, MANAGER | Create an area |
| PATCH | `/v1/areas/:areaId` | OWNER, MANAGER | Rename or reorder |
| DELETE | `/v1/areas/:areaId` | OWNER, MANAGER | Delete an empty area (`200`, `data: []`) |
| POST | `/v1/areas/:areaId/tables` | OWNER, MANAGER | Create a table |
| PATCH | `/v1/tables/:tableId` | OWNER, MANAGER | Move, resize, relabel, change shape or area |
| DELETE | `/v1/tables/:tableId` | OWNER, MANAGER | Archive a table (`200`, `data: []`) |
| GET | `/v1/tables/:tableId/qr` | OWNER, MANAGER | QR token and guest URL |
| POST | `/v1/tables/:tableId/qr/rotate` | OWNER, MANAGER | Replace the QR token (`201`) |

### GET /v1/branches/:branchId/floor
```json
{ "areas": [ { "id": "uuid", "name": "Indoor", "sortOrder": 0,
    "tables": [ { "id": "uuid", "floorAreaId": "uuid", "label": "T1", "seats": 4, "posX": 0, "posY": 0, "width": 60, "height": 60,
                  "shape": "SQUARE", "status": "FREE", "sessionId": null } ] } ] }
```

`status` is derived by the view, never stored:

| Status | Meaning |
|--------|---------|
| `FREE` | no open session |
| `SEATED` | open session, nothing approved |
| `ORDERED` | an approved item is not yet served |
| `FOOD_READY` | an item is ready and not yet served |
| `NEEDS_HELP` | an open non-bill call |
| `BILL_REQUESTED` | an open BILL call |
| `PAYING` | a payment is awaiting confirmation |

Precedence when several apply: `BILL_REQUESTED`, `PAYING`, `NEEDS_HELP`, `FOOD_READY`, `ORDERED`, `SEATED`. The query count is constant
(areas, tables, view = about 4 statements) however many tables there are.

### Areas
Create: `{ "name": string(1..120), "sortOrder": int 0..32000 (default 0) }`. Duplicate name in the branch: `409`. Update: either field, at least one.
Delete is refused with `409` while the area has any tables, **including archived ones** (history is kept).

### Tables

| Field | Type | Default / rules |
|-------|------|-----------------|
| `label` | string 1..20 | required; unique within the area (`409`) |
| `seats` | int 1..50 | 4 |
| `posX`, `posY` | int 0..5000 | 0 |
| `width`, `height` | int 1..1000 | 60 |
| `shape` | `SQUARE | ROUND | RECT` | `SQUARE` |
| `floorAreaId` (update only) | uuid | must be an area of the **same branch**, else `422 UNKNOWN_REFERENCE` |

Clients cannot choose `qrToken` (`400`). Archiving is `409 SESSION_ALREADY_OPEN` while the table has an open session; archived tables vanish from the floor and QR cards.

### QR codes
A token is 128 random bits (URL-safe, 22 characters). `GET .../qr` returns
`{ "tableId", "label", "qrToken", "url": "<PUBLIC_WEB_URL>/r/<restaurant-slug>/t/<qrToken>" }`. **Rotating** immediately kills every printed copy of the old
code (the public lookup answers `404`), for example after a code was photographed and abused. `qr-cards` returns the same fields plus `area` for each table, ready for a PDF.

## Events
Whenever a status may change (order, call, session, payment, bill) the service publishes `table.status_changed` `{ tableId, status, sessionId }` to the branch floor room, after commit.

## Tested by
`03_floor_sessions.sh` sections "Live floor map", "Areas and tables", "QR codes" (query-count check, validation, tenancy, rotation).

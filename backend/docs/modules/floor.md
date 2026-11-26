# Floor (areas, tables, QR codes, live map)

The physical layout of a branch: **areas** (Indoor, Terrace) containing **tables** with a position for the floor-map editor, and the QR code of each table.

**Tables** `floor_areas`, `dining_tables`, `table_qr_images`, view `v_table_status` &nbsp;|&nbsp; **Code** `modules/floor/`

## Endpoints

| Method | Path | Roles | Purpose |
|--------|------|-------|---------|
| GET | `/v1/branches/:branchId/floor` | any staff | Areas, active tables and each table's live status |
| GET | `/v1/branches/:branchId/qr-cards` | OWNER, MANAGER | One printable card per active table |
| POST | `/v1/branches/:branchId/areas` | OWNER, MANAGER | Create an area |
| PATCH | `/v1/areas/:areaId` | OWNER, MANAGER | Rename or reorder |
| DELETE | `/v1/areas/:areaId` | OWNER, MANAGER | Remove an area with no active tables (`200`, `data: []`) |
| POST | `/v1/areas/:areaId/tables` | OWNER, MANAGER | Create a table and its QR picture |
| PATCH | `/v1/tables/:tableId` | OWNER, MANAGER | Move, resize, relabel, change shape or area |
| DELETE | `/v1/tables/:tableId` | OWNER, MANAGER | Remove a table (`200`, `data: []`) |
| GET | `/v1/tables/:tableId/qr` | OWNER, MANAGER, WAITER | Guest URL and QR picture |
| POST | `/v1/tables/:tableId/qr/rotate` | OWNER, MANAGER | Replace the QR token (`201`) |

### GET /v1/branches/:branchId/floor
```json
{ "areas": [ { "id": "uuid", "name": "Indoor", "sortOrder": 0,
    "tables": [ { "id": "uuid", "floorAreaId": "uuid", "label": "T1", "seats": 5, "posX": 0, "posY": 0, "width": 60, "height": 60,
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
Removal is refused with `409` while the area has active tables. An area that never had tables is deleted; one that did is **archived** so past
orders keep their history. A removed area answers `404`, and its name can be used again.

### Tables

| Field | Type | Default / rules |
|-------|------|-----------------|
| `label` | string 1..20 | required; unique among the area's active tables (`409`) |
| `seats` | int 1..50 | 5 |
| `posX`, `posY` | int 0..5000 | 0 |
| `width`, `height` | int 1..1000 | 60 |
| `shape` | `SQUARE | ROUND | RECT` | `SQUARE` |
| `floorAreaId` (update only) | uuid | must be an area of the **same branch**, else `422 UNKNOWN_REFERENCE` |

Clients cannot choose `qrToken` (`400`). `POST` answers with the table plus `qr: { url, imageUrl, storage }`.
Removing is `409 SESSION_ALREADY_OPEN` while the table is seated. A removed table vanishes from the floor and cards, its picture is deleted,
its code stops working, every route for it answers `404`, and its label can be used again. Seating, moving and removing the same table are
serialised with a per-table advisory lock, so a table cannot be removed while someone is being seated at it.

### QR codes
A token is 128 random bits (URL-safe, 22 characters). `GET .../qr` (and each entry of `qr-cards`) returns
`{ "tableId", "label", "seats", "area", "qrToken", "url": "<PUBLIC_WEB_URL>/r/<restaurant-slug>/t/<qrToken>", "imageUrl", "storage" }`.
**Rotating** immediately kills every printed copy of the old code (the public lookup answers `404`) and replaces the picture.

#### The stored picture
`npm run check:cloudinary` verifies the configured key end to end (sign in, upload, delete). A **403** means the key is valid but has no permission
to create assets: give it that permission in the Cloudinary console (Settings > API Keys).
Every table has one PNG of its code, recorded in `table_qr_images` (encoded address, image address, storage, Cloudinary asset id).

| Setting | `storage` | `imageUrl` |
|---------|-----------|------------|
| `CLOUDINARY_URL` set | `CLOUDINARY` | `https://res.cloudinary.com/...`, uploaded to `CLOUDINARY_FOLDER` under a name derived from the table id and a hash of the secret code |
| not set | `DATABASE` | a `data:image/png;base64,...` URL |

A picture is made when a table is created, and re-made on demand whenever it is missing (existing and seeded tables), the encoded address
changed (new code or new `PUBLIC_WEB_URL`) or the storage setting changed. **An upload failure never blocks anything**: the picture is kept
in the database, uploads pause for 30 seconds (so nobody waits on a failing service), and the next request after that tries again. Uploads and deletions happen outside database transactions. The image address
is public to anyone who has it, exactly like the printed card.

## Events
Whenever a status may change (order, call, session, payment, bill) the service publishes `table.status_changed` `{ tableId, status, sessionId }` to the branch floor room, after commit.

## Tested by
`03_floor_sessions.sh` sections "Live floor map", "Areas and tables", "Dynamic floor", "QR codes" (query-count check, validation, tenancy,
rotation, removal and re-adding). `npm run test:cloudinary` runs the API against a local stand-in for Cloudinary: signed upload, the uploaded
picture decoding to the table address, reuse, rotation, deletion and outage recovery.

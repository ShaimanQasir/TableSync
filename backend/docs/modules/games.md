# Table games

Guests play while they wait, alone or with everyone at the same table. A table session is the room: no extra code or QR.
**Menu Quiz** is the first game.

## Pieces
| Where | What |
|---|---|
| `packages/contracts/src/games.ts` | events, payload schemas, view types |
| `packages/games` | pure engines and the question generator; the server and the phone (solo, offline) run the same code |
| `apps/api/src/modules/games` | gateway, service, Redis match store, deadline scheduler, results |
| `frontend/src/features/guest/play` | the Play tab |

## Protocol
Socket.IO namespace `/games`. Handshake `auth: { token, protocol }` with a guest token for an open session; an old
`protocol` is refused with `OUTDATED_CLIENT`. Every message takes an acknowledgement shaped `{ status, success, message, data }`;
a refusal carries `data.code`.

| Phone to server | Payload |
|---|---|
| `lobby.list` | `{}` |
| `match.create` | `{ gameKey }` (the creator hosts) |
| `match.join`, `match.leave`, `match.start`, `match.sync` | `{ matchId }` |
| `match.move` | `{ matchId, moveId, move }`; repeat a send with the same `moveId` |

| Server to phone | Content |
|---|---|
| `lobby.updated` | the table's matches |
| `match.view` | this player's own view, with `version`, `serverTime`, `deadline` |
| `match.ended` | reason and results |

## Rules enforced
- The REST guards do not cover these messages: the gateway checks the session, a rate limit (60 messages and 20 moves per
  10 s, 5 new matches per minute) and the payload itself. Another table's match answers `MATCH_NOT_FOUND`.
- Matches are saved to Redis with a compare-and-set on `version`. Results go to PostgreSQL when a started match ends.
- At most 3 active matches per table, 20 players per match, one match per guest. A dropped phone keeps its seat for 60 s;
  a match with nobody connected ends after 5 minutes; closing the table ends its matches and disconnects its sockets.
- `branches.games_enabled` switches games off (`PATCH /v1/branches/{id}` with `gamesEnabled`).

## Adding a game
Add an engine implementing `GameDefinition`, register it in `GAMES`, add its key to `GAME_KEYS`, and add a screen. The
gateway does not change. The view types in the contract currently describe the quiz and will need widening.

## Tests
`npm test` (engine unit and property tests) and `npm run test:games` against a running API with demo data.

## Not built yet
Four in a Row, Memory Match, the "join this game" banner on other screens, an owner switch in the staff app, the load test,
and running on several API instances (needs a Socket.IO adapter).

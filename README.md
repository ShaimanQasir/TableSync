# TableSync

QR-code table ordering, kitchen display and fair-split billing for restaurants.

```
tablesync/
  backend/    NestJS API, PostgreSQL schema and migrations, Redis, Socket.IO, shared contracts, tests, documentation
  frontend/   Next.js web app for guests and staff; talks to the backend only over HTTP and Socket.IO
  deploy/     Docker deployment: reverse proxy config, one-command start, verification and backup scripts
```

The two folders are independent: the backend runs and is fully tested without the frontend, and the frontend needs nothing from the backend except its public API and the
small `@tablesync/contracts` package (request schemas, enums, error codes, socket event names).

* **Run everything with Docker (one command):** `bash deploy/up.sh`, see [deploy/README.md](deploy/README.md)
* **Run the backend:** see [backend/README.md](backend/README.md)
* **Run the web app:** see [frontend/README.md](frontend/README.md)
* **Build another client (mobile) against the API:** read [backend/docs/frontend-integration.md](backend/docs/frontend-integration.md); the web app's `src/api` folder is framework-free and a good starting point
* **All documentation:** [backend/docs/README.md](backend/docs/README.md)

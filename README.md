# Relay

Relay is a small incident tracker for an engineering team. When a payment service starts timing out, an engineer can record the impact, mark the severity, and leave a timestamped account of the recovery. The next person on call can see what changed without searching a chat thread.

![Relay dashboard with service, severity, status and time since the last update](docs/dashboard.png)

[Incident timeline](docs/timeline.png) · [Mobile dashboard](docs/mobile.png) · [Design walkthrough](docs/design.md)

## Run locally

Use Node.js 22.13+ and npm. Tested on Windows with Node.js 24.14.0 and Chrome.

```sh
git clone https://github.com/Akash-Deepak05/relay-incident-tracker.git
cd relay-incident-tracker
npm ci
npm run dev
```

Open [http://127.0.0.1:4000](http://127.0.0.1:4000). One process serves the React client and the API. Stop it with Ctrl+C.

With no `MONGODB_URI`, the development command starts a real local MongoDB process using `mongodb-memory-server-core`. The first run needs internet access to download the MongoDB binary (about 882 MB on the Windows machine used for testing). Subsequent runs use the cached binary. The local database lives in the ignored `.data/` directory. It starts with 15 fictional incidents and keeps changes across restarts.

### Use an existing MongoDB instance

Copy `.env.example` to `.env` and set `MONGODB_URI` to a dedicated database, for example `mongodb://127.0.0.1:27017/relay`. Keep credentials out of Git. Set `PORT` to change the HTTP port. An external database starts without sample data. Run `npm run seed` once if you want the examples. This command skips an initialized database.

Use `npm run dev` for the source client, or run the following with `MONGODB_URI` set to serve the optimized build.

```sh
npm run build
npm start
```

## Try a handoff

1. Choose **New incident**. Enter “Checkout requests timing out”, choose Payments as the service and set severity to High. New reports start in **Investigating**.
2. Open the incident, change its status to **Mitigating**, and post a note about the rollback. The timeline records the status change and the note together.
3. Mark it **Resolved**. Reload the page, filter by status and search for the title, service or incident number. **Activity** shows the recovery history across services.
4. Open the incident again to edit details, reopen the investigation or confirm permanent deletion.

The four overview cards filter by status. Their charts sample all remaining incidents every 12 hours over seven days. Search and severity filters affect the list only. Sort by latest update, report time or severity. Refresh to load another tab’s changes.

## Architecture

| Layer | Implementation |
| --- | --- |
| Client | React 19, Vite, native fetch, Lucide icons and locally bundled DM Sans. The dashboard, activity feed and dialog share the incident list in `client/main.jsx`. |
| Validation | Zod schemas in `shared/incident.js` trim strings and enforce length limits, enums and allowed fields on both sides of the API. |
| HTTP | Node.js and Express 5. `server/app.js` defines JSON parsing and error handling. `server/incidents.js` owns the CRUD routes. |
| Storage | The MongoDB Node.js driver stores incidents with embedded histories and a version number. A separate counter assigns readable incident numbers. |

### API

Send JSON with `Content-Type: application/json` for writes. The numeric MongoDB ID `15` appears as `INC-015` in the UI.

| Method | Path | Successful response |
| --- | --- | --- |
| GET | `/api/incidents` | 200, array sorted by last update and ID descending |
| GET | `/api/incidents/:id` | 200, incident with history |
| POST | `/api/incidents` | 201, new incident and Location header |
| PATCH | `/api/incidents/:id` | 200, updated incident and incremented version |
| DELETE | `/api/incidents/:id` | 204, no body |

A new report requires `title` (4–100 characters), `service` (2–40) and `severity` (Critical, High, Medium or Low). The optional description accepts up to 1,500 characters. For an update, send the current version with changes, a note of up to 1,000 characters, or both.

```json
{ "version": 1, "status": "Mitigating", "note": "Rolled back the release." }
```

A delete needs the latest version, for example `{"version":2}`. Errors return a JSON object with an `error` message. Clients can distinguish invalid input (400), missing records (404), stale writes (409), excessive payloads (413) and unsupported content types (415).

## Verification

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

- Nine [API and database tests](tests/api.test.js) use the Node test runner and Supertest to exercise real MongoDB writes, validation, simultaneous creation, conflicting updates, description edits, timeline integrity, reopening, deletion and persistence across a restart.
- Four [Playwright tests](tests/workflow.spec.js) exercise the built client on port 4175, including filters, pagination, the report-to-resolution workflow, conflicting edits across two tabs, reload, activity, deletion, a mobile viewport and recovery after a failed fetch.
- Both suites create isolated databases and ignore `MONGODB_URI`. To use an installed Chrome browser instead of downloading Chromium, set `PW_CHANNEL=chrome` in the environment. Set `CAPTURE=1` to regenerate the screenshots during browser testing.

## AI development experience with Code0

The [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) helped trace the React form, Express routes and database setup using Graph, Functions and Git Tree. Code0 Chat then reviewed code excerpts and descriptions of the existing tests. The three reviews below led to new checks against the running API and MongoDB. Codex also assisted with implementation, debugging, testing and documentation.

### 1. Preserve descriptions when posting notes

**Code0 Chat’s finding.** The [shared Zod schema](shared/incident.js) runs in both the React dialog and the API. The create schema defaults a missing description to an empty string. Keeping that default on PATCH could silently erase text when someone posts a note. Chat suggested testing `null` and whitespace separately.

**Verification and outcome.** Parsing the update twice confirmed that `removeDefault()` keeps an omitted description out of MongoDB’s `$set`. The [API tests](tests/api.test.js) now check that `null` returns 400 and leaves the entire document unchanged, including its version and history. Whitespace trims to an empty string and clears the description. Posting a note alone preserves it.

### 2. Race an edit against a delete

**Code0 Chat’s finding.** The first version check in [the router](server/incidents.js) can detect an already stale request. The atomic MongoDB filter on `{ _id, version }` protects against a change after that read. The [two-tab browser test](tests/workflow.spec.js) covers competing edits. Chat suggested testing a DELETE against a PATCH for the same version as well.

**Verification and outcome.** A new [API test](tests/api.test.js) sends both requests concurrently and checks the stored result. If PATCH wins, DELETE returns 409 and the document contains the new note. If DELETE wins, PATCH returns 404 when the first read misses, or 409 when the conditional write misses. In a separate 30-run check against a local MongoDB process, all three response combinations occurred. Exactly one write succeeded in every run.

### 3. Verify persistence and isolate test data

**Code0 Chat’s finding.** Reopening the same database proves that records survive a normal restart. Chat pointed out that this alone says nothing about whether a temporary test database can see or change the saved records.

**Verification and outcome.** The [restart test](tests/api.test.js) now closes a database containing 16 incidents, starts an empty temporary instance, writes a test-only incident there and closes it. Reopening the original directory returned all 16 records unchanged and skipped reseeding. Both test suites also passed with `MONGODB_URI` pointing to an unreachable local port. Crash recovery and power loss remain untested. The [design walkthrough](docs/design.md) covers the original Windows persistence issue.

## Limitations

- Relay is a local, single-workspace application without authentication, authorization or automatic monitoring. The initials are decorative. Keep the server on loopback and use synthetic data.
- The client loads all incidents and their histories. For large deployments, move filtering and pagination into MongoDB and bound the history size.
- Changes from other tabs appear after refresh. A conflict requires reopening the refreshed record and reapplying the change. Deleting an incident also removes its activity and historical chart contributions.
- Incident numbers are unique but may have gaps if an insert fails after the counter increments.

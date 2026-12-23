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

- Seven [API and database tests](tests/api.test.js) use the Node test runner and Supertest to exercise real MongoDB writes, validation, simultaneous creation, conflicting updates, description edits, timeline integrity, reopening, deletion and immediate restart persistence.
- Four [Playwright tests](tests/workflow.spec.js) exercise the built client on port 4175, including filters, pagination, the report-to-resolution workflow, conflicting edits across two tabs, reload, activity, deletion, a mobile viewport and recovery after a failed fetch.
- Both suites create isolated databases and ignore `MONGODB_URI`. To use an installed Chrome browser instead of downloading Chromium, set `PW_CHANNEL=chrome` in the environment. Set `CAPTURE=1` to regenerate the screenshots during browser testing.

## AI development experience with Code0

The [Code0 VS Code extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0) indexed Relay at commit `863d96c`. Its Graph, Functions and Git Tree views guided three reviews. Code0 Chat could not start its provider on Windows, so the findings below come from those views and independent checks. Codex assisted with planning, implementation, debugging, tests and documentation.

### 1. Preserve the description when posting a note

Code0’s **Functions** view mapped the incident board from `main.jsx` through `IncidentDialog.jsx` to `api.js`. The **Files graph** showed five consumers of [the shared schema](shared/incident.js), including both the dialog and the Express router. That made both validation steps worth checking.

Parsing the same update twice confirmed that an omitted description stays absent. An explicit empty string survives parsing. A new [API regression test](tests/api.test.js) reads MongoDB after each operation and confirms that posting a note preserves the description while deliberately clearing it leaves the note intact.

### 2. Prevent stale edits from overwriting newer updates

Code0 grouped five routes under **Incident tracking API**. Opening the [API commit](https://github.com/Akash-Deepak05/relay-incident-tracker/commit/2817fa2d2200a2628c977a10b6efd58281f5b13e) in **Git Tree** exposed two separate checks in [the router](server/incidents.js). The initial comparison catches an already stale version. Matching the ID and version again in the MongoDB write covers changes between the read and the write.

A new [two-tab Playwright test](tests/workflow.spec.js) submitted different notes from the same version. The second tab received HTTP 409 and retained its unsaved draft. After reload, only the accepted note appeared in the timeline. The API suite also verified that a stale delete cannot remove the updated record.

### 3. Check restart durability and test isolation

The **Functions** view linked `database.js` to startup and seeding. **Git Tree** paired the [journal acknowledgement change](https://github.com/Akash-Deepak05/relay-incident-tracker/commit/77879756039f07555fedbb405c41f9f81b867fde) with its restart test. Reviewing the diff showed where the persistent local connection requests `j: true` and how the test supplies its own database directory.

Both suites passed with `MONGODB_URI` set to an unreachable local endpoint. The restart test reopened the same temporary directory, confirmed that reseeding was skipped and matched all 16 records against the pre-shutdown response. The [design walkthrough](docs/design.md) explains the original data-loss bug.

## Limitations

- Relay is a local, single-workspace application without authentication, authorization or automatic monitoring. The initials are decorative. Keep the server on loopback and use synthetic data.
- The client loads all incidents and their histories. For large deployments, move filtering and pagination into MongoDB and bound the history size.
- Changes from other tabs appear after refresh. A conflict requires reopening the refreshed record and reapplying the change. Deleting an incident also removes its activity and historical chart contributions.
- Incident numbers are unique but may have gaps if an insert fails after the counter increments.

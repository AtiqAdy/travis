# TRAVIS system design

How TRAVIS is built, why it is built that way, and where its limits are. Measurements are from 31 December 2026 on the development laptop.

## 1. What it must do

| Who | Needs |
|---|---|
| Commuters, no account | See congestion now, on a map and as a list, plus notices and the usual pattern |
| Authorities, approved by an administrator | Reports for up to a year, CSV download, posting road notices |
| Administrators | Manage sensors, locations, thresholds and access; receive alerts |
| ESP32 boards | Send a vehicle count, battery and signal strength with one HTTP request |

Qualities that shaped the design:

- **Fresh:** a new reading is visible within about 7 seconds (5 s page refresh + 2 s cache).
- **Honest:** a sensor silent for 3 minutes counts as offline and its old value is not shown as live.
- **Small:** one computer, 8 GB of memory, one command to start.
- **Accessible:** WCAG 2.2 AA. The map is never the only way to read the data.

## 2. Architecture

```mermaid
flowchart LR
  B[Browser] -->|HTTP :8080| W
  E[ESP32 boards] -->|POST /api/readings + device key| W
  B -.->|map images| O[(OpenStreetMap)]
  subgraph Docker Compose
    W[web: nginx + Angular files] -->|/api/| A[api: Express]
    A --> D[(db: MySQL 8.4)]
    M[alert check, every minute] --- A
  end
  A -.->|optional SMTP| S[Email server]
```

- **web** serves the Angular app and passes `/api/` on. It is the only service open to the network.
- **api** holds all rules: access, validation, congestion, alerts. It keeps no data that cannot be lost.
- **db** is the only place data is stored, in the `db-data` volume. Its port is open to this computer only, for development.

## 3. Data flow

```mermaid
sequenceDiagram
  participant E as ESP32
  participant A as API
  participant D as MySQL
  participant B as Browser
  E->>A: POST /api/readings
  A->>A: check device key and values
  A->>D: one transaction: raw reading + hourly summary
  B->>A: GET /api/public/live (every 5 s)
  A->>D: only if the cached answer is older than 2 s
  A-->>B: vehicles, congestion and status per location
  B->>B: update list and map signs
```

Congestion of a sensor = `min(100, vehicle_count / max_capacity × 100)`. A location adds up the vehicles and capacity of its online ultrasonic sensors. The status compares that with the thresholds: Free Flow, Moderate or Heavy. The rules are in `travis-api/src/congestion.js`.

## 4. Data model

```mermaid
erDiagram
  locations ||--o{ sensors : has
  sensors ||--o{ readings : "sends (raw)"
  sensors ||--o{ readings_hourly : "summarised per hour"
  locations |o--o{ notices : "about"
  users |o--o{ notices : posts
  users ||--o| password_resets : requests
```

`thresholds` (one row), `alerts` and `activity` stand alone, so history stays when a sensor or account is removed.

**Two levels of readings.** Live status, alerts and the sensor list use `readings`. Reports, trends, patterns and the outlook use `readings_hourly`, which stores a count and a sum so averages over any period stay exact. A summary keeps the capacity a sensor had when the reading arrived: changing the capacity later does not rewrite history.

| One sensor, one reading a minute, one year | Rows | Weekday-by-hour query |
|---|---|---|
| `readings` | 525,600 | 1,456 ms |
| `readings_hourly` | 8,763 | 9 ms |

`RAW_RETENTION_DAYS` can delete old raw readings. It is off by default, and reports do not change when it runs.

## 5. API

Full rules are in `travis-api/src`. Errors are always `{ "error": "message" }`.

| Group | Access | Purpose |
|---|---|---|
| `GET /api/public/live, patterns, outlook, notices` | Anyone | Public page |
| `POST /api/auth/…` | Anyone, limited | Sign in, register, verify, forgot and reset password |
| `GET /api/auth/me`, `POST /api/auth/password` | Signed in | Own account |
| `/api/reports/…`, `/api/notices` | Authority or administrator | Reports, CSV, notices |
| `/api/admin/…` | Administrator | Everything else |
| `POST /api/readings` | Device key | Sensor readings |
| `GET /api/health` | Anyone | Container health check |

**Caching.** All visitors share one answer: live 2 s, notices 5 s, patterns and outlook 60 s. Requests that arrive together share one database load. Failures are never cached. Signed-in answers are sent with `no-store`.

| 50 clients at once | Before | After | 95% answered within |
|---|---|---|---|
| live | 249 requests/s | 543 requests/s | 160 ms (was 335 ms) |
| patterns | 273 requests/s | 747 requests/s | 91 ms (was 287 ms) |
| outlook | 204 requests/s | 728 requests/s | 96 ms (was 450 ms) |

The load tool ran on the same laptop. An open public page makes about one request every 4 seconds, so the live figure suggests roughly 2,000 open pages as an upper limit. Real use over a network has not been tested.

## 6. Security

- Passwords: bcrypt (cost 12). Links for verification and reset: random, stored only as a hash, expire.
- Sign-in token: 24 hours, kept in page memory only, and invalid as soon as the password changes. Role and approval are read from the database on every request.
- Limits: 20 sign-in type requests and 5 reset emails per address in 15 minutes; request bodies up to 20 kB.
- Database access uses parameters, never text joined from input. CSV cells cannot run as formulas.
- nginx sends a Content-Security-Policy: scripts only from this site, map images only from OpenStreetMap, no framing.
- The activity log records who changed what.

**Privacy of the map.** Map images come straight from OpenStreetMap, so it sees each visitor's IP address and this site's address, but not the page or its query. This was accepted by the project owner. To avoid it later, serve map images from your own server.

**Before going public:** put HTTPS in front (sign-in and device keys are plain HTTP now), configure SMTP, and give each board its own key. All boards share one key today.

## 7. When something fails

| Failure | What happens |
|---|---|
| Sensor stops | Offline after 3 minutes; alert to administrators; location shows "No data" if it was the last one |
| Database stops | API answers 503; open pages keep their last data and show an error; recovers by itself (10 s when tested) |
| API stops | Docker restarts it if it crashes; the page still opens and shows an error |
| OpenStreetMap unavailable | A message appears; the signs and the list keep working |
| Email fails or is not set up | Alerts stay visible in the app; links are printed in the API log when SMTP is not set |

The database health check signs in every 5 seconds. Keep it: after a database restart, the API can sign in again only once that has happened, because MySQL sends its key only over an encrypted connection. If the database moves to another computer, use TLS.

Docker does not restart a container that is only marked unhealthy, and there are **no automatic backups**. To make one:

```
docker compose exec db sh -c 'MYSQL_PWD=$MYSQL_PASSWORD mysqldump --no-tablespaces -utravis travis > /tmp/travis.sql'
docker compose cp db:/tmp/travis.sql travis-backup.sql
```

## 8. Decisions

| Decision | Instead of | Why |
|---|---|---|
| Ask every 5 s | WebSocket | Traffic changes over minutes; polling is simpler and recovers by itself |
| One API | Several services | One team, one database, small load |
| MySQL + hourly summary | Time-series database | One system to run, and year-long reports take milliseconds |
| Cache in API memory | Redis | One API process; losing the cache costs one query |
| HTTP from sensors | MQTT | No broker to run; a reading a minute is a small load |
| Leaflet + OpenStreetMap | Google Maps | No key, no bill |

## 9. Growing

In the order the limits would be reached:

1. **More visitors:** cache `/api/public/` in nginx for 2 seconds. No code changes.
2. **More than one API process:** move the request limits to a shared store, and run the alert check in only one process. Duplicate open alerts are already prevented by the database.
3. **Hundreds of sensors:** let boards send several readings per request.
4. **Many map visitors:** OpenStreetMap's public server is for light use. Move to a paid or self-hosted map server.

## 10. Code map

| Path | Contents |
|---|---|
| `travis-api/src/app.js` | Setup, public data, accounts, administration |
| `travis-api/src/readings.js` | Storing, summarising and cleaning up readings |
| `travis-api/src/{live,congestion,reports,alerts,notices,cache}.js` | One topic each |
| `travis-api/src/schema.sql` | All tables; missing ones are created at start |
| `travis-web/src/app/pages`, `ui`, `core` | Screens, shared parts, data and rules |
| `travis-web/nginx.conf` | Routing, security headers, browser caching |

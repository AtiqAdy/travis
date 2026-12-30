# travis
TRAVIS is a project developed to fulfill TMF4953 Final Year Project 2

> **This is a separate version of TRAVIS**, built with Angular, a JavaScript API and MySQL. The original project, built with React and Firebase, is at [aaidahartini/travis](https://github.com/aaidahartini/travis) and is not changed by this one. The two do not share accounts, sensors or readings.

Real-time traffic flow visualization for UNIMAS roads. ESP32 boards count vehicles and send readings to the API; the web app shows live congestion and trends.

## What each person can do

- **Commuters** (no account): live congestion per location on a map and as a list, road notices, travel advice and usual levels for the next 6 hours, and the 30-day pattern by hour.
- **Authorities** (approved by an administrator): reports for any period up to one year, with a comparison to the period before, busiest times of the week and CSV download. They can also post road notices.
- **Administrators**: all of the above, plus alerts, trends, sensors, locations, thresholds, access approvals and an activity log.

Alerts are checked every minute: a sensor that stops reporting, a battery below 20%, or heavy traffic for 10 minutes. New ones are emailed to administrators and close by themselves when the problem ends.

How it is built and why: [docs/system-design.md](docs/system-design.md).

| Folder | What it is |
|---|---|
| `travis-web` | Web app: Angular 22 (TypeScript, which Angular requires) and Tailwind CSS |
| `travis-api` | API: JavaScript, Node.js and Express |
| `docker-compose.yml` | Runs MySQL 8.4, the API and the web app together |
| `travis-dashboard` | An unchanged copy of the original React + Firebase app. This version does not use it |

## Run it

1. Copy `.env.example` to `.env` and fill in the passwords and secrets.
2. Start Docker Desktop, then run `docker compose up -d --build`.
3. Open http://localhost:8080. Sign in at `/admin/login` with `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env`.

Optional sample data, for an empty database only: `docker compose exec api node scripts/demo-data.js`

Without an email server (`SMTP_*` in `.env`), verification links, password reset links and alerts are printed in `docker compose logs api`.

## Develop

Needs Node.js 24.15+ or 26. Start only the database with `docker compose up -d db`, then in two terminals:

- `cd travis-api`, `npm install`, `npm run dev` (port 4000)
- `cd travis-web`, `npm install`, `npm start` (http://localhost:4200)

Tests: `npm test` in either folder. The API tests need the database running and use the separate `travis_test` database. In `travis-web`, `npm run test:contrast` checks the colours in `src/styles.css` against WCAG 2.2 AA; run it after changing any colour.

## Sending readings from an ESP32

Set `WEB_BIND=0.0.0.0` in `.env` so the board can reach the computer, then send:

```
POST http://<computer-ip>:8080/api/readings
Content-Type: application/json
X-Device-Key: <DEVICE_API_KEY from .env>

{ "sensor_id": "US-C-A", "vehicle_count": 12, "battery": 90, "rssi": -58 }
```

`battery` and `rssi` are optional. A sensor shows as offline after 3 minutes without a reading.

## Credits

- Map data: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, shown with [Leaflet](https://leafletjs.com). Map images load from OpenStreetMap, which therefore sees visitors' IP addresses.
- The interface was reviewed with [unslop](https://github.com/heydamir/unslop) by Damir Sokolovsky (CC BY 4.0).
- Typeface: [Overpass](https://overpassfont.org) (SIL Open Font License).

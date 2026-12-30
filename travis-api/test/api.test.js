// Runs the whole API against a real MySQL server, in the separate travis_test database.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createAlertMonitor } from "../src/alerts.js";
import { createApp } from "../src/app.js";
import { dbConfig } from "../src/config.js";
import { createDb, ensureAdmin, migrate } from "../src/db.js";
import { backfillHourly, deleteOldReadings } from "../src/readings.js";

const DEVICE_KEY = "test-device-key";
const ADMIN = { email: "admin@example.test", password: "test-admin-pass" };
const PERSON = { fullName: "Test Planner", organization: "Council", email: "planner@example.test", password: "test-planner-pass" };

const db = createDb({ ...dbConfig(), database: "travis_test" });
const tokens = [];
const resets = [];
let server, base, adminToken;

async function call(method, path, { body, token, headers } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { "content-type": "application/json" } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body && JSON.stringify(body),
  });
  return { status: res.status, body: res.headers.get("content-type").includes("json") ? await res.json() : await res.text() };
}
const login = (email, password) => call("POST", "/api/auth/login", { body: { email, password } });
const reading = (body, key = DEVICE_KEY) => call("POST", "/api/readings", { body, headers: { "x-device-key": key } });

before(async () => {
  for (const t of ["activity", "alerts", "notices", "password_resets", "readings_hourly", "readings", "sensors", "locations", "users", "thresholds"]) await db.query(`DROP TABLE IF EXISTS ${t}`);
  await migrate(db);
  await migrate(db); // must be safe to repeat
  await ensureAdmin(db, ADMIN);
  const app = createApp({
    db,
    config: { jwtSecret: "x".repeat(40), deviceKey: DEVICE_KEY, trustProxy: 0, allowSimulate: true, resetLimit: 6, publicCache: false },
    mailer: { sendReset: async (_e, t) => { resets.push(t); return true; }, sendVerification: async (_e, t) => { tokens.push(t); return true; }, notifyAdmin: async () => true },
  });
  await new Promise((done) => { server = app.listen(0, "127.0.0.1", done); });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server?.closeAllConnections();
  server?.close();
  await db.close();
});

test("admin can sign in; wrong passwords and anonymous calls are refused", async () => {
  assert.equal((await login(ADMIN.email, "wrong")).status, 401);
  const ok = await login(ADMIN.email, ADMIN.password);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.password_hash, undefined);
  adminToken = ok.body.token;
  for (const [m, p] of [["GET", "/api/admin/live"], ["GET", "/api/admin/users"], ["GET", "/api/admin/trends"],
    ["PUT", "/api/admin/thresholds"], ["POST", "/api/admin/locations"], ["DELETE", "/api/admin/sensors/x"]]) {
    assert.equal((await call(m, p)).status, 401, `${m} ${p}`);
  }
});

test("locations: create, validate, duplicate, edit", async () => {
  const body = { code: "C", name: "Canselori", description: "", latitude: 1.46, longitude: 110.42 };
  const post = (over) => call("POST", "/api/admin/locations", { token: adminToken, body: { ...body, ...over } });
  assert.equal((await post({})).status, 201);
  assert.equal((await post({})).status, 409);
  assert.equal((await post({ code: "too-long" })).status, 400);
  assert.equal((await post({ code: "D", latitude: 91 })).status, 400);
  const edit = await call("PUT", "/api/admin/locations/C", { token: adminToken, body: { ...body, name: "Junction" } });
  assert.equal(edit.status, 200);
});

test("sensors, readings, live status, patterns and trends", async () => {
  const add = (body) => call("POST", "/api/admin/sensors", { token: adminToken, body });
  assert.equal((await add({ location_code: "C", type: "ultrasonic", max_capacity: 20 })).body.id, "US-C-A");
  assert.equal((await add({ location_code: "C", type: "ultrasonic", max_capacity: 20 })).body.id, "US-C-B");
  assert.equal((await add({ location_code: "Z", type: "esp32" })).status, 400);
  assert.equal((await add({ location_code: "C", type: "constructor" })).status, 400);

  assert.equal((await reading({ sensor_id: "US-C-A", vehicle_count: 5 }, "bad")).status, 401);
  assert.equal((await reading({ sensor_id: "nope", vehicle_count: 5 })).status, 404);
  assert.equal((await reading({ sensor_id: "US-C-A", vehicle_count: -1 })).status, 400);
  assert.equal((await reading({ sensor_id: "US-C-A", vehicle_count: 2 })).status, 201);
  assert.equal((await reading({ sensor_id: "US-C-A", vehicle_count: 16, battery: 80, rssi: -50 })).status, 201);
  assert.equal((await reading({ sensor_id: "US-C-B", vehicle_count: 16 })).status, 201);

  const live = (await call("GET", "/api/public/live")).body;
  assert.equal(live.sensors, undefined);
  assert.equal(live.locations[0].name, "Junction");
  assert.equal(live.locations[0].vehicles, 32); // newest reading only
  assert.equal(live.locations[0].status, "Heavy");

  const patterns = (await call("GET", "/api/public/patterns")).body;
  assert.equal(patterns.reduce((n, p) => n + p.congestion, 0) > 0, true);
  const trends = (await call("GET", "/api/admin/trends", { token: adminToken })).body;
  assert.equal(trends.days.at(-1).congestion, 57); // (10 + 80 + 80) / 3
  assert.equal(typeof trends.today[0].hour, "number");
});

test("thresholds change the status everywhere", async () => {
  const put = (free_max, moderate_max) =>
    call("PUT", "/api/admin/thresholds", { token: adminToken, body: { free_max, moderate_max } });
  assert.equal((await put(60, 50)).status, 400);
  assert.equal((await put(39, 90)).status, 200);
  assert.equal((await call("GET", "/api/public/live")).body.locations[0].status, "Moderate");
});

test("a location with devices cannot be removed; removing a sensor removes its readings", async () => {
  const del = (path) => call("DELETE", path, { token: adminToken });
  assert.equal((await del("/api/admin/locations/C")).status, 409);
  assert.equal((await del("/api/admin/sensors/US-C-A")).status, 200);
  assert.equal((await del("/api/admin/sensors/US-C-B")).status, 200);
  assert.equal((await db.query("SELECT (SELECT COUNT(*) FROM readings) + (SELECT COUNT(*) FROM readings_hourly) AS n"))[0].n, 0);
  assert.equal((await del("/api/admin/locations/C")).status, 200);
});

test("register, verify, approve, revoke", async () => {
  const register = (over) => call("POST", "/api/auth/register", { body: { ...PERSON, ...over } });
  assert.equal((await register({ role: "role_admin", approval_status: "approved" })).status, 201);
  assert.equal((await register({})).status, 409);
  assert.equal((await login(PERSON.email, PERSON.password)).status, 403); // not verified; sends a new link

  const users = async () => (await call("GET", "/api/admin/users", { token: adminToken })).body;
  const [person] = await users();
  assert.equal(person.approval_status, "pending");
  assert.equal(person.email_verified, false);
  const decide = (status) =>
    call("PUT", `/api/admin/users/${person.id}/decision`, { token: adminToken, body: { status } });
  assert.equal((await decide("approved")).status, 409);

  const verify = (token) => call("POST", "/api/auth/verify", { body: { token } });
  assert.equal((await verify(tokens[0])).status, 400); // replaced by the newer link
  assert.equal((await verify(tokens.at(-1))).status, 200);
  assert.equal((await verify(tokens.at(-1))).status, 400); // single use
  assert.equal((await login(PERSON.email, PERSON.password)).status, 403); // waiting for approval

  assert.equal((await decide("approved")).status, 200);
  const session = await login(PERSON.email, PERSON.password);
  assert.equal(session.body.user.role, "role_authority");
  const token = session.body.token;
  assert.equal((await call("GET", "/api/auth/me", { token })).status, 200);
  assert.equal((await call("GET", "/api/admin/live", { token })).status, 403);

  assert.equal((await decide("rejected")).status, 200);
  assert.equal((await call("GET", "/api/auth/me", { token })).status, 401); // revoked immediately
});

// ---------- Notices, reports, alerts, passwords. These use one location with one sensor. ----------
const NEW_PASSWORD = "a-new-planner-pass";
let plannerToken;

test("password: forgot, reset, change", async () => {
  const [person] = (await call("GET", "/api/admin/users", { token: adminToken })).body;
  await call("PUT", `/api/admin/users/${person.id}/decision`, { token: adminToken, body: { status: "approved" } });
  const old = (await login(PERSON.email, PERSON.password)).body.token;

  const forgot = (email) => call("POST", "/api/auth/forgot", { body: { email } });
  const known = await forgot(PERSON.email);
  const unknown = await forgot("nobody@example.test");
  assert.deepEqual([known.status, known.body], [unknown.status, unknown.body]); // does not reveal accounts
  await forgot(PERSON.email); // too soon: no second email
  assert.equal(resets.length, 1);

  const reset = (token, password) => call("POST", "/api/auth/reset", { body: { token, password } });
  assert.equal((await reset(resets[0], "short")).status, 400);
  assert.equal((await reset("wrong", NEW_PASSWORD)).status, 400);
  assert.equal((await reset(resets[0], NEW_PASSWORD)).status, 200);
  assert.equal((await reset(resets[0], NEW_PASSWORD)).status, 400); // single use
  assert.equal((await call("GET", "/api/auth/me", { token: old })).status, 401); // other devices signed out
  assert.equal((await login(PERSON.email, PERSON.password)).status, 401);

  await forgot(PERSON.email);
  await db.query("UPDATE password_resets SET expires_at = NOW() - INTERVAL 1 MINUTE");
  assert.equal((await reset(resets[1], NEW_PASSWORD)).status, 400); // expired

  const token = (await login(PERSON.email, NEW_PASSWORD)).body.token;
  const change = (current, password) => call("POST", "/api/auth/password", { token, body: { current, password } });
  assert.equal((await change("wrong", "another-pass")).status, 400);
  const changed = await change(NEW_PASSWORD, "another-pass");
  assert.equal(changed.status, 200);
  assert.equal((await call("GET", "/api/auth/me", { token })).status, 401);
  plannerToken = changed.body.token;
  assert.equal((await call("GET", "/api/auth/me", { token: plannerToken })).status, 200);

  await forgot("a@example.test");
  assert.equal((await forgot("b@example.test")).status, 200);
  assert.equal((await forgot("c@example.test")).status, 429);
});

test("road notices: post, publish, end, permissions", async () => {
  await call("POST", "/api/admin/locations", { token: adminToken, body: { code: "C", name: "=Junction, main", latitude: 1.4, longitude: 110.4 } });
  const post = (token, over) =>
    call("POST", "/api/notices", { token, body: { type: "closure", message: "Lane closed", location_code: "C", ...over } });
  const hour = 3600_000;
  assert.equal((await post(undefined)).status, 401);
  assert.equal((await post(plannerToken, { type: "bad" })).status, 400);
  assert.equal((await post(plannerToken, { location_code: "Z" })).status, 400);
  assert.equal((await post(plannerToken, { ends_at: Date.now() - hour })).status, 400);
  const mine = (await post(plannerToken)).body.id;
  const adminNotice = (await post(adminToken, { location_code: null, message: "Event", ends_at: Date.now() + hour })).body.id;
  const upcoming = (await post(plannerToken, { starts_at: Date.now() + hour })).body.id;

  const published = async () => (await call("GET", "/api/public/notices")).body.map((n) => n.id).sort();
  assert.deepEqual(await published(), [mine, adminNotice]);
  assert.equal((await call("GET", "/api/public/notices")).body[0].author, undefined);
  const list = (await call("GET", "/api/notices", { token: plannerToken })).body;
  assert.deepEqual(Object.fromEntries(list.map((n) => [n.id, [n.state, n.can_end]])),
    { [mine]: ["active", true], [adminNotice]: ["active", false], [upcoming]: ["upcoming", true] });

  const end = (id, token) => call("POST", `/api/notices/${id}/end`, { token });
  assert.equal((await end(adminNotice, plannerToken)).status, 403);
  assert.equal((await end(upcoming, plannerToken)).status, 200);
  assert.equal((await end(mine, adminToken)).status, 200);
  assert.equal((await end(mine, adminToken)).status, 404);
  assert.deepEqual(await published(), [adminNotice]);
});

test("reports: summary, comparison, export, outlook", async () => {
  await call("POST", "/api/admin/sensors", { token: adminToken, body: { location_code: "C", type: "ultrasonic", max_capacity: 20 } });
  await call("PUT", "/api/admin/thresholds", { token: adminToken, body: { free_max: 39, moderate_max: 74 } });
  await db.query("INSERT INTO readings (sensor_id, vehicle_count, recorded_at) VALUES ?", [[
    ["US-C-A", 4, "2026-03-01 08:00:00"], // Sunday, the period before
    ["US-C-A", 10, "2026-03-02 08:00:00"], // Monday
    ["US-C-A", 20, "2026-03-02 17:59:59"],
    ["US-C-A", 1, "2026-03-03 00:00:00"], // just after the period
  ]]);
  await backfillHourly(db);
  await backfillHourly(db); // must not count twice
  const get = (path, token = plannerToken) => call("GET", path, { token });
  const range = "from=2026-03-02&to=2026-03-02";
  const report = (await get(`/api/reports/summary?${range}`)).body;
  assert.deepEqual([report.average, report.previous_average, report.readings], [75, 20, 2]);
  assert.deepEqual(report.locations, [{ code: "C", name: "=Junction, main", average: 75, readings: 2, heavy_share: 50, peak_hour: 17, peak_congestion: 100 }]);
  assert.deepEqual(report.week.map((w) => [w.weekday, w.hour]).sort(), [[0, 17], [0, 8]]);
  assert.deepEqual(report.days, [{ day: "2026-03-02", congestion: 75 }]);
  assert.equal((await get("/api/reports/summary?from=2020-01-01&to=2020-01-02")).body.average, null);

  const csv = (await get(`/api/reports/export.csv?${range}`)).body;
  assert.match(csv, /2026-03-02,08:00,C,"'=Junction, main",50,1\r\n/);

  for (const bad of ["", "from=2026-02-31&to=2026-03-02", "from=2026-03-02&to=2026-03-01", "from=2020-01-01&to=2026-01-01"]) {
    assert.equal((await get(`/api/reports/summary?${bad}`)).status, 400, bad);
  }
  assert.equal((await call("GET", `/api/reports/summary?${range}`)).status, 401);

  await reading({ sensor_id: "US-C-A", vehicle_count: 10 });
  const [outlook] = (await call("GET", "/api/public/outlook")).body;
  assert.equal(outlook.hours.length, 7);
  assert.equal(outlook.hours[0].congestion, 50);

  // Reports survive the removal of old raw readings
  assert.equal(await deleteOldReadings(db, 30, 2), 4);
  assert.deepEqual((await get(`/api/reports/summary?${range}`)).body, report);
});

test("alerts open once, can be acknowledged, and close on recovery", async () => {
  const mails = [];
  const monitor = createAlertMonitor({ db, mailer: { notifyAlerts: async (_to, messages) => mails.push(messages) } });
  await db.query("UPDATE readings SET recorded_at = recorded_at - INTERVAL 1 HOUR");
  assert.deepEqual(await monitor.check(), { added: 1, resolved: 0 });
  assert.deepEqual(await monitor.check(), { added: 0, resolved: 0 });
  assert.equal(mails.length, 1);

  const alerts = async () => (await call("GET", "/api/admin/alerts", { token: adminToken })).body;
  const [alert] = (await alerts()).open;
  assert.equal(alert.kind, "offline");
  const acknowledge = (token) => call("POST", `/api/admin/alerts/${alert.id}/acknowledge`, { token });
  assert.equal((await acknowledge(plannerToken)).status, 403);
  assert.equal((await acknowledge(adminToken)).status, 200);
  assert.equal((await acknowledge(adminToken)).status, 409);

  await reading({ sensor_id: "US-C-A", vehicle_count: 1, battery: 10 });
  assert.deepEqual(await monitor.check(), { added: 1, resolved: 1 }); // back online, but the battery is low
  assert.equal((await alerts()).open[0].kind, "battery");
  assert.equal((await alerts()).resolved[0].id, alert.id);
});

test("activity log records who changed what, for administrators only", async () => {
  assert.equal((await call("GET", "/api/admin/activity", { token: plannerToken })).status, 403);
  const log = (await call("GET", "/api/admin/activity", { token: adminToken })).body;
  assert.ok(log.some((a) => a.user_email === ADMIN.email && a.action === `Approved access for ${PERSON.email}`));
  assert.ok(log.some((a) => a.user_email === PERSON.email && a.action === "Posted road notice: Lane closed"));
});

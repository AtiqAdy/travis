import { createApp } from "../src/app.js";
import { createDb } from "../src/db.js";
import test from "node:test";
import assert from "node:assert/strict";
import { findProblems } from "../src/alerts.js";
import { cached } from "../src/cache.js";
import { buildOutlook, csvCell } from "../src/reports.js";

test("outlook switches from weekday to weekend values after midnight on Friday", () => {
  const rows = [
    { location_code: "C", weekend: 0, hour: 23, congestion: 40 },
    { location_code: "C", weekend: 0, hour: 0, congestion: 99 },
    { location_code: "C", weekend: 1, hour: 0, congestion: 10 },
  ];
  assert.deepEqual(buildOutlook(rows, { hour: 23, weekday: 4 }, 2), [
    { location_code: "C", hours: [{ hour: 23, congestion: 40 }, { hour: 0, congestion: 10 }, { hour: 1, congestion: null }] },
  ]);
});

test("CSV cells are escaped and cannot run as formulas", () => {
  assert.equal(csvCell('Gate "A", north'), '"Gate ""A"", north"');
  assert.equal(csvCell("=1+1"), "'=1+1");
  assert.equal(csvCell(-5), "-5");
});

test("heavy traffic becomes a problem only after 10 minutes in a row", () => {
  const live = (status) => ({ sensors: [], locations: [{ code: "C", name: "Junction", status }] });
  const since = new Map();
  const minute = 60_000;
  assert.equal(findProblems(live("Heavy"), since, 0).length, 0);
  assert.equal(findProblems(live("Moderate"), since, 9 * minute).length, 0); // starts again
  assert.equal(findProblems(live("Heavy"), since, 10 * minute).length, 0);
  assert.equal(findProblems(live("Heavy"), since, 20 * minute)[0].kind, "heavy");
});

test("the cache shares one load, expires, and does not keep failures", async () => {
  let time = 0, loads = 0, fail = false;
  const get = cached(1000, async () => {
    loads++;
    if (fail) throw new Error("down");
    return loads;
  }, () => time);
  assert.deepEqual(await Promise.all([get(), get(), get()]), [1, 1, 1]);
  time = 999;
  assert.equal(await get(), 1);
  time = 1000;
  fail = true;
  await assert.rejects(get());
  fail = false;
  assert.equal(await get(), 3);
});

test("an unreachable database gives 503 and a clear message", async () => {
  const db = createDb({ host: "127.0.0.1", port: 1, timezone: "+08:00" });
  const app = createApp({ db, config: { jwtSecret: "x".repeat(32), trustProxy: false }, mailer: {} });
  const server = await new Promise((ok) => { const s = app.listen(0, "127.0.0.1", () => ok(s)); });
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/api/public/live`);
    assert.equal(res.status, 503);
    assert.match((await res.json()).error, /temporarily unavailable/);
  } finally {
    server.close();
    await db.close();
  }
});

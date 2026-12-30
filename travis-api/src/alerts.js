// Watches the live data, opens an alert when something goes wrong and closes it when it recovers.
import { HttpError } from "./http.js";
import { loadLive } from "./live.js";

const LOW_BATTERY = 20;
const HEAVY_MINUTES = 10;

/** Current problems. heavySince (location -> ms) remembers how long each road has been heavy. */
export function findProblems(live, heavySince, nowMs) {
  const nameOf = (code) => live.locations.find((l) => l.code === code)?.name ?? code;
  const problems = [];
  for (const s of live.sensors) {
    if (s.status === "Offline") {
      problems.push({ kind: "offline", subject: s.id, message: `Sensor ${s.id} at ${nameOf(s.location_code)} stopped sending readings.` });
    }
    if (s.battery !== null && s.battery < LOW_BATTERY) {
      problems.push({ kind: "battery", subject: s.id, message: `Sensor ${s.id} at ${nameOf(s.location_code)} has a low battery (${s.battery}%).` });
    }
  }
  for (const l of live.locations) {
    if (l.status !== "Heavy") {
      heavySince.delete(l.code);
      continue;
    }
    if (!heavySince.has(l.code)) heavySince.set(l.code, nowMs);
    if (nowMs - heavySince.get(l.code) >= HEAVY_MINUTES * 60_000) {
      problems.push({ kind: "heavy", subject: l.code, message: `Heavy traffic at ${l.name} for at least ${HEAVY_MINUTES} minutes.` });
    }
  }
  return problems;
}

export function createAlertMonitor({ db, mailer }) {
  const heavySince = new Map();
  return {
    async check(nowMs = Date.now()) {
      const problems = findProblems(await loadLive(db), heavySince, nowMs);
      const current = new Set(problems.map((p) => `${p.kind}:${p.subject}`));
      const open = await db.query("SELECT id, open_key FROM alerts WHERE resolved_at IS NULL");
      const recovered = open.filter((a) => !current.has(a.open_key)).map((a) => a.id);
      if (recovered.length) await db.query("UPDATE alerts SET resolved_at = NOW() WHERE id IN (?)", [recovered]);

      const known = new Set(open.map((a) => a.open_key));
      const added = [];
      for (const p of problems.filter((p) => !known.has(`${p.kind}:${p.subject}`))) {
        const result = await db.query("INSERT IGNORE INTO alerts (kind, subject, message) VALUES (?, ?, ?)",
          [p.kind, p.subject, p.message]);
        if (result.affectedRows) added.push(p.message);
      }
      if (added.length) {
        const admins = await db.query("SELECT email FROM users WHERE role = 'role_admin'");
        await Promise.all(admins.map((a) => mailer.notifyAlerts(a.email, added)));
      }
      return { added: added.length, resolved: recovered.length };
    },
  };
}

export function addAlertRoutes(app, { db, admin }) {
  // Everything still open, plus the latest resolved ones
  app.get("/api/admin/alerts", admin, async (_req, res) => {
    const columns = `id, kind, subject, message, acknowledged_by, UNIX_TIMESTAMP(opened_at) * 1000 AS opened_at,
      UNIX_TIMESTAMP(resolved_at) * 1000 AS resolved_at`;
    const [open, resolved] = await Promise.all([
      db.query(`SELECT ${columns} FROM alerts WHERE resolved_at IS NULL ORDER BY id DESC`),
      db.query(`SELECT ${columns} FROM alerts WHERE resolved_at IS NOT NULL ORDER BY alerts.resolved_at DESC, id DESC LIMIT 50`),
    ]);
    res.json({ open, resolved });
  });

  app.post("/api/admin/alerts/:id/acknowledge", admin, async (req, res) => {
    const result = await db.query(
      `UPDATE alerts SET acknowledged_by = ?, acknowledged_at = NOW()
       WHERE id = ? AND resolved_at IS NULL AND acknowledged_by IS NULL`,
      [req.user.email, Number(req.params.id) || 0]);
    if (!result.affectedRows) throw new HttpError(409, "This alert was already acknowledged or resolved.");
    res.json({ ok: true });
  });
}

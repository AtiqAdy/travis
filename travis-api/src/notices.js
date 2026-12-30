// Road notices (closures, accidents, events) written by administrators and authorities.
import { HttpError, bad, number, text } from "./http.js";

const TYPES = ["closure", "accident", "roadworks", "event", "other"];
const YEAR_MS = 366 * 24 * 3600 * 1000;

const COLUMNS = `n.id, n.location_code, l.name AS location_name, n.type, n.message,
  UNIX_TIMESTAMP(n.starts_at) * 1000 AS starts_at, UNIX_TIMESTAMP(n.ends_at) * 1000 AS ends_at`;
const ACTIVE = "n.starts_at <= NOW() AND (n.ends_at IS NULL OR n.ends_at > NOW())";

export function addNoticeRoutes(app, { db, staff, log, share }) {
  const active = share(5, () => db.query(`SELECT ${COLUMNS} FROM notices n LEFT JOIN locations l ON l.code = n.location_code
      WHERE ${ACTIVE} ORDER BY n.starts_at DESC, n.id DESC`));
  app.get("/api/public/notices", async (_req, res) => {
    res.json(await active());
  });

  // Current and upcoming notices first, then those that ended in the last 30 days
  app.get("/api/notices", staff, async (req, res) => {
    const rows = await db.query(`
      SELECT ${COLUMNS}, n.created_by, u.full_name AS author,
             CASE WHEN n.ends_at <= NOW() THEN 'ended' WHEN n.starts_at > NOW() THEN 'upcoming' ELSE 'active' END AS state
      FROM notices n LEFT JOIN locations l ON l.code = n.location_code LEFT JOIN users u ON u.id = n.created_by
      WHERE n.ends_at IS NULL OR n.ends_at > NOW() - INTERVAL 30 DAY
      ORDER BY state = 'ended', n.starts_at DESC, n.id DESC LIMIT 200`);
    res.json(rows.map(({ created_by, ...n }) => ({
      ...n,
      can_end: n.state !== "ended" && (req.user.role === "role_admin" || created_by === req.user.id),
    })));
  });

  app.post("/api/notices", staff, async (req, res) => {
    const b = req.body ?? {};
    if (!TYPES.includes(b.type)) throw bad("Choose a notice type.");
    const message = text(b.message, "Message", 300);
    const now = Date.now();
    const start = b.starts_at == null ? now : number(b.starts_at, "Start time", now - YEAR_MS, now + YEAR_MS);
    const end = b.ends_at == null ? null : number(b.ends_at, "End time", 0, start + YEAR_MS);
    if (end !== null && (end <= start || end <= now)) throw bad("The end time must be after the start time and in the future.");
    const code = b.location_code || null;
    if (code) {
      const [location] = await db.query("SELECT code FROM locations WHERE code = ?", [String(code)]);
      if (!location) throw bad("Choose a location from the list.");
    }
    const seconds = (ms) => (ms === null ? null : Math.floor(ms / 1000));
    const result = await db.query(
      `INSERT INTO notices (location_code, type, message, starts_at, ends_at, created_by)
       VALUES (?, ?, ?, FROM_UNIXTIME(?), FROM_UNIXTIME(?), ?)`,
      [code, b.type, message, seconds(start), seconds(end), req.user.id]
    );
    await log(req, `Posted road notice: ${message}`);
    res.status(201).json({ id: result.insertId });
  });

  // Ending an upcoming notice cancels it. Authorities can only end their own.
  app.post("/api/notices/:id/end", staff, async (req, res) => {
    const [notice] = await db.query(
      `SELECT id, message, created_by, starts_at > NOW() AS upcoming FROM notices
       WHERE id = ? AND (ends_at IS NULL OR ends_at > NOW())`, [Number(req.params.id) || 0]);
    if (!notice) throw new HttpError(404, "This notice has already ended.");
    if (req.user.role !== "role_admin" && notice.created_by !== req.user.id) {
      throw new HttpError(403, "You can only end notices that you posted.");
    }
    await db.query(notice.upcoming ? "DELETE FROM notices WHERE id = ?" : "UPDATE notices SET ends_at = NOW() WHERE id = ?",
      [notice.id]);
    await log(req, `${notice.upcoming ? "Cancelled" : "Ended"} road notice: ${notice.message}`);
    res.json({ ok: true });
  });
}

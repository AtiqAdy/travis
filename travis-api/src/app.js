import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import express from "express";
import { rateLimit } from "express-rate-limit";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { addAlertRoutes } from "./alerts.js";
import { cached } from "./cache.js";
import { HttpError, bad, emailOf, number, passwordOf, text } from "./http.js";
import { PREFIX, loadLive, nextNodeId, reports } from "./live.js";
import { addNoticeRoutes } from "./notices.js";
import { saveReadings } from "./readings.js";
import { AVERAGE, addReportRoutes } from "./reports.js";

const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const sameSecret = (a, b) => timingSafeEqual(Buffer.from(sha256(a)), Buffer.from(sha256(b)));

function locationFields(body) {
  return [
    text(body.name, "Location name", 120),
    text(body.description, "Description", 255, { required: false }),
    number(body.latitude, "Latitude", -90, 90),
    number(body.longitude, "Longitude", -180, 180),
  ];
}

const publicUser = (u) => ({
  id: u.id,
  full_name: u.full_name,
  organization: u.organization,
  email: u.email,
  role: u.role,
  created_at: u.created_ms,
  last_sign_in: u.last_sign_in_ms,
});

const USER_COLUMNS = `id, full_name, organization, email, password_hash, role, approval_status, email_verified,
  UNIX_TIMESTAMP(created_at) * 1000 AS created_ms, UNIX_TIMESTAMP(last_sign_in) * 1000 AS last_sign_in_ms`;

export function createApp({ db, config, mailer }) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);
  app.use(express.json({ limit: "20kb" }));
  // Personal data must not stay in any cache. Public data may be kept but is always checked for changes.
  app.use((req, res, next) => {
    res.set("Cache-Control", req.path.startsWith("/api/public/") ? "no-cache" : "no-store");
    next();
  });

  // Shared by all visitors. Pages refresh every 5 seconds or slower, so 2 seconds is not noticeable.
  const share = (seconds, load) => cached(config.publicCache === false ? 0 : seconds * 1000, load);

  const authLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many attempts. Please try again later." },
  });

  // Part of every token, so changing the password signs out all other devices
  const markOf = (passwordHash) => sha256(passwordHash).slice(0, 16);
  const tokenFor = (id, passwordHash) =>
    // Longer than 20 hours, so no time-limit warning is needed (WCAG 2.2.1)
    jwt.sign({ pwd: markOf(passwordHash) }, config.jwtSecret, { subject: String(id), expiresIn: "24h" });

  // Reads the user again on every request, so revoking access takes effect immediately.
  const requireRole = (role) => async (req, _res, next) => {
    const token = /^Bearer (.+)$/.exec(req.headers.authorization || "")?.[1];
    let id, passwordMark;
    try {
      const claims = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
      id = Number(claims.sub);
      passwordMark = claims.pwd;
    } catch {
      throw new HttpError(401, "Please sign in.");
    }
    const [user] = await db.query(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`, [id]);
    if (!user || user.approval_status !== "approved" || !user.email_verified || passwordMark !== markOf(user.password_hash)) {
      throw new HttpError(401, "Please sign in.");
    }
    if (role && user.role !== role) throw new HttpError(403, "You do not have permission to do this.");
    req.user = user;
    next();
  };
  const admin = requireRole("role_admin");
  const staff = requireRole(); // administrators and approved authorities

  const log = (req, action) =>
    db.query("INSERT INTO activity (user_email, action) VALUES (?, ?)", [req.user.email, action]);

  async function sendVerification(userId, email) {
    const token = randomBytes(32).toString("hex");
    await db.query(
      "UPDATE users SET verify_token_hash = ?, verify_expires_at = NOW() + INTERVAL 1 DAY WHERE id = ?",
      [sha256(token), userId]
    );
    return mailer.sendVerification(email, token);
  }

  app.get("/api/health", async (_req, res) => {
    await db.query("SELECT 1");
    res.json({ ok: true });
  });

  // ---------- Public (commuter page) ----------
  const publicLive = share(2, async () => {
    const { locations, thresholds } = await loadLive(db);
    return { locations, thresholds };
  });
  app.get("/api/public/live", async (_req, res) => {
    res.json(await publicLive());
  });

  // Average congestion for each hour of the day, per location, over the last 30 days
  const patterns = share(60, () => db.query(`
    SELECT s.location_code, HOUR(h.hour_start) AS hour, ${AVERAGE} AS congestion
    FROM readings_hourly h JOIN sensors s ON s.id = h.sensor_id
    WHERE h.hour_start >= CURDATE() - INTERVAL 29 DAY
    GROUP BY s.location_code, HOUR(h.hour_start)
    ORDER BY s.location_code, hour`));
  app.get("/api/public/patterns", async (_req, res) => {
    res.json(await patterns());
  });

  // ---------- Accounts ----------
  const dummyHash = bcrypt.hashSync("no such user", 12);

  app.post("/api/auth/login", authLimit, async (req, res) => {
    const email = text(req.body?.email, "Email", 190).toLowerCase();
    const password = typeof req.body.password === "string" ? req.body.password : "";
    const [user] = await db.query(`SELECT ${USER_COLUMNS} FROM users WHERE email = ?`, [email]);
    // Always compare, so response time does not reveal which emails exist
    const matches = await bcrypt.compare(password, user?.password_hash ?? dummyHash);
    if (!user || !matches) throw new HttpError(401, "Invalid email or password.");

    if (!user.email_verified) {
      const sent = await sendVerification(user.id, user.email);
      throw new HttpError(403, sent
        ? "Please verify your email first. We have sent you a new verification link."
        : "Please verify your email first. The verification email could not be sent; contact the administrator.");
    }
    if (user.approval_status === "rejected") {
      throw new HttpError(403, "Your access request was rejected. Please contact the administrator.");
    }
    if (user.approval_status !== "approved") {
      throw new HttpError(403, "Your email is verified. Your request is waiting for administrator approval.");
    }

    await db.query("UPDATE users SET last_sign_in = NOW() WHERE id = ?", [user.id]);
    res.json({ token: tokenFor(user.id, user.password_hash), user: publicUser(user) });
  });

  app.get("/api/auth/me", staff, (req, res) => res.json(publicUser(req.user)));

  app.post("/api/auth/register", authLimit, async (req, res) => {
    const body = req.body ?? {};
    const fullName = text(body.fullName, "Full name", 120);
    const organization = text(body.organization, "Organization", 160);
    const email = emailOf(body.email);
    const password = passwordOf(body.password);

    let result;
    try {
      // Role and status are never taken from the request
      result = await db.query(
        "INSERT INTO users (full_name, organization, email, password_hash) VALUES (?, ?, ?, ?)",
        [fullName, organization, email, await bcrypt.hash(password, 12)]
      );
    } catch (err) {
      if (err.code === "ER_DUP_ENTRY") throw new HttpError(409, "This email is already registered.");
      throw err;
    }

    const emailSent = await sendVerification(result.insertId, email);
    const admins = await db.query("SELECT email FROM users WHERE role = 'role_admin'");
    await Promise.all(admins.map((a) => mailer.notifyAdmin(a.email, { fullName, organization, email })));
    res.status(201).json({ emailSent });
  });

  app.post("/api/auth/verify", authLimit, async (req, res) => {
    const token = text(req.body?.token, "Verification token", 200);
    const result = await db.query(
      `UPDATE users SET email_verified = 1, verify_token_hash = NULL, verify_expires_at = NULL
       WHERE verify_token_hash = ? AND verify_expires_at > NOW()`,
      [sha256(token)]
    );
    if (!result.affectedRows) throw bad("This verification link is invalid or has expired. Sign in to get a new one.");
    res.json({ ok: true });
  });

  // Counts successful requests too, because each one can send an email
  const resetLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: config.resetLimit ?? 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests. Please try again later." },
  });

  app.post("/api/auth/forgot", resetLimit, async (req, res) => {
    const email = emailOf(req.body?.email);
    const token = randomBytes(32).toString("hex");
    // One link per account every 2 minutes. A new link replaces the old one.
    await db.query("DELETE FROM password_resets WHERE created_at < NOW() - INTERVAL 2 MINUTE");
    const result = await db.query(
      `INSERT IGNORE INTO password_resets (user_id, token_hash, expires_at)
       SELECT id, ?, NOW() + INTERVAL 1 HOUR FROM users WHERE email = ?`,
      [sha256(token), email]
    );
    // Not awaited: the reply must look the same whether or not the account exists
    if (result.affectedRows) void mailer.sendReset(email, token);
    res.json({ ok: true });
  });

  app.post("/api/auth/reset", authLimit, async (req, res) => {
    const tokenHash = sha256(text(req.body?.token, "Reset token", 200));
    const hash = await bcrypt.hash(passwordOf(req.body.password), 12);
    const [reset] = await db.query(
      "SELECT user_id FROM password_resets WHERE token_hash = ? AND expires_at > NOW()", [tokenHash]);
    // Deleting first makes the link single use, even for two requests at once
    const used = reset && await db.query("DELETE FROM password_resets WHERE token_hash = ?", [tokenHash]);
    if (!used?.affectedRows) throw bad("This reset link is invalid or has expired. Please request a new one.");
    await db.query("UPDATE users SET password_hash = ? WHERE id = ?", [hash, reset.user_id]);
    res.json({ ok: true });
  });

  app.post("/api/auth/password", authLimit, staff, async (req, res) => {
    const current = typeof req.body?.current === "string" ? req.body.current : "";
    const password = passwordOf(req.body?.password);
    if (!(await bcrypt.compare(current, req.user.password_hash))) throw bad("Your current password is not correct.");
    const hash = await bcrypt.hash(password, 12);
    await db.query("UPDATE users SET password_hash = ? WHERE id = ?", [hash, req.user.id]);
    res.json({ token: tokenFor(req.user.id, hash) });
  });

  // ---------- Notices, reports and alerts ----------
  addNoticeRoutes(app, { db, staff, log, share });
  addReportRoutes(app, { db, staff, share });
  addAlertRoutes(app, { db, admin });

  app.get("/api/admin/activity", admin, async (_req, res) => {
    res.json(await db.query(`SELECT id, user_email, action, UNIX_TIMESTAMP(created_at) * 1000 AS at
      FROM activity ORDER BY id DESC LIMIT 200`));
  });

  // ---------- Devices (ESP32) ----------
  app.post("/api/readings", async (req, res) => {
    if (!config.deviceKey || !sameSecret(req.get("x-device-key") || "", config.deviceKey)) {
      throw new HttpError(401, "Invalid device key.");
    }
    const b = req.body ?? {};
    const sensorId = text(b.sensor_id, "sensor_id", 20);
    const count = number(b.vehicle_count ?? 0, "vehicle_count", 0, 100000, { integer: true });
    const battery = b.battery == null ? null : number(b.battery, "battery", 0, 100, { integer: true });
    const rssi = b.rssi == null ? null : number(b.rssi, "rssi", -200, 0, { integer: true });
    const [sensor] = await db.query("SELECT type FROM sensors WHERE id = ?", [sensorId]);
    if (!sensor || !reports(sensor.type)) throw new HttpError(404, "Unknown sensor.");
    await saveReadings(db, [[sensorId, count, battery, rssi]]);
    res.status(201).json({ ok: true });
  });

  // ---------- Admin ----------
  app.get("/api/admin/live", admin, async (_req, res) => {
    res.json({ ...(await loadLive(db)), canSimulate: config.allowSimulate });
  });

  app.get("/api/admin/trends", admin, async (_req, res) => {
    const [today, days] = await Promise.all([
      db.query(`SELECT HOUR(h.hour_start) AS hour, ${AVERAGE} AS congestion FROM readings_hourly h
        WHERE h.hour_start >= CURDATE() GROUP BY HOUR(h.hour_start) ORDER BY hour`),
      db.query(`SELECT DATE_FORMAT(h.hour_start, '%Y-%m-%d') AS day, ${AVERAGE} AS congestion FROM readings_hourly h
        WHERE h.hour_start >= CURDATE() - INTERVAL 29 DAY
        GROUP BY DATE_FORMAT(h.hour_start, '%Y-%m-%d') ORDER BY day`),
    ]);
    res.json({ today, days });
  });

  app.post("/api/admin/locations", admin, async (req, res) => {
    const body = req.body ?? {};
    const code = text(body.code, "Location ID", 4);
    if (!/^[A-Z0-9]{1,4}$/.test(code)) throw bad("ID must be 1–4 capital letters or numbers.");
    try {
      await db.query(
        "INSERT INTO locations (name, description, latitude, longitude, code) VALUES (?, ?, ?, ?, ?)",
        [...locationFields(body), code]
      );
    } catch (err) {
      if (err.code === "ER_DUP_ENTRY") throw new HttpError(409, `ID "${code}" is already used.`);
      throw err;
    }
    await log(req, `Added location ${code}`);
    res.status(201).json({ code });
  });

  app.put("/api/admin/locations/:code", admin, async (req, res) => {
    const result = await db.query(
      "UPDATE locations SET name = ?, description = ?, latitude = ?, longitude = ? WHERE code = ?",
      [...locationFields(req.body ?? {}), req.params.code]
    );
    if (!result.affectedRows) throw new HttpError(404, "Location not found.");
    await log(req, `Edited location ${req.params.code}`);
    res.json({ ok: true });
  });

  app.delete("/api/admin/locations/:code", admin, async (req, res) => {
    try {
      const result = await db.query("DELETE FROM locations WHERE code = ?", [req.params.code]);
      if (!result.affectedRows) throw new HttpError(404, "Location not found.");
    } catch (err) {
      if (err.code === "ER_ROW_IS_REFERENCED_2") {
        throw new HttpError(409, "This location still has devices. Remove them in Sensor Nodes first.");
      }
      throw err;
    }
    await log(req, `Removed location ${req.params.code}`);
    res.json({ ok: true });
  });

  app.post("/api/admin/sensors", admin, async (req, res) => {
    const { location_code: code, type, max_capacity: cap } = req.body ?? {};
    if (!Object.hasOwn(PREFIX, String(type))) throw bad("Choose a device type.");
    const capacity = type === "ultrasonic" ? number(cap, "Max capacity", 1, 100000, { integer: true }) : null;
    const [location] = await db.query("SELECT code FROM locations WHERE code = ?", [String(code)]);
    if (!location) throw bad("Choose a location first.");

    const existing = await db.query("SELECT id FROM sensors WHERE location_code = ?", [location.code]);
    const id = nextNodeId(type, location.code, existing.map((s) => s.id));
    if (!id) throw new HttpError(409, "All IDs for this type and location are used.");
    try {
      await db.query("INSERT INTO sensors (id, location_code, type, max_capacity) VALUES (?, ?, ?, ?)",
        [id, location.code, type, capacity]);
    } catch (err) {
      if (err.code === "ER_DUP_ENTRY") throw new HttpError(409, "Another device was just added. Please try again.");
      throw err;
    }
    await log(req, `Added sensor ${id}`);
    res.status(201).json({ id });
  });

  app.post("/api/admin/sensors/simulate", admin, async (_req, res) => {
    if (!config.allowSimulate) throw new HttpError(404, "Not found.");
    const sensors = await db.query("SELECT id, type, max_capacity FROM sensors");
    const rows = sensors.filter((s) => reports(s.type)).map((s) => [
      s.id,
      Math.floor(Math.random() * (s.max_capacity || 20)),
      60 + Math.floor(Math.random() * 40),
      -50 - Math.floor(Math.random() * 30),
    ]);
    if (rows.length) await saveReadings(db, rows);
    res.json({ added: rows.length });
  });

  app.put("/api/admin/sensors/:id", admin, async (req, res) => {
    const capacity = number(req.body?.max_capacity, "Max capacity", 1, 100000, { integer: true });
    const result = await db.query(
      "UPDATE sensors SET max_capacity = ? WHERE id = ? AND type = 'ultrasonic'", [capacity, req.params.id]);
    if (!result.affectedRows) throw new HttpError(404, "Sensor not found.");
    await log(req, `Set capacity of ${req.params.id} to ${capacity}`);
    res.json({ ok: true });
  });

  app.delete("/api/admin/sensors/:id", admin, async (req, res) => {
    const result = await db.query("DELETE FROM sensors WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) throw new HttpError(404, "Sensor not found.");
    await log(req, `Removed sensor ${req.params.id} and its readings`);
    res.json({ ok: true });
  });

  app.put("/api/admin/thresholds", admin, async (req, res) => {
    const free = number(req.body?.free_max, "Free Flow maximum", 1, 98, { integer: true });
    const moderate = number(req.body?.moderate_max, "Moderate maximum", 2, 99, { integer: true });
    if (moderate <= free) throw bad("Moderate maximum must be higher than Free Flow maximum.");
    await db.query("UPDATE thresholds SET free_max = ?, moderate_max = ? WHERE id = 1", [free, moderate]);
    await log(req, `Set thresholds: Free Flow up to ${free}%, Moderate up to ${moderate}%`);
    res.json({ free_max: free, moderate_max: moderate });
  });

  // Authorities/town planners only; administrators are not listed
  app.get("/api/admin/users", admin, async (_req, res) => {
    const users = await db.query(`
      SELECT id, full_name, organization, email, approval_status, email_verified,
             UNIX_TIMESTAMP(created_at) * 1000 AS requested_at, UNIX_TIMESTAMP(reviewed_at) * 1000 AS reviewed_at
      FROM users WHERE role = 'role_authority' ORDER BY created_at DESC, id DESC`);
    res.json(users.map((u) => ({ ...u, email_verified: Boolean(u.email_verified) })));
  });

  app.put("/api/admin/users/:id/decision", admin, async (req, res) => {
    const status = req.body?.status;
    if (status !== "approved" && status !== "rejected") throw bad("Status must be approved or rejected.");
    const [user] = await db.query(
      "SELECT id, email, email_verified FROM users WHERE id = ? AND role = 'role_authority'", [Number(req.params.id) || 0]);
    if (!user) throw new HttpError(404, "User not found.");
    if (status === "approved" && !user.email_verified) throw new HttpError(409, "Email must be verified first.");
    await db.query("UPDATE users SET approval_status = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?",
      [status, req.user.email, user.id]);
    await log(req, `${status === "approved" ? "Approved" : "Rejected"} access for ${user.email}`);
    res.json({ ok: true });
  });

  app.use((_req, _res) => {
    throw new HttpError(404, "Not found.");
  });

  app.use((err, _req, res, _next) => {
    // The driver marks a lost or refused database connection as fatal
    if (err.fatal) {
      console.error("Database unavailable:", err.code);
      return res.status(503).set("Retry-After", "10")
        .json({ error: "The service is temporarily unavailable. Please try again in a moment." });
    }
    const status = err.status ?? 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? "Something went wrong on the server." : err.message });
  });

  return app;
}

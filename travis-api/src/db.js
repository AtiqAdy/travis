import { readFile } from "node:fs/promises";
import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";

export function createDb(cfg) {
  const pool = mysql.createPool({
    ...cfg,
    connectionLimit: 10,
    decimalNumbers: true, // AVG() arrives as a number, not a string
  });
  // HOUR(), CURDATE() etc. must use local time, whatever the server default is
  pool.pool.on("connection", (conn) => conn.query("SET time_zone = ?", [cfg.timezone]));

  const queryOn = (target) => async (sql, params = []) => {
    const [rows] = await target.query(sql, params);
    return rows;
  };

  return {
    query: queryOn(pool),
    /** Runs work({ query }) in one transaction: everything is saved, or nothing is. */
    async transaction(work) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const result = await work({ query: queryOn(conn) });
        await conn.commit();
        return result;
      } catch (err) {
        await conn.rollback().catch(() => {}); // the connection itself may be gone
        throw err;
      } finally {
        conn.release();
      }
    },
    close: () => pool.end(),
  };
}

// Creates any missing tables. Safe to run on every start.
export async function migrate(db) {
  const sql = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
  for (const statement of sql.split(";").map((s) => s.trim()).filter(Boolean)) {
    await db.query(statement);
  }
}

// Creates the first administrator from ADMIN_EMAIL / ADMIN_PASSWORD, only if there is none yet.
export async function ensureAdmin(db, { email, password }) {
  const [existing] = await db.query("SELECT id FROM users WHERE role = 'role_admin' LIMIT 1");
  if (existing) return false;
  if (!email || password.length < 8) {
    console.warn("No administrator exists. Set ADMIN_EMAIL and ADMIN_PASSWORD (8+ characters) and restart.");
    return false;
  }
  await db.query(
    `INSERT INTO users (full_name, email, password_hash, role, approval_status, email_verified)
     VALUES ('Administrator', ?, ?, 'role_admin', 'approved', 1)`,
    [email.trim().toLowerCase(), await bcrypt.hash(password, 12)]
  );
  return true;
}

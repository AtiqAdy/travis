// Travel outlook for commuters, and date-range reports for administrators and authorities.
import { bad } from "./http.js";

/** Average congestion over any number of hourly summary rows, weighted by how many readings each has. */
export const AVERAGE = "ROUND(SUM(h.congestion_sum) / SUM(h.readings))";
const FROM = "FROM readings_hourly h JOIN sensors s ON s.id = h.sensor_id";
const OUTLOOK_HOURS = 6;
const DAY_MS = 24 * 3600 * 1000;

/** This hour and the next few, using the usual level for that kind of day (weekday or weekend). */
export function buildOutlook(rows, { hour, weekday }, hours = OUTLOOK_HOURS) {
  const usual = new Map(rows.map((r) => [`${r.location_code}|${r.weekend}|${r.hour}`, r.congestion]));
  return [...new Set(rows.map((r) => r.location_code))].map((code) => ({
    location_code: code,
    hours: Array.from({ length: hours + 1 }, (_, i) => {
      const day = (weekday + Math.floor((hour + i) / 24)) % 7;
      const at = (hour + i) % 24;
      return { hour: at, congestion: usual.get(`${code}|${day >= 5 ? 1 : 0}|${at}`) ?? null };
    }),
  }));
}

/** Text a spreadsheet would run as a formula is made harmless, and quotes are escaped. */
export function csvCell(value) {
  const cell = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
}

function rangeOf(query) {
  const day = (value, label) => {
    const ms = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN;
    // The second check refuses dates such as 31 February
    if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== value) throw bad(`${label} must be a real date.`);
    return ms;
  };
  const from = day(query.from, "Start date");
  const to = day(query.to, "End date");
  if (to < from) throw bad("The end date must not be before the start date.");
  if (to - from > 365 * DAY_MS) throw bad("Choose a period of one year or less.");
  const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
  return { from: iso(from), end: iso(to + DAY_MS), previous: iso(from - (to - from) - DAY_MS) };
}

export function addReportRoutes(app, { db, staff, share }) {
  const outlook = share(60, async () => {
    const [rows, [now]] = await Promise.all([
      db.query(`SELECT s.location_code, IF(WEEKDAY(h.hour_start) >= 5, 1, 0) AS weekend, HOUR(h.hour_start) AS hour,
          ${AVERAGE} AS congestion
        ${FROM} WHERE h.hour_start >= CURDATE() - INTERVAL 29 DAY
        GROUP BY s.location_code, IF(WEEKDAY(h.hour_start) >= 5, 1, 0), HOUR(h.hour_start)
        ORDER BY s.location_code`),
      db.query("SELECT HOUR(NOW()) AS hour, WEEKDAY(NOW()) AS weekday"),
    ]);
    return buildOutlook(rows, now);
  });
  app.get("/api/public/outlook", async (_req, res) => {
    res.json(await outlook());
  });

  const IN_RANGE = "WHERE h.hour_start >= ? AND h.hour_start < ?";

  app.get("/api/reports/summary", staff, async (req, res) => {
    const { from, end, previous } = rangeOf(req.query);
    const [locations, hours, week, days, [totals], [before]] = await Promise.all([
      // heavy_share: percent of measured hours whose average was above the Moderate maximum
      db.query(`SELECT s.location_code AS code, MIN(l.name) AS name, ${AVERAGE} AS average, SUM(h.readings) AS readings,
          ROUND(AVG(h.congestion_sum / h.readings > (SELECT moderate_max FROM thresholds WHERE id = 1)) * 100) AS heavy_share
        ${FROM} JOIN locations l ON l.code = s.location_code ${IN_RANGE}
        GROUP BY s.location_code ORDER BY average DESC, code`, [from, end]),
      db.query(`SELECT s.location_code AS code, HOUR(h.hour_start) AS hour, ${AVERAGE} AS congestion
        ${FROM} ${IN_RANGE} GROUP BY s.location_code, HOUR(h.hour_start) ORDER BY congestion DESC, hour`, [from, end]),
      db.query(`SELECT WEEKDAY(h.hour_start) AS weekday, HOUR(h.hour_start) AS hour, ${AVERAGE} AS congestion
        FROM readings_hourly h ${IN_RANGE} GROUP BY WEEKDAY(h.hour_start), HOUR(h.hour_start)`, [from, end]),
      db.query(`SELECT DATE_FORMAT(h.hour_start, '%Y-%m-%d') AS day, ${AVERAGE} AS congestion
        FROM readings_hourly h ${IN_RANGE} GROUP BY DATE_FORMAT(h.hour_start, '%Y-%m-%d') ORDER BY day`, [from, end]),
      db.query(`SELECT ${AVERAGE} AS average, COALESCE(SUM(h.readings), 0) AS readings
        FROM readings_hourly h ${IN_RANGE}`, [from, end]),
      db.query(`SELECT ${AVERAGE} AS average FROM readings_hourly h ${IN_RANGE}`, [previous, from]),
    ]);
    res.json({
      average: totals.average,
      readings: totals.readings,
      previous_average: before.average, // the same number of days just before this period
      locations: locations.map((l) => {
        const peak = hours.find((h) => h.code === l.code); // sorted, busiest first
        return { ...l, peak_hour: peak.hour, peak_congestion: peak.congestion };
      }),
      week,
      days,
    });
  });

  app.get("/api/reports/export.csv", staff, async (req, res) => {
    const { from, end } = rangeOf(req.query);
    const rows = await db.query(`
      SELECT DATE_FORMAT(h.hour_start, '%Y-%m-%d') AS day, HOUR(h.hour_start) AS hour, s.location_code AS code,
             MIN(l.name) AS name, ROUND(SUM(h.congestion_sum) / SUM(h.readings), 1) AS congestion,
             SUM(h.readings) AS readings
      ${FROM} JOIN locations l ON l.code = s.location_code ${IN_RANGE}
      GROUP BY DATE_FORMAT(h.hour_start, '%Y-%m-%d'), HOUR(h.hour_start), s.location_code
      ORDER BY day, hour, code`, [from, end]);
    const lines = [
      ["Date", "Hour", "Location ID", "Location", "Average congestion (%)", "Readings"],
      ...rows.map((r) => [r.day, `${String(r.hour).padStart(2, "0")}:00`, r.code, r.name, r.congestion, r.readings]),
    ];
    // The BOM makes Excel read the file as UTF-8
    res.type("text/csv").send("\ufeff" + lines.map((line) => line.map(csvCell).join(",")).join("\r\n") + "\r\n");
  });
}

// Stores readings together with their hourly summary. History pages read only the summary, which has
// 24 rows per sensor per day however often a sensor reports.
const SUMMARISE = (where) => `
  INSERT INTO readings_hourly (sensor_id, hour_start, readings, congestion_sum)
  SELECT r.sensor_id, DATE_FORMAT(r.recorded_at, '%Y-%m-%d %H:00:00'), COUNT(*),
         SUM(LEAST(100, r.vehicle_count / s.max_capacity * 100))
  FROM readings r JOIN sensors s ON s.id = r.sensor_id
  WHERE s.type = 'ultrasonic' AND s.max_capacity > 0 ${where}
  GROUP BY r.sensor_id, DATE_FORMAT(r.recorded_at, '%Y-%m-%d %H:00:00')
  ON DUPLICATE KEY UPDATE readings = readings_hourly.readings + VALUES(readings),
    congestion_sum = readings_hourly.congestion_sum + VALUES(congestion_sum)`;

/** rows: [sensor_id, vehicle_count, battery, rssi]. The reading and its summary are saved together or not at all. */
export function saveReadings(db, rows) {
  return db.transaction(async (tx) => {
    const { insertId, affectedRows } = await tx.query(
      "INSERT INTO readings (sensor_id, vehicle_count, battery, rssi) VALUES ?", [rows]);
    await tx.query(SUMMARISE("AND r.id BETWEEN ? AND ?"), [insertId, insertId + affectedRows - 1]);
  });
}

/** Fills the summary from existing raw readings, only when it is still empty. */
export async function backfillHourly(db) {
  const [{ filled }] = await db.query("SELECT EXISTS (SELECT 1 FROM readings_hourly) AS filled");
  if (!filled) await db.query(SUMMARISE(""));
}

/** Deletes raw readings older than the given days, in small steps so it never blocks new readings. */
export async function deleteOldReadings(db, days, step = 5000) {
  let total = 0;
  for (;;) {
    const { affectedRows } = await db.query(
      "DELETE FROM readings WHERE recorded_at < NOW() - INTERVAL ? DAY LIMIT ?", [days, step]);
    total += affectedRows;
    if (affectedRows < step) return total;
  }
}

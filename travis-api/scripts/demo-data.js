// Fills an EMPTY database with sample locations, sensors and 30 days of made-up readings.
import { dbConfig } from "../src/config.js";
import { createDb, migrate } from "../src/db.js";
import { backfillHourly } from "../src/readings.js";

const HOURLY = [12, 10, 8, 6, 5, 15, 35, 58, 82, 72, 48, 45, 60, 62, 55, 65, 75, 92, 88, 68, 52, 35, 20, 12];
const CAPACITY = 20;
const SENSORS = ["US-C-A", "US-C-B", "US-E-A", "US-E-B"];

const db = createDb(dbConfig());
try {
  await migrate(db);
  const [{ total }] = await db.query("SELECT (SELECT COUNT(*) FROM locations) + (SELECT COUNT(*) FROM sensors) AS total");
  if (total > 0) {
    console.log("The database already has locations or sensors, so no demo data was added.");
  } else {
    await db.query("INSERT INTO locations (code, name, description, latitude, longitude) VALUES ?", [[
      ["C", "Canselori Junction", "Junction in front of Canselori leading to FCSIT", 1.4655, 110.429],
      ["E", "UNIMAS Entrance", "Controlled single-lane entry/exit point", 1.46, 110.43],
    ]]);
    await db.query("INSERT INTO sensors (id, location_code, type, max_capacity) VALUES ?", [
      SENSORS.map((id) => [id, id.split("-")[1], "ultrasonic", CAPACITY]),
    ]);

    const now = Math.floor(Date.now() / 1000);
    const rows = [];
    for (let hoursAgo = 30 * 24 - 1; hoursAgo >= 0; hoursAgo--) {
      const at = now - hoursAgo * 3600;
      const local = new Date((at + 8 * 3600) * 1000); // Malaysia time
      const weekend = local.getUTCDay() === 0 || local.getUTCDay() === 6;
      for (const id of SENSORS) {
        const pct = HOURLY[local.getUTCHours()] * (weekend ? 0.6 : 1) * (0.85 + Math.random() * 0.3)
          * (id.includes("-E-") ? 0.8 : 1);
        rows.push([id, Math.round((Math.min(100, pct) / 100) * CAPACITY), 60 + Math.floor(Math.random() * 40), -55, at]);
      }
    }
    const marks = rows.map(() => "(?, ?, ?, ?, FROM_UNIXTIME(?))").join(",");
    await db.query(`INSERT INTO readings (sensor_id, vehicle_count, battery, rssi, recorded_at) VALUES ${marks}`, rows.flat());
    await backfillHourly(db);
    console.log(`Added 2 locations, ${SENSORS.length} sensors and ${rows.length} demo readings.`);
  }
} finally {
  await db.close();
}

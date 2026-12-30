import { createAlertMonitor } from "./alerts.js";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { createDb, ensureAdmin, migrate } from "./db.js";
import { createMailer } from "./mailer.js";
import { backfillHourly, deleteOldReadings } from "./readings.js";

const config = loadConfig();
const db = createDb(config.db);
await migrate(db);
await backfillHourly(db);
if (await ensureAdmin(db, config.admin)) console.log("Created the first administrator account.");

const mailer = createMailer(config);
const server = createApp({ db, config, mailer }).listen(config.port, (err) => {
  if (err) throw err;
  console.log(`TRAVIS API listening on port ${config.port}`);
});

const monitor = createAlertMonitor({ db, mailer });
const checkAlerts = () => monitor.check().catch((err) => console.error("Alert check failed:", err.message));
void checkAlerts();
const alertTimer = setInterval(checkAlerts, 60_000);

const cleanUp = async () => {
  if (!config.rawDays) return;
  const count = await deleteOldReadings(db, config.rawDays).catch((err) => console.error("Clean-up failed:", err.message));
  if (count) console.log(`Deleted ${count} raw readings older than ${config.rawDays} days.`);
};
void cleanUp();
const cleanUpTimer = setInterval(cleanUp, 24 * 3600_000);

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    clearInterval(alertTimer);
    clearInterval(cleanUpTimer);
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
    server.closeIdleConnections();
  });
}

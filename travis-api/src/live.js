// Turns raw database rows into what the pages show: online/offline, congestion % and status.
export const ONLINE_LIMIT_SEC = 180;

// Only these device types send readings (an LCD never reports)
const REPORTING = new Set(["esp32", "ultrasonic"]);
export const PREFIX = { esp32: "ESP32", ultrasonic: "US", lcd: "LCD", other: "DEV" };

export const reports = (type) => REPORTING.has(type);

export function calcFlow(count, capacity) {
  if (!capacity || capacity <= 0) return 0;
  return Math.min(100, Math.round((count / capacity) * 100));
}

export function getStatus(pct, thresholds) {
  if (pct <= thresholds.free_max) return "Free Flow";
  if (pct <= thresholds.moderate_max) return "Moderate";
  return "Heavy";
}

function signalOf(rssi) {
  if (rssi === null || rssi === undefined) return null;
  return rssi >= -60 ? "Strong" : rssi >= -75 ? "Moderate" : "Weak";
}

// Next free ID for this type + location: US-C-A, then US-C-B, ...
export function nextNodeId(type, code, existingIds) {
  for (const letter of "ABCDEFGHIJKLMNOPQRSTUVWXYZ") {
    const id = `${PREFIX[type]}-${code}-${letter}`;
    if (!existingIds.includes(id)) return id;
  }
  return null;
}

export function buildLive({ locations, sensors, thresholds, nowSec }) {
  const nodes = sensors.map((s) => {
    const sends = reports(s.type);
    const ago = s.recorded_sec === null ? null : Math.max(0, nowSec - s.recorded_sec);
    const online = sends && ago !== null && ago < ONLINE_LIMIT_SEC;
    return {
      id: s.id,
      location_code: s.location_code,
      type: s.type,
      max_capacity: s.max_capacity,
      reports: sends,
      ago,
      online,
      status: !sends ? "N/A" : online ? "Online" : ago === null ? "Waiting" : "Offline",
      signal: signalOf(s.rssi),
      battery: s.battery,
      count: s.vehicle_count ?? 0,
    };
  });

  const places = locations.map((l) => {
    const counters = nodes.filter((s) => s.location_code === l.code && s.type === "ultrasonic");
    const live = counters.filter((s) => s.online);
    const vehicles = live.reduce((sum, s) => sum + s.count, 0);
    const capacity = counters.reduce((sum, s) => sum + (s.max_capacity || 0), 0);
    const hasData = live.length > 0 && capacity > 0;
    const pct = hasData ? calcFlow(vehicles, capacity) : 0;
    return {
      code: l.code,
      name: l.name,
      description: l.description,
      latitude: l.latitude,
      longitude: l.longitude,
      vehicles,
      hasData,
      pct,
      status: hasData ? getStatus(pct, thresholds) : "No data",
    };
  });

  return { locations: places, sensors: nodes, thresholds };
}

export async function loadLive(db) {
  const [locations, sensors, [thresholds], [{ now }]] = await Promise.all([
    db.query("SELECT code, name, description, latitude, longitude FROM locations ORDER BY code"),
    db.query(`
      SELECT s.id, s.location_code, s.type, s.max_capacity, r.vehicle_count, r.battery, r.rssi,
             UNIX_TIMESTAMP(r.recorded_at) AS recorded_sec
      FROM sensors s
      LEFT JOIN readings r ON r.id = (
        SELECT r2.id FROM readings r2 WHERE r2.sensor_id = s.id
        ORDER BY r2.recorded_at DESC, r2.id DESC LIMIT 1)
      ORDER BY s.id`),
    db.query("SELECT free_max, moderate_max FROM thresholds WHERE id = 1"),
    db.query("SELECT UNIX_TIMESTAMP() AS now"),
  ]);
  return buildLive({ locations, sensors, thresholds, nowSec: now });
}

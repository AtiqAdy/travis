import test from "node:test";
import assert from "node:assert/strict";
import { buildLive, calcFlow, getStatus, nextNodeId } from "../src/live.js";

const thresholds = { free_max: 39, moderate_max: 74 };
const location = { code: "C", name: "Canselori", description: "", latitude: 1, longitude: 110 };
const sensor = (over) => ({
  id: "US-C-A", location_code: "C", type: "ultrasonic", max_capacity: 20,
  vehicle_count: 10, battery: 90, rssi: -50, recorded_sec: 1000, ...over,
});
const live = (sensors, nowSec = 1010) => buildLive({ locations: [location], sensors, thresholds, nowSec });

test("congestion is capped at 100 and safe without capacity", () => {
  assert.equal(calcFlow(10, 20), 50);
  assert.equal(calcFlow(50, 20), 100);
  assert.equal(calcFlow(5, 0), 0);
});

test("status follows the threshold boundaries", () => {
  assert.deepEqual([39, 40, 74, 75].map((p) => getStatus(p, thresholds)),
    ["Free Flow", "Moderate", "Moderate", "Heavy"]);
});

test("a location adds up its online ultrasonic sensors", () => {
  const { locations } = live([sensor(), sensor({ id: "US-C-B", vehicle_count: 20 })]);
  assert.equal(locations[0].vehicles, 30);
  assert.equal(locations[0].pct, 75);
  assert.equal(locations[0].status, "Heavy");
});

test("a sensor goes offline after 180 seconds", () => {
  assert.equal(live([sensor()], 1179).sensors[0].status, "Online");
  const late = live([sensor()], 1180);
  assert.equal(late.sensors[0].status, "Offline");
  assert.equal(late.locations[0].status, "No data");
});

test("devices without readings are Waiting, and an LCD is N/A", () => {
  const none = { vehicle_count: null, battery: null, rssi: null, recorded_sec: null };
  const { sensors } = live([sensor(none), sensor({ ...none, id: "LCD-C-A", type: "lcd" })]);
  assert.deepEqual(sensors.map((s) => s.status), ["Waiting", "N/A"]);
});

test("node IDs use the next free letter", () => {
  assert.equal(nextNodeId("ultrasonic", "C", ["US-C-A"]), "US-C-B");
  assert.equal(nextNodeId("esp32", "C", ["US-C-A"]), "ESP32-C-A");
});

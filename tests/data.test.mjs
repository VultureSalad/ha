// Run: node --test tests/
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyChoices,
  collectEntities,
  exportJson,
  handoffUrl,
} from "../custom_components/homebuilder/frontend/homebuilder-data.js";

const hass = {
  states: {
    "light.kitchen": { state: "on", attributes: { friendly_name: "Kitchen spots", brightness: 200 } },
    "binary_sensor.hall": { state: "off", attributes: { friendly_name: "Hall motion", device_class: "motion" } },
    "person.alex": { state: "home", attributes: { friendly_name: "Alex", latitude: 52.1, longitude: 5.1 } },
    "sensor.hidden": { state: "1", attributes: { friendly_name: "Hidden" } },
  },
  entities: {
    "light.kitchen": { device_id: "d1" },
    "binary_sensor.hall": { area_id: "hall", device_id: "d2" },
    "sensor.hidden": { hidden: true },
  },
  devices: { d1: { name: "Hue bridge", name_by_user: "Kitchen lamp", area_id: "kitchen" }, d2: { name: "Motion 1" } },
  areas: { kitchen: { name: "Kitchen" }, hall: { name: "Hallway" } },
};

test("collects names, classes, rooms (entity area wins over device area) and devices; skips hidden", () => {
  assert.deepEqual(collectEntities(hass), [
    { id: "person.alex", name: "Alex", dc: "", area: "", device: "" },
    { id: "binary_sensor.hall", name: "Hall motion", dc: "motion", area: "Hallway", device: "Motion 1" },
    { id: "light.kitchen", name: "Kitchen spots", dc: "", area: "Kitchen", device: "Kitchen lamp" },
  ]);
});

test("export never contains states or other attributes", () => {
  const json = exportJson(collectEntities(hass));
  for (const leak of ['"on"', '"home"', "52.1", "brightness", "latitude", "Hidden"]) assert.ok(!json.includes(leak), leak);
});

test("choices remove domains, rooms and device names", () => {
  const out = applyChoices(collectEntities(hass), { excludedDomains: new Set(["person"]), rooms: false, devices: false });
  assert.deepEqual(out.map((r) => r.id), ["binary_sensor.hall", "light.kitchen"]);
  assert.ok(out.every((r) => r.area === "" && r.device === ""));
});

test("handoff url puts compressed data in the fragment only", async () => {
  const url = await handoffUrl("https://homebuilder.app/", exportJson(collectEntities(hass)));
  const u = new URL(url);
  assert.equal(u.origin + u.pathname, "https://homebuilder.app/import/");
  assert.equal(u.search, "");
  assert.match(u.hash, /^#hb1\.[A-Za-z0-9_-]+$/);
});

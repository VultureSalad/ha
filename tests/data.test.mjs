// Run: node --test tests/
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  applyChoices,
  collectActions,
  collectEntities,
  exportJson,
  handoffUrl,
} from "../custom_components/triggerpixel/frontend/triggerpixel-data.js";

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
  services: {
    notify: { mobile_app_pixel: { name: "Send", fields: { message: {} } }, notify: {} },
    light: { turn_on: { description: "Turn on" } },
  },
};

test("collects action names only, sorted", () => {
  assert.deepEqual(collectActions(hass), ["light.turn_on", "notify.mobile_app_pixel", "notify.notify"]);
  const json = exportJson([], "", collectActions(hass));
  assert.deepEqual(JSON.parse(json).actions, ["light.turn_on", "notify.mobile_app_pixel", "notify.notify"]);
  for (const leak of ["Send", "Turn on", "fields"]) assert.ok(!json.includes(leak), leak);
  assert.ok(!("actions" in JSON.parse(exportJson([], "", []))));
});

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
  const url = await handoffUrl("https://example.org/", exportJson(collectEntities(hass)));
  const u = new URL(url);
  assert.equal(u.origin + u.pathname, "https://example.org/import/");
  assert.equal(u.search, "");
  assert.match(u.hash, /^#tp1\.[A-Za-z0-9_-]+$/);
});

import { blueprintPath, decodeCreate } from "../custom_components/triggerpixel/frontend/triggerpixel-data.js";

async function createFragment(obj) {
  const bytes = new Uint8Array(
    await new Response(new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer(),
  );
  return "#tpc1." + Buffer.from(bytes).toString("base64url");
}

test("export carries this Home Assistant's address for the link back", () => {
  assert.equal(JSON.parse(exportJson([], "http://ha.local:8123")).ha, "http://ha.local:8123");
  assert.ok(!("ha" in JSON.parse(exportJson([]))));
});

test("decodes an automation sent by the website", async () => {
  const req = { triggerpixel: 1, kind: "automation", slug: "motion-light", title: "Motion", yaml: "alias: x\n", config: { alias: "x" } };
  assert.deepEqual(await decodeCreate(await createFragment(req)), {
    kind: "automation", slug: "motion-light", title: "Motion", yaml: "alias: x\n", config: { alias: "x" },
  });
});

test("rejects bad create links", async () => {
  const bad = [
    { kind: "script", slug: "a", title: "t", yaml: "x" },
    { kind: "automation", slug: "a", title: "t", yaml: "x" }, // no config
    { kind: "blueprint", slug: "../etc", title: "t", yaml: "x" },
  ];
  for (const b of bad) await assert.rejects(decodeCreate(await createFragment(b)), /valid automation/);
  await assert.rejects(decodeCreate("#tpc1.!!!"), /damaged/);
  await assert.rejects(decodeCreate("#other"), /no automation/);
});

test("blueprint path stays in the triggerpixel folder", () => {
  assert.equal(blueprintPath("motion-light"), "triggerpixel/motion_light.yaml");
  assert.equal(blueprintPath("motion-light", "_2"), "triggerpixel/motion_light_2.yaml");
});

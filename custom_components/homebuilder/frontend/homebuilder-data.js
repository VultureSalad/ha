// What the HomeBuilder page shares, and how. No DOM here so it can be unit tested with Node.

export const FORMAT = 1;
export const PREFIX = "hb1.";

/** Everything that is NOT part of the export, shown to the user. */
export const NEVER_INCLUDED = [
  "Current states and sensor values",
  "History, logbook and energy data",
  "Locations, zones' coordinates and GPS positions",
  "Attributes other than the device class",
  "IP addresses, network or cloud details",
  "Users, passwords, tokens and secrets",
  "Your automations, scripts and dashboards",
];

/**
 * The rows that would be shared: one per visible entity. Hidden entities are left out.
 * Reads only what the frontend already has: hass.states, hass.entities, hass.devices, hass.areas.
 */
export function collectEntities(hass) {
  const rows = [];
  for (const [id, state] of Object.entries(hass.states ?? {})) {
    const reg = hass.entities?.[id];
    if (reg?.hidden) continue;
    const device = reg?.device_id ? hass.devices?.[reg.device_id] : undefined;
    const areaId = reg?.area_id || device?.area_id;
    rows.push({
      id,
      name: String(state.attributes?.friendly_name ?? id),
      dc: String(state.attributes?.device_class ?? ""),
      area: (areaId && hass.areas?.[areaId]?.name) || "",
      device: device?.name_by_user || device?.name || "",
    });
  }
  return rows.sort((a, b) => a.area.localeCompare(b.area) || a.name.localeCompare(b.name));
}

export const domainOf = (id) => id.split(".")[0];

/**
 * Apply the user's choices. `opts`: { excludedDomains: Set, rooms: bool, devices: bool }.
 * Returns exactly the objects that end up in the export.
 */
export function applyChoices(rows, opts) {
  return rows
    .filter((r) => !opts.excludedDomains.has(domainOf(r.id)))
    .map((r) => ({
      id: r.id,
      name: r.name,
      dc: r.dc,
      area: opts.rooms ? r.area : "",
      device: opts.devices ? r.device : "",
    }));
}

export const exportJson = (entities) => JSON.stringify({ homebuilder: FORMAT, entities });

async function deflate(text) {
  const stream = new Blob([new TextEncoder().encode(text)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function base64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** `<site>/import/#hb1.<data>`: the fragment never leaves the browser. */
export async function handoffUrl(siteUrl, json) {
  return `${siteUrl.replace(/\/+$/, "")}/import/#${PREFIX}${base64Url(await deflate(json))}`;
}

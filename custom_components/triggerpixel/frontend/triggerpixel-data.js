// What the Trigger Pixel page shares, and how. No DOM here so it can be unit tested with Node.

export const FORMAT = 1;
export const PREFIX = "tp1.";
export const CREATE_PREFIX = "tpc1.";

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
 * Every action name Home Assistant offers, e.g. "light.turn_on" or "notify.mobile_app_pixel".
 * Names only: no fields, descriptions or targets. Lets the website suggest your own notify actions and scripts.
 */
export function collectActions(hass) {
  const out = [];
  for (const [domain, services] of Object.entries(hass.services ?? {})) {
    for (const service of Object.keys(services ?? {})) out.push(`${domain}.${service}`);
  }
  return out.sort();
}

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

/** `ha` is this Home Assistant's address as the browser sees it, so the website can link back. */
export const exportJson = (entities, ha, actions) =>
  JSON.stringify({ triggerpixel: FORMAT, ...(ha ? { ha } : {}), entities, ...(actions?.length ? { actions } : {}) });

async function deflate(text) {
  const stream = new Blob([new TextEncoder().encode(text)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function base64Url(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** `<site>/import/#tp1.<data>`: the fragment never leaves the browser. */
export async function handoffUrl(siteUrl, json) {
  return `${siteUrl.replace(/\/+$/, "")}/import/#${PREFIX}${base64Url(await deflate(json))}`;
}

// ---- Website → Home Assistant: an automation or blueprint to review and create ----

const MAX_CREATE_FRAGMENT = 400_000;
const MAX_CREATE_JSON = 1_000_000;

async function inflate(bytes, limit) {
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error("too large");
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
}

const fromBase64Url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const isPlainObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);

/**
 * `#tpc1.<data>` → { kind, slug, title, yaml, config? }. Throws an Error with a readable message.
 * Only shape is checked here; the user reviews the content and Home Assistant validates it on save.
 */
export async function decodeCreate(fragment) {
  const s = fragment.replace(/^#/, "");
  if (!s.startsWith(CREATE_PREFIX)) throw new Error("This link has no automation in it.");
  if (s.length > MAX_CREATE_FRAGMENT) throw new Error("This automation is too large.");
  let req;
  try {
    req = JSON.parse(await inflate(fromBase64Url(s.slice(CREATE_PREFIX.length)), MAX_CREATE_JSON));
  } catch {
    throw new Error("This link is damaged or incomplete. Send it again from Trigger Pixel.");
  }
  const ok =
    isPlainObject(req) &&
    (req.kind === "automation" || req.kind === "blueprint") &&
    typeof req.slug === "string" && /^[a-z0-9-]{1,60}$/.test(req.slug) &&
    typeof req.title === "string" && req.title.length <= 200 &&
    typeof req.yaml === "string" && req.yaml.length > 0 &&
    (req.kind === "blueprint" || isPlainObject(req.config));
  if (!ok) throw new Error("This link does not contain a valid automation.");
  return { kind: req.kind, slug: req.slug, title: req.title, yaml: req.yaml, config: req.config };
}

/** Blueprint file path under config/blueprints/automation/. */
export const blueprintPath = (slug, suffix = "") => `triggerpixel/${slug.replace(/-/g, "_")}${suffix}.yaml`;

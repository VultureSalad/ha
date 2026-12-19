// Trigger Pixel sidebar page. Shows exactly what would be shared before anything leaves.
import {
  CREATE_PREFIX,
  NEVER_INCLUDED,
  applyChoices,
  blueprintPath,
  collectActions,
  collectEntities,
  decodeCreate,
  domainOf,
  exportJson,
  handoffUrl,
} from "./triggerpixel-data.js";

const PAGE = 200;
const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const STYLE = `
  :host { display: block; min-height: 100vh; background: var(--primary-background-color); color: var(--primary-text-color);
    font-family: var(--paper-font-body1_-_font-family, Roboto, sans-serif); }
  .toolbar { display: flex; align-items: center; gap: 8px; height: var(--header-height, 56px); padding: 0 12px;
    background: var(--app-header-background-color, var(--primary-color)); color: var(--app-header-text-color, #fff);
    font-size: 20px; }
  main { max-width: 960px; margin: 0 auto; padding: 16px; display: grid; gap: 16px; grid-template-columns: minmax(0, 1fr); }
  .card, .grid2 > * { min-width: 0; }
  .card { background: var(--card-background-color, #fff); border-radius: var(--ha-card-border-radius, 12px);
    border: 1px solid var(--divider-color); padding: 20px; }
  h2 { margin: 0 0 6px; font-size: 20px; font-weight: 500; }
  h3 { margin: 0 0 10px; font-size: 16px; font-weight: 500; }
  p { margin: 6px 0; line-height: 1.5; color: var(--secondary-text-color); }
  .stats { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0; }
  .stat { background: var(--secondary-background-color); border-radius: 999px; padding: 4px 12px; font-size: 14px; }
  .stat b { color: var(--primary-text-color); }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  button { font: inherit; font-size: 14px; font-weight: 500; border-radius: 999px; padding: 9px 18px; cursor: pointer;
    border: 1px solid var(--divider-color); background: transparent; color: var(--primary-color); }
  button.primary { background: var(--primary-color); border-color: var(--primary-color); color: var(--text-primary-color, #fff); }
  button:disabled { opacity: .5; cursor: default; }
  .grid2 { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); }
  ul.never { margin: 0; padding: 0; list-style: none; }
  ul.never li { padding: 4px 0 4px 26px; position: relative; color: var(--secondary-text-color); }
  ul.never li::before { content: "✕"; position: absolute; left: 4px; color: var(--error-color, #db4437); font-weight: 700; }
  label.opt { display: flex; gap: 10px; align-items: flex-start; padding: 5px 0; cursor: pointer; }
  label.opt small { display: block; color: var(--secondary-text-color); }
  .domains { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip { display: inline-flex; gap: 6px; align-items: center; border: 1px solid var(--divider-color); border-radius: 999px;
    padding: 3px 10px; font-size: 13px; cursor: pointer; }
  .chip.off { opacity: .5; text-decoration: line-through; }
  .chip input { display: none; }
  input[type=search] { width: 100%; box-sizing: border-box; font: inherit; padding: 9px 12px; border-radius: 8px;
    border: 1px solid var(--divider-color); background: var(--card-background-color); color: var(--primary-text-color); }
  .tablewrap { overflow-x: auto; margin-top: 10px; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--divider-color); white-space: nowrap; }
  th { color: var(--secondary-text-color); font-weight: 500; }
  td.id { font-family: var(--code-font-family, monospace); }
  td.empty { color: var(--disabled-text-color, #999); }
  pre { max-height: 320px; overflow: auto; background: var(--secondary-background-color); padding: 12px; border-radius: 8px;
    font-size: 12px; white-space: pre-wrap; word-break: break-all; }
  details summary { cursor: pointer; color: var(--primary-color); margin-top: 12px; }
  .note { font-size: 13px; }
  .ok { color: var(--success-color, #43a047); }
  .err { color: var(--error-color, #db4437); }
  pre.yaml { max-height: 60vh; white-space: pre; word-break: normal; font-family: var(--code-font-family, monospace); }
`;

class TriggerPixelPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._rows = null;
    this._excluded = new Set();
    this._rooms = true;
    this._devices = true;
    this._shareActions = true;
    this._query = "";
    this._limit = PAGE;
    this._status = "";
    this._create = null; // { request?, error?, busy?, done? } while reviewing an automation from the website
    this._readCreateLink();
  }

  /** The website links here with #tpc1.<automation>; take it out of the address bar right away. */
  _readCreateLink() {
    if (!location.hash.startsWith(`#${CREATE_PREFIX}`)) return;
    const fragment = location.hash;
    history.replaceState(history.state, "", location.pathname);
    this._create = { busy: true };
    decodeCreate(fragment)
      .then((request) => (this._create = { request }))
      .catch((e) => (this._create = { error: e.message }))
      .finally(() => this._render());
  }

  _navigate(path) {
    history.pushState(null, "", path);
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
  }

  async _confirmCreate() {
    const { request } = this._create;
    this._create = { request, busy: true };
    this._render();
    try {
      if (request.kind === "automation") {
        const id = String(Date.now());
        await this._hass.callApi("POST", `config/automation/config/${id}`, request.config);
        this._create = null;
        this._navigate(`/config/automation/edit/${id}`);
        return;
      }
      const save = (path) =>
        this._hass.callWS({ type: "blueprint/save", domain: "automation", path, yaml: request.yaml });
      let path = blueprintPath(request.slug);
      try {
        await save(path);
      } catch (e) {
        // Never overwrite an existing blueprint: save a copy next to it.
        path = blueprintPath(request.slug, `_${new Date().toISOString().slice(0, 16).replace(/\D/g, "")}`);
        await save(path);
      }
      this._create = { request, done: `Saved as blueprints/automation/${path}.` };
    } catch (e) {
      const msg = e?.body?.message || e?.message || String(e?.error || e);
      this._create = { request, error: `Home Assistant refused it: ${msg}` };
    }
    this._render();
  }

  _renderCreate() {
    const c = this._create;
    const r = c.request;
    const admin = !!this._hass?.user?.is_admin;
    const isAutomation = r?.kind === "automation";
    const body = c.busy && !r
      ? "<p>Reading the link…</p>"
      : !r
        ? `<p class="err">${esc(c.error)}</p>`
        : `
          <p>Trigger Pixel sent ${isAutomation ? "an automation" : "a blueprint"}: <b>${esc(r.title)}</b>.
          Read it before you continue. Automations can control your devices, so only create things you made yourself
          on Trigger Pixel just now.</p>
          ${admin ? "" : '<p class="err">Only administrators can create automations and blueprints.</p>'}
          ${c.error ? `<p class="err">${esc(c.error)}</p>` : ""}
          ${c.done ? `<p class="ok">${esc(c.done)}</p>` : ""}
          <pre class="yaml">${esc(r.yaml)}</pre>
          <div class="actions">
            ${
              c.done
                ? '<button class="primary" id="blueprints">Open blueprints</button><button id="back">Done</button>'
                : `<button class="primary" id="confirm" ${admin && !c.busy ? "" : "disabled"}>${
                    c.busy ? "Saving…" : isAutomation ? "Create automation" : "Save blueprint"
                  }</button><button id="back">Cancel</button>`
            }
          </div>
          <p class="note">${
            isAutomation
              ? "It is saved to automations.yaml and is active right away; it then opens in the editor."
              : "It is saved under config/blueprints/automation/triggerpixel/. Existing blueprints are never overwritten."
          }</p>`;
    this.shadowRoot.innerHTML = `
      <style>${STYLE}</style>
      <div class="toolbar"><ha-menu-button></ha-menu-button><span>Trigger Pixel</span></div>
      <main><section class="card"><h2>Review before creating</h2>${body}</section></main>`;
    const menu = this.shadowRoot.querySelector("ha-menu-button");
    if (menu) Object.assign(menu, { hass: this._hass, narrow: this._narrow });
    const $ = (id) => this.shadowRoot.getElementById(id);
    if ($("confirm")) $("confirm").onclick = () => this._confirmCreate();
    if ($("blueprints")) $("blueprints").onclick = () => {
      this._create = null;
      this._navigate("/config/blueprint/dashboard");
    };
    const back = () => {
      this._create = null;
      this._render();
    };
    if ($("back")) $("back").onclick = back;
    if (!r && !c.busy) {
      const actions = document.createElement("div");
      actions.className = "actions";
      actions.innerHTML = '<button id="back2">Back</button>';
      this.shadowRoot.querySelector(".card").append(actions);
      $("back2").onclick = back;
    }
  }

  set hass(hass) {
    this._hass = hass;
    const menu = this.shadowRoot.querySelector("ha-menu-button");
    if (menu) menu.hass = hass;
    if (!this._rows) this._load();
  }
  set narrow(narrow) {
    this._narrow = narrow;
    const menu = this.shadowRoot.querySelector("ha-menu-button");
    if (menu) menu.narrow = narrow;
  }
  set panel(panel) {
    this._site = panel?.config?.site_url || "https://triggerpixel.com";
  }

  _load() {
    this._rows = collectEntities(this._hass);
    this._actions = collectActions(this._hass);
    this._render();
  }

  get _shared() {
    return applyChoices(this._rows, { excludedDomains: this._excluded, rooms: this._rooms, devices: this._devices });
  }

  get _sharedActions() {
    return this._shareActions ? this._actions ?? [] : [];
  }

  async _send() {
    const url = await handoffUrl(this._site, exportJson(this._shared, location.origin, this._sharedActions));
    window.open(url, "_blank", "noopener");
    this._status = "Opened Trigger Pixel in a new tab.";
    this._renderStatus();
  }

  _download() {
    const json = JSON.stringify(JSON.parse(exportJson(this._shared, "", this._sharedActions)), null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "triggerpixel-entities.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    this._status = "Saved triggerpixel-entities.json. Drop it on the Trigger Pixel website.";
    this._renderStatus();
  }

  _renderStatus() {
    const el = this.shadowRoot.getElementById("status");
    if (el) el.textContent = this._status;
  }

  _render() {
    if (this._create) return this._renderCreate();
    const rows = this._rows ?? [];
    const shared = this._shared;
    const domains = [...new Set(rows.map((r) => domainOf(r.id)))].sort();
    const count = (key) => new Set(shared.map((r) => r[key]).filter(Boolean)).size;
    const q = this._query.toLowerCase();
    const visible = q
      ? shared.filter((r) => `${r.id} ${r.name} ${r.area} ${r.device}`.toLowerCase().includes(q))
      : shared;
    const host = this._site ? new URL(this._site).host : "";

    this.shadowRoot.innerHTML = `
      <style>${STYLE}</style>
      <div class="toolbar"><ha-menu-button></ha-menu-button><span>Trigger Pixel</span></div>
      <main>
        <section class="card">
          <h2>Send your home to Trigger Pixel</h2>
          <p>Trigger Pixel suggests your own lights, sensors and rooms when you build an automation. Below is
          <b>exactly</b> what it gets, nothing more. You can leave things out first.</p>
          <div class="stats">
            <span class="stat"><b>${shared.length}</b> entities</span>
            <span class="stat"><b>${count("area")}</b> rooms</span>
            <span class="stat"><b>${count("device")}</b> devices</span>
            <span class="stat"><b>${this._sharedActions.length}</b> action names</span>
          </div>
          <div class="actions">
            <button class="primary" id="send" ${shared.length ? "" : "disabled"}>Send to Trigger Pixel</button>
            <button id="download" ${shared.length ? "" : "disabled"}>Download file</button>
            <button id="refresh" title="Read the entity list again">Refresh</button>
            <span id="status" class="note ok">${esc(this._status)}</span>
          </div>
          <p class="note">Opens <b>${esc(host)}</b> with the list inside the link after the <code>#</code>. Browsers
          never send that part to a server: the list goes straight into your browser and is kept there.
          Home Assistant itself sends nothing.</p>
        </section>

        <div class="grid2">
          <section class="card">
            <h3>Shared, per entity</h3>
            <label class="opt"><input type="checkbox" checked disabled>
              <span>Entity ID, friendly name and device class<small>e.g. light.kitchen · Kitchen spots · motion</small></span></label>
            <label class="opt"><input type="checkbox" id="rooms" ${this._rooms ? "checked" : ""}>
              <span>Room (area) name<small>Groups suggestions by room</small></span></label>
            <label class="opt"><input type="checkbox" id="devices" ${this._devices ? "checked" : ""}>
              <span>Device name<small>e.g. "Hue motion sensor"</small></span></label>
            <label class="opt"><input type="checkbox" id="actions" ${this._shareActions ? "checked" : ""}>
              <span>Action names (${(this._actions ?? []).length})<small>e.g. notify.mobile_app_pixel · script.goodnight. Names only, to suggest your own notify actions</small></span></label>
          </section>
          <section class="card">
            <h3>Never shared</h3>
            <ul class="never">${NEVER_INCLUDED.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
          </section>
        </div>

        <section class="card">
          <h3>Leave out whole types</h3>
          <p class="note">Click to exclude. Hidden entities are always left out.</p>
          <div class="domains">${domains
            .map((d) => {
              const n = rows.filter((r) => domainOf(r.id) === d).length;
              const off = this._excluded.has(d);
              return `<label class="chip ${off ? "off" : ""}"><input type="checkbox" data-domain="${esc(d)}" ${off ? "" : "checked"}>${esc(d)} <small>${n}</small></label>`;
            })
            .join("")}</div>
        </section>

        <section class="card">
          <h3>Exactly what will be sent (${shared.length})</h3>
          <input type="search" id="search" placeholder="Search the list" value="${esc(this._query)}">
          <div class="tablewrap"><table>
            <thead><tr><th>Entity ID</th><th>Name</th><th>Device class</th><th>Room</th><th>Device</th></tr></thead>
            <tbody>${visible
              .slice(0, this._limit)
              .map(
                (r) => `<tr><td class="id">${esc(r.id)}</td><td>${esc(r.name)}</td>${["dc", "area", "device"]
                  .map((k) => (r[k] ? `<td>${esc(r[k])}</td>` : `<td class="empty">–</td>`))
                  .join("")}</tr>`,
              )
              .join("")}</tbody>
          </table></div>
          ${visible.length > this._limit ? `<p><button id="more">Show all ${visible.length}</button></p>` : ""}
          <details id="raw"><summary>Show the raw data</summary><pre></pre></details>
        </section>
      </main>`;

    const $ = (id) => this.shadowRoot.getElementById(id);
    const menu = this.shadowRoot.querySelector("ha-menu-button");
    if (menu) Object.assign(menu, { hass: this._hass, narrow: this._narrow });
    $("send").onclick = () => this._send();
    $("download").onclick = () => this._download();
    $("refresh").onclick = () => {
      this._status = "";
      this._load();
    };
    $("actions").onchange = (e) => {
      this._shareActions = e.target.checked;
      this._render();
    };
    $("rooms").onchange = (e) => {
      this._rooms = e.target.checked;
      this._render();
    };
    $("devices").onchange = (e) => {
      this._devices = e.target.checked;
      this._render();
    };
    this.shadowRoot.querySelectorAll("[data-domain]").forEach((el) => {
      el.onchange = () => {
        const d = el.dataset.domain;
        el.checked ? this._excluded.delete(d) : this._excluded.add(d);
        this._render();
      };
    });
    const search = $("search");
    search.oninput = () => {
      this._query = search.value;
      this._limit = PAGE;
      this._render();
      const again = this.shadowRoot.getElementById("search");
      again.focus();
      again.setSelectionRange(again.value.length, again.value.length);
    };
    if ($("more")) $("more").onclick = () => {
      this._limit = Infinity;
      this._render();
    };
    $("raw").ontoggle = (e) => {
      if (e.target.open)
        e.target.querySelector("pre").textContent = JSON.stringify(JSON.parse(exportJson(shared, "", this._sharedActions)), null, 2);
    };
  }
}

if (!customElements.get("triggerpixel-panel")) customElements.define("triggerpixel-panel", TriggerPixelPanel);

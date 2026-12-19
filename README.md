# HomeBuilder for Home Assistant

Adds a **HomeBuilder** page to your sidebar that sends your entity list to the
[HomeBuilder](https://github.com/VultureSalad/homeautomation) website, so its automation
builder can suggest your own lights, sensors and rooms.

## What is shared, and how

The page shows **every row** that would be shared before anything leaves, and lets you leave
things out (whole entity types, room names, device names, action names).

| Shared per entity | Never shared |
| --- | --- |
| Entity ID, friendly name, device class | States, sensor values, history |
| Room (area) name, optional | Locations and GPS positions |
| Device name, optional | Other attributes |
| | IP addresses, users, passwords, tokens |
| | Your automations, scripts, dashboards |

Hidden entities are always left out.

Also shared, optional: the **names** of the actions your Home Assistant offers (e.g.
`notify.mobile_app_pixel`, `script.goodnight`), so the website can suggest your own notify
actions. Only names: no descriptions, fields or targets.

**How it travels:** pressing *Send to HomeBuilder* opens the website with the list compressed
inside the link after the `#`. Browsers never send that part of a link to a server, so the list
goes straight from this page into your own browser, where the website keeps it in local storage.
Home Assistant itself sends nothing and nothing runs in the background. *Download file* saves the
same list as JSON instead.

## Creating automations from the website

After you've sent your entities once, HomeBuilder shows a **Create in Home Assistant** button. It opens
this page with the automation (or blueprint) in the link, and the page shows the full YAML for review.
Nothing is created until you press **Create automation** or **Save blueprint** (administrators only):

- automations are saved like the automation editor does, and open in the editor right after;
- blueprints are saved to `config/blueprints/automation/homebuilder/`; an existing file is never overwritten.

## Install

HomeBuilder is not in the Marketplace catalog yet, so add it as a custom repository (Home Assistant 2026.11+):

1. **Settings → Marketplace → Add from link**, enter `VultureSalad/ha`. The Marketplace asks you to connect
   GitHub the first time.
2. Install **HomeBuilder** and restart Home Assistant.
3. **Settings → Devices & services → Add integration → HomeBuilder**.
4. Open **HomeBuilder** in the sidebar.

The website address is asked during setup and can be changed later under the integration's
**Configure**. The default is [homebuilder.vulturesalad.com](https://homebuilder.vulturesalad.com);
set your own address if you run the site yourself (e.g. `http://localhost:4321`).

## Development

- `custom_components/homebuilder/frontend/homebuilder-data.js`: what gets collected and how it's encoded (pure, tested).
- `custom_components/homebuilder/frontend/homebuilder-panel.js`: the sidebar page.
- Tests: `node --test tests/*.test.mjs` (Node 24).

# HomeBuilder for Home Assistant

Adds a **HomeBuilder** page to your sidebar that sends your entity list to the
[HomeBuilder](https://github.com/VultureSalad/homeautomation) website, so its automation
builder can suggest your own lights, sensors and rooms.

## What is shared, and how

The page shows **every row** that would be shared before anything leaves, and lets you leave
things out (whole entity types, room names, device names).

| Shared per entity | Never shared |
| --- | --- |
| Entity ID, friendly name, device class | States, sensor values, history |
| Room (area) name, optional | Locations and GPS positions |
| Device name, optional | Other attributes |
| | IP addresses, users, passwords, tokens |
| | Your automations, scripts, dashboards |

Hidden entities are always left out.

**How it travels:** pressing *Send to HomeBuilder* opens the website with the list compressed
inside the link after the `#`. Browsers never send that part of a link to a server, so the list
goes straight from this page into your own browser, where the website keeps it in local storage.
Home Assistant itself sends nothing and nothing runs in the background. *Download file* saves the
same list as JSON instead.

## Install

1. **Settings → Marketplace**, search for **HomeBuilder**, install.
2. **Settings → Devices & services → Add integration → HomeBuilder**.
3. Open **HomeBuilder** in the sidebar.

The website address is asked during setup and can be changed later under the integration's
**Configure**. The default, `https://example.org`, is a placeholder until the website has its own domain.

## Development

- `custom_components/homebuilder/frontend/homebuilder-data.js`: what gets collected and how it's encoded (pure, tested).
- `custom_components/homebuilder/frontend/homebuilder-panel.js`: the sidebar page.
- Tests: `node --test tests/*.test.mjs` (Node 24).

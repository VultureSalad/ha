"""Trigger Pixel: a sidebar page that sends your entity list to the Trigger Pixel website.

Nothing runs in the background and nothing is sent by Home Assistant itself. The page runs in the
user's browser, shows exactly what would be shared, and only on a button press opens the website
with the list in the link's #fragment (which browsers never send to a server).
"""

from __future__ import annotations

from pathlib import Path

from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.loader import async_get_integration

from .const import CONF_SITE_URL, DEFAULT_SITE_URL, DOMAIN, OLD_PLACEHOLDER_URL, PANEL_PATH, STATIC_URL



def _site_url(entry: ConfigEntry) -> str:
    url = entry.options.get(CONF_SITE_URL, DEFAULT_SITE_URL)
    return DEFAULT_SITE_URL if url == OLD_PLACEHOLDER_URL else url

async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Register the sidebar page."""
    # Static paths can't be removed again, so register them once per run.
    if not hass.data.get(DOMAIN):
        await hass.http.async_register_static_paths(
            [StaticPathConfig(STATIC_URL, str(Path(__file__).parent / "frontend"), cache_headers=False)]
        )
        hass.data[DOMAIN] = True

    version = (await async_get_integration(hass, DOMAIN)).version
    await panel_custom.async_register_panel(
        hass,
        webcomponent_name="triggerpixel-panel",
        frontend_url_path=PANEL_PATH,
        module_url=f"{STATIC_URL}/triggerpixel-panel.js?v={version}",
        sidebar_title="Trigger Pixel",
        sidebar_icon="mdi:home-lightning-bolt-outline",
        require_admin=False,
        config={"site_url": _site_url(entry), "version": str(version)},
    )
    entry.async_on_unload(entry.add_update_listener(_async_reload))
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Remove the sidebar page."""
    frontend.async_remove_panel(hass, PANEL_PATH)
    return True


async def _async_reload(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)

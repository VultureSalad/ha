"""Config flow: one setting, the website the entity list is sent to (changeable under Configure)."""

from __future__ import annotations

from typing import Any
from urllib.parse import urlsplit

import voluptuous as vol

from homeassistant.config_entries import ConfigEntry, ConfigFlow, ConfigFlowResult, OptionsFlow
from homeassistant.core import callback

from .const import CONF_SITE_URL, DEFAULT_SITE_URL, DOMAIN


def normalize_site_url(value: str) -> str | None:
    """'https://example.com/' -> 'https://example.com'; None when not an http(s) origin."""
    parts = urlsplit(value.strip())
    if parts.scheme not in ("http", "https") or not parts.netloc or parts.query or parts.fragment:
        return None
    return f"{parts.scheme}://{parts.netloc}{parts.path.rstrip('/')}"


def _schema(default: str) -> vol.Schema:
    return vol.Schema({vol.Required(CONF_SITE_URL, default=default): str})


class TriggerPixelConfigFlow(ConfigFlow, domain=DOMAIN):
    """Add Trigger Pixel (one instance)."""

    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            url = normalize_site_url(user_input[CONF_SITE_URL])
            if url:
                return self.async_create_entry(title="Trigger Pixel", data={}, options={CONF_SITE_URL: url})
            errors[CONF_SITE_URL] = "invalid_url"
        return self.async_show_form(step_id="user", data_schema=_schema(DEFAULT_SITE_URL), errors=errors)

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return TriggerPixelOptionsFlow()


class TriggerPixelOptionsFlow(OptionsFlow):
    """Change the website the page sends to (for self-hosting or development)."""

    async def async_step_init(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        errors: dict[str, str] = {}
        if user_input is not None:
            url = normalize_site_url(user_input[CONF_SITE_URL])
            if url:
                return self.async_create_entry(data={CONF_SITE_URL: url})
            errors[CONF_SITE_URL] = "invalid_url"
        current = self.config_entry.options.get(CONF_SITE_URL, DEFAULT_SITE_URL)
        return self.async_show_form(step_id="init", data_schema=_schema(current), errors=errors)

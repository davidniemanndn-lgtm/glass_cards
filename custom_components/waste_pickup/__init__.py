"""Waste Pickup – nächste Müllabfuhr-Termine aus Waste Collection Schedule, mit eigener Karte."""
from __future__ import annotations

from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from .const import DOMAIN, JS_FILENAME, URL_BASE

PLATFORMS = ["sensor"]
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Karte bereitstellen und in allen Dashboards laden (keine Dashboard-Ressource nötig)."""
    www_path = Path(__file__).parent / "www"
    if www_path.is_dir():
        integration = await async_get_integration(hass, DOMAIN)
        version = integration.version or "0"
        await hass.http.async_register_static_paths(
            [StaticPathConfig(URL_BASE, str(www_path), cache_headers=False)]
        )
        add_extra_js_url(hass, f"{URL_BASE}/{JS_FILENAME}?v={version}")
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    entry.async_on_unload(entry.add_update_listener(_async_options_updated))
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def _async_options_updated(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)

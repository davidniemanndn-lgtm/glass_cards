"""Glass Cards – Dashboard-Karten im Glas-Look.

Glass Glance: Uhr, Wetter und Müllabfuhr auf einen Blick (mit Sensor „Nächste Leerung“).
Glass Grid: Navigations-Buttons in einer gemeinsamen Karte mit dezenten Linien und Trennern.
"""
from __future__ import annotations

from pathlib import Path

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from .const import CONF_KIND, DOMAIN, JS_FILES, KIND_CARDS, URL_BASE

PLATFORMS = ["sensor"]
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Beide Karten bereitstellen und in allen Dashboards laden (keine Dashboard-Ressource nötig)."""
    www_path = Path(__file__).parent / "www"
    integration = await async_get_integration(hass, DOMAIN)
    version = integration.version or "0"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(URL_BASE, str(www_path), cache_headers=False)]
    )
    for name in JS_FILES:
        add_extra_js_url(hass, f"{URL_BASE}/{name}?v={version}")
    return True


def _is_cards(entry: ConfigEntry) -> bool:
    return entry.data.get(CONF_KIND) == KIND_CARDS


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    if _is_cards(entry):
        return True
    entry.async_on_unload(entry.add_update_listener(_async_options_updated))
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def _async_options_updated(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    if _is_cards(entry):
        return True
    return await hass.config_entries.async_unload_platforms(entry, PLATFORMS)

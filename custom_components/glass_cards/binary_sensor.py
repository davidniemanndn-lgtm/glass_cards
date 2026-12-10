"""Binärsensor „Verbindung“ pro Eintrag (Standort-Wetter bzw. Abfuhrdaten) – für Automationen."""
from __future__ import annotations

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import EntityCategory
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.util import dt as dt_util

from .const import DOMAIN
from .outage import Outage, signal


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    async_add_entities([ConnectionSensor(entry, hass.data[DOMAIN][entry.entry_id])])


class ConnectionSensor(BinarySensorEntity):
    """An = es kommen Daten; aus = länger als die Wartezeit keine neuen Daten."""

    _attr_device_class = BinarySensorDeviceClass.CONNECTIVITY
    _attr_entity_category = EntityCategory.DIAGNOSTIC
    _attr_translation_key = "connection"
    _attr_should_poll = False

    def __init__(self, entry: ConfigEntry, outage: Outage) -> None:
        self._outage = outage
        self._attr_unique_id = f"{entry.entry_id}_connection"
        # Ohne Gerät (das Standort-Wetter hat keines): Name = Eintrag + „Verbindung“
        self._attr_has_entity_name = False
        self._entry = entry

    @property
    def name(self) -> str:
        german = (self.hass.config.language or "").startswith("de")
        return f"{self._entry.title} {'Verbindung' if german else 'connection'}"

    async def async_added_to_hass(self) -> None:
        @callback
        def _changed() -> None:
            self.async_write_ha_state()

        self.async_on_remove(async_dispatcher_connect(self.hass, signal(self._entry.entry_id), _changed))

    @property
    def is_on(self) -> bool:
        return self._outage.ok

    @property
    def extra_state_attributes(self) -> dict:
        return {"last_data": dt_util.as_local(self._outage.last_ok).isoformat(timespec="seconds")}

"""Einrichtung: nur die Karten, oder eine Müllabfuhr-Quelle (Sensor oder Kalender von Waste Collection Schedule)."""
from __future__ import annotations

import voluptuous as vol

from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.helpers import entity_registry as er, selector

from .const import (
    CONF_EXCLUDE,
    CONF_HORIZON,
    CONF_KIND,
    CONF_SOURCE,
    DEFAULT_HORIZON,
    DOMAIN,
    KIND_CARDS,
    KIND_WASTE,
    KIND_WEATHER,
)


def _options_schema(defaults: dict) -> vol.Schema:
    return vol.Schema(
        {
            vol.Required(CONF_HORIZON, default=defaults.get(CONF_HORIZON, DEFAULT_HORIZON)): selector.NumberSelector(
                selector.NumberSelectorConfig(min=1, max=90, step=1, mode=selector.NumberSelectorMode.BOX, unit_of_measurement="d")
            ),
            vol.Optional(CONF_EXCLUDE, default=defaults.get(CONF_EXCLUDE, "")): selector.TextSelector(),
        }
    )


class GlassCardsConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return WasteOptionsFlow()

    @classmethod
    @callback
    def async_supports_options_flow(cls, config_entry) -> bool:
        return config_entry.data.get(CONF_KIND) == KIND_WASTE

    async def async_step_user(self, user_input=None):
        return self.async_show_menu(step_id="user", menu_options=[KIND_CARDS, KIND_WASTE, KIND_WEATHER])

    async def async_step_import(self, import_data=None):
        """Karten-Eintrag automatisch anlegen (trägt die zentralen Einstellungen)."""
        return await self.async_step_cards({})

    async def async_step_cards(self, user_input=None):
        """Nur die Karten bereitstellen (einmalig)."""
        await self.async_set_unique_id(KIND_CARDS)
        self._abort_if_unique_id_configured()
        if user_input is not None:
            german = (self.hass.config.language or "").startswith("de")
            return self.async_create_entry(
                title="Glass Cards – Karten" if german else "Glass Cards – cards", data={CONF_KIND: KIND_CARDS}
            )
        return self.async_show_form(step_id="cards")

    async def async_step_weather(self, user_input=None):
        """Wetter am Standort einer Person bzw. eines Geräts."""
        if user_input is not None:
            source = user_input[CONF_SOURCE]
            await self.async_set_unique_id(f"weather_{source}")
            self._abort_if_unique_id_configured()
            state = self.hass.states.get(source)
            german = (self.hass.config.language or "").startswith("de")
            who = (state.attributes.get("friendly_name") if state else None) or source
            title = (user_input.get("name") or "").strip() or (f"Wetter {who}" if german else f"Weather {who}")
            return self.async_create_entry(title=title, data={CONF_KIND: KIND_WEATHER, CONF_SOURCE: source})
        schema = vol.Schema(
            {
                vol.Required(CONF_SOURCE): selector.EntitySelector(selector.EntitySelectorConfig(domain=["person", "device_tracker"])),
                vol.Optional("name", default=""): selector.TextSelector(),
            }
        )
        return self.async_show_form(step_id="weather", data_schema=schema)

    async def async_step_waste(self, user_input=None):
        if user_input is not None:
            source = user_input[CONF_SOURCE]
            await self.async_set_unique_id(source)
            self._abort_if_unique_id_configured()
            state = self.hass.states.get(source)
            title = (state.attributes.get("friendly_name") if state else None) or source
            return self.async_create_entry(
                title=title,
                data={CONF_KIND: KIND_WASTE, CONF_SOURCE: source},
                options={
                    CONF_HORIZON: int(user_input.get(CONF_HORIZON, DEFAULT_HORIZON)),
                    CONF_EXCLUDE: user_input.get(CONF_EXCLUDE, ""),
                },
            )

        # Vorschlag: der erste Sensor von Waste Collection Schedule
        reg = er.async_get(self.hass)
        suggested = next(
            (
                e.entity_id
                for e in reg.entities.values()
                if e.platform == "waste_collection_schedule" and e.domain == "sensor"
            ),
            None,
        )
        source_key = vol.Required(CONF_SOURCE, default=suggested) if suggested else vol.Required(CONF_SOURCE)
        schema = vol.Schema(
            {source_key: selector.EntitySelector(selector.EntitySelectorConfig(domain=["sensor", "calendar"]))}
        ).extend(_options_schema({}).schema)
        return self.async_show_form(step_id="waste", data_schema=schema)


class WasteOptionsFlow(config_entries.OptionsFlow):
    async def async_step_init(self, user_input=None):
        if user_input is not None:
            return self.async_create_entry(
                data={
                    CONF_HORIZON: int(user_input[CONF_HORIZON]),
                    CONF_EXCLUDE: user_input.get(CONF_EXCLUDE, ""),
                }
            )
        return self.async_show_form(step_id="init", data_schema=_options_schema(dict(self.config_entry.options)))

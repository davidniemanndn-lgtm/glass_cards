"""Einrichtung: Quelle wählen (Sensor oder Kalender von Waste Collection Schedule)."""
from __future__ import annotations

import voluptuous as vol

from homeassistant import config_entries
from homeassistant.core import callback
from homeassistant.helpers import entity_registry as er, selector

from .const import CONF_EXCLUDE, CONF_HORIZON, CONF_SOURCE, DEFAULT_HORIZON, DOMAIN


def _options_schema(defaults: dict) -> vol.Schema:
    return vol.Schema(
        {
            vol.Required(CONF_HORIZON, default=defaults.get(CONF_HORIZON, DEFAULT_HORIZON)): selector.NumberSelector(
                selector.NumberSelectorConfig(min=1, max=90, step=1, mode=selector.NumberSelectorMode.BOX, unit_of_measurement="d")
            ),
            vol.Optional(CONF_EXCLUDE, default=defaults.get(CONF_EXCLUDE, "")): selector.TextSelector(),
        }
    )


class WastePickupConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return WastePickupOptionsFlow()

    async def async_step_user(self, user_input=None):
        if user_input is not None:
            source = user_input[CONF_SOURCE]
            await self.async_set_unique_id(source)
            self._abort_if_unique_id_configured()
            state = self.hass.states.get(source)
            title = (state.attributes.get("friendly_name") if state else None) or source
            return self.async_create_entry(
                title=title,
                data={CONF_SOURCE: source},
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
        schema = vol.Schema(
            {
                vol.Required(CONF_SOURCE, default=suggested) if suggested else vol.Required(CONF_SOURCE): selector.EntitySelector(
                    selector.EntitySelectorConfig(domain=["sensor", "calendar"])
                ),
            }
        ).extend(_options_schema({}).schema)
        return self.async_show_form(step_id="user", data_schema=schema)


class WastePickupOptionsFlow(config_entries.OptionsFlow):
    async def async_step_init(self, user_input=None):
        if user_input is not None:
            return self.async_create_entry(
                data={
                    CONF_HORIZON: int(user_input[CONF_HORIZON]),
                    CONF_EXCLUDE: user_input.get(CONF_EXCLUDE, ""),
                }
            )
        return self.async_show_form(step_id="init", data_schema=_options_schema(dict(self.config_entry.options)))

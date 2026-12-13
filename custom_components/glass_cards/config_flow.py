"""Einrichtung: nur die Karten, oder eine Müllabfuhr-Quelle (Sensor oder Kalender von Waste Collection Schedule)."""
from __future__ import annotations

import voluptuous as vol

from homeassistant import config_entries, data_entry_flow
from homeassistant.core import callback
from homeassistant.helpers import entity_registry as er, selector
from homeassistant.helpers.event import async_call_later
from homeassistant.util import dt as dt_util

from .const import (
    CONF_CAMERA,
    CONF_COOLDOWN,
    CONF_IMAGE,
    CONF_IMAGE_STILL,
    CONF_SECONDS,
    CONF_NOTIFY,
    CONF_OPEN_PATH,
    CONF_RING,
    CONF_TARGETS,
    CONF_URGENT,
    DEFAULT_COOLDOWN,
    DEFAULT_IMAGE,
    DEFAULT_NOTIFY,
    DEFAULT_URGENT,
    KIND_DOORBELL,
    KIND_DETECTION,
    KIND_SNAPSHOT,
    CONF_CAMERAS,
    CONF_INTERVAL,
    DEFAULT_INTERVAL,
    CONF_AWAY_ONLY,
    CONF_DETECT,
    CONF_FROM,
    CONF_TO,
    DEFAULT_DETECT_COOLDOWN,
    DEFAULT_DETECT_URGENT,
    CONF_EXCLUDE,
    CONF_HORIZON,
    CONF_KEEP_LAST,
    DEFAULT_KEEP_LAST,
    CONF_KIND,
    CONF_OUTAGE_ISSUE,
    CONF_OUTAGE_MINUTES,
    CONF_SOURCE,
    DEFAULT_HORIZON,
    DEFAULT_OUTAGE_ISSUE,
    DEFAULT_OUTAGE_MINUTES,
    DOMAIN,
    KIND_CARDS,
    KIND_WASTE,
    KIND_WEATHER,
    SECTION_NOTIFY,
)
from .detection import default_detection, detection_entities
from .doorbell import camera_title, find_ring_entity, notify_targets


def _detection_schema(hass, camera: str, defaults: dict) -> dict:
    """Kamera-Erkennung: welche Erkennungen, Benachrichtigung, Bedingungen."""
    choices = detection_entities(hass, camera)
    valid = {c["value"] for c in choices}
    detect = [e for e in defaults.get(CONF_DETECT, default_detection(hass, camera)) if e in valid]
    schema = {
        vol.Required(CONF_DETECT, default=detect): selector.SelectSelector(
            selector.SelectSelectorConfig(options=choices, multiple=True, mode=selector.SelectSelectorMode.LIST)
        ),
        **_doorbell_schema(hass, {CONF_URGENT: DEFAULT_DETECT_URGENT, CONF_COOLDOWN: DEFAULT_DETECT_COOLDOWN, **defaults}),
        vol.Required(CONF_AWAY_ONLY, default=bool(defaults.get(CONF_AWAY_ONLY, False))): selector.BooleanSelector(),
    }
    for key in (CONF_FROM, CONF_TO):
        schema[vol.Optional(key, description={"suggested_value": defaults.get(key)} if defaults.get(key) else None)] = selector.TimeSelector()
    return schema


def _detection_options(user_input: dict) -> dict:
    out = _doorbell_options(user_input)
    out[CONF_DETECT] = list(user_input.get(CONF_DETECT, []))
    out[CONF_AWAY_ONLY] = bool(user_input.get(CONF_AWAY_ONLY, False))
    for key in (CONF_FROM, CONF_TO):
        if user_input.get(key):
            out[key] = str(user_input[key])
    return out


def _doorbell_schema(hass, defaults: dict) -> dict:
    """Benachrichtigung beim Klingeln (Einrichtung und Optionen)."""
    return {
        vol.Required(CONF_NOTIFY, default=bool(defaults.get(CONF_NOTIFY, DEFAULT_NOTIFY))): selector.BooleanSelector(),
        vol.Optional(CONF_TARGETS, default=list(defaults.get(CONF_TARGETS, []))): selector.SelectSelector(
            selector.SelectSelectorConfig(options=notify_targets(hass), multiple=True, mode=selector.SelectSelectorMode.LIST)
        ),
        vol.Optional(CONF_OPEN_PATH, default=defaults.get(CONF_OPEN_PATH, "")): selector.TextSelector(),
        vol.Required(CONF_IMAGE, default=bool(defaults.get(CONF_IMAGE, DEFAULT_IMAGE))): selector.BooleanSelector(),
        vol.Optional(CONF_IMAGE_STILL, default=list(defaults.get(CONF_IMAGE_STILL) or [])): selector.SelectSelector(
            selector.SelectSelectorConfig(options=notify_targets(hass), multiple=True, mode=selector.SelectSelectorMode.LIST)
        ),
        vol.Optional(CONF_SECONDS, default=list(defaults.get(CONF_SECONDS) or [])): selector.SelectSelector(
            selector.SelectSelectorConfig(options=notify_targets(hass), multiple=True, mode=selector.SelectSelectorMode.LIST)
        ),
        vol.Required(CONF_URGENT, default=bool(defaults.get(CONF_URGENT, DEFAULT_URGENT))): selector.BooleanSelector(),
        vol.Required(CONF_COOLDOWN, default=int(defaults.get(CONF_COOLDOWN, DEFAULT_COOLDOWN))): selector.NumberSelector(
            selector.NumberSelectorConfig(min=0, max=600, step=5, mode=selector.NumberSelectorMode.BOX, unit_of_measurement="s")
        ),
    }


def _doorbell_options(user_input: dict) -> dict:
    return {
        CONF_NOTIFY: bool(user_input.get(CONF_NOTIFY, DEFAULT_NOTIFY)),
        CONF_TARGETS: list(user_input.get(CONF_TARGETS, [])),
        CONF_OPEN_PATH: (user_input.get(CONF_OPEN_PATH) or "").strip(),
        CONF_IMAGE: bool(user_input.get(CONF_IMAGE, DEFAULT_IMAGE)),
        CONF_IMAGE_STILL: list(user_input.get(CONF_IMAGE_STILL) or []),
        CONF_SECONDS: list(user_input.get(CONF_SECONDS) or []),
        CONF_URGENT: bool(user_input.get(CONF_URGENT, DEFAULT_URGENT)),
        CONF_COOLDOWN: int(user_input.get(CONF_COOLDOWN, DEFAULT_COOLDOWN)),
    }


def _snapshot_schema(defaults: dict) -> dict:
    """Kamera-Vorschau: welche Kameras, wie oft."""
    return {
        vol.Required(CONF_CAMERAS, default=list(defaults.get(CONF_CAMERAS, []))): selector.EntitySelector(
            selector.EntitySelectorConfig(domain="camera", multiple=True)
        ),
        vol.Required(CONF_INTERVAL, default=int(defaults.get(CONF_INTERVAL, DEFAULT_INTERVAL))): selector.NumberSelector(
            selector.NumberSelectorConfig(min=10, max=3600, step=5, mode=selector.NumberSelectorMode.BOX, unit_of_measurement="s")
        ),
    }


def _snapshot_options(user_input: dict) -> dict:
    return {
        CONF_CAMERAS: list(user_input.get(CONF_CAMERAS, [])),
        CONF_INTERVAL: max(10, int(user_input.get(CONF_INTERVAL, DEFAULT_INTERVAL))),
    }


def _options_schema(defaults: dict) -> vol.Schema:
    return vol.Schema(
        {
            vol.Required(CONF_HORIZON, default=defaults.get(CONF_HORIZON, DEFAULT_HORIZON)): selector.NumberSelector(
                selector.NumberSelectorConfig(min=1, max=90, step=1, mode=selector.NumberSelectorMode.BOX, unit_of_measurement="d")
            ),
            vol.Optional(CONF_EXCLUDE, default=defaults.get(CONF_EXCLUDE, "")): selector.TextSelector(),
            vol.Required(CONF_KEEP_LAST, default=bool(defaults.get(CONF_KEEP_LAST, DEFAULT_KEEP_LAST))): selector.BooleanSelector(),
        }
    )


def _notify_section(defaults: dict) -> dict:
    """Abschnitt „Meldungen“ (gemeinsamer Ausfall-Standard)."""
    return {
        vol.Required(SECTION_NOTIFY): data_entry_flow.section(
            vol.Schema(
                {
                    vol.Required(CONF_OUTAGE_ISSUE, default=bool(defaults.get(CONF_OUTAGE_ISSUE, DEFAULT_OUTAGE_ISSUE))): selector.BooleanSelector(),
                    vol.Required(CONF_OUTAGE_MINUTES, default=int(defaults.get(CONF_OUTAGE_MINUTES, DEFAULT_OUTAGE_MINUTES))): selector.NumberSelector(
                        selector.NumberSelectorConfig(min=5, max=10080, step=5, mode=selector.NumberSelectorMode.BOX, unit_of_measurement="min")
                    ),
                }
            ),
            {"collapsed": False},
        )
    }


class GlassCardsConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    @staticmethod
    @callback
    def async_get_options_flow(config_entry):
        return WasteOptionsFlow()

    @classmethod
    @callback
    def async_supports_options_flow(cls, config_entry) -> bool:
        return config_entry.data.get(CONF_KIND) in (KIND_WASTE, KIND_WEATHER, KIND_DOORBELL, KIND_DETECTION, KIND_SNAPSHOT)

    async def async_step_user(self, user_input=None):
        return self.async_show_menu(step_id="user", menu_options=[KIND_CARDS, KIND_WASTE, KIND_WEATHER, KIND_DOORBELL, KIND_DETECTION, KIND_SNAPSHOT])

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

    async def async_step_doorbell(self, user_input=None):
        """Türklingel: Kamera wählen, Klingeln wird am Gerät erkannt; Geräte für die Push-Nachricht."""
        errors: dict[str, str] = {}
        if user_input is not None:
            camera = user_input[CONF_CAMERA]
            ring = user_input.get(CONF_RING) or find_ring_entity(self.hass, camera)
            if not ring:
                errors[CONF_RING] = "no_ring"
            else:
                await self.async_set_unique_id(f"doorbell_{camera}")
                self._abort_if_unique_id_configured()
                return self.async_create_entry(
                    title=camera_title(self.hass, camera),
                    data={CONF_KIND: KIND_DOORBELL, CONF_CAMERA: camera, CONF_RING: ring},
                    options=_doorbell_options(user_input),
                )
        schema = vol.Schema(
            {
                vol.Required(CONF_CAMERA): selector.EntitySelector(selector.EntitySelectorConfig(domain="camera")),
                vol.Optional(CONF_RING): selector.EntitySelector(selector.EntitySelectorConfig(domain=["binary_sensor", "event"])),
                **_doorbell_schema(self.hass, {}),
            }
        )
        return self.async_show_form(step_id="doorbell", data_schema=schema, errors=errors)

    async def async_step_detection(self, user_input=None):
        """Kamera-Erkennung: erst die Kamera wählen."""
        errors: dict[str, str] = {}
        if user_input is not None:
            camera = user_input[CONF_CAMERA]
            if not detection_entities(self.hass, camera):
                errors[CONF_CAMERA] = "no_detection"
            else:
                await self.async_set_unique_id(f"detection_{camera}")
                self._abort_if_unique_id_configured()
                self._camera = camera
                return await self.async_step_detection_setup()
        schema = vol.Schema({vol.Required(CONF_CAMERA): selector.EntitySelector(selector.EntitySelectorConfig(domain="camera"))})
        return self.async_show_form(step_id="detection", data_schema=schema, errors=errors)

    async def async_step_detection_setup(self, user_input=None):
        """Kamera-Erkennung: Erkennungen, Geräte und Bedingungen."""
        camera = self._camera
        if user_input is not None:
            german = (self.hass.config.language or "").startswith("de")
            name = camera_title(self.hass, camera)
            return self.async_create_entry(
                title=f"{name} Erkennung" if german else f"{name} detection",
                data={CONF_KIND: KIND_DETECTION, CONF_CAMERA: camera},
                options=_detection_options(user_input),
            )
        return self.async_show_form(
            step_id="detection_setup",
            data_schema=vol.Schema(_detection_schema(self.hass, camera, {})),
            description_placeholders={"camera": camera_title(self.hass, camera)},
        )

    async def async_step_snapshot(self, user_input=None):
        """Kamera-Vorschau: Kameras und Abstand wählen (mehrere Einträge möglich, z. B. je Standort)."""
        errors: dict[str, str] = {}
        if user_input is not None:
            if not user_input.get(CONF_CAMERAS):
                errors[CONF_CAMERAS] = "no_cameras"
            else:
                german = (self.hass.config.language or "").startswith("de")
                title = (user_input.get("name") or "").strip() or ("Kamera-Vorschau" if german else "Camera preview")
                return self.async_create_entry(title=title, data={CONF_KIND: KIND_SNAPSHOT}, options=_snapshot_options(user_input))
        schema = vol.Schema({vol.Optional("name", default=""): selector.TextSelector(), **_snapshot_schema(user_input or {})})
        return self.async_show_form(step_id="snapshot", data_schema=schema, errors=errors)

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
                    CONF_KEEP_LAST: bool(user_input.get(CONF_KEEP_LAST, DEFAULT_KEEP_LAST)),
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
    """Einstellungen für Abfuhrdaten (Zeitraum, Ausblenden) bzw. Standort-Wetter; beide mit „Meldungen“."""

    async def async_step_init(self, user_input=None):
        # Türklingel: erst ein Menü (Einstellungen oder Test-Benachrichtigung)
        if self.config_entry.data.get(CONF_KIND) in (KIND_DOORBELL, KIND_DETECTION):
            menu = ["settings", "test", "test_delay"]
            if self.config_entry.data.get(CONF_KIND) == KIND_DOORBELL:
                menu.append("simulate")
            return self.async_show_menu(step_id="init", menu_options=menu)
        return await self.async_step_settings(user_input)

    async def async_step_test(self, user_input=None):
        """Test-Benachrichtigung an die ausgewählten Geräte senden."""
        bell = self.hass.data.get(DOMAIN, {}).get(f"{self.config_entry.entry_id}_doorbell")
        if bell is None:
            return self.async_abort(reason="not_loaded")
        targets = await bell.send_test()
        if not targets:
            return self.async_abort(reason="test_none")
        return self.async_abort(reason="test_sent", description_placeholders={"targets": ", ".join(targets)})

    def _bell(self):
        return self.hass.data.get(DOMAIN, {}).get(f"{self.config_entry.entry_id}_doorbell")

    async def async_step_test_delay(self, user_input=None):
        """Test-Benachrichtigung in 15 Sekunden (Zeit, um das Display auszuschalten)."""
        bell = self._bell()
        if bell is None:
            return self.async_abort(reason="not_loaded")
        targets = list(bell.opt(CONF_TARGETS, []) or [])
        if not targets:
            return self.async_abort(reason="test_none")

        async def _later(_now) -> None:
            await bell.send_test()

        async_call_later(self.hass, 15, _later)
        return self.async_abort(reason="test_later", description_placeholders={"targets": ", ".join(targets)})

    async def async_step_simulate(self, user_input=None):
        """Klingeln in 15 Sekunden simulieren: Benachrichtigung, Kachel und Pop-up wie bei echtem Klingeln."""
        bell = self._bell()
        if bell is None:
            return self.async_abort(reason="not_loaded")

        @callback
        def _later(_now) -> None:
            bell._last_notify = None  # Mindestabstand für die Simulation ignorieren
            bell.rang(dt_util.utcnow())

        async_call_later(self.hass, 15, _later)
        return self.async_abort(reason="simulate_later")

    async def async_step_settings(self, user_input=None):
        waste = self.config_entry.data.get(CONF_KIND) == KIND_WASTE
        bell = self.config_entry.data.get(CONF_KIND) == KIND_DOORBELL
        detect = self.config_entry.data.get(CONF_KIND) == KIND_DETECTION
        snap = self.config_entry.data.get(CONF_KIND) == KIND_SNAPSHOT
        current = dict(self.config_entry.options)
        if user_input is not None:
            notify = user_input.get(SECTION_NOTIFY, {})
            data = {**current}
            if bell:
                data.update(_doorbell_options(user_input))
            if snap:
                data.update(_snapshot_options(user_input))
            if detect:
                for key in (CONF_FROM, CONF_TO):
                    data.pop(key, None)
                data.update(_detection_options(user_input))
            if waste:
                if user_input.get(CONF_SOURCE):
                    data[CONF_SOURCE] = user_input[CONF_SOURCE]
                data[CONF_HORIZON] = int(user_input[CONF_HORIZON])
                data[CONF_EXCLUDE] = user_input.get(CONF_EXCLUDE, "")
                data[CONF_KEEP_LAST] = bool(user_input.get(CONF_KEEP_LAST, DEFAULT_KEEP_LAST))
            data[CONF_OUTAGE_ISSUE] = bool(notify.get(CONF_OUTAGE_ISSUE, DEFAULT_OUTAGE_ISSUE))
            data[CONF_OUTAGE_MINUTES] = int(notify.get(CONF_OUTAGE_MINUTES, DEFAULT_OUTAGE_MINUTES))
            return self.async_create_entry(data=data)
        if detect:
            schema = _detection_schema(self.hass, self.config_entry.data[CONF_CAMERA], current)
        elif snap:
            schema = _snapshot_schema(current)
        else:
            schema = _options_schema(current).schema if waste else _doorbell_schema(self.hass, current) if bell else {}
            if waste:
                # Quelle umstellbar: Sensor oder Kalender (Waste Collection Schedule, eigene ICS-Datei …)
                src = current.get(CONF_SOURCE) or self.config_entry.data.get(CONF_SOURCE)
                schema = {
                    vol.Required(CONF_SOURCE, default=src): selector.EntitySelector(selector.EntitySelectorConfig(domain=["sensor", "calendar"])),
                    **schema,
                }
        step = "settings" if bell or detect else "init"
        return self.async_show_form(step_id=step, data_schema=vol.Schema({**schema, **_notify_section(current)}))

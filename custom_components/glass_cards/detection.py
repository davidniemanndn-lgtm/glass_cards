"""Kamera-Erkennung: Person, Fahrzeug, Tier, Bewegung … der Kamera an ausgewählte Geräte melden.

Ein Eintrag pro Kamera. Beobachtet werden die gewählten Binärsensoren des Kamera-Geräts
(z. B. Reolink „Person“, „Fahrzeug“, „Haustier“, „Bewegung“). Meldet einer „an“, gibt es –
wenn die Bedingungen passen (nur wenn niemand zu Hause ist, nur in einem Zeitfenster) und der
Mindestabstand vorbei ist – eine Push-Nachricht im Format der Türklingel.
"""
from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, time
import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import STATE_UNAVAILABLE
from homeassistant.core import Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_state_change_event
from homeassistant.util import dt as dt_util

from .const import (
    CONF_AWAY_ONLY,
    CONF_CAMERA,
    CONF_DETECT,
    CONF_FROM,
    CONF_NOTIFY,
    CONF_TARGETS,
    CONF_TO,
    DEFAULT_DETECT_COOLDOWN,
    DEFAULT_DETECT_URGENT,
    DEFAULT_NOTIFY,
    DETECT_KEYS,
)
from .doorbell import Doorbell, camera_title, signal

_LOGGER = logging.getLogger(__name__)


def detection_entities(hass: HomeAssistant, camera: str) -> list[dict[str, str]]:
    """Binärsensoren des Kamera-Geräts als Auswahl; Erkennungen (Person, Fahrzeug …) zuerst."""
    reg = er.async_get(hass)
    cam = reg.async_get(camera)
    if cam is None or cam.device_id is None:
        return []
    out = []
    for ent in er.async_entries_for_device(reg, cam.device_id):
        if ent.domain != "binary_sensor" or ent.disabled_by is not None or ent.entity_category is not None:
            continue
        state = hass.states.get(ent.entity_id)
        label = (state.attributes.get("friendly_name") if state else None) or ent.name or ent.original_name or ent.entity_id
        known = (ent.translation_key or "") in DETECT_KEYS
        out.append({"value": ent.entity_id, "label": label, "_k": "0" if known else "1"})
    out.sort(key=lambda x: (x["_k"], x["label"]))
    return [{"value": o["value"], "label": o["label"]} for o in out]


def default_detection(hass: HomeAssistant, camera: str) -> list[str]:
    """Vorschlag: nur „Person“."""
    reg = er.async_get(hass)
    cam = reg.async_get(camera)
    if cam is None or cam.device_id is None:
        return []
    return [
        e.entity_id
        for e in er.async_entries_for_device(reg, cam.device_id)
        if e.domain == "binary_sensor" and e.disabled_by is None and (e.translation_key or "") in ("person", "people")
    ]


def _parse_time(value) -> time | None:
    if not value:
        return None
    if isinstance(value, time):
        return value
    try:
        parts = [int(p) for p in str(value).split(":")[:2]]
        return time(parts[0], parts[1] if len(parts) > 1 else 0)
    except (ValueError, IndexError):
        return None


class Detection(Doorbell):
    """Beobachtet die gewählten Erkennungs-Sensoren einer Kamera."""

    kind = "detection"
    default_urgent = DEFAULT_DETECT_URGENT
    default_cooldown = DEFAULT_DETECT_COOLDOWN

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        super().__init__(hass, entry)
        self.ring = None  # keine Klingel
        self.last_what: str | None = None
        self.last_entity: str | None = None

    @property
    def watch(self) -> list[str]:
        return list(self.entry.options.get(CONF_DETECT, self.entry.data.get(CONF_DETECT, [])) or [])

    def start(self) -> Callable[[], None]:
        if not self.watch:
            _LOGGER.warning("Glass Cards: für %s sind keine Erkennungen gewählt", self.camera)
            return lambda: None
        return async_track_state_change_event(self.hass, self.watch, self._detected)

    def ring_ok(self) -> bool:
        """Für die Ausfall-Meldung: mindestens ein gewählter Sensor erreichbar."""
        return any(
            (st := self.hass.states.get(e)) is not None and st.state != STATE_UNAVAILABLE for e in self.watch
        )

    def _what(self, entity_id: str) -> str:
        """Name der Erkennung ohne Gerätenamen (z. B. „Person“)."""
        ent = er.async_get(self.hass).async_get(entity_id)
        name = (ent.name or ent.original_name) if ent else None
        if not name:
            st = self.hass.states.get(entity_id)
            name = (st.attributes.get("friendly_name") if st else None) or entity_id
            if name.startswith(self.entry.title):
                name = name[len(self.entry.title):].strip() or name
        return name

    def _conditions_ok(self, now: datetime) -> bool:
        if self.opt(CONF_AWAY_ONLY, False):
            home = self.hass.states.get("zone.home")
            try:
                if home is not None and int(float(home.state)) > 0:
                    return False
            except ValueError:
                pass
        start, end = _parse_time(self.opt(CONF_FROM, None)), _parse_time(self.opt(CONF_TO, None))
        if start and end and start != end:
            t = dt_util.as_local(now).time()
            inside = start <= t < end if start < end else (t >= start or t < end)
            if not inside:
                return False
        return True

    @callback
    def _detected(self, event: Event[EventStateChangedData]) -> None:
        old = event.data["old_state"]
        new = event.data["new_state"]
        if old is None or new is None or old.state != "off" or new.state != "on":
            return
        now = dt_util.utcnow()
        self.last_ring = now
        self.last_entity = event.data["entity_id"]
        self.last_what = self._what(event.data["entity_id"])
        async_dispatcher_send(self.hass, signal(self.entry.entry_id))
        if not self.opt(CONF_NOTIFY, DEFAULT_NOTIFY) or not self._conditions_ok(now):
            return
        if self._last_notify and (now - self._last_notify).total_seconds() < int(self.opt("cooldown", self.default_cooldown)):
            return
        self._last_notify = now
        for target in self.opt(CONF_TARGETS, []) or []:
            self.hass.async_create_task(self._send(target, now, what=self.last_what))

    def _message(self, local: str, test: bool, what: str | None) -> str:
        german = (self.hass.config.language or "").startswith("de")
        if test:
            return f"Test: so sieht die Erkennungs-Benachrichtigung der {camera_title(self.hass, self.camera)} aus ({local} Uhr)." if german else f"Test: this is what the detection notification looks like ({local})."
        what = what or ("Bewegung" if german else "Motion")
        cam = camera_title(self.hass, self.camera)
        return f"{what} erkannt an der {cam} um {local} Uhr." if german else f"{what} detected at {cam} at {local}."

    def _channel(self) -> str:
        return "Kamera-Erkennung" if (self.hass.config.language or "").startswith("de") else "Camera detection"

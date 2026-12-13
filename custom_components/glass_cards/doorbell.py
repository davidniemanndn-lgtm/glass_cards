"""Türklingel: Klingeln erkennen, Zeitpunkt merken und ausgewählte Geräte benachrichtigen.

Die Klingel-Entität ist ein Binärsensor (z. B. Reolink „Besucher“, an = es klingelt) oder eine
Ereignis-Entität (device_class doorbell). Bei jedem Klingeln:
- der Sensor „Letztes Klingeln“ bekommt die Uhrzeit (die Glass-Karten zeigen damit das Klingeln an),
- jedes ausgewählte Gerät bekommt eine Push-Nachricht (abschaltbar, mit Kamerabild, Tippen öffnet ein Dashboard).
"""
from __future__ import annotations

import asyncio
from collections.abc import Callable
from datetime import datetime
import logging

from homeassistant.config_entries import ConfigEntry
from homeassistant.const import STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.helpers import device_registry as dr, entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_state_change_event
from homeassistant.util import dt as dt_util

from .alert_image import capture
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
    DOMAIN,
    RING_KEYS,
)

_LOGGER = logging.getLogger(__name__)
_SKIP_NOTIFY = {"notify", "send_message", "persistent_notification"}


def signal(entry_id: str) -> str:
    return f"{DOMAIN}_ring_{entry_id}"


def find_ring_entity(hass: HomeAssistant, camera: str) -> str | None:
    """Klingel-Entität am selben Gerät wie die Kamera suchen."""
    reg = er.async_get(hass)
    cam = reg.async_get(camera)
    if cam is None or cam.device_id is None:
        return None
    for ent in er.async_entries_for_device(reg, cam.device_id):
        if ent.disabled_by is not None:
            continue
        key = ent.translation_key or ""
        if ent.domain == "binary_sensor" and key in RING_KEYS:
            return ent.entity_id
        if ent.domain == "event":
            state = hass.states.get(ent.entity_id)
            dc = (state.attributes.get("device_class") if state else None) or ent.device_class or ent.original_device_class
            if dc == "doorbell" or key in RING_KEYS:
                return ent.entity_id
    return None


def camera_title(hass: HomeAssistant, camera: str) -> str:
    """Name des Kamera-Geräts (sonst der Name der Entität)."""
    ent = er.async_get(hass).async_get(camera)
    if ent and ent.device_id:
        dev = dr.async_get(hass).async_get(ent.device_id)
        if dev:
            return dev.name_by_user or dev.name or camera
    state = hass.states.get(camera)
    return (state.attributes.get("friendly_name") if state else None) or camera


def notify_targets(hass: HomeAssistant) -> list[dict[str, str]]:
    """Benachrichtigungsdienste als Auswahl (Companion-Apps zuerst, mit Gerätenamen)."""
    services = sorted(s for s in hass.services.async_services_for_domain("notify") if s not in _SKIP_NOTIFY)
    names: dict[str, str] = {}
    for dev in dr.async_get(hass).devices.values():
        if any(i[0] == "mobile_app" for i in dev.identifiers):
            name = dev.name_by_user or dev.name or ""
            slug = "mobile_app_" + "".join(c if c.isalnum() else "_" for c in (dev.name or "").lower()).strip("_")
            names[slug] = name
    out = []
    for s in sorted(services, key=lambda x: (not x.startswith("mobile_app_"), x)):
        label = names.get(s) or s.removeprefix("mobile_app_").replace("_", " ")
        out.append({"value": s, "label": f"{label} ({s})" if label != s else s})
    return out


class Doorbell:
    """Beobachtet die Klingel-Entität eines Eintrags."""

    kind = "doorbell"
    default_urgent = DEFAULT_URGENT
    default_cooldown = DEFAULT_COOLDOWN

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.camera: str = entry.data[CONF_CAMERA]
        self.ring: str | None = entry.data.get(CONF_RING) or find_ring_entity(hass, self.camera)
        self.last_ring: datetime | None = None
        self._last_notify: datetime | None = None

    def opt(self, key: str, default):
        return self.entry.options.get(key, default)

    def start(self) -> Callable[[], None]:
        if not self.ring:
            _LOGGER.warning("Glass Cards: für %s keine Klingel-Entität gefunden", self.camera)
            return lambda: None
        return async_track_state_change_event(self.hass, [self.ring], self._changed)

    def ring_ok(self) -> bool:
        """Für die Ausfall-Meldung: Klingel-Entität vorhanden und erreichbar."""
        state = self.hass.states.get(self.ring) if self.ring else None
        return state is not None and state.state != STATE_UNAVAILABLE

    @callback
    def _changed(self, event: Event[EventStateChangedData]) -> None:
        old = event.data["old_state"]
        new = event.data["new_state"]
        if new is None or old is None:
            return
        if self.ring.startswith("binary_sensor."):
            rang = old.state == "off" and new.state == "on"
        else:
            rang = old.state != STATE_UNAVAILABLE and new.state not in (STATE_UNAVAILABLE, STATE_UNKNOWN) and new.state != old.state
        if rang:
            self.rang(dt_util.utcnow())

    @callback
    def rang(self, when: datetime) -> None:
        self.last_ring = when
        async_dispatcher_send(self.hass, signal(self.entry.entry_id))
        if not self.opt(CONF_NOTIFY, DEFAULT_NOTIFY):
            return
        cooldown = int(self.opt(CONF_COOLDOWN, self.default_cooldown))
        if self._last_notify and (when - self._last_notify).total_seconds() < cooldown:
            return
        self._last_notify = when
        self.hass.async_create_task(self.notify_all(when))

    async def notify_all(self, when: datetime, what: str | None = None, test: bool = False) -> list[str]:
        """Alle ausgewählten Geräte benachrichtigen; bei der Option „Foto vom Auslösemoment“ einmal ein Standbild holen."""
        targets = list(self.opt(CONF_TARGETS, []) or [])
        if not targets:
            return targets
        # Geräte mit „Foto vom Auslösemoment“ bekommen das Foto, alle anderen wie bisher das Live-Bild
        still_for = set(self.opt(CONF_IMAGE_STILL, []) or []) & set(targets)
        still = None
        if self.opt(CONF_IMAGE, DEFAULT_IMAGE) and still_for:
            still = await capture(self.hass, self.entry.entry_id, self.camera)
        await asyncio.gather(
            *(self._send(t, when, test=test, what=what, still=still if t in still_for else None) for t in targets)
        )
        return targets

    async def send_test(self) -> list[str]:
        """Test-Benachrichtigung an alle ausgewählten Geräte; gibt die Geräte zurück."""
        return await self.notify_all(dt_util.utcnow(), test=True)

    def _message(self, local: str, test: bool, what: str | None) -> str:
        german = (self.hass.config.language or "").startswith("de")
        if test:
            return f"Test: so sieht die Klingel-Benachrichtigung aus ({local} Uhr)." if german else f"Test: this is what the doorbell notification looks like ({local})."
        return f"Es hat um {local} Uhr geklingelt." if german else f"Someone rang at {local}."

    def _channel(self) -> str:
        return "Türklingel" if (self.hass.config.language or "").startswith("de") else "Doorbell"

    async def _send(
        self, target: str, when: datetime, test: bool = False, what: str | None = None, still: str | None = None
    ) -> None:
        title = self.entry.title
        # Uhrzeit mit Sekunden nur für die Geräte, die das gewählt haben
        fmt = "%H:%M:%S" if target in (self.opt(CONF_SECONDS, []) or []) else "%H:%M"
        local = dt_util.as_local(when).strftime(fmt)
        message = self._message(local, test, what)
        data: dict = {"tag": f"glass_{self.kind}_{self.entry.entry_id}", "group": f"glass_{self.kind}"}
        if still:
            # festes Foto vom Auslösemoment; ohne entity_id, sonst zeigt das iPhone statt dessen das Live-Bild
            data["image"] = still
        elif self.opt(CONF_IMAGE, DEFAULT_IMAGE):
            data["image"] = f"/api/camera_proxy/{self.camera}"
            data["entity_id"] = self.camera
        path = (self.opt(CONF_OPEN_PATH, "") or "").strip()
        if path:
            data["url"] = path
            data["clickAction"] = path
        if self.opt(CONF_URGENT, self.default_urgent):
            data["push"] = {"interruption-level": "time-sensitive"}
            data["priority"] = "high"
            data["ttl"] = 0
        data["channel"] = self._channel()
        try:
            await self.hass.services.async_call(
                "notify", target, {"title": title, "message": message, "data": data}, blocking=True
            )
        except Exception as err:  # noqa: BLE001 – ein Gerät darf die anderen nicht aufhalten
            _LOGGER.warning("Glass Cards: Benachrichtigung an %s fehlgeschlagen: %s", target, err)

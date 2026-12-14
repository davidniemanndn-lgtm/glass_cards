"""Sensor „Nächste Leerung“ mit allen Terminen des Zeitraums für die Karte."""
from __future__ import annotations

from datetime import date, datetime, timedelta
import logging
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.components.sensor import RestoreSensor, SensorDeviceClass, SensorEntity
from homeassistant.helpers.device_registry import DeviceEntryType, DeviceInfo
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.storage import Store
from homeassistant.helpers.event import (
    async_track_state_change_event,
    async_track_time_change,
    async_track_time_interval,
)
from homeassistant.util import dt as dt_util

from homeassistant.helpers.dispatcher import async_dispatcher_connect

from .const import (
    CALENDAR_REFRESH_MINUTES,
    CONF_EXCLUDE,
    CONF_HORIZON,
    CONF_KEEP_LAST,
    CONF_DAY_COLOR,
    CONF_DAY_MODE,
    CONF_KIND,
    CONF_NIGHT_COLOR,
    CONF_NIGHT_MODE,
    CONF_SOURCE,
    DEFAULT_DAY_COLOR,
    DEFAULT_DAY_MODE,
    DEFAULT_HORIZON,
    DEFAULT_KEEP_LAST,
    DEFAULT_NIGHT_COLOR,
    DEFAULT_NIGHT_MODE,
    DOMAIN,
    KIND_CARDS,
    KIND_DETECTION,
    KIND_DOORBELL,
    SIGNAL_DESIGN,
)
from .doorbell import Doorbell, camera_title, signal as ring_signal

_LOGGER = logging.getLogger(__name__)

# Attribute des Quellsensors, die keine Termine sind
_SKIP_ATTRS = {
    "friendly_name",
    "icon",
    "attribution",
    "unit_of_measurement",
    "device_class",
    "state_class",
    "entity_picture",
    "upcoming",
    "types",
}


def _to_date(value: Any) -> date | None:
    if isinstance(value, datetime):
        return dt_util.as_local(value).date() if value.tzinfo else value.date()
    if isinstance(value, date):
        return value
    if isinstance(value, str):
        value = value.strip()
        parsed = dt_util.parse_datetime(value)
        if parsed:
            return _to_date(parsed)
        return dt_util.parse_date(value[:10]) if len(value) >= 10 else None
    return None


def split_types(text: str) -> list[str]:
    """„Altpapier, Bioabfall“ → zwei Typen; Kommas in Klammern bleiben erhalten."""
    parts, depth, cur = [], 0, ""
    for ch in str(text):
        if ch in "([":
            depth += 1
        elif ch in ")]":
            depth = max(0, depth - 1)
        if ch == "," and depth == 0:
            parts.append(cur)
            cur = ""
        else:
            cur += ch
    parts.append(cur)
    return [p.strip() for p in parts if p.strip()]


def days_text(days: int, german: bool) -> str:
    if german:
        return {0: "heute", 1: "morgen", 2: "in zwei Tagen"}.get(days, f"in {days} Tagen")
    return {0: "today", 1: "tomorrow"}.get(days, f"in {days} days")


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    if entry.data.get(CONF_KIND) == KIND_CARDS:
        async_add_entities([DesignSensor(entry)])
        return
    if entry.data.get(CONF_KIND) in (KIND_DOORBELL, KIND_DETECTION):
        async_add_entities([LastRingSensor(hass.data[DOMAIN][f"{entry.entry_id}_doorbell"], entry)])
        return
    async_add_entities([NextPickupSensor(hass, entry)])


class DesignSensor(SensorEntity):
    """Zentrale Einstellungen aller Glass-Karten. Zustand: Nachtfarbe (Hex); Attribute für die Karten."""

    _attr_has_entity_name = True
    _attr_translation_key = "design"
    _attr_icon = "mdi:palette-outline"
    _attr_should_poll = False

    def __init__(self, entry: ConfigEntry) -> None:
        self._entry = entry
        self._attr_unique_id = f"{entry.entry_id}_design"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)},
            name="Glass Cards",
            manufacturer="Glass Cards",
            model="Karten",
            entry_type=DeviceEntryType.SERVICE,
        )

    async def async_added_to_hass(self) -> None:
        @callback
        def _updated() -> None:
            self.async_write_ha_state()

        self.async_on_remove(async_dispatcher_connect(self.hass, SIGNAL_DESIGN, _updated))

    @property
    def native_value(self) -> str:
        return self._entry.options.get(CONF_NIGHT_COLOR, DEFAULT_NIGHT_COLOR)

    @property
    def extra_state_attributes(self) -> dict:
        return {
            "night_mode": bool(self._entry.options.get(CONF_NIGHT_MODE, DEFAULT_NIGHT_MODE)),
            "night_color": self._entry.options.get(CONF_NIGHT_COLOR, DEFAULT_NIGHT_COLOR),
            "day_mode": bool(self._entry.options.get(CONF_DAY_MODE, DEFAULT_DAY_MODE)),
            "day_color": self._entry.options.get(CONF_DAY_COLOR, DEFAULT_DAY_COLOR),
            "updated": int(self._entry.options.get("updated", 0)),
            "updated_ahead": list(self._entry.options.get("updated_ahead", [])),
            "glass_cards_design": True,
        }


class NextPickupSensor(SensorEntity):
    """Zustand: Abfallart der nächsten Leerung. Attribute: Datum, Tage, Liste aller Leerungen."""

    _attr_has_entity_name = True
    _attr_translation_key = "next_pickup"
    _attr_icon = "mdi:trash-can-outline"
    _attr_should_poll = False
    _unrecorded_attributes = frozenset({"upcoming"})

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self._entry = entry
        # Quelle: in den Optionen umstellbar (z. B. zurück auf Waste Collection Schedule), sonst die bei der Einrichtung gewählte
        self._source: str = entry.options.get(CONF_SOURCE) or entry.data[CONF_SOURCE]
        self._horizon = int(entry.options.get(CONF_HORIZON, DEFAULT_HORIZON))
        self._exclude = [w.strip().lower() for w in (entry.options.get(CONF_EXCLUDE) or "").split(",") if w.strip()]
        self._raw: list[tuple[date, str]] = []
        self._upcoming: list[dict] = []
        # zuletzt gelesene Termine (gespeichert), für den Ausfall der Quelle
        self._keep_last = bool(entry.options.get(CONF_KEEP_LAST, DEFAULT_KEEP_LAST))
        self._store: Store = Store(hass, 1, f"{DOMAIN}.waste_{entry.entry_id}")
        self._cache: list[tuple[date, str]] = []
        self._cache_time: str | None = None
        self._fresh = False
        self._stale = False
        self._attr_unique_id = f"{entry.entry_id}_next_pickup"
        self._attr_device_info = DeviceInfo(
            identifiers={(DOMAIN, entry.entry_id)},
            name=entry.title,
            manufacturer="Glass Cards",
            model="Waste Collection Schedule",
            entry_type=DeviceEntryType.SERVICE,
        )

    @property
    def _is_calendar(self) -> bool:
        return self._source.startswith("calendar.")

    @property
    def _german(self) -> bool:
        return (self.hass.config.language or "").startswith("de")

    def _healthy(self) -> bool:
        """Abfuhrdaten da: Quelle vorhanden, nicht „nicht verfügbar“, und Termine gelesen."""
        st = self.hass.states.get(self._source)
        return st is not None and st.state not in ("unavailable", "unknown") and self._fresh

    async def async_added_to_hass(self) -> None:
        try:
            saved = await self._store.async_load() or {}
            # gespeicherte Termine nur verwenden, wenn sie von derselben Quelle stammen
            if saved.get("source", self._source) == self._source:
                self._cache = [(d, str(t)) for x, t in saved.get("dates", []) if (d := _to_date(x)) is not None]
                self._cache_time = saved.get("saved")
        except Exception as err:  # noqa: BLE001 – ohne Speicher geht es auch
            _LOGGER.warning("%s: gespeicherte Termine nicht lesbar: %s", self._source, err)
        self.async_on_remove(
            async_track_state_change_event(self.hass, [self._source], self._on_source_change)
        )
        if outage := self.hass.data.get(DOMAIN, {}).get(self._entry.entry_id):
            outage.probe = self._healthy
        # Kurz nach Mitternacht die Tage neu zählen
        self.async_on_remove(async_track_time_change(self.hass, self._on_midnight, hour=0, minute=0, second=5))
        if self._is_calendar:
            self.async_on_remove(
                async_track_time_interval(self.hass, self._on_interval, timedelta(minutes=CALENDAR_REFRESH_MINUTES))
            )
        await self._async_refresh()

    @callback
    def _on_source_change(self, event: Event[EventStateChangedData]) -> None:
        self.hass.async_create_task(self._async_refresh())

    @callback
    def _on_midnight(self, now: datetime) -> None:
        self._compute()
        self.async_write_ha_state()

    @callback
    def _on_interval(self, now: datetime) -> None:
        self.hass.async_create_task(self._async_refresh())

    async def _async_refresh(self) -> None:
        new: list[tuple[date, str]] = []
        try:
            new = await self._async_read_calendar() if self._is_calendar else self._read_sensor()
        except Exception as err:  # noqa: BLE001 – Quelle darf die Entität nicht kaputtmachen
            _LOGGER.warning("%s: Termine konnten nicht gelesen werden: %s", self._source, err)
        self._fresh = bool(new)
        if new:
            self._raw = new
            self._stale = False
            if sorted(new) != sorted(self._cache):
                self._cache = list(new)
                self._cache_time = dt_util.utcnow().isoformat()
                self._store.async_delay_save(
                    lambda: {"dates": [(d.isoformat(), t) for d, t in self._cache], "saved": self._cache_time, "source": self._source}, 5
                )
        elif self._keep_last and self._cache:
            # Quelle liefert nichts (Ausfall, Anbieter-Fehler): zuletzt bekannte Termine weiter zeigen
            self._raw = list(self._cache)
            self._stale = True
        else:
            self._raw = []
            self._stale = False
        self._compute()
        self.async_write_ha_state()

    def _read_sensor(self) -> list[tuple[date, str]]:
        """Attribute von Waste Collection Schedule: „2026-12-14: Altpapier“ (oder umgekehrt)."""
        state = self.hass.states.get(self._source)
        if state is None:
            return []
        out: list[tuple[date, str]] = []
        for key, value in state.attributes.items():
            if key in _SKIP_ATTRS:
                continue
            d = _to_date(key)
            if d is not None:
                out.extend((d, t) for t in split_types(value))
                continue
            d = _to_date(value)
            if d is not None:
                out.append((d, str(key)))
        return out

    async def _async_read_calendar(self) -> list[tuple[date, str]]:
        start = dt_util.start_of_local_day()
        end = start + timedelta(days=self._horizon + 1)
        resp = await self.hass.services.async_call(
            "calendar",
            "get_events",
            {"entity_id": self._source, "start_date_time": start.isoformat(), "end_date_time": end.isoformat()},
            blocking=True,
            return_response=True,
        )
        events = (resp or {}).get(self._source, {}).get("events", [])
        out = []
        for ev in events:
            d = _to_date(ev.get("start"))
            if d is not None and ev.get("summary"):
                out.append((d, str(ev["summary"]).strip()))
        return out

    def _compute(self) -> None:
        today = dt_util.now().date()
        last = today + timedelta(days=self._horizon)
        seen: set[tuple[date, str]] = set()
        items = []
        for d, typ in sorted(self._raw, key=lambda x: x[0]):
            if d < today or d > last or (d, typ) in seen:
                continue
            if any(w in typ.lower() for w in self._exclude):
                continue
            seen.add((d, typ))
            days = (d - today).days
            items.append(
                {
                    "date": d.isoformat(),
                    "days": days,
                    "type": typ,
                    "text": f"{typ} {days_text(days, self._german)}",
                }
            )
        self._upcoming = items

    @property
    def available(self) -> bool:
        return self.hass.states.get(self._source) is not None

    @property
    def native_value(self) -> str | None:
        return self._upcoming[0]["type"] if self._upcoming else None

    @property
    def extra_state_attributes(self) -> dict:
        first = self._upcoming[0] if self._upcoming else {}
        return {
            "date": first.get("date"),
            "days": first.get("days"),
            "text": first.get("text"),
            "upcoming": self._upcoming,
            "source": self._source,
            "stale": self._stale,
            "stale_since": self._cache_time if self._stale else None,
            "glass_cards_waste": True,
        }


class LastRingSensor(RestoreSensor):
    """Zeitpunkt des letzten Klingelns; Attribut glass_cards_doorbell = Kamera (für die Glass-Karten)."""

    _attr_device_class = SensorDeviceClass.TIMESTAMP
    _attr_should_poll = False
    _attr_has_entity_name = False
    @property
    def icon(self) -> str:
        return "mdi:cctv" if self._bell.kind == "detection" else "mdi:doorbell-video"

    def __init__(self, bell: Doorbell, entry: ConfigEntry) -> None:
        self._bell = bell
        self._entry = entry
        self._attr_unique_id = f"{entry.entry_id}_last_ring"

    @property
    def name(self) -> str:
        german = (self.hass.config.language or "").startswith("de")
        if self._bell.kind == "detection":
            return f"{camera_title(self.hass, self._bell.camera)} {'Letzte Erkennung' if german else 'last detection'}"
        return f"{self._entry.title} {'Letztes Klingeln' if german else 'last ring'}"

    async def async_added_to_hass(self) -> None:
        last = await self.async_get_last_sensor_data()
        if self._bell.last_ring is None and last is not None and isinstance(last.native_value, datetime):
            self._bell.last_ring = last.native_value
        if self._bell.kind == "detection" and (old := await self.async_get_last_state()) is not None:
            self._bell.last_what = old.attributes.get("detection")
            self._bell.last_entity = old.attributes.get("detection_entity")

        @callback
        def _rang() -> None:
            self.async_write_ha_state()

        self.async_on_remove(async_dispatcher_connect(self.hass, ring_signal(self._entry.entry_id), _rang))

    @property
    def native_value(self) -> datetime | None:
        return self._bell.last_ring

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        if self._bell.kind == "detection":
            return {"glass_cards_detection": self._bell.camera, "detection": self._bell.last_what, "detection_entity": self._bell.last_entity}
        return {"glass_cards_doorbell": self._bell.camera, "ring_entity": self._bell.ring}

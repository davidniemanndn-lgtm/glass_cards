"""Wetter am Standort einer Person bzw. eines Geräts (Open-Meteo, ohne Konto/API-Schlüssel).

Die Koordinaten des Geräts werden auf 0,01° (ca. 1 km) gerundet an Open-Meteo geschickt.
Aktualisiert wird alle 15 Minuten und sofort, wenn sich das Gerät um mehr als ~1 km bewegt.
"""
from __future__ import annotations

from datetime import timedelta
import logging
import math

import asyncio

import aiohttp
from typing import Any

from homeassistant.components.weather import (
    Forecast,
    WeatherEntity,
    WeatherEntityFeature,
)
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import UnitOfPressure, UnitOfSpeed, UnitOfTemperature
from homeassistant.core import Event, EventStateChangedData, HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.event import async_track_state_change_event, async_track_time_interval
from homeassistant.util import dt as dt_util

from .const import CONF_SOURCE, DOMAIN

_LOGGER = logging.getLogger(__name__)

API = "https://api.open-meteo.com/v1/forecast"
# Ortsname zur (gerundeten) Position: OpenStreetMap Nominatim, nur bei Ortswechsel abgefragt
GEO = "https://nominatim.openstreetmap.org/reverse"
GEO_HEADERS = {"User-Agent": "HomeAssistant-GlassCards/1.0 (+https://github.com/davidniemanndn-lgtm/glass_cards)"}
# Nominatim erlaubt höchstens 1 Anfrage pro Sekunde: alle Entitäten fragen nacheinander
_GEO_LOCK = asyncio.Lock()
REFRESH = timedelta(minutes=15)
MOVE_KM = 1.0

# WMO-Wettercode → HA-Zustand (Tag); nachts wird „sunny“ zu „clear-night“
WMO = {
    0: "sunny", 1: "sunny", 2: "partlycloudy", 3: "cloudy", 45: "fog", 48: "fog",
    51: "rainy", 53: "rainy", 55: "rainy", 56: "snowy-rainy", 57: "snowy-rainy",
    61: "rainy", 63: "rainy", 65: "pouring", 66: "snowy-rainy", 67: "snowy-rainy",
    71: "snowy", 73: "snowy", 75: "snowy", 77: "snowy", 80: "rainy", 81: "rainy", 82: "pouring",
    85: "snowy", 86: "snowy", 95: "lightning-rainy", 96: "lightning-rainy", 99: "lightning-rainy",
}


def _condition(code: Any, is_day: Any = 1) -> str | None:
    if code is None:
        return None
    cond = WMO.get(int(code), "cloudy")
    if cond == "sunny" and not is_day:
        return "clear-night"
    return cond


def _km(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lon1, lat2, lon2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback) -> None:
    async_add_entities([LocationWeather(hass, entry)])


class LocationWeather(WeatherEntity):
    """Wetter dort, wo die Person bzw. das Gerät gerade ist."""

    # Name = Ort (z. B. „Musterstadt“); der Eintrag behält den Namen der Person
    _attr_has_entity_name = False
    _attr_should_poll = False
    _attr_attribution = "Weather data by Open-Meteo.com"
    _attr_native_temperature_unit = UnitOfTemperature.CELSIUS
    _attr_native_wind_speed_unit = UnitOfSpeed.KILOMETERS_PER_HOUR
    _attr_native_pressure_unit = UnitOfPressure.HPA
    _attr_supported_features = WeatherEntityFeature.FORECAST_DAILY | WeatherEntityFeature.FORECAST_HOURLY

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self._entry = entry
        self._source: str = entry.data[CONF_SOURCE]
        self._data: dict = {}
        self._tz = None  # Zone der Wetterdaten, async aufgelöst
        self._pos: tuple[float, float] | None = None
        self._attr_available = True
        self._place: str | None = None
        self._place_pos: tuple[float, float] | None = None
        self._attr_unique_id = f"{entry.entry_id}_weather"
        # kein Gerät: sonst setzt HA den Gerätenamen vor den Ortsnamen (Zuordnung bleibt über den Eintrag)

    # --- Position ---------------------------------------------------------------
    def _position(self) -> tuple[float, float] | None:
        st = self.hass.states.get(self._source)
        if st is not None:
            lat, lon = st.attributes.get("latitude"), st.attributes.get("longitude")
            if lat is not None and lon is not None:
                return (round(float(lat), 2), round(float(lon), 2))
        if self.hass.config.latitude is not None:
            return (round(self.hass.config.latitude, 2), round(self.hass.config.longitude, 2))
        return None

    def _location_name(self) -> str:
        german = (self.hass.config.language or "").startswith("de")
        st = self.hass.states.get(self._source)
        home = "Zuhause" if german else "Home"
        if self._place:
            return self._place  # Ort zur aktuellen Position
        if st is None or st.attributes.get("latitude") is None:
            return home  # keine Position: Wetter am Ort von Home Assistant
        if st.state in ("not_home", "unknown", "unavailable"):
            return "Unterwegs" if german else "Away"
        if st.state == "home":
            return home
        return st.state  # Name der Zone, in der das Gerät gerade ist

    # --- Lebenszyklus -------------------------------------------------------------
    async def async_added_to_hass(self) -> None:
        self.async_on_remove(async_track_state_change_event(self.hass, [self._source], self._on_move))
        self.async_on_remove(async_track_time_interval(self.hass, self._on_timer, REFRESH))
        self.hass.async_create_task(self._async_fetch())

    @callback
    def _on_move(self, event: Event[EventStateChangedData]) -> None:
        pos = self._position()
        if pos and (self._pos is None or _km(pos, self._pos) >= MOVE_KM):
            self.hass.async_create_task(self._async_fetch())
        else:
            self.async_write_ha_state()  # Ortsname (Zone) kann sich geändert haben

    @callback
    def _on_timer(self, now) -> None:
        self.hass.async_create_task(self._async_fetch())

    async def _async_fetch(self) -> None:
        pos = self._position()
        if pos is None:
            return
        params = {
            "latitude": pos[0], "longitude": pos[1], "timezone": "auto", "forecast_days": 7,
            "current": "temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m,pressure_msl,is_day",
            "hourly": "temperature_2m,weather_code,precipitation_probability,is_day",
            "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum",
            "forecast_hours": 24,
        }
        try:
            session = async_get_clientsession(self.hass)
            async with session.get(API, params=params, timeout=aiohttp.ClientTimeout(total=20)) as resp:
                resp.raise_for_status()
                self._data = await resp.json()
            name = self._data.get("timezone")
            self._tz = (await dt_util.async_get_time_zone(name) if name else None) or dt_util.get_default_time_zone()
            self._pos = pos
            self._attr_available = True
            if outage := self.hass.data.get(DOMAIN, {}).get(self._entry.entry_id):
                outage.mark_ok()
        except Exception as err:  # noqa: BLE001 – Netzwerkfehler dürfen die Entität nicht kaputtmachen
            _LOGGER.warning("Open-Meteo: Wetter für %s konnte nicht geladen werden: %s", self._source, err)
            if not self._data:
                self._attr_available = False
        await self._async_place(pos)
        if outage := self.hass.data.get(DOMAIN, {}).get(self._entry.entry_id):
            outage.place = self._location_name()
        self.async_write_ha_state()
        await self.async_update_listeners(("daily", "hourly"))

    def _iso(self, local: str) -> str:
        """Ortszeit von Open-Meteo (ohne Zone) in UTC-ISO umrechnen."""
        tz = self._tz or dt_util.get_default_time_zone()
        parsed = dt_util.parse_datetime(local)
        return dt_util.as_utc(parsed.replace(tzinfo=tz)).isoformat() if parsed else local

    async def _async_place(self, pos: tuple[float, float]) -> None:
        """Ortsnamen nur bei Positionswechsel (gerundet ~1 km) neu abfragen."""
        if self._place_pos == pos and self._place:
            return
        lang = (self.hass.config.language or "en").split("-")[0]
        try:
            session = async_get_clientsession(self.hass)
            params = {"format": "jsonv2", "lat": pos[0], "lon": pos[1], "zoom": 10, "accept-language": lang}
            async with _GEO_LOCK:
                async with session.get(GEO, params=params, headers=GEO_HEADERS, timeout=aiohttp.ClientTimeout(total=15)) as resp:
                    resp.raise_for_status()
                    data = await resp.json()
                await asyncio.sleep(1.1)
            addr = data.get("address") or {}
            self._place = next((addr.get(k) for k in ("city", "town", "village", "municipality", "suburb", "county") if addr.get(k)), None)
            self._place_pos = pos
        except Exception as err:  # noqa: BLE001 – ohne Ortsnamen gilt Zone bzw. „Unterwegs“
            _LOGGER.debug("Nominatim: Ortsname für %s nicht verfügbar: %s", self._source, err)

    # --- Werte ------------------------------------------------------------------
    @property
    def _cur(self) -> dict:
        return self._data.get("current") or {}

    @property
    def condition(self) -> str | None:
        return _condition(self._cur.get("weather_code"), self._cur.get("is_day", 1))

    @property
    def native_temperature(self) -> float | None:
        return self._cur.get("temperature_2m")

    @property
    def native_apparent_temperature(self) -> float | None:
        return self._cur.get("apparent_temperature")

    @property
    def humidity(self) -> float | None:
        return self._cur.get("relative_humidity_2m")

    @property
    def native_wind_speed(self) -> float | None:
        return self._cur.get("wind_speed_10m")

    @property
    def wind_bearing(self) -> float | None:
        return self._cur.get("wind_direction_10m")

    @property
    def native_pressure(self) -> float | None:
        return self._cur.get("pressure_msl")

    @property
    def name(self) -> str:
        return self._location_name()  # nur der Ort – dass es Wetter ist, zeigt die Karte

    @property
    def extra_state_attributes(self) -> dict:
        return {"location_name": self._location_name(), "source": self._source, "glass_cards_weather": True}

    async def async_forecast_daily(self) -> list[Forecast] | None:
        d = self._data.get("daily") or {}
        out: list[Forecast] = []
        for i, day in enumerate(d.get("time") or []):
            out.append(Forecast(
                datetime=self._iso(f"{day}T12:00:00"),
                condition=_condition(d["weather_code"][i]),
                native_temperature=d["temperature_2m_max"][i],
                native_templow=d["temperature_2m_min"][i],
                precipitation_probability=d.get("precipitation_probability_max", [None] * (i + 1))[i],
                native_precipitation=d.get("precipitation_sum", [None] * (i + 1))[i],
            ))
        return out

    async def async_forecast_hourly(self) -> list[Forecast] | None:
        h = self._data.get("hourly") or {}
        out: list[Forecast] = []
        for i, hour in enumerate(h.get("time") or []):
            out.append(Forecast(
                datetime=self._iso(hour),
                condition=_condition(h["weather_code"][i], h.get("is_day", [1] * (i + 1))[i]),
                native_temperature=h["temperature_2m"][i],
                precipitation_probability=h.get("precipitation_probability", [None] * (i + 1))[i],
            ))
        return out

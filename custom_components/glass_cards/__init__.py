"""Glass Cards – Dashboard-Karten im Glas-Look.

Glass Window: Uhr, Wetter und Müllabfuhr auf einen Blick (mit Sensor „Nächste Leerung“).
Glass Grid / Glass Button: Navigations-Buttons, als gemeinsame Karte oder einzeln.
Zentrale Nachtfarbe: Entität „Design“ des Karten-Eintrags, änderbar per Dienst glass_cards.set_night
(der Karteneditor ruft ihn auf, wenn „Zentrale Nachtfarbe verwenden“ an ist).
"""
from __future__ import annotations

from pathlib import Path
import re
import time

import voluptuous as vol

from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import SOURCE_IMPORT, ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.storage import Store
from homeassistant.helpers.typing import ConfigType
from homeassistant.loader import async_get_integration

from .const import (
    CONF_CAMERAS,
    CONF_DAY_COLOR,
    CONF_DAY_MODE,
    CONF_KIND,
    CONF_NIGHT_COLOR,
    CONF_NIGHT_MODE,
    DOMAIN,
    JS_FILES,
    KIND_CARDS,
    KIND_DETECTION,
    KIND_DOORBELL,
    KIND_SNAPSHOT,
    KIND_WEATHER,
    SIGNAL_DESIGN,
    URL_BASE,
)
from .detection import Detection
from .doorbell import Doorbell
from .outage import Outage, remove_issue
from .alert_image import AlertImageView, remove_entry_files
from .notify_ws import async_register as register_notify_ws
from .snapshot import SnapshotCache, SnapshotView, remove_files

PLATFORMS = ["sensor"]
CONFIG_SCHEMA = cv.config_entry_only_config_schema(DOMAIN)

_HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
# Zeitstempel aus Karten dürfen höchstens so weit in der Zukunft liegen (ms)
_MAX_AHEAD = 60_000


def _remember_ahead(options: dict, stamp: int) -> None:
    """Übernommenen Zukunftsstempel merken (die letzten 20); die Karten sehen ihn am Sensor „Design“."""
    options["updated_ahead"] = [*options.get("updated_ahead", []), stamp][-20:]


def _repair_stamp(options: dict, now: int) -> bool:
    """Beim Start: gespeicherten Stempel aus der Zukunft auf jetzt setzen, sonst wären alle Änderungen gesperrt."""
    saved = int(options.get("updated", 0))
    if saved <= now + _MAX_AHEAD:
        return False
    _remember_ahead(options, saved)
    options["updated"] = now
    return True


def _apply_stamp(options: dict, updated: int | None, now: int) -> bool:
    """Zeitstempel (ms) einer Design-Änderung prüfen und merken; False = veraltet, Änderung verwerfen.

    Ältere Änderungen (z. B. aus einer veralteten Karte) überschreiben keine neueren.
    """
    limit = now + _MAX_AHEAD
    stamp = int(updated or now)
    saved = int(options.get("updated", 0))
    if saved > limit:
        saved = 0
    # schon übernommen: eine Karte schickt ihren Stempel bei jedem Laden erneut
    if stamp in options.get("updated_ahead", []):
        return False
    if stamp > limit:
        # Uhr eines Geräts geht vor: einmal annehmen und wie „jetzt“ werten
        _remember_ahead(options, stamp)
        stamp = max(now, saved)
    if stamp < saved:
        return False
    options["updated"] = stamp
    return True


def _cards_entry(hass: HomeAssistant) -> ConfigEntry | None:
    return next((e for e in hass.config_entries.async_entries(DOMAIN) if e.data.get(CONF_KIND) == KIND_CARDS), None)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Karten bereitstellen und laden, Dienst anlegen, Karten-Eintrag (zentrale Einstellungen) sicherstellen."""
    www_path = Path(__file__).parent / "www"
    integration = await async_get_integration(hass, DOMAIN)
    version = integration.version or "0"
    await hass.http.async_register_static_paths(
        [StaticPathConfig(URL_BASE, str(www_path), cache_headers=False)]
    )
    for name in JS_FILES:
        add_extra_js_url(hass, f"{URL_BASE}/{name}?v={version}")
    # Kamera-Vorschau: letztes Hintergrundbild für die Karten
    hass.http.register_view(SnapshotView(hass))
    # Foto vom Auslösemoment für Klingel-/Erkennungs-Benachrichtigungen
    hass.http.register_view(AlertImageView(hass))
    # Karten-Editor: Meldungen einer Kamera abfragen
    register_notify_ws(hass)

    async def set_night(call: ServiceCall) -> None:
        entry = _cards_entry(hass)
        if entry is None:
            raise ServiceValidationError("Glass Cards: Karten-Eintrag fehlt.")
        options = dict(entry.options)
        if not _apply_stamp(options, call.data.get("updated"), int(time.time() * 1000)):
            return
        if CONF_NIGHT_MODE in call.data:
            options[CONF_NIGHT_MODE] = call.data[CONF_NIGHT_MODE]
        if CONF_NIGHT_COLOR in call.data:
            options[CONF_NIGHT_COLOR] = call.data[CONF_NIGHT_COLOR].lower()
        if CONF_DAY_MODE in call.data:
            options[CONF_DAY_MODE] = call.data[CONF_DAY_MODE]
        if CONF_DAY_COLOR in call.data:
            options[CONF_DAY_COLOR] = call.data[CONF_DAY_COLOR].lower()
        hass.config_entries.async_update_entry(entry, options=options)
        async_dispatcher_send(hass, SIGNAL_DESIGN)

    hass.services.async_register(
        DOMAIN,
        "set_night",
        set_night,
        schema=vol.Schema(
            {
                vol.Optional(CONF_NIGHT_MODE): cv.boolean,
                vol.Optional(CONF_NIGHT_COLOR): vol.All(cv.string, vol.Match(_HEX)),
                vol.Optional(CONF_DAY_MODE): cv.boolean,
                vol.Optional(CONF_DAY_COLOR): vol.All(cv.string, vol.Match(_HEX)),
                vol.Optional("updated"): vol.Coerce(int),
            }
        ),
    )

    if _cards_entry(hass) is None:
        hass.async_create_task(
            hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_IMPORT}, data={})
        )
    return True


def _platforms(entry: ConfigEntry) -> list[str]:
    kind = entry.data.get(CONF_KIND)
    if kind == KIND_CARDS:
        return PLATFORMS
    if kind == KIND_SNAPSHOT:
        return ["binary_sensor"]
    # Wetter, Abfuhrdaten bzw. Türklingel, jeweils mit Binärsensor „Verbindung“ (Ausfall-Standard)
    return ["weather" if kind == KIND_WEATHER else "sensor", "binary_sensor"]


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    if entry.data.get(CONF_KIND) == KIND_CARDS:
        options = dict(entry.options)
        if _repair_stamp(options, int(time.time() * 1000)):
            hass.config_entries.async_update_entry(entry, options=options)
    else:
        entry.async_on_unload(entry.add_update_listener(_async_options_updated))
        outage = Outage(hass, entry)
        hass.data.setdefault(DOMAIN, {})[entry.entry_id] = outage
        entry.async_on_unload(outage.start())
        if entry.data.get(CONF_KIND) in (KIND_DOORBELL, KIND_DETECTION):
            # Türklingel bzw. Kamera-Erkennung (gleicher Ablauf, gleicher Schlüssel)
            bell = Detection(hass, entry) if entry.data.get(CONF_KIND) == KIND_DETECTION else Doorbell(hass, entry)
            hass.data[DOMAIN][f"{entry.entry_id}_doorbell"] = bell
            outage.probe = bell.ring_ok
            outage.place = bell.ring or ", ".join(getattr(bell, "watch", [])) or "–"
            entry.async_on_unload(bell.start())
        if entry.data.get(CONF_KIND) == KIND_SNAPSHOT:
            cache = SnapshotCache(hass, entry)
            hass.data[DOMAIN][f"{entry.entry_id}_snapshot"] = cache
            outage.probe = cache.ok
            outage.place = ", ".join(cache.cameras) or "–"
            entry.async_on_unload(cache.start())
    await hass.config_entries.async_forward_entry_setups(entry, _platforms(entry))
    return True


async def _async_options_updated(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    ok = await hass.config_entries.async_unload_platforms(entry, _platforms(entry))
    if ok:
        hass.data.get(DOMAIN, {}).pop(entry.entry_id, None)
        hass.data.get(DOMAIN, {}).pop(f"{entry.entry_id}_doorbell", None)
        cache = hass.data.get(DOMAIN, {}).pop(f"{entry.entry_id}_snapshot", None)
        if cache is not None:
            # Bilder nicht mehr gewählter Kameras nicht weiter ausliefern (gewählte werden beim Laden von der Platte geholt)
            for cam in cache.cameras:
                hass.data[DOMAIN].get("_snapshots", {}).pop(cam, None)
    return ok


async def async_remove_entry(hass: HomeAssistant, entry: ConfigEntry) -> None:
    remove_issue(hass, entry.entry_id)
    # gespeicherte Abfuhrtermine (Ausfall-Puffer) mit entfernen
    await Store(hass, 1, f"{DOMAIN}.waste_{entry.entry_id}").async_remove()
    # gespeicherte Fotos vom Auslösemoment mit entfernen
    await hass.async_add_executor_job(remove_entry_files, hass, entry.entry_id)
    if entry.data.get(CONF_KIND) == KIND_SNAPSHOT:
        # gespeicherte Vorschaubilder entfernen, soweit kein anderer Eintrag die Kamera nutzt
        used = {
            c
            for e in hass.config_entries.async_entries(DOMAIN)
            if e.entry_id != entry.entry_id and e.data.get(CONF_KIND) == KIND_SNAPSHOT
            for c in e.options.get(CONF_CAMERAS, [])
        }
        gone = [c for c in entry.options.get(CONF_CAMERAS, []) if c not in used]
        await hass.async_add_executor_job(remove_files, hass, gone)

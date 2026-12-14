"""Ausfall-Meldung (gemeinsamer Standard aller Integrationen dieses Autors).

Pro Eintrag (Standort-Wetter bzw. Abfuhrdaten) wird festgehalten, wann zuletzt gültige Daten kamen.
Kommen länger als `outage_minutes` keine neuen Daten, erscheint unter Einstellungen → Reparaturen
eine Meldung (`outage_<entry_id>`); sie verschwindet von selbst, sobald wieder Daten kommen.
Beim Start wird erst nach Ablauf der Wartezeit gemeldet (keine Fehlalarme nach einem Neustart).
"""
from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, timedelta

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import issue_registry as ir
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.event import async_track_time_interval
from homeassistant.util import dt as dt_util

from .const import (
    CONF_KIND,
    CONF_OUTAGE_ISSUE,
    CONF_OUTAGE_MINUTES,
    CONF_SOURCE,
    DEFAULT_OUTAGE_ISSUE,
    DEFAULT_OUTAGE_MINUTES,
    DOMAIN,
    KIND_DETECTION,
    KIND_DOORBELL,
    KIND_SNAPSHOT,
    KIND_WEATHER,
    README_OUTAGE,
)

CHECK = timedelta(minutes=1)


def signal(entry_id: str) -> str:
    return f"{DOMAIN}_outage_{entry_id}"


def issue_id(entry_id: str) -> str:
    return f"outage_{entry_id}"


class Outage:
    """Merkt sich den letzten Erfolg eines Eintrags und steuert Reparaturmeldung und Binärsensor."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.last_ok: datetime = dt_util.utcnow()  # Start zählt als Erfolg: erst nach der Wartezeit melden
        self.ok = True
        self.place: str = ""  # Ort (Wetter) für den Meldungstext
        self.probe: Callable[[], bool] | None = None  # optionale Prüfung (Abfuhrdaten)
        self._issue = False

    @property
    def enabled(self) -> bool:
        return bool(self.entry.options.get(CONF_OUTAGE_ISSUE, DEFAULT_OUTAGE_ISSUE))

    @property
    def minutes(self) -> int:
        return int(self.entry.options.get(CONF_OUTAGE_MINUTES, DEFAULT_OUTAGE_MINUTES))

    def start(self) -> Callable[[], None]:
        unsub = async_track_time_interval(self.hass, self._tick, CHECK)
        # Neu laden (z. B. nach geänderten Optionen) zählt wie ein Start: alte Meldung weg, Wartezeit beginnt neu
        ir.async_delete_issue(self.hass, DOMAIN, issue_id(self.entry.entry_id))
        return unsub

    @callback
    def mark_ok(self) -> None:
        """Gültige Daten erhalten."""
        self.last_ok = dt_util.utcnow()
        self._evaluate()

    @callback
    def _tick(self, now: datetime) -> None:
        if self.probe is not None and self.probe():
            self.last_ok = dt_util.utcnow()
        self._evaluate()

    @callback
    def _evaluate(self) -> None:
        ok = dt_util.utcnow() - self.last_ok < timedelta(minutes=self.minutes)
        if ok != self.ok:
            self.ok = ok
            async_dispatcher_send(self.hass, signal(self.entry.entry_id))
        want = not ok and self.enabled
        if want and not self._issue:
            self._create_issue()
        elif not want and self._issue:
            ir.async_delete_issue(self.hass, DOMAIN, issue_id(self.entry.entry_id))
            self._issue = False

    def _create_issue(self) -> None:
        german = (self.hass.config.language or "").startswith("de")
        since = dt_util.as_local(self.last_ok).strftime("%d.%m.%Y %H:%M" if german else "%Y-%m-%d %H:%M")
        kind = self.entry.data.get(CONF_KIND)
        key = {KIND_WEATHER: "outage_weather", KIND_DOORBELL: "outage_doorbell", KIND_DETECTION: "outage_detection", KIND_SNAPSHOT: "outage_snapshot"}.get(kind, "outage_waste")
        ir.async_create_issue(
            self.hass,
            DOMAIN,
            issue_id(self.entry.entry_id),
            is_fixable=False,
            is_persistent=False,
            severity=ir.IssueSeverity.ERROR,
            learn_more_url=README_OUTAGE,
            translation_key=key,
            translation_placeholders={
                "name": self.entry.title,
                "place": self.place or "–",
                "source": self.entry.options.get(CONF_SOURCE) or self.entry.data.get(CONF_SOURCE, ""),
                "since": since,
                "minutes": str(self.minutes),
            },
        )
        self._issue = True


@callback
def remove_issue(hass: HomeAssistant, entry_id: str) -> None:
    ir.async_delete_issue(hass, DOMAIN, issue_id(entry_id))

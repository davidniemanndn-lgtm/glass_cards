"""Kamera-Vorschau: Home Assistant holt im Hintergrund regelmäßig ein Standbild der gewählten Kameras.

Die Karten zeigen dieses Bild beim Öffnen sofort, bis das frische Bild der Kamera geladen ist.
Abruf über /api/glass_cards/snapshot/<camera> (nur angemeldete Benutzer mit Leserecht auf die Kamera).
Die Bilder werden zusätzlich auf der Festplatte gespeichert und überstehen so einen Neustart.
"""
from __future__ import annotations

import asyncio
from collections.abc import Callable
from datetime import datetime, timedelta
from http import HTTPStatus
import logging
from pathlib import Path
import re

from aiohttp import web

from homeassistant.components.camera import async_get_image
from homeassistant.components.http import HomeAssistantView
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.event import async_call_later, async_track_time_interval
from homeassistant.util import dt as dt_util

from .const import CONF_CAMERAS, CONF_INTERVAL, DEFAULT_INTERVAL, DOMAIN

_LOGGER = logging.getLogger(__name__)
TIMEOUT = 15
_SAFE = re.compile(r"^camera\.[a-z0-9_]+$")
# Nur reine Bildformate ausliefern (kein SVG oder HTML, darin könnte Code stecken)
_TYPES = {"image/jpeg": "image/jpeg", "image/jpg": "image/jpeg", "image/png": "image/png", "image/webp": "image/webp"}


def _safe_type(ctype: str | None) -> str | None:
    """Erlaubter Inhaltstyp oder None; ohne Angabe gilt JPEG."""
    return _TYPES.get((ctype or "image/jpeg").split(";")[0].strip().lower())


def _store(hass: HomeAssistant) -> dict:
    """Gemeinsamer Bildspeicher aller Einträge: camera -> (Bytes, Inhaltstyp, Zeitpunkt)."""
    return hass.data.setdefault(DOMAIN, {}).setdefault("_snapshots", {})


def _dir(hass: HomeAssistant) -> Path:
    return Path(hass.config.path(".storage", f"{DOMAIN}_snapshots"))


class SnapshotCache:
    """Holt die Bilder eines Eintrags im eingestellten Abstand."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry
        self.cameras: list[str] = [c for c in entry.options.get(CONF_CAMERAS, []) if _SAFE.match(c)]
        self.interval = max(10, int(entry.options.get(CONF_INTERVAL, DEFAULT_INTERVAL)))
        self.last_ok: dict[str, datetime] = {}
        self._busy = False
        self._round_ok = True

    def ok(self) -> bool:
        """Für den Ausfall-Standard: mindestens eine Kamera hat in der letzten Runde ein Bild geliefert."""
        return self._round_ok

    def start(self) -> Callable[[], None]:
        unsub_iv = async_track_time_interval(self.hass, self._run, timedelta(seconds=self.interval))
        unsub_first = async_call_later(self.hass, 2, self._run)
        self.hass.async_create_task(self._load_disk())

        def _stop() -> None:
            unsub_iv()
            unsub_first()

        return _stop

    async def _load_disk(self) -> None:
        """Nach einem Neustart: gespeicherte Bilder sofort bereitstellen."""
        store = _store(self.hass)
        folder = _dir(self.hass)

        def _read() -> dict:
            out = {}
            for cam in self.cameras:
                p = folder / f"{cam}.jpg"
                if p.is_file():
                    out[cam] = (p.read_bytes(), p.stat().st_mtime)
            return out

        for cam, (data, mtime) in (await self.hass.async_add_executor_job(_read)).items():
            if cam not in store:
                store[cam] = (data, "image/jpeg", dt_util.utc_from_timestamp(mtime))

    async def _run(self, _now=None) -> None:
        if self._busy or not self.cameras:
            return
        self._busy = True
        try:
            results = await asyncio.gather(*(self._fetch(c) for c in self.cameras))
            self._round_ok = any(results) or not any(
                (s := self.hass.states.get(c)) is not None and s.state != "unavailable" for c in self.cameras
            )
        finally:
            self._busy = False

    async def _fetch(self, cam: str) -> bool:
        state = self.hass.states.get(cam)
        if state is None or state.state == "unavailable":
            return False
        try:
            image = await async_get_image(self.hass, cam, timeout=TIMEOUT)
        except Exception as err:  # noqa: BLE001 – Kamera kurz nicht erreichbar: nächste Runde erneut
            _LOGGER.debug("Kamera-Vorschau %s: %s", cam, err)
            return False
        now = dt_util.utcnow()
        _store(self.hass)[cam] = (image.content, image.content_type, now)
        self.last_ok[cam] = now
        folder = _dir(self.hass)

        def _write() -> None:
            folder.mkdir(parents=True, exist_ok=True)
            tmp = folder / f"{cam}.tmp"
            tmp.write_bytes(image.content)
            tmp.replace(folder / f"{cam}.jpg")

        await self.hass.async_add_executor_job(_write)
        return True


class SnapshotView(HomeAssistantView):
    """Letztes Hintergrundbild einer Kamera (404, wenn keins vorliegt)."""

    url = "/api/glass_cards/snapshot/{entity_id}"
    name = "api:glass_cards:snapshot"
    requires_auth = True

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass

    async def get(self, request: web.Request, entity_id: str) -> web.Response:
        if not _SAFE.match(entity_id):
            return web.Response(status=HTTPStatus.NOT_FOUND)
        user = request.get("hass_user")
        if user is not None and not user.permissions.check_entity(entity_id, "read"):
            return web.Response(status=HTTPStatus.FORBIDDEN)
        item = _store(self.hass).get(entity_id)
        if item is None:
            return web.Response(status=HTTPStatus.NOT_FOUND)
        data, ctype, when = item
        ctype = _safe_type(ctype)
        if ctype is None:
            return web.Response(status=HTTPStatus.NOT_FOUND)
        return web.Response(
            body=data,
            content_type=ctype,
            headers={
                "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff",
                "X-Glass-Time": when.isoformat(),
                "Access-Control-Expose-Headers": "X-Glass-Time",
            },
        )


def remove_files(hass: HomeAssistant, cameras: list[str]) -> None:
    """Gespeicherte Bilder entfernen (Eintrag gelöscht), sofern kein anderer Eintrag die Kamera nutzt."""
    folder = _dir(hass)
    for cam in cameras:
        if _SAFE.match(cam):
            _store(hass).pop(cam, None)
            p = folder / f"{cam}.jpg"
            if p.is_file():
                p.unlink()

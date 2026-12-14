"""Foto vom Auslösemoment für Klingel- und Erkennungs-Benachrichtigungen (Option, Standard aus).

Beim Klingeln bzw. bei einer Erkennung holt Home Assistant sofort ein Standbild der Kamera,
speichert es und hängt es an die Benachrichtigung. Lange drücken zeigt am Handy dann genau
dieses Foto statt des langsam ladenden Live-Bilds.

Abruf über /api/glass_cards/alert/<entry_id>/<datei> (nur angemeldete Benutzer mit Leserecht
auf die Kamera). Pro Eintrag bleiben die letzten 20 Fotos, höchstens 7 Tage.
"""
from __future__ import annotations

import asyncio
from http import HTTPStatus
import logging
from pathlib import Path
import re
import shutil
import time

from aiohttp import web

from homeassistant.components.camera import async_get_image
from homeassistant.components.http import HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.util import dt as dt_util

from .const import CONF_CAMERA, DOMAIN

_LOGGER = logging.getLogger(__name__)
TIMEOUT = 5
KEEP = 20
MAX_AGE = 7 * 24 * 3600
_ENTRY = re.compile(r"^[A-Za-z0-9]{6,40}$")
_NAME = re.compile(r"^[0-9]{8}T[0-9]{9}\.jpg$")


def _dir(hass: HomeAssistant, entry_id: str | None = None) -> Path:
    base = Path(hass.config.path(".storage", f"{DOMAIN}_alerts"))
    return base / entry_id if entry_id else base


async def capture(hass: HomeAssistant, entry_id: str, camera: str) -> str | None:
    """Standbild holen und speichern; gibt die Adresse für die Benachrichtigung zurück (None = fehlgeschlagen)."""
    if not _ENTRY.match(entry_id):
        return None
    try:
        async with asyncio.timeout(TIMEOUT + 1):
            image = await async_get_image(hass, camera, timeout=TIMEOUT)
    except Exception as err:  # noqa: BLE001 – dann wie bisher mit Live-Bild melden
        _LOGGER.info("Glass Cards: Foto vom Auslösemoment (%s) nicht möglich, Live-Bild statt dessen: %s", camera, err)
        return None
    name = dt_util.utcnow().strftime("%Y%m%dT%H%M%S%f")[:-3] + ".jpg"
    folder = _dir(hass, entry_id)

    def _write() -> None:
        folder.mkdir(parents=True, exist_ok=True)
        tmp = folder / (name + ".tmp")
        tmp.write_bytes(image.content)
        tmp.replace(folder / name)
        # aufräumen: nur die neuesten KEEP, keine älter als MAX_AGE
        files = sorted(folder.glob("*.jpg"), reverse=True)
        limit = time.time() - MAX_AGE
        for i, p in enumerate(files):
            if i >= KEEP or p.stat().st_mtime < limit:
                p.unlink(missing_ok=True)

    try:
        await hass.async_add_executor_job(_write)
    except OSError as err:
        _LOGGER.warning("Glass Cards: Foto vom Auslösemoment nicht gespeichert: %s", err)
        return None
    return f"/api/glass_cards/alert/{entry_id}/{name}"


def remove_entry_files(hass: HomeAssistant, entry_id: str) -> None:
    """Gespeicherte Fotos eines gelöschten Eintrags entfernen."""
    if _ENTRY.match(entry_id):
        shutil.rmtree(_dir(hass, entry_id), ignore_errors=True)


class AlertImageView(HomeAssistantView):
    """Liefert ein gespeichertes Foto vom Auslösemoment."""

    url = "/api/glass_cards/alert/{entry_id}/{name}"
    name = "api:glass_cards:alert"
    requires_auth = True

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass

    async def get(self, request: web.Request, entry_id: str, name: str) -> web.Response:
        if not _ENTRY.match(entry_id) or not _NAME.match(name):
            return web.Response(status=HTTPStatus.NOT_FOUND)
        entry = self.hass.config_entries.async_get_entry(entry_id)
        if entry is None or entry.domain != DOMAIN or not entry.data.get(CONF_CAMERA):
            return web.Response(status=HTTPStatus.NOT_FOUND)
        user = request.get("hass_user")
        if user is not None and not user.permissions.check_entity(entry.data[CONF_CAMERA], "read"):
            return web.Response(status=HTTPStatus.FORBIDDEN)
        path = _dir(self.hass, entry_id) / name

        def _read() -> bytes | None:
            return path.read_bytes() if path.is_file() else None

        data = await self.hass.async_add_executor_job(_read)
        if data is None:
            return web.Response(status=HTTPStatus.NOT_FOUND)
        return web.Response(
            body=data,
            content_type="image/jpeg",
            headers={"Cache-Control": "private, max-age=604800", "X-Content-Type-Options": "nosniff"},
        )

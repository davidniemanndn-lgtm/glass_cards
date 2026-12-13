"""Karten-Editor: Klingel- und Erkennungs-Meldungen einer Kamera abfragen (nur Admins).

Die Einstellungen bleiben in den Einträgen der Integration; der Editor zeigt sie nur als
Übersicht an und öffnet zum Ändern denselben Einstellungsdialog (Options-Flow).
"""
from __future__ import annotations

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.core import HomeAssistant, callback

from .const import CONF_CAMERA, CONF_KIND, DOMAIN, KIND_DETECTION, KIND_DOORBELL


@callback
def async_register(hass: HomeAssistant) -> None:
    websocket_api.async_register_command(hass, ws_camera_notify)


@websocket_api.websocket_command({vol.Required("type"): f"{DOMAIN}/camera_notify", vol.Required("camera"): str})
@websocket_api.require_admin
@callback
def ws_camera_notify(hass: HomeAssistant, connection: websocket_api.ActiveConnection, msg: dict) -> None:
    """Einträge (Türklingel, Kamera-Erkennung) zu einer Kamera mit ihren Einstellungen."""
    out = []
    for entry in hass.config_entries.async_entries(DOMAIN):
        kind = entry.data.get(CONF_KIND)
        if kind in (KIND_DOORBELL, KIND_DETECTION) and entry.data.get(CONF_CAMERA) == msg["camera"]:
            out.append(
                {
                    "entry_id": entry.entry_id,
                    "kind": kind,
                    "title": entry.title,
                    "state": entry.state.value,
                    "disabled": entry.disabled_by is not None,
                    "options": dict(entry.options),
                }
            )
    out.sort(key=lambda e: (e["kind"] != KIND_DOORBELL, e["title"]))
    connection.send_result(msg["id"], out)

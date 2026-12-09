"""Konstanten für Glass Cards."""

DOMAIN = "glass_cards"

# Art des Eintrags: nur die Karten bereitstellen oder eine Müllabfuhr-Quelle
CONF_KIND = "kind"
KIND_CARDS = "cards"
KIND_WASTE = "waste"

CONF_SOURCE = "source"
CONF_HORIZON = "horizon"
CONF_EXCLUDE = "exclude"

DEFAULT_HORIZON = 28
CALENDAR_REFRESH_MINUTES = 30

URL_BASE = "/glass_cards_static"
JS_FILES = ["glass-glance-card.js", "glass-grid-card.js"]

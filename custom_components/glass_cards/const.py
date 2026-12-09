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

# Zentrale Nachtfarbe (in den Optionen des Karten-Eintrags gespeichert)
CONF_NIGHT_MODE = "night_mode"
CONF_NIGHT_COLOR = "night_color"
DEFAULT_NIGHT_MODE = True
DEFAULT_NIGHT_COLOR = "#ff8c00"
SIGNAL_DESIGN = f"{DOMAIN}_design_updated"

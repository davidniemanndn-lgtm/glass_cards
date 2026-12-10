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
JS_FILES = ["glass-window-card.js", "glass-grid-card.js"]

# Zentrale Nachtfarbe (in den Optionen des Karten-Eintrags gespeichert)
CONF_NIGHT_MODE = "night_mode"
CONF_NIGHT_COLOR = "night_color"
DEFAULT_NIGHT_MODE = True
DEFAULT_NIGHT_COLOR = "#ff8c00"
SIGNAL_DESIGN = f"{DOMAIN}_design_updated"

# Zentrale Tagesfarbe (Standardfarbe von Text und Symbolen); aus = Farbe des HA-Designs
CONF_DAY_MODE = "day_mode"
CONF_DAY_COLOR = "day_color"
DEFAULT_DAY_MODE = False
DEFAULT_DAY_COLOR = "#f4f4f5"

# Wetter am Standort einer Person / eines Geräts (Open-Meteo)
KIND_WEATHER = "weather"

# Ausfall-Meldung (gemeinsamer Standard): Reparaturmeldung, wenn länger keine neuen Daten kommen
CONF_OUTAGE_ISSUE = "outage_issue"
CONF_OUTAGE_MINUTES = "outage_minutes"
DEFAULT_OUTAGE_ISSUE = True
DEFAULT_OUTAGE_MINUTES = 180
SECTION_NOTIFY = "notifications"
README_OUTAGE = "https://github.com/davidniemanndn-lgtm/glass_cards#outage-notice"

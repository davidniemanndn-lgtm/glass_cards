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
# Bei Ausfall der Quelle die zuletzt bekannten Termine weiter zeigen (gespeichert, übersteht Neustarts)
CONF_KEEP_LAST = "keep_last"
DEFAULT_KEEP_LAST = True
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

# Türklingel: Klingeln erkennen, „Letztes Klingeln“ für die Karten, Push an ausgewählte Geräte
KIND_DOORBELL = "doorbell"
CONF_CAMERA = "camera"
CONF_RING = "ring"
CONF_NOTIFY = "notify_on"
CONF_TARGETS = "targets"
CONF_OPEN_PATH = "open_path"
CONF_URGENT = "urgent"
CONF_IMAGE = "image"
CONF_IMAGE_STILL = "image_still"
CONF_SECONDS = "time_seconds"
CONF_COOLDOWN = "cooldown"
DEFAULT_NOTIFY = True
DEFAULT_URGENT = True
DEFAULT_IMAGE = True
DEFAULT_COOLDOWN = 30
RING_KEYS = ("visitor", "doorbell", "ring", "doorbell_press", "pressed")

# Kamera-Erkennung: Person, Fahrzeug, Tier, Bewegung … melden (eigener Eintrag pro Kamera)
KIND_DETECTION = "detection"
CONF_DETECT = "detect"
CONF_AWAY_ONLY = "away_only"
CONF_FROM = "time_from"
CONF_TO = "time_to"
DEFAULT_DETECT_COOLDOWN = 120
DEFAULT_DETECT_URGENT = False
DETECT_KEYS = ("person", "vehicle", "pet", "animal", "dog_cat", "face", "package", "motion", "people", "car")

# Kamera-Vorschau: Home Assistant holt im Hintergrund regelmäßig ein Standbild (Karten zeigen es sofort beim Öffnen)
KIND_SNAPSHOT = "snapshot"
CONF_CAMERAS = "cameras"
CONF_INTERVAL = "interval"
DEFAULT_INTERVAL = 60

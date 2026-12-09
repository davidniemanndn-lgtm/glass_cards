# Waste Pickup

A small Home Assistant integration with its own dashboard card that shows **the weather and the next waste pickups in one card**, in the "Prism" look (glass + soft neumorphism) used by my other cards.

![type](https://img.shields.io/badge/HACS-Custom-orange) ![version](https://img.shields.io/github/v/release/davidniemanndn-lgtm/waste_pickup)

- **Top:** optional clock (seconds optional), next to it the current weather (condition, location, temperature, humidity). Tap opens the weather details.
- **Below:** the next pickup in large type with its own icon and color, e.g. *"Altpapier in 5 Tagen"* (today / tomorrow / in two days / in N days), and the next few pickups within a time window (default 14 days) in a row below it (or next to it), each with its own icon and color, optionally with its name.
- Clock, weather and waste can each be shown or hidden; the waste part can be limited to selected users.
- Fully configurable in the graphical card editor, including the mapping of waste types to icons and colors.

The data comes from the [Waste Collection Schedule](https://github.com/mampfes/hacs_waste_collection_schedule) integration, which must already be set up.

## What the integration does

The integration reads a **sensor or calendar** of Waste Collection Schedule and creates exactly one entity:

| Entity | State | Attributes |
| --- | --- | --- |
| `sensor.<name>_next_pickup` ("Nächste Leerung") | type of the next pickup, e.g. `Altpapier` | `date`, `days`, `text` (e.g. "Altpapier in 5 Tagen"), `upcoming` (list of all pickups in the look-ahead with `date`, `days`, `type`, `text`) |

The day count is recalculated right after midnight. Several types on the same day (e.g. `"Altpapier, Bioabfall"`) are split into separate pickups. Use the option *Ignore (keywords)* to drop entries such as bulk containers when you use the calendar as source. No helpers or templates are needed.

It also serves the card and loads it on every dashboard automatically, so no dashboard resource is required.

## Installation

### HACS (custom repository)
1. HACS → ⋮ → *Custom repositories* → add `https://github.com/davidniemanndn-lgtm/waste_pickup`, type *Integration*.
2. Install **Waste Pickup** and restart Home Assistant.
3. *Settings → Devices & services → Add integration → Waste Pickup*, then pick the Waste Collection Schedule sensor (or calendar).

### Manual
Copy `custom_components/waste_pickup` to `/config/custom_components/` and restart.

> For a Waste Collection Schedule **sensor**, the dates must be visible as attributes (`details_format: upcoming`, the default).

## Card

Add the card **Waste Pickup** from the card picker, or in YAML:

```yaml
type: custom:waste-pickup-card
weather_entity: weather.home
entity: sensor.waste_next_pickup
show_clock: true          # clock left of the weather
clock_seconds: true
show_weather: true
show_waste: true
waste_users: []          # user IDs; empty = everyone
days: 14                 # window for the small list
count: 3                 # number of further pickups
more_position: below     # below | side
more_names: false        # show type names next to the icons
show_date: true          # date as (DD.MM.YYYY) after "in N days"
card_style: prism_auto   # prism | prism_light | prism_auto
radius: 12
height: 0                # minimum height in px, 0 = auto
types:
  - match: papier, paper
    icon: mdi:package-variant
    color: blue
  - match: gelb, verpackung, wertstoff, recycl
    name: Gelbe Tonne     # optional display name
    icon: mdi:recycle
    color: amber
  - match: bio, organic
    icon: mdi:leaf
    color: green
  - match: rest, general, residual
    icon: mdi:trash-can
    color: grey
```

`match` is a comma separated list of keywords (case-insensitive); the first matching row wins. `color` accepts the Home Assistant color names (blue, amber, green, grey, red, …) or any CSS color. The card can also read a Waste Collection Schedule sensor directly.

### Colors via card_mod

The text and icon colors can be overridden with CSS variables, e.g. for an orange evening look:

```yaml
card_mod:
  style: |
    ha-card {
      --wp-clock-text: darkorange;     /* clock */
      --wp-weather-text: darkorange;   /* weather part */
      --wp-weather-icon: darkorange;
      --wp-text: darkorange;           /* waste part */
      --wp-icon: darkorange;
    }
```

Also available: `--wp-clock-muted`, `--wp-weather-muted` and `--wp-muted` for the secondary text.

## License

MIT

The weather icons are the SVG icons of the Home Assistant weather card, taken from the [Home Assistant frontend](https://github.com/home-assistant/frontend) (`src/data/weather.ts`, Apache License 2.0). Their colors follow the same theme variables (`--weather-icon-sun-color`, `--weather-icon-cloud-front-color`, …).

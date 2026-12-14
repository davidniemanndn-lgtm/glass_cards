# Glass Cards

Three Home Assistant dashboard cards in a **glass look** (translucent surface, light-catching hairline rim and a soft highlight that follows the pointer), installed together as one integration:

| Card | Type | What it shows |
| --- | --- | --- |
| **Glass Window** | `custom:glass-window-card` | Clock, weather and the next waste pickups at a glance (formerly *Glass Glance*, `custom:glass-glance-card` still works) |
| **Glass Grid** | `custom:glass-grid-card` | Navigation buttons in one shared card, separated by hairlines, with horizontal spacers |
| **Glass Button** | `custom:glass-button-card` | A single button as its own card; width adjustable in the Layout tab |

[![HACS Custom](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://hacs.xyz/docs/faq/custom_repositories/) ![version](https://img.shields.io/github/v/release/davidniemanndn-lgtm/glass_cards) [![Validate](https://github.com/davidniemanndn-lgtm/glass_cards/actions/workflows/validate.yml/badge.svg)](https://github.com/davidniemanndn-lgtm/glass_cards/actions/workflows/validate.yml)

<p>
  <img src="https://raw.githubusercontent.com/davidniemanndn-lgtm/glass_cards/main/docs/images/window-day.png" alt="Glass Window" width="480">
  <img src="https://raw.githubusercontent.com/davidniemanndn-lgtm/glass_cards/main/docs/images/window-night.png" alt="Glass Window with night color" width="480">
</p>
<p>
  <img src="https://raw.githubusercontent.com/davidniemanndn-lgtm/glass_cards/main/docs/images/grid.png" alt="Glass Grid with spacer" width="380">
  <img src="https://raw.githubusercontent.com/davidniemanndn-lgtm/glass_cards/main/docs/images/buttons.png" alt="Glass Button, day and night color" width="460">
</p>

All cards have a full graphical editor and are loaded on every dashboard by the integration, so no dashboard resource is needed.

## Installation

> Glass Cards is not (yet) part of the HACS default store. Add it as a custom repository as shown below.

### HACS (custom repository)
1. HACS → ⋮ → *Custom repositories* → add `https://github.com/davidniemanndn-lgtm/glass_cards`, type *Integration*.
2. Install **Glass Cards** and restart Home Assistant.
3. *Settings → Devices & services → Add integration → Glass Cards* and choose
   - **Cards only** – just provides both cards, or
   - **Waste pickup source** – additionally creates the sensor used by Glass Window (see below),
   - **Weather at the location of a person or device** – creates a weather entity that follows that person's phone (see below).
   Every choice makes all cards available.

### Manual
Copy `custom_components/glass_cards` to `/config/custom_components/`, restart, then add the integration.

---

## Styles: Glass, Soft and Halo

Every card has a **Style** option (`look`): **Glass** (default – translucent with a light-catching rim), **Soft** (raised, neumorphic look: separate raised buttons, grooves as dividers) or **Halo** (raised tiles, the icon sits in a glowing ring). All styles share the same code, so every feature is always available in all of them. Light/dark mode is set separately (`card_style`). **Icon style** (`icon_style`): `standard` (filled) or `modern` (slim outline variants, display only). Icons are light blue by default.

<img src="https://raw.githubusercontent.com/davidniemanndn-lgtm/glass_cards/main/docs/images/styles-glass-soft.png" alt="Glass (left) and Soft (right)" width="760">

```yaml
look: halo          # glass | soft | halo
icon_style: modern  # standard | modern
```

---

## Glass Window

- **Top:** optional clock (seconds optional), next to it the current weather (condition, location, temperature, humidity) with the original Home Assistant weather icons. Tap opens the weather details. Without weather, the clock is centered.
- **Below:** the next waste pickup in large type with its own icon and color, e.g. *"Altpapier in 5 Tagen"* (today / tomorrow / in two days / in N days), optionally followed by the date as *(DD.MM.YYYY)*, and the next few pickups as a row below (or to the right), each with its own icon and color.
- Clock, weather and waste can each be shown or hidden; the waste part can be limited to selected users.
- The mapping of waste types to icons and colors is configurable in the editor.

### Weather at the location of a person or device

Add *Weather at the location of a person or device* in Glass Cards and pick a `person` or `device_tracker` with GPS (e.g. the companion app). This creates a weather entity (current conditions, hourly forecast for 24 h, daily forecast for 7 days) from [Open-Meteo](https://open-meteo.com) – free, no account or API key.

- Updated every 15 minutes and right away when the device moves by more than about 1 km.
- Only coordinates rounded to 0.01° (about 1 km) are sent to Open-Meteo. For the place name (attribute `location_name`, shown by Glass Window) the same rounded coordinates are sent to OpenStreetMap Nominatim, only when the position changes.
- Without a position the Home Assistant location is used.

In Glass Window switch on **Weather at the location of the signed-in user** (`weather_follow_user: true`): every user then sees the weather where their own phone is (via the person linked to their user). Users without location weather get the configured `weather_entity`. **Double-click (double-tap)** the weather to switch between the location weather (default, location pin icon) and the configured home weather (house icon); a single click opens the details.

## Outage notice

Every location weather and waste pickup entry watches its own data. **On by default**, also for existing entries.

- **Repair issue** under *Settings → Repairs* when no new data has arrived for longer than the delay (default **180 minutes**): no new Open-Meteo data for location weather; for waste pickup the source is missing, unavailable or has no dates. One issue per entry, naming the entry (and the place for weather), since when, and what to check. It disappears by itself as soon as data arrives again – no restart needed. Right after a start there are no false alarms: the delay runs first.
- **Binary sensor *Connection*** (device class `connectivity`, diagnostic) per entry, for your own automations.
- **Options** (*Configure*, section *Notifications*): `outage_issue` – Repair issue on outage (default on), `outage_minutes` – Delay before the notice (minutes).

### Data source: Waste Collection Schedule

The waste data comes from [Waste Collection Schedule](https://github.com/mampfes/hacs_waste_collection_schedule), which must already be set up. Add a *Waste pickup source* in Glass Cards and pick its **sensor or calendar**. This creates one entity:

| Entity | State | Attributes |
| --- | --- | --- |
| `sensor.<name>_next_pickup` ("Nächste Leerung") | type of the next pickup, e.g. `Altpapier` | `date`, `days`, `text` (e.g. "Altpapier in 5 Tagen"), `upcoming` (list of all pickups in the look-ahead with `date`, `days`, `type`, `text`) |

The day count is recalculated right after midnight. Several types on the same day (e.g. `"Altpapier, Bioabfall"`) are split into separate pickups. Use the option *Ignore (keywords)* to drop entries such as bulk containers when you use the calendar as source. For a Waste Collection Schedule **sensor**, the dates must be visible as attributes (`details_format: upcoming`, the default). The card can also read such a sensor directly.

```yaml
type: custom:glass-window-card
show_clock: true          # clock left of the weather
clock_seconds: true
clock_color: "#f4f4f5"     # optional; seconds are shown slightly darker
clock_night: true         # clock follows the night color after sunset
show_weather: true
weather_follow_user: false # weather at the location of the signed-in user
weather_entity: weather.home
show_waste: true
entity: sensor.waste_next_pickup
waste_visible_users: []   # user IDs; empty = everyone (see "User permissions")
waste_visible_mode: only  # only | except
days: 14                  # window for the further pickups
count: 3                  # number of further pickups
more_position: below      # below | side
more_names: false         # show type names next to the icons
show_date: true           # date in brackets after "in N days"
date_format: auto         # auto (HA language/region) or a pattern like DD.MM.YYYY, MM/DD/YYYY, ddd, DD.MM., D. MMMM
night_mode: true          # tint after sunset
night_color: "#ff8c00"       # pick it in the editor or paste a hex value
night_icons: false        # keep the colorful icons at night
card_style: prism_auto    # prism_auto (automatic) | prism (dark) | prism_light (light)
radius: 12
height: 0                 # minimum height in px, 0 = auto
types:
  - match: papier, paper
    icon: mdi:package-variant
    color: blue
  - match: gelb, verpackung, wertstoff, recycl
    name: Gelbe Tonne      # optional display name
    icon: mdi:recycle
    color: amber
  - match: bio, organic
    icon: mdi:leaf
    color: green
  - match: rest, general, residual
    icon: mdi:trash-can
    color: grey
```

`match` is a comma separated list of keywords (case-insensitive); the first matching row wins. `color` accepts the Home Assistant color names (blue, amber, green, grey, red, …) or any CSS color.

**Day and night color:** texts are tinted in the day color (optional) and after sunset in the night color; icons only if *Tint icons* is on. The clock has its own color (seconds slightly darker) and can follow the night color. Colors can also be overridden with card_mod:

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

---

## Glass Grid

- All buttons in **one** card, separated by subtle lines instead of single tiles.
- **Horizontal spacers** (optionally with a title) to group buttons.
- Graphical editor: add, edit, **move (arrows)** and delete buttons and spacers.
- Per button: name, icon, target (dashboard path or https link), optional entity, visibility for selected users.
- Night color (switchable): icons and names switch to a color of your choice (default dark orange) while the sun is below the horizon.
- An `alarm_control_panel` entity colors its button: green when armed, red when triggered.

```yaml
type: custom:glass-grid-card
columns: 2
button_height: 100
icon_size: 56
radius: 12
card_style: auto              # auto | dark | light
night_mode: true              # tint icons and names after sunset
night_color: "#ff8c00"       # hex value, easy to copy between cards
items:
  - name: Living room
    icon: mdi:sofa
    navigation_path: /dashboard-living/0
  - name: Alarm
    icon: mdi:shield
    entity: alarm_control_panel.home
    navigation_path: /alarm/0
    span: 2                   # width in columns (1 … columns)
  - name: Printer
    icon: mdi:printer
    entity: switch.printer_plug
    value_entity: sensor.printer_plug_power  # small value pill top right
  - type: spacer
    title: Tools              # optional
  - name: Tools
    icon: mdi:tools
    navigation_path: /dashboard-tools/0
    visible_users: [<user id>]  # see "User permissions"
    visible_mode: only          # only | except
    restricted_users: [<user id>]
    restricted_mode: view       # view only
```

A button with an `entity` but without `navigation_path` opens the entity's more-info dialog.

**Width:** `span` lets a button cover several columns (e.g. 4 buttons in 3 columns: three in the first row, one across the whole second row).

**Placeholder:** `type: placeholder` (editor: *Add placeholder*) is an empty area the size of a button – no frame, no content, no action; it can be moved like the other entries and can also span columns.

**Defaults from the entity:** without an own icon or name a button shows the entity's icon and name.
**Value top right:** `value_entity` shows a small pill with a measured value, e.g. power in W or current in A. When you pick a switch in the editor, the power (or current) sensor of the same device is filled in automatically. Switches and lights without an own state list turn their icon yellow when on.

**Actions:** `tap_action` and `hold_action` (long press, 0.5 s) can be `navigate` (default for tap if a target is set), `toggle`, `more-info` or `none`. *Toggle* depends on the entity: alarm panels arm in `alarm_mode` (away, home, night, vacation, custom_bypass) when disarmed and disarm otherwise, locks lock/unlock, covers toggle, scenes and scripts run, buttons are pressed, everything else uses `homeassistant.toggle`. `confirm` asks before switching (default: yes for alarm panels and locks). If an alarm panel or lock needs a code, the Home Assistant keypad dialog opens instead – codes are never stored in the card.

**Icon color by state:** every button with an entity can color its *icon* by state (the text keeps the day/night color), optionally **blinking** with an adjustable interval:

```yaml
  - name: Alarm
    icon: mdi:shield
    entity: alarm_control_panel.alarmo
    state_colors:
      - { state: triggered, color: "#f87171", blink: true, speed: 0.6 }
      - { state: pending, color: "#fbbf24", blink: true, speed: 1 }
      - { state: "armed_*", color: "#4ade80" }
```

Card option *Color indicators (binary sensors) yellow when on* (`binary_on_color: true`, off by default, also on Glass Button and inherited by sections): binary sensors without their own list get the same yellow "on" color as switches and lights, e.g. a window that is open or motion that is detected.

Card option *Value display* (`value_pill`, only for the button type "Tile – icon on top, value top right", also on Glass Button and inherited by sections): `text` (default) shows only the value, without a pill; `corner` shows the value in a smaller pill tucked into the corner and moves the icon and name down a little so the ring is not covered; `pill` keeps the previous pill over the icon.

Button settings in the editor (Glass Grid items and Glass Button) are split into numbered sections that start collapsed: Function, Appearance (now including the state colors), Value, Ring, History, Permissions (who sees it / who may operate it, with a short summary in the header) and, at the bottom, Warnings (when available).

More warnings (section Warnings, all off until a limit is set; same shimmering ring as frost/mold in their own color, optional blinking icon): CO₂ from X ppm (`co2_above`, amber), consumption from X W (`power_above`, red), open longer than X minutes for door/window contacts and covers (`open_minutes`, orange), battery at or below X % (`battery_below`, light red; the device's battery sensor is found automatically or set with `battery_entity`) and unavailable (`warn_unavailable`, grey).

Accessibility (no visual change): tiles that do something are buttons for screen readers and the keyboard (Tab to reach, Enter/Space = tap, Shift+Enter = hold, focus ring only when using the keyboard, focus kept when the tile updates); every tile reads its name, state, value and warning. Animations stop when the device asks for reduced motion. The camera and robot vacuum pop-ups are dialogs, take the focus when opened, close with Esc and give the focus back. In the editor the item rows open with Enter/Space and the move/duplicate/remove buttons have names.

The first matching row wins; `*` at the end matches every state starting like that. Without own rows an `alarm_control_panel` uses exactly the rules above (plus `arming` in yellow).

---

## Button types, rings and warnings (Glass Grid and Glass Button)

Both cards offer the same options. The editor follows the work steps **1. Function → 2. Appearance → 3. Value → 4. Ring → 5. History → 6. Warnings** and only shows what fits the chosen value.

**Button type** (`value_position`):

| Value | Name | Layout |
|---|---|---|
| `top` | Tile | icon on top, value top right |
| `ring` | Badge | value as a glass badge on the icon |
| `bottom` | Tile with subtitle | value below the name |
| `big` | Display | large value next to the icon |
| `side` | Row | name and value next to the icon |

**Alignment** (`align`): `center`, `left` or `right`.

Per button:

- `value_entity` – a measured value (temperature, humidity, power …). Picking a switch suggests the power sensor of the same device.
- `show_name` / `big_icon` (`hide_name: true` hides the name); without an own icon or name the entity's icon and name are used.
- **Function**: `tap_action` / `hold_action` – `navigate` (dashboard or link, `navigation_path`), `toggle` (switch the entity), `more-info` or `none`.
- **Ring as gauge** (`gauge: true`): the ring fills up to the value. `gauge_mode`: `auto` (default – temperature, humidity or energy scale chosen from the value), `single`, `scale` (felt temperature: blue … dark red, below zero counter-clockwise towards white), `humidity` (dry – ideal – humid), `power` (green … dark red). Range: `gauge_min` / `gauge_max` (automatic: °C −20…40, % 0…100, W 0…1000). `gauge_night: true` uses the night color at night.
- **History graph** (`graph: true`): a graph of the value at the bottom of the button. `graph_hours`: 1, 6, 12, 24, 48, 168 (week) or 720 (month); longer periods use the long-term statistics. `graph_color`: `single` (icon color, light blue by default) or `scale` (same color scale as the ring).
- **Frost warning** (temperature, `frost_below`, e.g. 4) and **mold warning** (humidity, `mold_above`, e.g. 70): the ring turns ice blue or violet up to the value and gently shimmers. With `warn_blink: true` the warning icon blinks in the center for 3 s whenever the card comes into view. Switch off per warning with `frost_hide` / `mold_hide`.

- `show_value` (`hide_value: true`) hides the value (ring and graph only); `spin` lets the icon rotate while on (automatic for fans).
- `room_type` for humidity: `living`, `bath`, `cellar`, `garage_heated`, `garage`, `outdoor` – sets the ideal range of the humidity scale and the mold limit.
- `graph_color: range` stretches the matching color scale over the shown range.

Glass Grid additionally has `span` (width in columns), placeholders and spacers; a spacer can be a **category** with text and icon (`spacer_style: left`) and has `space_above` / `space_below` (px). Two more entry types: **clock · weather · waste** (`type: window`, the Glass Window content without its own frame) and **section** (`type: group` with its own `value_position`, `columns`, `items` …) to mix button types in one card.

### Embedding other cards

Any Home Assistant card (camera stream, thermostat, cards from other integrations) can sit inside a Glass Grid with **Embed card**. Pick the card type and set it up in the regular Home Assistant card editor (code view for cards without one). Options:

- **Size**: full width (default) or **like a button** – the card then fills one tile (with *Width* in columns), cropped to the centre.
- **Keep the card's own frame**: off by default, so the card blends into the tile card.
- **Cameras** (picture card with a camera): choose *Live stream* or *Still image*, and on tap either a *pop-up with the live image*, a *Glass pop-up with buttons* (talk if the camera supports two-way audio and the page is opened via https, sound, floodlight, siren with a second tap to confirm, a 15 s countdown and a tap to stop it again; the countdown is shown again if you reopen the pop-up, quick replies, full screen, details) or *go to a dashboard*. Buttons you don't need can be hidden with *Hide buttons*, their order changed by dragging in *Button order*, and their labels hidden. The option *Siren: first tap turns it off as a precaution* (off by default) sends an extra *off* on the first tap, for sirens that do not report their state.
- **Doorbells** (a camera whose device has a ring entity, e.g. Reolink *Visitor* or an event entity of class *doorbell*): the Glass pop-up gets a green *phone* button that starts talking with sound on, and a red *hang up* that ends both. After a ring the phone button blinks, and the camera tile shows a green pulsing frame with a bell and the time of the ring. Both can be switched off, the duration is adjustable (default 5 minutes), and the phone button can be hidden or moved like the others. The phone button can be normal, large in the middle of the button row, or large and centered below the row. Optionally the pop-up opens by itself when the dashboard is opened after a ring (once per ring). Option *Pinch to zoom the picture* (on by default): in the Glass pop-up the picture can be zoomed up to 5× with two fingers and moved with one finger while zoomed; double-tap resets it, the mouse wheel zooms on a computer. An optional *door opener* entity (lock, button, switch or script) adds a *Open door* button, by default with a second tap to confirm. A *picture quality* button switches between the camera's streams (Reolink: smooth = SD, HQ = HD, auto = adaptive); each device remembers the choice, and the chosen quality is shown briefly in the picture. *Full screen* uses the video's own full screen on iPhone, or fills the screen with the pop-up where neither is possible.

### Glass Vacuum (robot vacuum control)

`custom:glass-vacuum-card` controls one `vacuum` entity: state, battery, current phase and charge state, a clear error banner (operational error or low battery), buttons for start/resume, pause, stop, return to dock and locate, the cleaning-mode select as chips, and optional room buttons that call `vacuum.clean_area` with HA areas (second tap needed by default). Related entities are found on the robot's device automatically and can be set by hand. User permissions follow the shared standard (`visible_users`/`visible_mode`, `restricted_users` with `restricted_mode: view`).

The card can be embedded in Glass Grid like any card. Glass Grid buttons and Glass Button get the extra tap/hold action "Robot vacuum controls in a Glass pop-up" when their entity is a `vacuum`; the default action is unchanged.

```yaml
type: custom:glass-vacuum-card
entity: vacuum.robot
rooms: [kitchen, hallway]   # optional, HA area ids
buttons: [start, pause, stop, home, locate]   # optional, default all
```

### Camera preview (background images)

Without it, a camera tile stays empty until the camera has delivered a fresh image (over VPN or mobile data this can take a few seconds). Add the Glass Cards entry **Camera preview** (*Settings → Devices & services → Add integration → Glass Cards*), choose the cameras and an interval (default 60 s). Home Assistant then fetches a still image of these cameras in the background and keeps the last one, also across restarts.

Embedded cameras in Glass Grid show this image right away when the dashboard opens, with a small "As of HH:MM" label when it is older than 3 minutes, and fade it out as soon as the camera's own image or stream has loaded. The Glass pop-up uses it as a placeholder until the live stream runs. Option per camera: *Show the background image right away when opening* (on by default; it only has an effect if the camera is in a Camera preview entry).

Every fetch wakes the camera and uses the network. For battery cameras or remote sites choose a longer interval or a separate entry. If none of the cameras delivers an image for longer than the outage time, the usual [outage notice](#outage-notice) appears.

### Camera detection notifications

*Add integration → Glass Cards → Camera detection*: pick a camera, then choose which of its detections are reported (e.g. person, vehicle, pet, motion; person is preselected), which devices are notified, image, urgent, dashboard to open and the minimum gap (default 2 minutes). Optional conditions: only when nobody is home (zone *Home*), and only within a time window (also over midnight). You get a sensor *last detection* (time, attribute `detection` with the kind) and the usual connection sensor and outage notice. The options open with *Settings* or *Send test notification*.

### Waste pickup: switch the source

In the options of a waste entry the *source* can be changed (any sensor or calendar, e.g. Waste Collection Schedule or your own ICS file). The entity of the entry stays the same, so cards need no change.

### Waste pickup: keep the last dates

If the waste source delivers no dates (outage, provider error), *Keep the last known dates if the source fails* (on by default, in the options of the waste entry) keeps showing the dates read last until new ones arrive. They are saved, so they survive a restart. The sensor then has `stale: true`. Glass Window shows a small red dot at the top right of the waste part then (option *Red dot when saved instead of current dates are shown*, on by default).

### Doorbell notifications

*Settings → Devices & services → Add integration → Glass Cards → Doorbell*: pick the doorbell camera; the ring entity is found on the device. You get a sensor *Last ring* (the cards use it, so a ring is shown even if the dashboard was closed) and the usual *Connection* sensor and outage notice. The options open with a menu: *Settings* or *Send test notification* (right away, or in 15 seconds so you can switch the display off) or *Simulate a ring in 15 seconds* (notification, tile and pop-up as with a real ring). In the settings you choose which devices are notified (companion apps and other notify services), whether the camera image is attached, whether the notification is urgent (time-sensitive on iPhone, high priority on Android), which dashboard opens on tap, and the minimum gap between notifications. Everything can be switched off.

Option *These devices get a snapshot from the moment of the trigger instead of the live image* (empty by default, also for camera detection): for the devices chosen here Home Assistant takes a still image the moment the doorbell rings or a detection fires and attaches it, so a long-press on the notification shows who triggered it right away instead of the slower live image. All other devices keep getting the live image. If the camera does not deliver within 5 seconds, the notification is sent with the live image as before. The last 20 images per entry are kept for at most 7 days (only signed-in users with access to the camera can open them); they are removed with the entry. Option *These devices get the time with seconds* (empty by default): the chosen devices see e.g. 10:10:13 instead of 10:10 in the notification.

In the Glass Grid editor, an embedded camera has a section *Notifications* (admins only): it lists the doorbell and detection notifications of that camera (who gets them, snapshot or live image, seconds), opens the same settings dialog as under *Integrations* and can send a test notification. The settings stay in the integration entry and apply to the camera on every dashboard.

```yaml
- type: card
  card_size: button
  span: 1
  card:
    type: picture-entity
    entity: camera.front_door
    camera_view: live
    show_name: false
    show_state: false
```

## Glass Button

A single button as its own card, built on Glass Grid (same look, night color and alarm colors). The width is set in the card editor's *Layout* tab (default 6 of 12 columns, at least 3 so icon and name still fit).

```yaml
type: custom:glass-button-card
name: Holiday home
icon: mdi:home
navigation_path: /dashboard-holiday/0
button_height: 100
icon_size: 56
radius: 12
card_style: auto
night_mode: true
night_color: "#ff8c00"
```

In all editors the night color is a color swatch (opens a color picker) with its hex value next to it, so you can copy the value to another card.

### Colors: day, night and central

<img src="https://raw.githubusercontent.com/davidniemanndn-lgtm/glass_cards/main/docs/images/editor-colors.png" alt="Colors block in the card editor (German UI)" width="420">

Every editor has a **Colors** block: an optional **day color** (otherwise the HA theme color is used), the **night color** after sunset, each with a color swatch and its hex value. The integration creates the entity `sensor.glass_cards_design` (attributes `day_mode`, `day_color`, `night_mode`, `night_color`). Switch on **Use central colors** in any Glass card and its color settings edit these central values instead of the card's own ones. The editor preview shows the new color right away; the central value changes when you **save** the card (Cancel discards it), and every card with the switch follows. Each change carries a timestamp, so an older card config never overwrites a newer central value. From automations you can use the service `glass_cards.set_night` (`day_mode`, `day_color`, `night_mode`, `night_color`).

---

## User permissions

Glass Grid buttons, Glass Button and the waste part of Glass Window use the same permission model. In the card editor every area has the sections **Who can see it** and **Who can operate it**, with a checklist of Home Assistant users (Home Assistant's internal system accounts are left out) and a summary such as *Visible to 2 of 5 users*. No selection = all users.

| Area | Option | Key |
| --- | --- | --- |
| Who can see it | Everyone (default) | – |
| | Only selected users | `visible_users` + `visible_mode: only` |
| | Everyone except selected users | `visible_users` + `visible_mode: except` |
| Who can operate it | Everyone who can see it (default) | – |
| | Restricted users – view only | `restricted_users` + `restricted_mode: view` |

The waste part of Glass Window uses the prefix `waste_` (`waste_visible_users`, `waste_visible_mode`). *View only* (`restricted_mode: view`, the only level Glass Cards offers) keeps everything visible but blocks taps, toggles and detail dialogs. Admins always see everything in the editor preview (hidden parts are dimmed). Older keys (`users`, `waste_users`, `view_only_users`) are still read and converted when the card is saved in the editor.

> **This is a display setting, not access protection.** The cards only hide or lock things in the dashboard. A signed-in Home Assistant user can still see and operate the same entities elsewhere (other dashboards, the entity list, voice assistants, the API). Do not rely on these options to secure locks, alarm systems or cameras.

---

## Languages

Setup, options, entity and service names as well as the card editors and card texts are available in **English** and **German** (following the user's Home Assistant language; other languages fall back to English). Weather conditions use Home Assistant's own translations; waste type names come from Waste Collection Schedule as they are.

---

## History

This repository was called `waste_pickup` up to release 2026.12.7 (domain `waste_pickup`, card `custom:waste-pickup-card`). From 2026.12.8 on it is **Glass Cards** (domain `glass_cards`). To move over: remove the old *Waste Pickup* integration, install Glass Cards, add a waste pickup source again and change the card type to `custom:glass-window-card`.

From 2026.12.26 on the clock/weather/waste card is called **Glass Window** (`custom:glass-window-card`); the former type `custom:glass-glance-card` keeps working.

## License

MIT

The weather icons are the SVG icons of the Home Assistant weather card, taken from the [Home Assistant frontend](https://github.com/home-assistant/frontend) (`src/data/weather.ts`, Apache License 2.0). Their colors follow the same theme variables (`--weather-icon-sun-color`, `--weather-icon-cloud-front-color`, …).

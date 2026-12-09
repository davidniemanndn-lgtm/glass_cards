/*
 * Waste Pickup Card – Wetter und Müllabfuhr in einer Karte.
 * Oben das aktuelle Wetter, darunter die nächste Leerung groß und weitere Leerungen klein daneben.
 * Beide Teile lassen sich im Editor ein- und ausblenden; der Müllteil auch nur für bestimmte Benutzer.
 * Prism-Look (Glas + Neumorphismus) wie die übrigen Karten von davidniemanndn-lgtm.
 * Daten: Sensor „Nächste Leerung“ der Integration waste_pickup
 * (oder direkt ein Sensor von Waste Collection Schedule mit Terminen als Attribute).
 */
(() => {
  const VERSION = "2026.12.0";
  const CARD = "waste-pickup-card";

  const DEFAULT_TYPES = [
    { match: "papier, paper", icon: "mdi:package-variant", color: "blue" },
    { match: "gelb, verpackung, wertstoff, recycl", icon: "mdi:recycle", color: "amber" },
    { match: "bio, organic", icon: "mdi:leaf", color: "green" },
    { match: "rest, general, residual", icon: "mdi:trash-can", color: "grey" },
  ];
  const FALLBACK = { icon: "mdi:trash-can", color: "grey" };

  const DEFAULTS = {
    show_weather: true, show_waste: true, days: 14, count: 2,
    card_style: "prism_auto", height: 0, radius: 12, show_date: true,
  };

  // Farbnamen (wie im Farbwähler von HA) → Prism-Töne
  const PALETTE = {
    blue: "#38bdf8", "light-blue": "#7dd3fc", cyan: "#22d3ee", teal: "#2dd4bf", green: "#4ade80",
    "light-green": "#86efac", lime: "#a3e635", yellow: "#facc15", amber: "#fbbf24", orange: "#fb923c",
    "deep-orange": "#f97316", red: "#f87171", pink: "#f472b6", purple: "#c084fc", "deep-purple": "#a78bfa",
    indigo: "#818cf8", brown: "#b08968", grey: "#a1a1aa", "blue-grey": "#94a3b8", black: "#52525b", white: "#f4f4f5",
  };
  const colorOf = (c) => {
    if (!c) return PALETTE.grey;
    if (Array.isArray(c)) return `rgb(${c.join(",")})`;
    if (PALETTE[c]) return PALETTE[c];
    if (/^(#|rgb|hsl|var\()/.test(c)) return c;
    return `var(--${c}-color, ${PALETTE.grey})`;
  };

  // Wetterzustand → Symbol und Farbe
  const WEATHER = {
    "clear-night": ["mdi:weather-night", "#c4b5fd"],
    cloudy: ["mdi:weather-cloudy", "#a1a1aa"],
    exceptional: ["mdi:alert-circle-outline", "#f87171"],
    fog: ["mdi:weather-fog", "#a1a1aa"],
    hail: ["mdi:weather-hail", "#7dd3fc"],
    lightning: ["mdi:weather-lightning", "#facc15"],
    "lightning-rainy": ["mdi:weather-lightning-rainy", "#facc15"],
    partlycloudy: ["mdi:weather-partly-cloudy", "#fbbf24"],
    pouring: ["mdi:weather-pouring", "#38bdf8"],
    rainy: ["mdi:weather-rainy", "#38bdf8"],
    snowy: ["mdi:weather-snowy", "#e0f2fe"],
    "snowy-rainy": ["mdi:weather-snowy-rainy", "#7dd3fc"],
    sunny: ["mdi:weather-sunny", "#fbbf24"],
    windy: ["mdi:weather-windy", "#94a3b8"],
    "windy-variant": ["mdi:weather-windy-variant", "#94a3b8"],
  };

  const T = {
    de: {
      none: "Keine Leerung geplant", unavailable: "nicht verfügbar", noentity: "Bitte im Editor eine Entität wählen",
      days: (n) => ({ 0: "heute", 1: "morgen", 2: "in zwei Tagen" })[n] ?? `in ${n} Tagen`,
    },
    en: {
      none: "No pickup scheduled", unavailable: "unavailable", noentity: "Please pick an entity in the editor",
      days: (n) => ({ 0: "today", 1: "tomorrow" })[n] ?? `in ${n} days`,
    },
  };
  const isDe = (hass) => (hass?.locale?.language || hass?.language || "de").startsWith("de");
  const tr = (hass) => (isDe(hass) ? T.de : T.en);

  const isLight = (style, hass) =>
    style === "prism_light" || ((style || "prism_auto") === "prism_auto" && hass?.themes?.darkMode === false);

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const todayIso = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const daysUntil = (iso) => Math.round((new Date(`${iso}T12:00:00`) - new Date(`${todayIso()}T12:00:00`)) / 86400000);

  /** „Altpapier, Bioabfall“ → zwei Einträge; Kommas in Klammern bleiben. */
  const splitTypes = (text) => {
    const out = []; let depth = 0; let cur = "";
    for (const ch of String(text)) {
      if ("([".includes(ch)) depth++;
      else if (")]".includes(ch)) depth = Math.max(0, depth - 1);
      if (ch === "," && depth === 0) { out.push(cur); cur = ""; } else cur += ch;
    }
    out.push(cur);
    return out.map((s) => s.trim()).filter(Boolean);
  };

  /** Liste [{date, days, type}] aus dem eigenen Sensor oder direkt aus Waste Collection Schedule. */
  const readItems = (stateObj) => {
    const a = stateObj?.attributes || {};
    const today = todayIso();
    let out;
    if (Array.isArray(a.upcoming)) out = a.upcoming.map((i) => ({ ...i }));
    else {
      out = [];
      for (const [k, v] of Object.entries(a)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(k)) splitTypes(v).forEach((t) => out.push({ date: k, type: t }));
      }
      out.sort((x, y) => x.date.localeCompare(y.date));
    }
    // Tage immer selbst zählen: stimmt auch, wenn der Sensor erst nach Mitternacht aktualisiert
    return out.filter((i) => i.date >= today).map((i) => ({ ...i, days: daysUntil(i.date) }));
  };

  const styleFor = (type, types) => {
    const low = String(type).toLowerCase();
    for (const t of types) {
      const words = String(t.match || "").split(",").map((w) => w.trim().toLowerCase()).filter(Boolean);
      if (words.some((w) => low.includes(w))) {
        return { icon: t.icon || FALLBACK.icon, color: colorOf(t.color || FALLBACK.color), name: t.name || type };
      }
    }
    return { icon: FALLBACK.icon, color: colorOf(FALLBACK.color), name: type };
  };

  const wasteVisible = (c, hass) =>
    c.show_waste !== false && (!Array.isArray(c.waste_users) || !c.waste_users.length || c.waste_users.includes(hass?.user?.id));

  const CSS = `
    :host { display: block; }
    ha-card.card {
      --pz-text: #f4f4f5;
      --pz-muted: #a1a1aa;
      --pz-surface: linear-gradient(145deg, rgba(255, 255, 255, 0.07), rgba(255, 255, 255, 0.015));
      --pz-raised: 5px 5px 12px rgba(0, 0, 0, 0.45), -3px -3px 9px rgba(255, 255, 255, 0.045);
      --pz-inset-bg: rgba(0, 0, 0, 0.22);
      --pz-inset: inset 3px 3px 8px rgba(0, 0, 0, 0.5), inset -2px -2px 6px rgba(255, 255, 255, 0.045);
      --pz-ring: rgba(255, 255, 255, 0.09);
      --pz-base: var(--ha-card-background, var(--card-background-color, #1c1c1e));
      position: relative; box-sizing: border-box; overflow: hidden;
      display: flex; flex-direction: column; justify-content: center; padding: 0 16px;
      color: var(--pz-text); font-family: var(--ha-font-family-body, Roboto, system-ui, sans-serif);
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.055), rgba(255, 255, 255, 0.015) 45%, rgba(0, 0, 0, 0.12)), var(--pz-base);
      border: 1px solid var(--pz-ring);
      box-shadow: 0 24px 50px -22px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.07);
      backdrop-filter: blur(22px) saturate(140%); -webkit-backdrop-filter: blur(22px) saturate(140%);
      container-type: inline-size;
    }
    ha-card.card.light {
      --pz-text: #1e293b;
      --pz-muted: #64748b;
      --pz-surface: linear-gradient(145deg, #f6f8fb, #e9eef5);
      --pz-raised: 5px 5px 11px #c3ccd9, -5px -5px 11px #ffffff;
      --pz-inset-bg: #e6ebf2;
      --pz-inset: inset 3px 3px 7px #c8d0dc, inset -3px -3px 7px #ffffff;
      --pz-ring: rgba(255, 255, 255, 0.9);
      background:
        radial-gradient(120% 60% at 15% 0%, rgba(56, 189, 248, 0.12), transparent 60%),
        radial-gradient(120% 70% at 100% 100%, rgba(251, 146, 60, 0.08), transparent 60%),
        linear-gradient(160deg, rgba(248, 250, 252, 0.94), rgba(226, 232, 240, 0.94));
      box-shadow: 0 24px 50px -26px rgba(15, 23, 42, 0.35), inset 0 1px 0 #fff;
    }
    /* Farben je Teil; per card_mod überschreibbar (z. B. orange am Abend):
       --wp-weather-text/-icon/-muted für das Wetter, --wp-text/-icon/-muted für den Müll */
    .sec { display: flex; align-items: center; gap: 12px; width: 100%; min-width: 0; padding: 12px 0; box-sizing: border-box; }
    .sec.weather { --tc: var(--wp-weather-text, var(--pz-text)); --mc: var(--wp-weather-muted, var(--pz-muted)); --ic: var(--wp-weather-icon, var(--c)); cursor: pointer; }
    .sec.waste { --tc: var(--wp-text, var(--pz-text)); --mc: var(--wp-muted, var(--pz-muted)); --ic: var(--wp-icon, var(--c)); }
    .sep { height: 1px; background: linear-gradient(90deg, transparent, var(--pz-ring) 15%, var(--pz-ring) 85%, transparent); }
    ha-card.card:not(.light) .sep { background: linear-gradient(90deg, transparent, rgba(255,255,255,.08) 15%, rgba(255,255,255,.08) 85%, transparent); }
    ha-card.card.light .sep { background: linear-gradient(90deg, transparent, #cbd5e1 15%, #cbd5e1 85%, transparent); }
    .main { display: flex; align-items: center; gap: 14px; flex: 1 1 auto; min-width: 0; color: var(--tc); }
    .ic {
      flex: 0 0 auto; width: 46px; height: 46px; border-radius: 50%; box-sizing: border-box;
      display: flex; align-items: center; justify-content: center;
      color: var(--ic); background: var(--pz-inset-bg);
      box-shadow: var(--pz-inset), 0 0 0 1.5px color-mix(in srgb, var(--ic) 60%, transparent);
    }
    .ic ha-icon { --mdc-icon-size: 26px; filter: drop-shadow(0 0 6px color-mix(in srgb, var(--ic) 80%, transparent)); }
    .txt { min-width: 0; }
    .big { font-size: 22px; font-weight: 500; line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sub { font-size: 13px; color: var(--mc); margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .side { flex: 0 0 auto; text-align: right; color: var(--tc); }
    .side .big { font-size: 22px; }
    .side .sub { display: flex; align-items: center; justify-content: flex-end; gap: 2px; }
    .side .sub ha-icon { --mdc-icon-size: 14px; }
    .more {
      flex: 0 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 4px;
      padding: 6px 10px; border-radius: 14px; background: var(--pz-inset-bg); box-shadow: var(--pz-inset);
    }
    .row { --ic: var(--wp-icon, var(--c)); display: flex; align-items: center; gap: 6px; font-size: 12.5px; line-height: 1.2; white-space: nowrap; min-width: 0; color: var(--tc); }
    .row ha-icon { --mdc-icon-size: 16px; flex: 0 0 auto; color: var(--ic); }
    .row .n { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
    .row .d { color: var(--mc); flex: 0 0 auto; }
    @container (max-width: 440px) {
      .big, .side .big { font-size: 18px; }
      .sec.waste .sub { display: none; }
      .main { gap: 10px; }
      .ic { width: 40px; height: 40px; }
      .ic ha-icon { --mdc-icon-size: 22px; }
      /* schmal (Handy): weitere Leerungen als Zeile unter der großen Anzeige */
      .sec.waste { flex-wrap: wrap; row-gap: 8px; }
      .sec.waste .more { flex: 1 1 100%; flex-direction: row; flex-wrap: wrap; justify-content: space-around; gap: 4px 12px; padding: 5px 10px; }
      .row { font-size: 12px; }
    }
  `;

  class WastePickupCard extends HTMLElement {
    static getConfigElement() { return document.createElement(`${CARD}-editor`); }

    static getStubConfig(hass) {
      const ids = Object.keys(hass?.states || {});
      const own = ids.find((id) => id.startsWith("sensor.") && hass.states[id].attributes?.waste_pickup);
      return {
        weather_entity: ids.find((id) => id.startsWith("weather.")) || "",
        entity: own || ids.find((id) => id.startsWith("sensor.") && /m(ü|ue|u)ll|waste/.test(id)) || "",
        ...DEFAULTS,
      };
    }

    setConfig(config) {
      if (!config) throw new Error("Invalid configuration");
      this._config = { ...DEFAULTS, ...config };
      this._last = null;
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      const c = this._config || {};
      const w = hass.states[c.weather_entity];
      const s = hass.states[c.entity];
      const key = [w?.last_updated, s?.last_updated, hass.themes?.darkMode, hass.locale?.language, hass.user?.id, todayIso()].join("|");
      if (key !== this._last) { this._last = key; this._render(); }
    }

    getCardSize() {
      const c = this._config || {};
      return (c.show_weather !== false ? 1 : 0) + (wasteVisible(c, this._hass) ? 1 : 0) || 1;
    }
    getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

    _weatherHtml() {
      const c = this._config;
      const t = tr(this._hass);
      const st = this._hass.states[c.weather_entity];
      if (!st) {
        return `<div class="sec weather" style="--c:${PALETTE.grey}"><div class="main"><div class="ic"><ha-icon icon="mdi:weather-cloudy-alert"></ha-icon></div>
          <div class="txt"><div class="big">${esc(c.weather_entity ? `${c.weather_entity}: ${t.unavailable}` : t.noentity)}</div></div></div></div>`;
      }
      const [icon, color] = WEATHER[st.state] || ["mdi:weather-cloudy", PALETTE.grey];
      const a = st.attributes;
      const cond = this._hass.formatEntityState ? this._hass.formatEntityState(st) : st.state;
      const name = c.weather_name || a.friendly_name || "";
      const temp = a.temperature !== undefined && a.temperature !== null
        ? (this._hass.formatEntityAttributeValue ? this._hass.formatEntityAttributeValue(st, "temperature") : `${a.temperature} ${a.temperature_unit || "°C"}`)
        : "";
      const hum = a.humidity !== undefined && a.humidity !== null ? `${Math.round(a.humidity)} %` : "";
      return `<div class="sec weather" data-more="${esc(c.weather_entity)}" style="--c:${color}">
          <div class="main"><div class="ic"><ha-icon icon="${icon}"></ha-icon></div>
            <div class="txt"><div class="big">${esc(cond)}</div>${name ? `<div class="sub">${esc(name)}</div>` : ""}</div></div>
          <div class="side"><div class="big">${esc(temp)}</div>${hum ? `<div class="sub"><ha-icon icon="mdi:water-percent"></ha-icon>${esc(hum)}</div>` : ""}</div>
        </div>`;
    }

    _wasteHtml() {
      const c = this._config;
      const t = tr(this._hass);
      const types = Array.isArray(c.types) && c.types.length ? c.types : DEFAULT_TYPES;
      const st = this._hass.states[c.entity];
      const days = Number(c.days) || DEFAULTS.days;
      const count = Math.max(0, Number(c.count ?? DEFAULTS.count));
      const items = st ? readItems(st) : [];
      const first = items[0];
      const rest = items.slice(1).filter((i) => i.days <= days).slice(0, count);
      const lang = this._hass.locale?.language || "de";
      if (!first) {
        const msg = !c.entity ? t.noentity : st && st.state !== "unavailable" ? t.none : `${c.entity}: ${t.unavailable}`;
        return `<div class="sec waste" style="--c:${PALETTE.grey}"><div class="main"><div class="ic"><ha-icon icon="mdi:trash-can-outline"></ha-icon></div>
          <div class="txt"><div class="big">${esc(msg)}</div></div></div></div>`;
      }
      const s = styleFor(first.type, types);
      const date = new Date(`${first.date}T12:00:00`).toLocaleDateString(lang, { weekday: "short", day: "2-digit", month: "2-digit" });
      return `<div class="sec waste" style="--c:${s.color}">
          <div class="main">
            <div class="ic"><ha-icon icon="${esc(s.icon)}"></ha-icon></div>
            <div class="txt">
              <div class="big" title="${esc(first.type)}">${esc(s.name)} ${esc(t.days(first.days))}</div>
              ${c.show_date !== false ? `<div class="sub">${esc(date)}</div>` : ""}
            </div>
          </div>
          ${rest.length ? `<div class="more">${rest.map((i) => {
            const rs = styleFor(i.type, types);
            return `<div class="row" style="--c:${rs.color}" title="${esc(i.type)}"><ha-icon icon="${esc(rs.icon)}"></ha-icon><span class="n">${esc(rs.name)}</span><span class="d">${esc(t.days(i.days))}</span></div>`;
          }).join("")}</div>` : ""}
        </div>`;
    }

    _render() {
      if (!this._config || !this._hass) return;
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      const c = this._config;
      const parts = [];
      if (c.show_weather !== false) parts.push(this._weatherHtml());
      if (wasteVisible(c, this._hass)) parts.push(this._wasteHtml());
      // Nichts sichtbar (z. B. Müll nur für andere Benutzer): Karte ausblenden, außer im Editor
      const editing = !!this.closest?.("hui-card-preview") || this.preview;
      this.style.display = parts.length || editing ? "" : "none";

      const h = Number(c.height) > 0 ? `min-height:${Number(c.height)}px;` : "";
      const r = c.radius !== undefined && c.radius !== null && c.radius !== "" ? `border-radius:${Number(c.radius)}px;` : "";
      const cls = `card${isLight(c.card_style, this._hass) ? " light" : ""}`;
      this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card class="${cls}" style="${h}${r}">${parts.join('<div class="sep"></div>')}</ha-card>`;
      this.shadowRoot.querySelectorAll("[data-more]").forEach((el) =>
        el.addEventListener("click", () => this.dispatchEvent(new CustomEvent("hass-more-info", {
          detail: { entityId: el.dataset.more }, bubbles: true, composed: true,
        }))));
    }
  }

  /* ---------- Grafischer Editor ---------- */
  const EL = {
    de: {
      sec_weather: "Wetter", sec_waste: "Müllabfuhr", sec_look: "Darstellung",
      show_weather: "Wetter anzeigen", weather_entity: "Wetter-Entität", weather_name: "Ortsname (optional, sonst Name der Entität)",
      show_waste: "Müllabfuhr anzeigen", entity: "Müll-Entität (Waste Pickup oder Waste Collection Schedule)",
      waste_users: "Müllabfuhr nur für diese Benutzer (leer = alle)",
      days: "Zeitraum (Tage)", count: "Anzahl weitere Leerungen",
      card_style: "Design", height: "Mindesthöhe (px, 0 = automatisch)", radius: "Eckenradius (px)", show_date: "Datum der nächsten Leerung anzeigen",
      match: "Erkennen an (Stichwörter, kommagetrennt)", name: "Anzeigename (optional)", icon: "Symbol", color: "Farbe",
      types: "Abfallarten", add: "Abfallart hinzufügen", reset: "Standard wiederherstellen",
      hint: "Die erste passende Zeile gilt. Groß-/Kleinschreibung egal.",
      styles: [["prism_auto", "Prism automatisch (hell/dunkel wie HA)"], ["prism", "Prism dunkel"], ["prism_light", "Prism hell"]],
    },
    en: {
      sec_weather: "Weather", sec_waste: "Waste pickup", sec_look: "Appearance",
      show_weather: "Show weather", weather_entity: "Weather entity", weather_name: "Location name (optional, else entity name)",
      show_waste: "Show waste pickup", entity: "Waste entity (Waste Pickup or Waste Collection Schedule)",
      waste_users: "Waste pickup only for these users (empty = everyone)",
      days: "Window (days)", count: "Number of further pickups",
      card_style: "Style", height: "Minimum height (px, 0 = auto)", radius: "Corner radius (px)", show_date: "Show date of next pickup",
      match: "Match (keywords, comma separated)", name: "Display name (optional)", icon: "Icon", color: "Color",
      types: "Waste types", add: "Add waste type", reset: "Restore defaults",
      hint: "The first matching row wins. Case does not matter.",
      styles: [["prism_auto", "Prism auto (light/dark like HA)"], ["prism", "Prism dark"], ["prism_light", "Prism light"]],
    },
  };

  class WastePickupCardEditor extends HTMLElement {
    setConfig(config) {
      this._config = { ...DEFAULTS, ...config };
      if (!Array.isArray(this._config.types) || !this._config.types.length) this._config.types = DEFAULT_TYPES.map((x) => ({ ...x }));
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this.shadowRoot?.querySelectorAll("ha-form").forEach((f) => { f.hass = hass; });
      if (!this._users && hass?.user?.is_admin) {
        this._users = [];
        hass.callWS({ type: "config/auth/list" }).then((list) => {
          this._users = list.filter((u) => !u.system_generated && u.is_active !== false).map((u) => ({ value: u.id, label: u.name }));
          this._built = false;
          this._render();
        }).catch(() => {});
      }
      if (!this._built) this._render();
    }

    get _l() { return isDe(this._hass) ? EL.de : EL.en; }

    _mainSchema() {
      const l = this._l;
      const users = [...(this._users || [])];
      (this._config.waste_users || []).forEach((id) => { if (!users.some((u) => u.value === id)) users.push({ value: id, label: id }); });
      return [
        { type: "expandable", name: "", title: l.sec_weather, flatten: true, expanded: true, schema: [
          { name: "show_weather", selector: { boolean: {} } },
          { name: "weather_entity", selector: { entity: { domain: "weather" } } },
          { name: "weather_name", selector: { text: {} } },
        ] },
        { type: "expandable", name: "", title: l.sec_waste, flatten: true, expanded: true, schema: [
          { name: "show_waste", selector: { boolean: {} } },
          { name: "entity", selector: { entity: { filter: [{ integration: "waste_pickup" }, { integration: "waste_collection_schedule", domain: "sensor" }] } } },
          { name: "waste_users", selector: { select: { multiple: true, mode: "list", options: users } } },
          { type: "grid", name: "", schema: [
            { name: "days", selector: { number: { min: 1, max: 90, step: 1, mode: "box" } } },
            { name: "count", selector: { number: { min: 0, max: 6, step: 1, mode: "box" } } },
          ] },
          { name: "show_date", selector: { boolean: {} } },
        ] },
        { type: "expandable", name: "", title: l.sec_look, flatten: true, schema: [
          { name: "card_style", selector: { select: { mode: "dropdown", options: l.styles.map(([value, label]) => ({ value, label })) } } },
          { type: "grid", name: "", schema: [
            { name: "height", selector: { number: { min: 0, max: 300, step: 1, mode: "box" } } },
            { name: "radius", selector: { number: { min: 0, max: 40, step: 1, mode: "box" } } },
          ] },
        ] },
      ];
    }

    _typeSchema() {
      return [
        { name: "match", selector: { text: {} } },
        { type: "grid", name: "", schema: [
          { name: "name", selector: { text: {} } },
          { name: "color", selector: { ui_color: {} } },
        ] },
        { name: "icon", selector: { icon: {} } },
      ];
    }

    _form(schema, data, onChange) {
      const f = document.createElement("ha-form");
      f.hass = this._hass;
      f.schema = schema;
      f.data = data;
      f.computeLabel = (s) => this._l[s.name] ?? s.name;
      f.addEventListener("value-changed", (e) => { e.stopPropagation(); onChange(e.detail.value); });
      return f;
    }

    _render() {
      if (!this._config || !this._hass) return;
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      const types = this._config.types;
      // Formulare behalten, solange sich nur Werte ändern (sonst springt der Fokus beim Tippen)
      if (this._built && this._rows === types.length) {
        this._main.data = this._config;
        this._typeForms.forEach((f, i) => { f.data = types[i]; });
        return;
      }
      this._built = true;
      this._rows = types.length;
      const l = this._l;
      const root = this.shadowRoot;
      root.innerHTML = `<style>
        .types { margin-top: 20px; }
        .head { font-weight: 500; margin-bottom: 4px; }
        .hint { color: var(--secondary-text-color); font-size: 12px; margin-bottom: 8px; }
        .type { border: 1px solid var(--divider-color); border-radius: 12px; padding: 8px 10px 10px; margin-bottom: 10px; }
        .bar { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
        .bar ha-icon.pv { --mdc-icon-size: 22px; }
        .bar .sp { flex: 1; font-size: 13px; color: var(--secondary-text-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        button { font: inherit; cursor: pointer; border-radius: 10px; border: 1px solid var(--divider-color); background: none; color: var(--primary-text-color); padding: 6px 12px; }
        button[disabled] { opacity: .35; cursor: default; }
        button.ib { padding: 2px 6px; line-height: 0; }
        button.ib ha-icon { --mdc-icon-size: 18px; }
        .actions { display: flex; gap: 8px; flex-wrap: wrap; }
      </style><div class="main"></div><div class="types"><div class="head">${esc(l.types)}</div><div class="hint">${esc(l.hint)}</div><div class="list"></div>
      <div class="actions"><button class="add"><ha-icon icon="mdi:plus" style="--mdc-icon-size:18px"></ha-icon> ${esc(l.add)}</button><button class="reset">${esc(l.reset)}</button></div></div>`;

      this._main = this._form(this._mainSchema(), this._config, (v) => this._update({ ...v, types: this._config.types }));
      root.querySelector(".main").appendChild(this._main);

      const list = root.querySelector(".list");
      this._typeForms = types.map((tp, i) => {
        const box = document.createElement("div");
        box.className = "type";
        box.innerHTML = `<div class="bar"><ha-icon class="pv" icon="${esc(tp.icon || FALLBACK.icon)}" style="color:${colorOf(tp.color)}"></ha-icon>
          <span class="sp">${esc(tp.name || tp.match || "")}</span>
          <button class="ib" data-a="up" ${i === 0 ? "disabled" : ""}><ha-icon icon="mdi:arrow-up"></ha-icon></button>
          <button class="ib" data-a="down" ${i === types.length - 1 ? "disabled" : ""}><ha-icon icon="mdi:arrow-down"></ha-icon></button>
          <button class="ib" data-a="del"><ha-icon icon="mdi:delete-outline"></ha-icon></button></div>`;
        box.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => this._move(i, b.dataset.a)));
        const f = this._form(this._typeSchema(), tp, (v) => {
          const next = this._config.types.map((x, j) => (j === i ? v : x));
          box.querySelector(".pv").setAttribute("icon", v.icon || FALLBACK.icon);
          box.querySelector(".pv").style.color = colorOf(v.color);
          box.querySelector(".sp").textContent = v.name || v.match || "";
          this._update({ ...this._config, types: next });
        });
        box.appendChild(f);
        list.appendChild(box);
        return f;
      });
      root.querySelector(".add").addEventListener("click", () =>
        this._update({ ...this._config, types: [...this._config.types, { match: "", icon: FALLBACK.icon, color: FALLBACK.color }] }));
      root.querySelector(".reset").addEventListener("click", () => {
        this._built = false;
        this._update({ ...this._config, types: DEFAULT_TYPES.map((x) => ({ ...x })) });
      });
    }

    _move(i, a) {
      const types = [...this._config.types];
      if (a === "del") types.splice(i, 1);
      else {
        const j = a === "up" ? i - 1 : i + 1;
        if (j < 0 || j >= types.length) return;
        [types[i], types[j]] = [types[j], types[i]];
      }
      this._built = false; // Reihenfolge geändert → neu aufbauen
      this._update({ ...this._config, types });
    }

    _update(config) {
      this._config = config;
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      this._render();
    }
  }

  if (!customElements.get(CARD)) customElements.define(CARD, WastePickupCard);
  if (!customElements.get(`${CARD}-editor`)) customElements.define(`${CARD}-editor`, WastePickupCardEditor);
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === CARD)) {
    window.customCards.push({
      type: CARD, name: "Waste Pickup", preview: true,
      description: "Wetter und Müllabfuhr in einer Karte: nächste Leerung groß, weitere klein daneben (Prism-Look)",
    });
  }
  console.info(`%c WASTE-PICKUP %c ${VERSION} `, "background:#4ade80;color:#052e16;border-radius:3px 0 0 3px", "background:#1e2024;color:#86efac;border-radius:0 3px 3px 0");
})();

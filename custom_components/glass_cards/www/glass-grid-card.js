/*
 * Glass Grid Card – Navigations-Buttons in einer gemeinsamen Karte im Glas-Look,
 * getrennt durch dezente Linien, mit horizontalen Trennern (Spacer).
 * Grafischer Editor: Buttons und Trenner anlegen, verschieben, löschen; Sichtbarkeit je Benutzer.
 */
(() => {
  const VERSION = "2026.12.14";
  const CARD = "glass-grid-card";

  const DEFAULTS = { columns: 2, button_height: 100, icon_size: 56, radius: 12, card_style: "auto", night_mode: true, night_color: "#ff8c00" };
  const toCss = (c) => (Array.isArray(c) ? `rgb(${c.join(",")})` : c);

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const isDe = (hass) => (hass?.locale?.language || hass?.language || "de").startsWith("de");
  const isLight = (style, hass) =>
    style === "light" || ((style || "auto") === "auto" && hass?.themes?.darkMode === false);

  const visible = (item, hass) => !Array.isArray(item.users) || !item.users.length || item.users.includes(hass?.user?.id);

  /** Farbe von Symbol/Text: Alarmanlage nach Zustand, sonst nachts (Sonne unter Horizont) die Nachtfarbe. */
  const colorFor = (item, c, hass) => {
    const st = item.entity ? hass.states[item.entity] : null;
    if (st && item.entity.startsWith("alarm_control_panel.")) {
      if (st.state === "triggered") return { icon: "#f87171", text: "#f87171" };
      if (st.state.startsWith("armed")) return { icon: "#4ade80", text: null };
    }
    const nm = nightOf(c, hass);
    if (nm.mode && hass.states["sun.sun"]?.state === "below_horizon") {
      const nc = toCss(nm.color);
      return { icon: nc, text: nc };
    }
    return { icon: null, text: null };
  };

  // Glas-Look wie „Liquid Glass“: spiegelnder Verlaufsrand, Lichtreflex folgt Maus/Finger
  const GLASS_CSS = `
    ha-card.card {
      border: 0; isolation: isolate;
      background:
        linear-gradient(180deg, rgba(255, 255, 255, 0.075), rgba(255, 255, 255, 0.04)),
        color-mix(in srgb, var(--pz-base) 70%, transparent);
      box-shadow: 0 24px 50px -22px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.10);
      backdrop-filter: blur(30px) saturate(180%); -webkit-backdrop-filter: blur(30px) saturate(180%);
    }
    ha-card.card::before {
      content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1px; pointer-events: none; z-index: 3;
      background:
        radial-gradient(170px circle at var(--mx, 50%) var(--my, -60%), rgba(255, 255, 255, var(--rim, 0)), transparent 70%),
        linear-gradient(160deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0.07) 30%, rgba(255, 255, 255, 0.05) 70%, rgba(255, 255, 255, 0.12));
      -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask-composite: exclude;
    }
    ha-card.card::after {
      content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 2;
      opacity: 0; transition: opacity 0.35s ease;
      background: radial-gradient(260px circle at var(--mx, 50%) var(--my, 50%), rgba(255, 255, 255, 0.06), transparent 65%);
    }
    ha-card.card.lit { --rim: 0.6; }
    ha-card.card.lit::after { opacity: 1; }
    ha-card.card.light::before {
      background:
        radial-gradient(170px circle at var(--mx, 50%) var(--my, -60%), rgba(255, 255, 255, var(--rim, 0)), transparent 70%),
        linear-gradient(135deg, #ffffff, rgba(255, 255, 255, 0.6) 30%, rgba(148, 163, 184, 0.3) 60%, rgba(255, 255, 255, 0.85));
    }
    ha-card.card.light::after { background: radial-gradient(260px circle at var(--mx, 50%) var(--my, 50%), rgba(255, 255, 255, 0.45), transparent 65%); }
  `;
  const glassLight = (card) => {
    if (!card) return;
    const at = (e) => {
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${Math.round(e.clientX - r.left)}px`);
      card.style.setProperty("--my", `${Math.round(e.clientY - r.top)}px`);
    };
    card.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { at(e); card.classList.add("lit"); } });
    card.addEventListener("pointerleave", () => card.classList.remove("lit"));
    card.addEventListener("pointerdown", (e) => {
      at(e); card.classList.add("lit");
      if (e.pointerType !== "mouse") { clearTimeout(card._glassT); card._glassT = setTimeout(() => card.classList.remove("lit"), 700); }
    });
  };

  // Farbwahl im Editor: Farbfeld (öffnet die Farbpalette) plus Hex-Wert zum Kopieren in andere Karten
  const toHex = (v) => {
    if (Array.isArray(v)) return `#${v.slice(0, 3).map((n) => Math.max(0, Math.min(255, Number(n) || 0)).toString(16).padStart(2, "0")).join("")}`;
    if (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)) return v.toLowerCase();
    if (typeof v === "string" && /^#[0-9a-f]{3}$/i.test(v)) return `#${v.slice(1).split("").map((x) => x + x).join("")}`.toLowerCase();
    return "#ff8c00";
  };
  const colorRow = (label, value, onChange) => {
    const row = document.createElement("div");
    row.className = "crow";
    row.innerHTML = `<style>
        .crow { display: flex; align-items: center; gap: 12px; margin: 8px 0 4px; }
        .crow .cl { flex: 1; font-size: 14px; color: var(--primary-text-color); }
        .crow input[type=color] { width: 52px; height: 36px; padding: 0; border: 1px solid var(--divider-color); border-radius: 10px; background: none; cursor: pointer; }
        .crow input[type=color]::-webkit-color-swatch-wrapper { padding: 3px; }
        .crow input[type=color]::-webkit-color-swatch { border: none; border-radius: 7px; }
        .crow input[type=color]::-moz-color-swatch { border: none; border-radius: 7px; }
        .crow input.hex { width: 96px; height: 36px; box-sizing: border-box; padding: 0 10px; border: 1px solid var(--divider-color); border-radius: 10px;
          background: var(--card-background-color); color: var(--primary-text-color); font-family: var(--code-font-family, monospace); font-size: 14px; }
        .crow input.hex.bad { border-color: var(--error-color, #db4437); }
      </style><span class="cl"></span><input type="color" title="Farbe wählen"><input type="text" class="hex" maxlength="7" spellcheck="false" title="Hex-Wert, z. B. #ff8c00">`;
    row.querySelector(".cl").textContent = label;
    const pick = row.querySelector("input[type=color]");
    const hex = row.querySelector("input.hex");
    row.setValue = (v) => {
      const h = toHex(v);
      const active = row.getRootNode().activeElement;
      if (active !== pick) pick.value = h;
      if (active !== hex) { hex.value = h; hex.classList.remove("bad"); }
    };
    pick.addEventListener("input", () => { hex.value = pick.value; hex.classList.remove("bad"); onChange(pick.value); });
    hex.addEventListener("input", () => {
      let v = hex.value.trim();
      if (v && v[0] !== "#") v = `#${v}`;
      if (/^#[0-9a-f]{6}$/i.test(v)) { hex.classList.remove("bad"); pick.value = v.toLowerCase(); onChange(v.toLowerCase()); }
      else hex.classList.add("bad");
    });
    row.setValue(value);
    return row;
  };

  // Zentrale Nachtfarbe: Entität „Design“ der Integration Glass Cards (Attribut glass_cards_design)
  let designId = null;
  const centralDesign = (hass) => {
    if (!hass?.states) return null;
    if (designId && hass.states[designId]) return hass.states[designId];
    const st = Object.values(hass.states).find((s) => s.attributes?.glass_cards_design);
    designId = st?.entity_id || null;
    return st || null;
  };
  /** Gültige Nachtfarbe einer Karte: zentral (wenn eingeschaltet und vorhanden) oder die eigene. */
  const nightOf = (c, hass) => {
    const d = c.night_central ? centralDesign(hass) : null;
    if (d) return { mode: d.attributes.night_mode !== false, color: d.attributes.night_color || "#ff8c00" };
    return { mode: !!c.night_mode, color: c.night_color || "#ff8c00" };
  };
  // Editor: Anzeige und Änderungen gehen an die zentrale Farbe, wenn „Zentrale Nachtfarbe verwenden“ an ist
  const nightSync = (ed) => {
    if (!ed._night || !ed._color) return;
    const d = ed._config.night_central ? centralDesign(ed._hass) : null;
    ed._night.data = d ? { ...ed._config, night_mode: d.attributes.night_mode !== false } : ed._config;
    ed._color.setValue(d ? d.attributes.night_color : ed._config.night_color);
  };
  const nightChange = (ed, v) => {
    if (!!v.night_central !== !!ed._config.night_central) {
      ed._update({ ...ed._config, night_central: !!v.night_central });
      nightSync(ed);
      return;
    }
    const d = ed._config.night_central ? centralDesign(ed._hass) : null;
    if (d) {
      const { night_mode, ...rest } = v;
      if (night_mode !== (d.attributes.night_mode !== false)) ed._hass.callService("glass_cards", "set_night", { night_mode: !!night_mode });
      ed._update({ ...ed._config, ...rest });
    } else {
      ed._update({ ...ed._config, ...v });
    }
  };
  const colorChange = (ed, hex) => {
    if (ed._config.night_central && centralDesign(ed._hass)) ed._hass.callService("glass_cards", "set_night", { night_color: hex });
    else ed._update({ ...ed._config, night_color: hex });
  };

  const NIGHT_SCHEMA = [
    { name: "night_central", selector: { boolean: {} } },
    { name: "night_mode", selector: { boolean: {} } },
  ];

  const CSS = `
    :host { display: block; }
    ha-card.card {
      --pz-text: #f4f4f5;
      --pz-muted: #a1a1aa;
      --pz-inset-bg: rgba(0, 0, 0, 0.22);
      --pz-line: rgba(255, 255, 255, 0.08);
      --pz-ring: rgba(255, 255, 255, 0.09);
      --pz-base: var(--ha-card-background, var(--card-background-color, #1c1c1e));
      position: relative; box-sizing: border-box; overflow: hidden; padding: 0;
      color: var(--pz-text); font-family: var(--ha-font-family-body, Roboto, system-ui, sans-serif);
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.055), rgba(255, 255, 255, 0.015) 45%, rgba(0, 0, 0, 0.12)), var(--pz-base);
      border: 1px solid var(--pz-ring);
      box-shadow: 0 24px 50px -22px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.07);
      backdrop-filter: blur(22px) saturate(140%); -webkit-backdrop-filter: blur(22px) saturate(140%);
    }
    ha-card.card.light {
      --pz-text: #1e293b;
      --pz-muted: #64748b;
      --pz-inset-bg: #e6ebf2;
      --pz-line: #cbd5e1;
      --pz-ring: rgba(255, 255, 255, 0.9);
      background:
        radial-gradient(120% 60% at 15% 0%, rgba(56, 189, 248, 0.12), transparent 60%),
        radial-gradient(120% 70% at 100% 100%, rgba(251, 146, 60, 0.08), transparent 60%),
        linear-gradient(160deg, rgba(248, 250, 252, 0.94), rgba(226, 232, 240, 0.94));
      box-shadow: 0 24px 50px -26px rgba(15, 23, 42, 0.35), inset 0 1px 0 #fff;
    }
    /* Linien: jede Zelle zeichnet rechts und unten eine Linie; die äußeren werden abgeschnitten */
    .grid { display: grid; gap: 0; margin: 0 -1px -1px 0; }
    .btn {
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
      box-sizing: border-box; padding: 8px; min-width: 0; cursor: pointer;
      box-shadow: inset -1px -1px 0 var(--pz-line);
      -webkit-tap-highlight-color: transparent; transition: background .15s;
    }
    @media (hover: hover) { .btn:hover { background: rgba(255, 255, 255, 0.05); box-shadow: inset -1px -1px 0 var(--pz-line), inset 0 0 0 1px rgba(255, 255, 255, 0.09); } }
    .btn:active { background: rgba(0, 0, 0, 0.18); }
    .btn ha-icon { --mdc-icon-size: var(--pb-icon, 56px); color: var(--bi, var(--pz-text)); }
    .btn .nm { font-size: 16px; font-weight: 500; color: var(--bt, var(--pz-text)); text-align: center;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
    /* horizontaler Trenner über die ganze Breite */
    /* feine Lichtlinie, an den Enden ausgeblendet; mit Titel: Text mittig zwischen zwei Linien */
    .spacer {
      grid-column: 1 / -1; display: flex; align-items: center; gap: 12px; box-sizing: border-box;
      min-height: 18px; padding: 0 6%;
      font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--pz-muted);
      --sp-line: rgba(255, 255, 255, 0.22);
    }
    ha-card.card.light .spacer { --sp-line: rgba(100, 116, 139, 0.4); }
    .spacer::before, .spacer::after { content: ""; flex: 1; height: 1px; }
    .spacer::before { background: linear-gradient(90deg, transparent, var(--sp-line)); }
    .spacer::after { background: linear-gradient(90deg, var(--sp-line), transparent); }
    .spacer:not(.titled) { gap: 0; }
    .spacer.titled { min-height: 32px; }
    /* Buttons direkt über einem Trenner ohne eigene untere Linie */
    .btn.nb { box-shadow: inset -1px 0 0 var(--pz-line); }
    .empty { padding: 24px; text-align: center; color: var(--pz-muted); }
  `;

  class GlassGridCard extends HTMLElement {
    static getConfigElement() { return document.createElement(`${CARD}-editor`); }
    static getStubConfig() {
      return { ...DEFAULTS, items: [
        { type: "button", name: "Wohnzimmer", icon: "mdi:sofa", navigation_path: "" },
        { type: "button", name: "Schlafzimmer", icon: "mdi:bed", navigation_path: "" },
      ] };
    }

    setConfig(config) {
      if (!config) throw new Error("Invalid configuration");
      this._config = { ...DEFAULTS, ...config, items: Array.isArray(config.items) ? config.items : [] };
      this._last = null;
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      const ents = this._config.items.map((i) => i.entity).filter(Boolean);
      const key = [hass.states["sun.sun"]?.state, centralDesign(hass)?.last_updated, hass.themes?.darkMode, hass.user?.id, ...ents.map((e) => hass.states[e]?.state)].join("|");
      if (key !== this._last) { this._last = key; this._render(); }
    }

    getCardSize() {
      const n = (this._config?.items || []).filter((i) => i.type !== "spacer").length;
      return Math.max(1, Math.ceil(n / (Number(this._config?.columns) || 2)) * 2);
    }
    getGridOptions() { return { columns: 12, rows: "auto", min_columns: 3 }; }

    _render() {
      if (!this._config || !this._hass) return;
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      const c = this._config;
      const cols = Math.max(1, Math.min(8, Number(c.columns) || 2));
      const h = Math.max(40, Number(c.button_height) || 100);
      const items = c.items.filter((i) => visible(i, this._hass));
      // Buttons in der Reihe direkt vor einem Trenner markieren (keine Doppellinie)
      const noBottom = new Set();
      let run = [];
      items.forEach((it) => {
        if (it.type === "spacer") {
          const n = run.length % cols || cols;
          run.slice(-n).forEach((b) => noBottom.add(b));
          run = [];
        } else run.push(it);
      });
      const body = items.map((it) => {
        const idx = c.items.indexOf(it);
        if (it.type === "spacer") {
          return `<div class="spacer${it.title ? " titled" : ""}">${esc(it.title || "")}</div>`;
        }
        const col = colorFor(it, c, this._hass);
        const style = `height:${h}px;--pb-icon:${Math.max(16, Number(c.icon_size) || 56)}px;${col.icon ? `--bi:${col.icon};` : ""}${col.text ? `--bt:${col.text};` : ""}`;
        return `<div class="btn${noBottom.has(it) ? " nb" : ""}" data-i="${idx}" style="${esc(style)}" title="${esc(it.name || "")}">
            ${it.icon ? `<ha-icon icon="${esc(it.icon)}"></ha-icon>` : ""}
            ${it.name ? `<div class="nm">${esc(it.name)}</div>` : ""}
          </div>`;
      }).join("");
      const r = c.radius !== undefined && c.radius !== null && c.radius !== "" ? `border-radius:${Number(c.radius)}px;` : "";
      const cls = `card${isLight(c.card_style, this._hass) ? " light" : ""}`;
      this.shadowRoot.innerHTML = `<style>${CSS}${GLASS_CSS}</style><ha-card class="${cls}" style="${r}">${
        items.length ? `<div class="grid" style="grid-template-columns:repeat(${cols}, minmax(0, 1fr))">${body}</div>`
          : `<div class="empty">${isDe(this._hass) ? "Keine Buttons – im Editor hinzufügen" : "No buttons – add some in the editor"}</div>`
      }</ha-card>`;
      glassLight(this.shadowRoot.querySelector("ha-card"));
      this.shadowRoot.querySelectorAll(".btn").forEach((el) => el.addEventListener("click", () => this._tap(c.items[Number(el.dataset.i)])));
    }

    _tap(it) {
      if (!it) return;
      if (it.entity && !it.navigation_path) {
        this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: it.entity }, bubbles: true, composed: true }));
        return;
      }
      const path = it.navigation_path;
      if (!path) return;
      if (/^https?:\/\//.test(path)) { window.open(path, "_blank", "noopener"); return; }
      history.pushState(null, "", path);
      window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false }, bubbles: true, composed: true }));
    }
  }

  /* ---------- Grafischer Editor ---------- */
  const EL = {
    de: {
      columns: "Spalten", button_height: "Button-Höhe (px)", icon_size: "Symbolgröße (px)", radius: "Eckenradius (px)", card_style: "Design",
      night_title: "Nachtfarbe (bei Sonnenuntergang)", night_central: "Zentrale Nachtfarbe verwenden (gleiche Farbe für alle Glass-Karten mit diesem Schalter)", width_hint: "Die Breite stellst du im Tab „Layout“ ein (mindestens 3 von 12 Spalten).", night_mode: "Bei Sonnenuntergang einfärben", night_color: "Nachtfarbe (Feld anklicken oder Hex-Wert eingeben)",
      name: "Name", icon: "Symbol", navigation_path: "Ziel (Dashboard-Pfad oder https-Link)",
      entity: "Entität (optional: Farbe nach Zustand, z. B. Alarmanlage; ohne Ziel öffnet sie die Details)",
      users: "Nur für diese Benutzer sichtbar (leer = alle)", title: "Titel (optional)",
      items: "Buttons und Trenner", add: "Button hinzufügen", add_spacer: "Trenner hinzufügen",
      spacer: "Trenner", hint: "Mit den Pfeilen verschiebst du Buttons und Trenner.",
      styles: [["auto", "Automatischer Darkmode (folgt Home Assistant)"], ["dark", "Dunkel"], ["light", "Hell"]],
    },
    en: {
      columns: "Columns", button_height: "Button height (px)", icon_size: "Icon size (px)", radius: "Corner radius (px)", card_style: "Style",
      night_title: "Night color (after sunset)", night_central: "Use central night color (same color for all Glass cards with this switch)", width_hint: "Set the width in the Layout tab (at least 3 of 12 columns).", night_mode: "Tint after sunset", night_color: "Night color (click the swatch or enter a hex value)",
      name: "Name", icon: "Icon", navigation_path: "Target (dashboard path or https link)",
      entity: "Entity (optional: color by state, e.g. alarm panel; without target it opens the details)",
      users: "Only visible for these users (empty = everyone)", title: "Title (optional)",
      items: "Buttons and spacers", add: "Add button", add_spacer: "Add spacer",
      spacer: "Spacer", hint: "Use the arrows to move buttons and spacers.",
      styles: [["auto", "Automatic dark mode (follows Home Assistant)"], ["dark", "Dark"], ["light", "Light"]],
    },
  };

  class GlassGridCardEditor extends HTMLElement {
    setConfig(config) {
      this._config = { ...DEFAULTS, ...config, items: Array.isArray(config.items) ? config.items : [] };
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this.shadowRoot?.querySelectorAll("ha-form").forEach((f) => { f.hass = hass; });
      nightSync(this);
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
      return [
        { type: "grid", name: "", schema: [
          { name: "columns", selector: { number: { min: 1, max: 8, step: 1, mode: "box" } } },
          { name: "button_height", selector: { number: { min: 40, max: 300, step: 1, mode: "box" } } },
        ] },
        { type: "grid", name: "", schema: [
          { name: "icon_size", selector: { number: { min: 16, max: 120, step: 1, mode: "box" } } },
          { name: "radius", selector: { number: { min: 0, max: 40, step: 1, mode: "box" } } },
        ] },
        { name: "card_style", selector: { select: { mode: "dropdown", options: l.styles.map(([value, label]) => ({ value, label })) } } },
      ];
    }

    _itemSchema(it) {
      if (it.type === "spacer") return [{ name: "title", selector: { text: {} } }];
      const users = [...(this._users || [])];
      (it.users || []).forEach((id) => { if (!users.some((u) => u.value === id)) users.push({ value: id, label: id }); });
      return [
        { type: "grid", name: "", schema: [
          { name: "name", selector: { text: {} } },
          { name: "icon", selector: { icon: {} } },
        ] },
        { name: "navigation_path", selector: { navigation: {} } },
        { name: "entity", selector: { entity: {} } },
        { name: "users", selector: { select: { multiple: true, mode: "list", options: users } } },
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

    _label(it) {
      return it.type === "spacer" ? `— ${this._l.spacer}${it.title ? `: ${it.title}` : ""} —` : (it.name || it.navigation_path || "…");
    }

    _render() {
      if (!this._config || !this._hass) return;
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      const items = this._config.items;
      // Formulare behalten, solange sich nur Werte ändern (sonst springt der Fokus beim Tippen)
      if (this._built && this._sig === items.map((i) => i.type || "button").join(",")) {
        nightSync(this);
        this._main.data = this._config;
        this._forms.forEach((f, i) => { f.data = items[i]; });
        return;
      }
      this._built = true;
      this._sig = items.map((i) => i.type || "button").join(",");
      const l = this._l;
      const root = this.shadowRoot;
      root.innerHTML = `<style>
        .items { margin-top: 20px; }
        .head { font-weight: 500; margin-bottom: 4px; }
        .hint { color: var(--secondary-text-color); font-size: 12px; margin-bottom: 8px; }
        .it { border: 1px solid var(--divider-color); border-radius: 12px; margin-bottom: 8px; }
        .it.spacer { border-style: dashed; }
        .bar { display: flex; align-items: center; gap: 6px; padding: 6px 8px; cursor: pointer; }
        .bar ha-icon.pv { --mdc-icon-size: 22px; }
        .bar .sp { flex: 1; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .body { padding: 0 10px 10px; display: none; }
        .it.open .body { display: block; }
        button { font: inherit; cursor: pointer; border-radius: 10px; border: 1px solid var(--divider-color); background: none; color: var(--primary-text-color); padding: 6px 12px; }
        button[disabled] { opacity: .35; cursor: default; }
        button.ib { padding: 2px 6px; line-height: 0; }
        button.ib ha-icon { --mdc-icon-size: 18px; }
        .actions { display: flex; gap: 8px; flex-wrap: wrap; }
        .nightbox { margin-top: 16px; border: 1px solid var(--divider-color); border-radius: 12px; padding: 10px 12px; }
      </style><div class="main"></div><div class="nightbox"><div class="head">${esc(l.night_title)}</div><div class="nf"></div></div><div class="items"><div class="head">${esc(l.items)}</div><div class="hint">${esc(l.hint)}</div><div class="list"></div>
      <div class="actions"><button class="add">${esc(l.add)}</button><button class="add-sp">${esc(l.add_spacer)}</button></div></div>`;

      this._main = this._form(this._mainSchema(), this._config, (v) => this._update({ ...v, items: this._config.items }));
      root.querySelector(".main").appendChild(this._main);
      this._night = this._form(NIGHT_SCHEMA, this._config, (v) => nightChange(this, v));
      this._color = colorRow(l.night_color, this._config.night_color, (v) => colorChange(this, v));
      root.querySelector(".nf").append(this._night, this._color);
      nightSync(this);

      const list = root.querySelector(".list");
      this._open = this._open ?? -1;
      this._forms = items.map((it, i) => {
        const box = document.createElement("div");
        box.className = `it${it.type === "spacer" ? " spacer" : ""}${this._open === i ? " open" : ""}`;
        box.innerHTML = `<div class="bar">${it.type === "spacer" ? '<ha-icon class="pv" icon="mdi:minus"></ha-icon>' : `<ha-icon class="pv" icon="${esc(it.icon || "mdi:gesture-tap-button")}"></ha-icon>`}
          <span class="sp">${esc(this._label(it))}</span>
          <button class="ib" data-a="up" ${i === 0 ? "disabled" : ""}><ha-icon icon="mdi:arrow-up"></ha-icon></button>
          <button class="ib" data-a="down" ${i === items.length - 1 ? "disabled" : ""}><ha-icon icon="mdi:arrow-down"></ha-icon></button>
          <button class="ib" data-a="del"><ha-icon icon="mdi:delete-outline"></ha-icon></button></div><div class="body"></div>`;
        box.querySelector(".bar").addEventListener("click", (e) => {
          if (e.target.closest("button")) return;
          this._open = this._open === i ? -1 : i;
          this.shadowRoot.querySelectorAll(".it").forEach((el, j) => el.classList.toggle("open", j === this._open));
        });
        box.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => this._move(i, b.dataset.a)));
        const f = this._form(this._itemSchema(it), it, (v) => {
          const next = this._config.items.map((x, j) => (j === i ? { ...v, type: it.type || "button" } : x));
          const pv = box.querySelector(".pv");
          if (it.type !== "spacer") pv.setAttribute("icon", v.icon || "mdi:gesture-tap-button");
          box.querySelector(".sp").textContent = this._label({ ...v, type: it.type });
          this._update({ ...this._config, items: next });
        });
        box.querySelector(".body").appendChild(f);
        list.appendChild(box);
        return f;
      });
      root.querySelector(".add").addEventListener("click", () => {
        this._open = items.length;
        this._built = false;
        this._update({ ...this._config, items: [...items, { type: "button", name: "", icon: "mdi:gesture-tap-button", navigation_path: "" }] });
      });
      root.querySelector(".add-sp").addEventListener("click", () => {
        this._built = false;
        this._update({ ...this._config, items: [...items, { type: "spacer" }] });
      });
    }

    _move(i, a) {
      const items = [...this._config.items];
      if (a === "del") { items.splice(i, 1); this._open = -1; }
      else {
        const j = a === "up" ? i - 1 : i + 1;
        if (j < 0 || j >= items.length) return;
        [items[i], items[j]] = [items[j], items[i]];
        if (this._open === i) this._open = j; else if (this._open === j) this._open = i;
      }
      this._built = false; // Reihenfolge geändert → neu aufbauen
      this._update({ ...this._config, items });
    }

    _update(config) {
      this._config = config;
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      this._render();
    }
  }

  if (!customElements.get(CARD)) customElements.define(CARD, GlassGridCard);
  if (!customElements.get(`${CARD}-editor`)) customElements.define(`${CARD}-editor`, GlassGridCardEditor);

  /* ---------- Glass Button: einzelner Button als eigene Karte, Breite im Tab „Layout“ einstellbar ---------- */
  const BTN = "glass-button-card";

  class GlassButtonCard extends GlassGridCard {
    static getConfigElement() { return document.createElement(`${BTN}-editor`); }
    static getStubConfig() { return { ...DEFAULTS, name: "Zuhause", icon: "mdi:home", navigation_path: "" }; }

    setConfig(config) {
      if (!config) throw new Error("Invalid configuration");
      super.setConfig({
        ...DEFAULTS, ...config, columns: 1,
        items: [{ type: "button", name: config.name || "", icon: config.icon || "", navigation_path: config.navigation_path || "", entity: config.entity || "" }],
      });
    }

    getCardSize() { return 2; }
    // Standard halbe Breite; schmaler als 3 von 12 Spalten sieht der Button nicht mehr gut aus
    getGridOptions() { return { columns: 6, rows: "auto", min_columns: 3, max_columns: 12 }; }
  }

  class GlassButtonCardEditor extends HTMLElement {
    setConfig(config) {
      const { items, columns, ...rest } = config || {};
      this._config = { ...DEFAULTS, ...rest };
      delete this._config.columns;
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this.shadowRoot?.querySelectorAll("ha-form").forEach((f) => { f.hass = hass; });
      nightSync(this);
      if (!this._built) this._render();
    }

    get _l() { return isDe(this._hass) ? EL.de : EL.en; }

    _schema() {
      const l = this._l;
      return [
        { type: "grid", name: "", schema: [
          { name: "name", selector: { text: {} } },
          { name: "icon", selector: { icon: {} } },
        ] },
        { name: "navigation_path", selector: { navigation: {} } },
        { name: "entity", selector: { entity: {} } },
        { type: "grid", name: "", schema: [
          { name: "button_height", selector: { number: { min: 40, max: 300, step: 1, mode: "box" } } },
          { name: "icon_size", selector: { number: { min: 16, max: 120, step: 1, mode: "box" } } },
        ] },
        { type: "grid", name: "", schema: [
          { name: "radius", selector: { number: { min: 0, max: 40, step: 1, mode: "box" } } },
          { name: "card_style", selector: { select: { mode: "dropdown", options: l.styles.map(([value, label]) => ({ value, label })) } } },
        ] },
      ];
    }

    _form(schema, onChange) {
      const f = document.createElement("ha-form");
      f.hass = this._hass;
      f.schema = schema;
      f.data = this._config;
      f.computeLabel = (s) => this._l[s.name] ?? s.name;
      f.addEventListener("value-changed", (e) => { e.stopPropagation(); onChange(e.detail.value); });
      return f;
    }

    _render() {
      if (!this._config || !this._hass) return;
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      if (this._built) {
        this._main.data = this._config;
        nightSync(this);
        return;
      }
      this._built = true;
      const l = this._l;
      this.shadowRoot.innerHTML = `<style>
          .head { font-weight: 500; margin-bottom: 4px; }
          .hint { color: var(--secondary-text-color); font-size: 12px; margin-top: 12px; }
          .nightbox { margin-top: 16px; border: 1px solid var(--divider-color); border-radius: 12px; padding: 10px 12px; }
        </style><div class="main"></div><div class="nightbox"><div class="head">${esc(l.night_title)}</div><div class="nf"></div></div>
        <div class="hint">${esc(l.width_hint)}</div>`;
      this._main = this._form(this._schema(), (v) => this._update({ ...this._config, ...v }));
      this._night = this._form(NIGHT_SCHEMA, (v) => nightChange(this, v));
      this._color = colorRow(l.night_color, this._config.night_color, (v) => colorChange(this, v));
      this.shadowRoot.querySelector(".main").appendChild(this._main);
      this.shadowRoot.querySelector(".nf").append(this._night, this._color);
      nightSync(this);
    }

    _update(config) {
      this._config = config;
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      this._render();
    }
  }

  if (!customElements.get(BTN)) customElements.define(BTN, GlassButtonCard);
  if (!customElements.get(`${BTN}-editor`)) customElements.define(`${BTN}-editor`, GlassButtonCardEditor);

  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === CARD)) {
    window.customCards.push({
      type: CARD, name: "Glass Grid", preview: true,
      description: "Navigations-Buttons in einer Karte im Glas-Look, mit Linien und Trennern",
    });
  }
  if (!window.customCards.some((c) => c.type === BTN)) {
    window.customCards.push({
      type: BTN, name: "Glass Button", preview: true,
      description: "Einzelner Button im Glas-Look, Breite im Tab Layout einstellbar",
    });
  }
  console.info(`%c GLASS-GRID %c ${VERSION} `, "background:#38bdf8;color:#082f49;border-radius:3px 0 0 3px", "background:#1e2024;color:#7dd3fc;border-radius:0 3px 3px 0");
})();

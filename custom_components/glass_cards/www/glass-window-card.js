/*
 * Glass Window – Uhr, Wetter und Müllabfuhr in einer Karte (Teil der Integration Glass Cards).
 * Oben das aktuelle Wetter, darunter die nächste Leerung groß und weitere Leerungen klein daneben.
 * Beide Teile lassen sich im Editor ein- und ausblenden; der Müllteil auch nur für bestimmte Benutzer.
 * Glas-Look (weicher Verlauf, feiner Rand, weicher Schatten) wie die übrigen Karten von davidniemanndn-lgtm.
 * Daten: Sensor „Nächste Leerung“ der Integration glass_cards
 * (oder direkt ein Sensor von Waste Collection Schedule mit Terminen als Attribute).
 */
(() => {
  const VERSION = "2026.12.81";
  const CARD = "glass-window-card";
  const LEGACY = "glass-glance-card"; // alter Name bis 2026.12.25, bleibt nutzbar

  const DEFAULT_TYPES = [
    { match: "papier, paper", icon: "mdi:package-variant", color: "blue" },
    { match: "gelb, verpackung, wertstoff, recycl", icon: "mdi:recycle", color: "amber" },
    { match: "bio, organic", icon: "mdi:leaf", color: "green" },
    { match: "rest, general, residual", icon: "mdi:trash-can", color: "grey" },
  ];
  const FALLBACK = { icon: "mdi:trash-can", color: "grey" };

  const DEFAULTS = {
    show_clock: false, clock_seconds: true, night_mode: false, night_color: "#ff8c00", night_icons: false, clock_color: "", clock_night: false, show_weather: true, show_waste: true, days: 14, count: 3,
    card_style: "prism_auto", height: 0, radius: 12, show_date: true, stale_dot: true, more_position: "below", more_names: false,
  };

  // Farbnamen (wie im Farbwähler von HA) → Farbtöne der Karte
  const PALETTE = {
    blue: "#38bdf8", "light-blue": "#7dd3fc", cyan: "#22d3ee", teal: "#2dd4bf", green: "#4ade80",
    "light-green": "#86efac", lime: "#a3e635", yellow: "#facc15", amber: "#fbbf24", orange: "#fb923c",
    "deep-orange": "#f97316", red: "#f87171", pink: "#f472b6", purple: "#c084fc", "deep-purple": "#a78bfa",
    indigo: "#818cf8", brown: "#b08968", grey: "#a1a1aa", "blue-grey": "#94a3b8", black: "#52525b", white: "#f4f4f5",
  };
  /** Nur gültige CSS-Farben durchlassen, sonst null; Zeichen, die aus style="…" oder der Deklaration ausbrechen könnten, nie */
  const safeColor = (c) => {
    const s = (Array.isArray(c) ? `rgb(${c.join(",")})` : typeof c === "string" ? c : "").trim();
    return s && !/[<>"'`;{}\\]/.test(s) && window.CSS?.supports?.("color", s) ? s : null;
  };
  const colorOf = (c) => {
    if (typeof c === "string" && Object.hasOwn(PALETTE, c)) return PALETTE[c];
    const s = safeColor(c);
    if (s) return s;
    // Farbname aus dem HA-Design, z. B. „primary“ → --primary-color
    return typeof c === "string" && /^[\w-]+$/.test(c) ? `var(--${c}-color, ${PALETTE.grey})` : PALETTE.grey;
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

  // Wettersymbole wie in der Wetterkarte von Home Assistant.
  // SVG-Pfade aus dem Home Assistant Frontend (src/data/weather.ts), Apache License 2.0.
  const P = {
    sun: "m 14.39303,8.4033507 c 0,3.3114723 -2.684145,5.9956173 -5.9956169,5.9956173 -3.3114716,0 -5.9956168,-2.684145 -5.9956168,-5.9956173 0,-3.311471 2.6841452,-5.995617 5.9956168,-5.995617 3.3114719,0 5.9956169,2.684146 5.9956169,5.995617",
    moon: "m 13.502891,11.382935 c -1.011285,1.859223 -2.976664,3.121381 -5.2405751,3.121381 -3.289929,0 -5.953329,-2.663833 -5.953329,-5.9537625 0,-2.263911 1.261724,-4.228856 3.120948,-5.240575 -0.452782,0.842738 -0.712753,1.806363 -0.712753,2.832381 0,3.289928 2.663833,5.9533275 5.9533291,5.9533275 1.026017,0 1.989641,-0.259969 2.83238,-0.712752",
    small: "m14.981 4.2112c0 1.9244-1.56 3.4844-3.484 3.4844-1.9244 0-3.4844-1.56-3.4844-3.4844s1.56-3.484 3.4844-3.484c1.924 0 3.484 1.5596 3.484 3.484",
    cloudBack: "m3.8863 5.035c-0.54892 0.16898-1.04 0.46637-1.4372 0.8636-0.63077 0.63041-1.0206 1.4933-1.0206 2.455 0 1.9251 1.5589 3.4682 3.4837 3.4682h6.9688c1.9251 0 3.484-1.5981 3.484-3.5232 0-1.9251-1.5589-3.5232-3.484-3.5232h-1.0834c-0.25294-1.6916-1.6986-2.9083-3.4463-2.9083-1.7995 0-3.2805 1.4153-3.465 3.1679",
    cloudFront: "m4.1996 7.6995c-0.33902 0.10407-0.64276 0.28787-0.88794 0.5334-0.39017 0.38982-0.63147 0.92322-0.63147 1.5176 0 1.1896 0.96414 2.1431 2.1537 2.1431h4.3071c1.1896 0 2.153-0.98742 2.153-2.1777 0-1.1896-0.96344-2.1777-2.153-2.1777h-0.66992c-0.15593-1.0449-1.0499-1.7974-2.1297-1.7974-1.112 0-2.0274 0.87524-2.1417 1.9586",
    rain: [
      "m5.2852 14.734c-0.22401 0.24765-0.57115 0.2988-0.77505 0.11395-0.20391-0.1845-0.18732-0.53481 0.036689-0.78281 0.14817-0.16298 0.59126-0.32914 0.87559-0.42369 0.12453-0.04092 0.22684 0.05186 0.19791 0.17956-0.065617 0.2921-0.18732 0.74965-0.33514 0.91299",
      "m11.257 14.163c-0.22437 0.24765-0.57115 0.2988-0.77505 0.11395-0.2039-0.1845-0.18768-0.53481 0.03669-0.78281 0.14817-0.16298 0.59126-0.32914 0.8756-0.42369 0.12453-0.04092 0.22684 0.05186 0.19791 0.17956-0.06562 0.2921-0.18732 0.74965-0.33514 0.91299",
      "m8.432 15.878c-0.15452 0.17039-0.3937 0.20567-0.53446 0.07867-0.14041-0.12735-0.12876-0.36865 0.025753-0.53975 0.10195-0.11218 0.40711-0.22684 0.60325-0.29175 0.085725-0.02858 0.15628 0.03563 0.13652 0.12382-0.045508 0.20108-0.12912 0.51647-0.23107 0.629",
      "m7.9991 14.118c-0.19226 0.21237-0.49001 0.25612-0.66499 0.09737-0.17462-0.15804-0.16051-0.45861 0.03175-0.67098 0.12665-0.14005 0.50729-0.28293 0.75071-0.36336 0.10689-0.03563 0.19473 0.0441 0.17004 0.15346-0.056092 0.25082-0.16051 0.64347-0.28751 0.78352",
    ],
    pouring: [
      "m10.648 16.448c-0.19226 0.21449-0.49001 0.25894-0.66499 0.09878-0.17498-0.16016-0.16087-0.4639 0.03175-0.67874 0.12665-0.14146 0.50694-0.2854 0.75071-0.36724 0.10689-0.03563 0.19473 0.0448 0.17004 0.15558-0.05645 0.25365-0.16051 0.65017-0.28751 0.79163",
      "m5.9383 16.658c-0.22437 0.25012-0.5715 0.30162-0.77505 0.11501-0.20391-0.18627-0.18768-0.54046 0.036689-0.79093 0.14817-0.1651 0.59126-0.33267 0.87559-0.42827 0.12418-0.04127 0.22648 0.05221 0.19791 0.18168-0.065617 0.29528-0.18732 0.75741-0.33514 0.92251",
    ],
    wind: [
      "m 13.59616,15.30968 c 0,0 -0.09137,-0.0071 -0.250472,-0.0187 -0.158045,-0.01235 -0.381353,-0.02893 -0.64382,-0.05715 -0.262466,-0.02716 -0.564444,-0.06385 -0.877358,-0.124531 -0.156986,-0.03034 -0.315383,-0.06844 -0.473781,-0.111478 -0.157691,-0.04551 -0.313266,-0.09842 -0.463902,-0.161219 l -0.267406,-0.0949 c -0.09984,-0.02646 -0.205669,-0.04904 -0.305153,-0.06738 -0.193322,-0.02716 -0.3838218,-0.03316 -0.5640912,-0.02011 -0.3626556,0.02611 -0.6847417,0.119239 -0.94615,0.226483 -0.2617611,0.108656 -0.4642556,0.230364 -0.600075,0.324203 -0.1358195,0.09419 -0.2049639,0.160514 -0.2049639,0.160514 0,0 0.089958,-0.01623 0.24765,-0.04445 0.1559278,-0.02575 0.3764139,-0.06174 0.6367639,-0.08714 0.2596444,-0.02646 0.5591527,-0.0441 0.8678333,-0.02328 0.076905,0.0035 0.1538111,0.01658 0.2321278,0.02293 0.077611,0.01058 0.1534581,0.02893 0.2314221,0.04022 0.07267,0.01834 0.1397,0.03986 0.213078,0.05644 l 0.238125,0.08925 c 0.09207,0.03281 0.183444,0.07055 0.275872,0.09878 0.09243,0.0261 0.185208,0.05327 0.277636,0.07161 0.184856,0.0388 0.367947,0.06174 0.543983,0.0702 0.353131,0.01905 0.678745,-0.01341 0.951442,-0.06456 0.27305,-0.05292 0.494595,-0.123119 0.646642,-0.181681 0.152047,-0.05785 0.234597,-0.104069 0.234597,-0.104069",
      "m 4.7519154,13.905801 c 0,0 0.091369,-0.0032 0.2511778,-0.0092 0.1580444,-0.0064 0.3820583,-0.01446 0.6455833,-0.03281 0.2631722,-0.01729 0.5662083,-0.04269 0.8812389,-0.09137 0.1576916,-0.02434 0.3175,-0.05609 0.4776611,-0.09384 0.1591027,-0.03951 0.3167944,-0.08643 0.4699,-0.14358 l 0.2702277,-0.08467 c 0.1008945,-0.02222 0.2074334,-0.04127 0.3072695,-0.05574 0.1943805,-0.01976 0.3848805,-0.0187 0.5651499,0.0014 0.3608917,0.03951 0.67945,0.144639 0.936625,0.261761 0.2575278,0.118534 0.4554364,0.247297 0.5873754,0.346781 0.132291,0.09913 0.198966,0.168275 0.198966,0.168275 0,0 -0.08925,-0.01976 -0.245886,-0.05397 C 9.9423347,14.087088 9.7232597,14.042988 9.4639681,14.00736 9.2057347,13.97173 8.9072848,13.94245 8.5978986,13.95162 c -0.077258,7.06e-4 -0.1541638,0.01058 -0.2328333,0.01411 -0.077964,0.0078 -0.1545166,0.02328 -0.2331861,0.03175 -0.073025,0.01588 -0.1404055,0.03422 -0.2141361,0.04798 l -0.2420055,0.08008 c -0.093486,0.02963 -0.1859139,0.06421 -0.2794,0.0889 C 7.3028516,14.23666 7.2093653,14.2603 7.116232,14.27512 6.9303181,14.30722 6.7465209,14.3231 6.5697792,14.32486 6.2166487,14.33046 5.8924459,14.28605 5.6218654,14.224318 5.3505793,14.161565 5.1318571,14.082895 4.9822793,14.01869 4.8327015,13.95519 4.7519154,13.905801 4.7519154,13.905801",
    ],
    snow: [
      "m 8.4319893,15.348341 c 0,0.257881 -0.209197,0.467079 -0.467078,0.467079 -0.258586,0 -0.46743,-0.209198 -0.46743,-0.467079 0,-0.258233 0.208844,-0.467431 0.46743,-0.467431 0.257881,0 0.467078,0.209198 0.467078,0.467431",
      "m 11.263878,14.358553 c 0,0.364067 -0.295275,0.659694 -0.659695,0.659694 -0.364419,0 -0.6596937,-0.295627 -0.6596937,-0.659694 0,-0.364419 0.2952747,-0.659694 0.6596937,-0.659694 0.36442,0 0.659695,0.295275 0.659695,0.659694",
      "m 5.3252173,13.69847 c 0,0.364419 -0.295275,0.660047 -0.659695,0.660047 -0.364067,0 -0.659694,-0.295628 -0.659694,-0.660047 0,-0.364067 0.295627,-0.659694 0.659694,-0.659694 0.36442,0 0.659695,0.295627 0.659695,0.659694",
    ],
    lightning: "m 9.9252695,10.935875 -1.6483986,2.341014 1.1170184,0.05929 -1.2169864,2.02141 3.0450261,-2.616159 H 9.8864918 L 10.97937,11.294651 10.700323,10.79794 h -0.508706 l -0.2663475,0.137936",
  };
  const CLOUDY = new Set(["partlycloudy", "cloudy", "fog", "windy", "windy-variant", "hail", "rainy", "snowy", "snowy-rainy", "pouring", "lightning", "lightning-rainy"]);
  const RAINY = new Set(["hail", "rainy", "pouring", "lightning-rainy"]);
  const weatherSvg = (state, night) => {
    if (!CLOUDY.has(state) && state !== "sunny" && state !== "clear-night") return "";
    const p = (cls, d) => `<path class="${cls}" d="${d}"/>`;
    let s = "";
    if (state === "sunny") s += p("sun", P.sun);
    if (state === "clear-night") s += p("moon", P.moon);
    if (state === "partlycloudy") s += p(night ? "moon" : "sun", P.small);
    if (CLOUDY.has(state)) s += p("cloud-back", P.cloudBack) + p("cloud-front", P.cloudFront);
    if (RAINY.has(state)) s += P.rain.map((d) => p("rain", d)).join("");
    if (state === "pouring") s += P.pouring.map((d) => p("rain", d)).join("");
    if (state === "windy" || state === "windy-variant") s += P.wind.map((d) => p("cloud-back", d)).join("");
    if (state === "snowy" || state === "snowy-rainy") s += P.snow.map((d) => p("snow", d)).join("");
    if (state === "lightning" || state === "lightning-rainy") s += p("sun", P.lightning);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 17 17">${s}</svg>`;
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

  /** Wetter-Entität: bei „Standort des Benutzers“ das Standort-Wetter seiner Person (Glass Cards), sonst die eingestellte */
  const weatherIdFor = (c, hass) => {
    if (c.weather_follow_user && hass?.states) {
      const person = Object.entries(hass.states).find(([id, s]) => id.startsWith("person.") && s.attributes?.user_id === hass.user?.id);
      if (person) {
        const sources = [person[0], ...(person[1].attributes.device_trackers || [])];
        const hit = Object.entries(hass.states).find(([, s]) => s.attributes?.glass_cards_weather && sources.includes(s.attributes.source));
        if (hit) return hit[0];
      }
    }
    return c.weather_entity;
  };
  const wasteVisible = (c, hass) => c.show_waste !== false && visibleBy(c, "waste_", hass);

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
  /** Vorgemerkte zentrale Änderung aus dem Editor (central_set); gilt, solange sie neuer ist als der zentrale Wert. */
  const pendingOf = (c, d) => {
    const p = c.central_set;
    if (!p || !p.ts || p.ts <= Number(d?.attributes?.updated || 0)) return null;
    // Stempel von einem Gerät mit vorgehender Uhr: schon übernommen, also nicht mehr vorgemerkt
    return (d?.attributes?.updated_ahead || []).includes(p.ts) ? null : p;
  };
  /** Gültige Nachtfarbe einer Karte: zentral (wenn eingeschaltet und vorhanden) oder die eigene. */
  const nightOf = (c, hass) => {
    const d = c.night_central ? centralDesign(hass) : null;
    if (d) {
      const p = pendingOf(c, d);
      return {
        mode: p && "night_mode" in p ? !!p.night_mode : d.attributes.night_mode !== false,
        color: (p && p.night_color) || d.attributes.night_color || "#ff8c00",
      };
    }
    return { mode: !!c.night_mode, color: c.night_color || "#ff8c00" };
  };
  /** Läuft die Karte in der Vorschau des Karteneditors? (über Shadow-DOM-Grenzen hinweg) */
  const isPreviewEl = (el) => {
    if (el.preview === true || el.hasAttribute?.("preview")) return true;
    let n = el;
    for (let i = 0; n && i < 40; i++) {
      if (["HUI-CARD-PREVIEW", "HUI-DIALOG-EDIT-CARD", "HUI-CARD-PICKER"].includes(n.tagName)) return true;
      n = n.parentNode || n.host;
    }
    return false;
  };
  /** Nach dem Speichern: die Dashboard-Karte überträgt eine vorgemerkte Änderung an die Integration (nur einmal, nur wenn neuer). */
  const applyCentral = (card, c, hass) => {
    if (!c?.night_central || !c.central_set?.ts || !hass || isPreviewEl(card)) return;
    const d = centralDesign(hass);
    if (!d || !pendingOf(c, d) || card._appliedTs === c.central_set.ts) return;
    card._appliedTs = c.central_set.ts;
    const { ts, ...vals } = c.central_set;
    hass.callService("glass_cards", "set_night", { ...vals, updated: ts }).catch(() => {});
  };
  /** Gültige Tagesfarbe: zentral (wenn eingeschaltet) oder die eigene; mode=false heißt Farbe des HA-Designs. */
  const dayOf = (c, hass) => {
    const d = c.night_central ? centralDesign(hass) : null;
    if (d) {
      const p = pendingOf(c, d);
      return {
        mode: p && "day_mode" in p ? !!p.day_mode : d.attributes.day_mode === true,
        color: (p && p.day_color) || d.attributes.day_color || "#f4f4f5",
      };
    }
    return { mode: !!c.day_mode, color: c.day_color || "#f4f4f5" };
  };
  /** Aktuelle Farbe für Text/Symbole: nachts die Nachtfarbe, sonst die Tagesfarbe (oder null = Design). */
  const tintOf = (c, hass) => {
    const n = nightOf(c, hass);
    if (n.mode && hass?.states?.["sun.sun"]?.state === "below_horizon") return { color: n.color, night: true };
    const d = dayOf(c, hass);
    return d.mode ? { color: d.color, night: false } : null;
  };
  // Editor: Farben-Block (zentral, Tagesfarbe, Nachtfarbe). Mit „Zentrale Farben verwenden“ gehen Änderungen an die Integration.
  const nightSync = (ed) => {
    if (!ed._night || !ed._color) return;
    const n = nightOf(ed._config, ed._hass);
    const dy = dayOf(ed._config, ed._hass);
    if (ed._central) ed._central.data = ed._config;
    ed._night.data = { ...ed._config, night_mode: n.mode };
    ed._color.setValue(n.color);
    if (ed._day) ed._day.data = { ...ed._config, day_mode: dy.mode };
    if (ed._dayColor) ed._dayColor.setValue(dy.color);
  };
  const toCentral = (ed) => (ed._config.night_central ? centralDesign(ed._hass) : null);
  // zentrale Änderung nur vormerken – übernommen wird sie erst nach dem Speichern (applyCentral)
  const pendingSet = (ed, patch) => ed._update({ ...ed._config, central_set: { ...(ed._config.central_set || {}), ...patch, ts: Date.now() } });
  const centralChange = (ed, v) => {
    if (!!v.night_central !== !!ed._config.night_central) {
      ed._update({ ...ed._config, night_central: !!v.night_central });
      nightSync(ed);
    }
  };
  const nightChange = (ed, v) => {
    const d = toCentral(ed);
    if (d) {
      if (!!v.night_mode !== nightOf(ed._config, ed._hass).mode) pendingSet(ed, { night_mode: !!v.night_mode });
    } else ed._update({ ...ed._config, night_mode: !!v.night_mode });
  };
  const colorChange = (ed, hex) => {
    if (toCentral(ed)) pendingSet(ed, { night_color: hex });
    else ed._update({ ...ed._config, night_color: hex });
  };
  const dayChange = (ed, v) => {
    const d = toCentral(ed);
    if (d) {
      if (!!v.day_mode !== dayOf(ed._config, ed._hass).mode) pendingSet(ed, { day_mode: !!v.day_mode });
    } else ed._update({ ...ed._config, day_mode: !!v.day_mode });
  };
  const dayColorChange = (ed, hex) => {
    if (toCentral(ed)) pendingSet(ed, { day_color: hex });
    else ed._update({ ...ed._config, day_color: hex });
  };
  /** Baut den Farben-Block; extra = weitere Formulare (z. B. Symbole/Uhr/Alarmanlage) ganz unten. */
  const buildColorBox = (ed, l, form, extra = []) => {
    const box = document.createElement("div");
    box.className = "colorbox";
    box.innerHTML = `<style>
        .colorbox .sub { font-weight: 500; font-size: 14px; margin: 14px 0 0; padding-top: 10px; border-top: 1px solid var(--divider-color); }
      </style>`;
    ed._central = form([{ name: "night_central", selector: { boolean: {} } }], (v) => centralChange(ed, v));
    ed._day = form([{ name: "day_mode", selector: { boolean: {} } }], (v) => dayChange(ed, v));
    ed._dayColor = colorRow(l.day_color, ed._config.day_color || "#f4f4f5", (v) => dayColorChange(ed, v));
    ed._night = form([{ name: "night_mode", selector: { boolean: {} } }], (v) => nightChange(ed, v));
    ed._color = colorRow(l.night_color, ed._config.night_color, (v) => colorChange(ed, v));
    const sub = (t) => { const d = document.createElement("div"); d.className = "sub"; d.textContent = t; return d; };
    box.append(ed._central, sub(l.day_title), ed._day, ed._dayColor, sub(l.night_sub), ed._night, ed._color, ...extra);
    nightSync(ed);
    return box;
  };

  /** Datum formatieren: "auto" = Sprache/Region von HA, sonst Muster mit DD, D, MM, M, MMM, MMMM, YY, YYYY, ddd, dddd */
  const fmtDate = (iso, fmt, lang) => {
    const d = new Date(`${iso}T12:00:00`);
    if (!fmt || fmt === "auto") return d.toLocaleDateString(lang, { day: "2-digit", month: "2-digit", year: "numeric" });
    const part = (o) => d.toLocaleDateString(lang, o);
    const map = {
      dddd: () => part({ weekday: "long" }), ddd: () => part({ weekday: "short" }),
      DD: () => String(d.getDate()).padStart(2, "0"), D: () => String(d.getDate()),
      MMMM: () => part({ month: "long" }), MMM: () => part({ month: "short" }),
      MM: () => String(d.getMonth() + 1).padStart(2, "0"), M: () => String(d.getMonth() + 1),
      YYYY: () => String(d.getFullYear()), YY: () => String(d.getFullYear()).slice(2),
    };
    return String(fmt).replace(/dddd|ddd|DD|D|MMMM|MMM|MM|M|YYYY|YY/g, (t) => map[t]());
  };
  const DATE_FORMATS = ["auto", "DD.MM.YYYY", "DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD", "ddd, DD.MM.", "D. MMMM", "D MMMM YYYY"];

  // Benutzerrechte nach gemeinsamem Standard: „Wer sieht es“ / „Wer darf bedienen“ (HA-Benutzerkonten)
  // Schlüssel: <p>visible_users, <p>visible_mode (only|except), restricted_users + restricted_mode (Glass Cards: view = nur ansehen).
  // Alt: users / waste_users (= only), view_only_users (= restricted, view).
  let usersPromise = null;
  const loadUsers = (hass) => {
    if (!usersPromise) {
      usersPromise = hass.callWS({ type: "config/auth/list" }).then((list) => {
        const pics = {};
        Object.entries(hass.states || {}).forEach(([id, s]) => {
          if (id.startsWith("person.") && s?.attributes?.user_id) pics[s.attributes.user_id] = s.attributes.entity_picture || null;
        });
        return list
          .filter((u) => !u.system_generated && u.is_active !== false)
          .map((u) => ({ id: u.id, name: u.name || u.id, pic: pics[u.id] || null }))
          .sort((a, b) => a.name.localeCompare(b.name));
      }).catch(() => { usersPromise = null; return []; });
    }
    return usersPromise;
  };
  const PERM = {
    de: {
      see: "Wer sieht es", control: "Wer darf bedienen", all: "Alle", only: "Nur ausgewählte Benutzer", except: "Alle außer ausgewählten Benutzern",
      sum: (n, total) => `Sichtbar für ${n} von ${total} Benutzern`, everyoneCtl: "Alle, die es sehen", ro: (n) => `${n} Benutzer eingeschränkt`,
      roLabel: "Eingeschränkte Benutzer (nur ansehen):", hint: "Keine Auswahl = alle Benutzer.", hintCtl: "Keine Auswahl = alle, die es sehen, dürfen bedienen.",
      loading: "Benutzer werden geladen …", hidden: "Für dich ausgeblendet",
    },
    en: {
      see: "Who can see it", control: "Who can operate it", all: "Everyone", only: "Only selected users", except: "Everyone except selected users",
      sum: (n, total) => `Visible to ${n} of ${total} users`, everyoneCtl: "Everyone who can see it", ro: (n) => `${n} users restricted`,
      roLabel: "Restricted users (view only):", hint: "No selection = all users.", hintCtl: "No selection = everyone who can see it may operate it.",
      loading: "Loading users …", hidden: "Hidden for you",
    },
  };
  /** Sichtbarkeit eines Objekts lesen (Vorsatz p: "" oder z. B. "waste_"), alte Schlüssel eingeschlossen */
  const visList = (o, p) => {
    const k = o?.[`${p}visible_users`];
    if (Array.isArray(k)) return { users: k, mode: o[`${p}visible_mode`] === "except" ? "except" : "only" };
    const legacy = p === "waste_" ? o?.waste_users : p === "" ? o?.users : null;
    return { users: Array.isArray(legacy) ? legacy : [], mode: "only" };
  };
  const visibleBy = (o, p, hass) => {
    const { users, mode } = visList(o, p);
    if (!users.length) return true;
    const me = hass?.user?.id;
    return mode === "except" ? !users.includes(me) : users.includes(me);
  };
  /** eingeschränkte Benutzer lesen (neu restricted_users, alt view_only_users) */
  const restrictedList = (o) => (Array.isArray(o?.restricted_users) ? o.restricted_users : Array.isArray(o?.view_only_users) ? o.view_only_users : []);
  // Glass Cards kennt nur die Stufe „view“ (nur ansehen); unbekannte Stufen werden sicherheitshalber wie „view“ behandelt
  const viewOnlyBy = (o, hass) => restrictedList(o).includes(hass?.user?.id);
  /** alte Schlüssel (users / waste_users) auf den Standard umstellen */
  const migratePerm = (o, p) => {
    if (o && Array.isArray(o.view_only_users)) {
      const { view_only_users: ro, ...r } = o;
      o = Array.isArray(r.restricted_users) || !ro.length ? r : { ...r, restricted_users: ro, restricted_mode: "view" };
    }
    const old = p === "waste_" ? "waste_users" : "users";
    if (!o || !Array.isArray(o[old])) return o;
    const { [old]: list, ...rest } = o;
    if (Array.isArray(rest[`${p}visible_users`])) return rest;
    return list.length ? { ...rest, [`${p}visible_users`]: list, [`${p}visible_mode`]: "only" } : rest;
  };
  const applyPatch = (o, patch) => {
    const n = { ...o };
    Object.entries(patch).forEach(([k, v]) => { if (v === undefined) delete n[k]; else n[k] = v; });
    return n;
  };
  /** Editor-Bereich „Wer sieht es“ (+ „Wer darf bedienen“, wenn withControl); onChange(patch), undefined = Schlüssel entfernen */
  const permEditor = (hass, obj, p, withControl, onChange) => {
    const t = isDe(hass) ? PERM.de : PERM.en;
    const box = document.createElement("div");
    box.className = "perm";
    const st = { ...visList(obj, p), viewOnly: [...restrictedList(obj)] };
    const emit = () => {
      const old = p === "waste_" ? "waste_users" : "users";
      const patch = {
        [old]: undefined,
        [`${p}visible_users`]: st.users.length ? [...st.users] : undefined,
        [`${p}visible_mode`]: st.users.length ? st.mode : undefined,
      };
      if (withControl) {
        patch.view_only_users = undefined;
        patch.restricted_users = st.viewOnly.length ? [...st.viewOnly] : undefined;
        patch.restricted_mode = st.viewOnly.length ? "view" : undefined;
      }
      onChange(patch);
    };
    const avatar = (u) => u.pic
      ? `<img class="av" src="${esc(u.pic)}" alt="">`
      : `<span class="av">${esc(u.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase())}</span>`;
    const draw = (users) => {
      const known = new Set(users.map((u) => u.id));
      const extra = st.users.filter((id) => !known.has(id) && id !== "none").map((id) => ({ id, name: id, pic: null }));
      const all = [...users, ...extra];
      const sel = st.users.filter((id) => all.some((u) => u.id === id));
      const n = !sel.length ? all.length : st.mode === "except" ? all.length - sel.length : sel.length;
      const row = (u, checked, kind) => `<label class="u"><input type="checkbox" data-k="${kind}" data-id="${esc(u.id)}" ${checked ? "checked" : ""}>${avatar(u)}<span>${esc(u.name)}</span></label>`;
      box.innerHTML = `<style>
          .perm { margin: 6px 0; }
          .perm .ph { font-weight: 500; font-size: 14px; margin: 12px 0 4px; }
          .perm .sum { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border-radius: 10px; margin-bottom: 6px; font-size: 14px; }
          .perm .sum.ok { background: rgba(76, 175, 80, 0.12); }
          .perm .sum.lim { background: rgba(255, 152, 0, 0.13); }
          .perm .sum ha-icon { --mdc-icon-size: 20px; }
          .perm .sum.ok ha-icon { color: var(--success-color, #4caf50); }
          .perm .sum.lim ha-icon { color: var(--warning-color, #ff9800); }
          .perm .modes { display: flex; flex-direction: column; gap: 4px; margin: 4px 0 6px; font-size: 14px; }
          .perm .modes label, .perm .u { display: flex; align-items: center; gap: 10px; cursor: pointer; }
          .perm .u { padding: 4px 0; font-size: 14px; }
          .perm input { width: 18px; height: 18px; accent-color: var(--primary-color); cursor: pointer; margin: 0; }
          .perm .av { width: 26px; height: 26px; border-radius: 50%; object-fit: cover; display: inline-flex; align-items: center; justify-content: center;
            background: var(--secondary-background-color, #333); color: var(--secondary-text-color); font-size: 11px; font-weight: 600; flex: 0 0 auto; }
          .perm .hint { color: var(--secondary-text-color); font-size: 12px; margin-top: 2px; }
          .perm .rolab { font-size: 13px; color: var(--secondary-text-color); margin: 2px 0; }
        </style>
        <div class="ph">${esc(t.see)}</div>
        <div class="sum ${sel.length ? "lim" : "ok"}"><ha-icon icon="${sel.length ? "mdi:eye-check" : "mdi:eye"}"></ha-icon><span>${esc(sel.length ? t.sum(n, all.length) : `${t.all} – ${t.sum(all.length, all.length)}`)}</span></div>
        ${sel.length ? `<div class="modes">
          <label><input type="radio" name="m${p}" value="only" ${st.mode !== "except" ? "checked" : ""}>${esc(t.only)}</label>
          <label><input type="radio" name="m${p}" value="except" ${st.mode === "except" ? "checked" : ""}>${esc(t.except)}</label></div>` : ""}
        ${all.map((u) => row(u, st.users.includes(u.id), "v")).join("")}
        <div class="hint">${esc(t.hint)}</div>
        ${withControl ? `<div class="ph">${esc(t.control)}</div>
          <div class="sum ${st.viewOnly.length ? "lim" : "ok"}"><ha-icon icon="${st.viewOnly.length ? "mdi:hand-back-left-off" : "mdi:gesture-tap"}"></ha-icon><span>${esc(st.viewOnly.length ? t.ro(st.viewOnly.length) : t.everyoneCtl)}</span></div>
          <div class="rolab">${esc(t.roLabel)}</div>
          ${all.map((u) => row(u, st.viewOnly.includes(u.id), "r")).join("")}
          <div class="hint">${esc(t.hintCtl)}</div>` : ""}`;
      box.querySelectorAll("input[type=checkbox]").forEach((cb) => cb.addEventListener("change", () => {
        const list = cb.dataset.k === "v" ? st.users : st.viewOnly;
        const id = cb.dataset.id;
        const i = list.indexOf(id);
        if (cb.checked && i < 0) list.push(id);
        if (!cb.checked && i >= 0) list.splice(i, 1);
        if (cb.dataset.k === "v") st.users = st.users.filter((x) => x !== "none");
        emit();
        draw(users);
      }));
      box.querySelectorAll("input[type=radio]").forEach((rb) => rb.addEventListener("change", () => { st.mode = rb.value; emit(); draw(users); }));
    };
    box.textContent = t.loading;
    loadUsers(hass).then(draw);
    return box;
  };
  /** aufklappbarer Abschnitt im Editor */
  const section = (title, open = true) => {
    const d = document.createElement("details");
    d.className = "sec";
    d.open = open;
    d.innerHTML = `<summary></summary><div class="sb"></div>`;
    d.querySelector("summary").textContent = title;
    return d;
  };
  const SECTION_CSS = `
    .sec { border: 1px solid var(--divider-color); border-radius: 12px; margin-bottom: 12px; }
    .sec > summary { cursor: pointer; padding: 12px 14px; font-weight: 500; font-size: 15px; list-style: none; display: flex; justify-content: space-between; align-items: center; }
    .sec > summary::-webkit-details-marker { display: none; }
    .sec > summary::after { content: "▾"; color: var(--secondary-text-color); }
    .sec:not([open]) > summary::after { content: "▸"; }
    .sec > .sb { padding: 0 14px 14px; }
    .sub2 { font-weight: 500; font-size: 14px; margin: 14px 0 6px; padding-top: 10px; border-top: 1px solid var(--divider-color); }
  `;

  // Stil „Soft“: erhabener Look wie Cover Control & Schedule (Neumorphismus) statt Glas
  const SOFT_CSS = `
    ha-card.card.soft {
      --pz-surface: linear-gradient(145deg, rgba(255, 255, 255, 0.07), rgba(255, 255, 255, 0.015));
      --pz-raised: 5px 5px 12px rgba(0, 0, 0, 0.45), -3px -3px 9px rgba(255, 255, 255, 0.045);
      --pz-inset: inset 3px 3px 8px rgba(0, 0, 0, 0.5), inset -2px -2px 6px rgba(255, 255, 255, 0.045);
      border: 1px solid var(--pz-ring);
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.018) 60px, rgba(0, 0, 0, 0.04) 140px), var(--pz-base);
      box-shadow: 0 24px 50px -22px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.07);
      backdrop-filter: blur(22px) saturate(140%); -webkit-backdrop-filter: blur(22px) saturate(140%);
    }
    ha-card.card.soft.light {
      --pz-surface: linear-gradient(145deg, #f6f8fb, #e9eef5);
      --pz-raised: 5px 5px 11px #c3ccd9, -5px -5px 11px #ffffff;
      --pz-inset: inset 3px 3px 7px #c8d0dc, inset -3px -3px 7px #ffffff;
      background:
        radial-gradient(120% 60% at 15% 0%, rgba(56, 189, 248, 0.12), transparent 60%),
        radial-gradient(120% 70% at 100% 100%, rgba(251, 146, 60, 0.08), transparent 60%),
        linear-gradient(160deg, rgba(248, 250, 252, 0.94), rgba(226, 232, 240, 0.94));
      box-shadow: 0 24px 50px -26px rgba(15, 23, 42, 0.35), inset 0 1px 0 #fff;
    }
    ha-card.card.soft::before, ha-card.card.soft::after { display: none; }
    /* Glass Grid: einzelne erhabene Taster mit Abstand, gedrückt eingelassen */
    .soft .grid { gap: 10px; padding: 12px; margin: 0; }
    .soft .btn, .soft .btn.nb { border-radius: 16px; background: var(--pz-surface); box-shadow: var(--pz-raised); }
    .soft .btn:active { background: var(--pz-inset-bg); box-shadow: var(--pz-inset); }
    @media (hover: hover) { .soft .btn:hover { background: var(--pz-surface); box-shadow: var(--pz-raised), 0 0 0 1px color-mix(in srgb, var(--pz-text) 12%, transparent); } }
    /* Trenner und Trennlinien als eingelassene Rille */
    .soft .spacer { padding: 0 4px; min-height: 4px; margin: -3px 0; }
    .soft .spacer.titled { min-height: 24px; margin: 0; }
    .soft .spacer::before, .soft .spacer::after { height: 4px; border-radius: 4px; background: var(--pz-inset-bg); box-shadow: var(--pz-inset); }
    .soft .spacer:not(.titled)::after { display: none; }
    .soft .sep { height: 4px; border-radius: 4px; background: var(--pz-inset-bg) !important; box-shadow: var(--pz-inset); margin: 2px 0; }
  `;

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
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.018) 60px, rgba(0, 0, 0, 0.04) 140px), var(--pz-base);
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
    .sec.weather { --tc: var(--wp-weather-text, var(--pz-text)); --mc: var(--wp-weather-muted, var(--pz-muted)); --ic: var(--wp-weather-icon, var(--c)); }
    .wbox { display: flex; align-items: center; gap: 12px; flex: 1 1 auto; min-width: 0; }
    .wbox[data-more] { cursor: pointer; user-select: none; -webkit-user-select: none; }
    .sub ha-icon.src { --mdc-icon-size: 13px; margin-right: 3px; vertical-align: -1px; }
    /* Uhr links neben dem Wetter, Sekunden klein hochgestellt; Farbe per --wp-clock-text / --wp-clock-muted */
    .clock {
      flex: 0 0 auto; display: flex; align-items: flex-start; gap: 3px; line-height: 1;
      font-size: 46px; font-weight: 500; font-variant-numeric: tabular-nums; letter-spacing: -0.5px;
      color: var(--wp-clock-text, var(--pz-text));
    }
    .clock .ss { font-size: 15px; font-weight: 400; margin-top: 2px; color: var(--wp-clock-muted, var(--pz-muted)); }
    .vsep { flex: 0 0 1px; align-self: stretch; margin: 2px 2px; background: linear-gradient(transparent, rgba(255, 255, 255, 0.12), transparent); }
    ha-card.card.light .vsep { background: linear-gradient(transparent, #cbd5e1, transparent); }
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
    /* Müll: schlichtes farbiges Symbol wie in der alten Karte (ohne Kreis, Ring und Schein) */
    .sec.waste .ic { width: 32px; height: 32px; border-radius: 0; background: none; box-shadow: none; }
    .sec.waste .ic ha-icon { --mdc-icon-size: 28px; filter: none; }
    .txt { min-width: 0; }
    .sec.waste.dimmed { opacity: 0.45; }
    .sec.waste { position: relative; }
    .sec.waste .stale { position: absolute; top: 6px; right: 8px; width: 9px; height: 9px; border-radius: 50%; background: #ef4444; box-shadow: 0 0 6px rgba(239,68,68,0.8); }
    .sec.clock-only { justify-content: center; }
    .sec.empty { justify-content: center; color: var(--pz-muted); font-size: 14px; }
    .big .dt { font: inherit; color: inherit; }
    .big { font-size: 22px; font-weight: 500; line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sub { font-size: 13px; color: var(--mc); margin-top: 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .side { flex: 0 0 auto; text-align: right; color: var(--tc); }
    .side .big { font-size: 22px; }
    .side .sub { display: flex; align-items: center; justify-content: flex-end; gap: 2px; }
    .side .sub ha-icon { --mdc-icon-size: 14px; }
    .wx { flex: 0 0 auto; width: 50px; height: 50px; }
    .wx svg { width: 100%; height: 100%; display: block; }
    .wx .rain { fill: var(--weather-icon-rain-color, #30b3ff); }
    .wx .sun { fill: var(--weather-icon-sun-color, #fdd93c); }
    .wx .moon { fill: var(--weather-icon-moon-color, #fcf497); }
    .wx .cloud-back { fill: var(--weather-icon-cloud-back-color, #d4d4d4); }
    .wx .cloud-front { fill: var(--weather-icon-cloud-front-color, #f9f9f9); }
    .wx .snow { fill: var(--weather-icon-snow-color, #f9f9f9); stroke: var(--weather-icon-snow-stroke-color, #d4d4d4); stroke-width: 1; paint-order: stroke; }
    .more {
      flex: 0 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 7px;
      padding: 9px 14px; border-radius: 16px; background: var(--pz-inset-bg); box-shadow: var(--pz-inset);
    }
    .row { --ic: var(--wp-icon, var(--c)); display: flex; align-items: center; gap: 7px; font-size: 14px; line-height: 1.2; white-space: nowrap; min-width: 0; color: var(--tc); }
    .row ha-icon { --mdc-icon-size: 19px; flex: 0 0 auto; color: var(--ic); }
    .row .n { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
    .row .d { color: var(--mc); flex: 0 0 auto; }
    /* weitere Leerungen als Zeile unter der nächsten Leerung */
    .sec.waste.below { flex-wrap: wrap; row-gap: 10px; }
    .sec.waste.below .more { flex: 1 1 100%; flex-direction: row; flex-wrap: nowrap; justify-content: space-evenly; gap: 6px 14px; padding: 8px 12px; }
    .sec.waste.below .row .d { color: var(--tc); }
    @container (max-width: 440px) {
      .big, .side .big { font-size: 18px; }
      .sec.waste .sub { display: none; }
      .main { gap: 10px; }
      .ic { width: 40px; height: 40px; }
      .wx { width: 42px; height: 42px; }
      .clock { font-size: 32px; }
      .clock .ss { font-size: 12px; }
      .has-clock .wbox { gap: 8px; }
      .has-clock .wbox .main { gap: 8px; }
      .ic ha-icon { --mdc-icon-size: 22px; }
      /* schmal (Handy): weitere Leerungen als Zeile unter der großen Anzeige */
      .sec.waste { flex-wrap: wrap; row-gap: 8px; }
      .sec.waste .more { flex: 1 1 100%; flex-direction: row; flex-wrap: nowrap; justify-content: space-between; gap: 6px; padding: 8px 10px; }
      .row { font-size: 13px; gap: 5px; }
      .row ha-icon { --mdc-icon-size: 16px; }
    }
  `;

  class GlassWindowCard extends HTMLElement {
    static getConfigElement() { return document.createElement(`${CARD}-editor`); }

    static getStubConfig(hass) {
      const ids = Object.keys(hass?.states || {});
      const own = ids.find((id) => id.startsWith("sensor.") && hass.states[id].attributes?.glass_cards_waste);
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
      applyCentral(this, this._config, this._hass);
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      applyCentral(this, this._config, hass);
      const c = this._config || {};
      const w = hass.states[weatherIdFor(c, hass)];
      const s = hass.states[c.entity];
      // formatierte Texte mit im Schlüssel: nach dem Laden der Übersetzungen (HA-Start) neu zeichnen
      const fmt = w && hass.formatEntityState ? hass.formatEntityState(w) + (hass.formatEntityAttributeValue ? hass.formatEntityAttributeValue(w, "temperature") : "") : "";
      const key = [fmt, w?.last_updated, hass.states[c.weather_entity]?.last_updated, s?.last_updated, centralDesign(hass)?.last_updated, hass.states["sun.sun"]?.state, hass.themes?.darkMode, hass.locale?.language, hass.user?.id, todayIso()].join("|");
      if (key !== this._last) { this._last = key; this._render(); }
    }

    getCardSize() {
      const c = this._config || {};
      return (c.show_weather !== false ? 1 : 0) + (wasteVisible(c, this._hass) ? 1 : 0) || 1;
    }
    getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

    connectedCallback() {
      this._tick();
      // Uhr: auf die volle Sekunde ausrichten, dann jede Sekunde nur den Text tauschen
      if (!this._timer) {
        this._timer = setTimeout(() => {
          this._tick();
          this._timer = setInterval(() => this._tick(), 1000);
        }, 1000 - (Date.now() % 1000));
      }
    }

    disconnectedCallback() {
      clearTimeout(this._timer);
      clearInterval(this._timer);
      this._timer = null;
    }

    _tick() {
      const root = this.shadowRoot;
      const hm = root?.querySelector(".clock .hm");
      if (!hm) return;
      const now = new Date();
      const tf = this._hass?.locale?.time_format;
      const hour12 = tf === "12" ? true : tf === "24" ? false : undefined;
      hm.textContent = now.toLocaleTimeString(this._hass?.locale?.language || "de", { hour: "2-digit", minute: "2-digit", hour12 });
      const ss = root.querySelector(".clock .ss");
      if (ss) ss.textContent = String(now.getSeconds()).padStart(2, "0");
    }

    _weatherHtml() {
      const c = this._config;
      const t = tr(this._hass);
      const clock = c.show_clock
        ? `<div class="clock"><span class="hm"></span>${c.clock_seconds !== false ? '<span class="ss"></span>' : ""}</div>`
        : "";
      if (c.show_weather === false) return `<div class="sec weather clock-only">${clock}</div>`;
      const wrap = (inner, color, more) =>
        `<div class="sec weather${clock ? " has-clock" : ""}" style="--c:${esc(color)}">${clock}${clock ? '<div class="vsep"></div>' : ""}<div class="wbox"${more ? ` data-more="${esc(more)}"` : ""}>${inner}</div></div>`;
      // GPS-Wetter (Standard) oder per Doppelklick das Heimatwetter (eingestellte Wetter-Entität)
      const gpsId = weatherIdFor(c, this._hass);
      const hasGps = gpsId && gpsId !== c.weather_entity;
      const wid = hasGps && this._useHome && c.weather_entity ? c.weather_entity : gpsId;
      const st = this._hass.states[wid];
      if (!st) {
        return wrap(`<div class="main"><div class="ic"><ha-icon icon="mdi:weather-cloudy-alert"></ha-icon></div>
          <div class="txt"><div class="big">${esc(c.weather_entity ? `${c.weather_entity}: ${t.unavailable}` : t.noentity)}</div></div></div>`, PALETTE.grey, "");
      }
      const [icon, color] = WEATHER[st.state] || ["mdi:weather-cloudy", PALETTE.grey];
      const svg = weatherSvg(st.state, this._hass.states["sun.sun"]?.state === "below_horizon");
      const iconHtml = svg ? `<div class="wx">${svg}</div>` : `<div class="ic"><ha-icon icon="${icon}"></ha-icon></div>`;
      const a = st.attributes;
      const cond = this._hass.formatEntityState ? this._hass.formatEntityState(st) : st.state;
      const name = c.weather_name || a.location_name || a.friendly_name || "";
      const temp = a.temperature !== undefined && a.temperature !== null
        ? (this._hass.formatEntityAttributeValue ? this._hass.formatEntityAttributeValue(st, "temperature") : `${a.temperature} ${a.temperature_unit || "°C"}`)
        : "";
      const hum = a.humidity !== undefined && a.humidity !== null ? `${Math.round(a.humidity)} %` : "";
      return wrap(`
          <div class="main">${iconHtml}
            <div class="txt"><div class="big">${esc(cond)}</div>${name ? `<div class="sub">${hasGps ? `<ha-icon class="src" icon="${wid === gpsId ? "mdi:map-marker" : "mdi:home"}"></ha-icon>` : ""}${esc(name)}</div>` : ""}</div></div>
          <div class="side"><div class="big">${esc(temp)}</div>${hum ? `<div class="sub"><ha-icon icon="mdi:water-percent"></ha-icon>${esc(hum)}</div>` : ""}</div>`,
        color, wid);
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
      // Datum als (TT.MM.JJJJ) hinter „in x Tagen“
      const date = c.show_date !== false ? ` <span class="dt">(${esc(fmtDate(first.date, c.date_format, lang))})</span>` : "";
      // Roter Punkt: Quelle liefert gerade nichts, gezeigt werden gespeicherte Termine
      let stale = "";
      if (st.attributes?.stale && c.stale_dot !== false) {
        const since = st.attributes.stale_since ? new Date(st.attributes.stale_since) : null;
        const when = since && !Number.isNaN(since.getTime()) ? since.toLocaleString(lang, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
        const tip = isDe(this._hass) ? `Gespeicherte Termine – die Quelle liefert gerade keine Daten${when ? ` (Stand ${when})` : ""}` : `Saved dates – the source delivers no data right now${when ? ` (as of ${when})` : ""}`;
        stale = `<span class="stale" title="${esc(tip)}"></span>`;
      }
      return `<div class="sec waste${c.more_position === "side" ? "" : " below"}" style="--c:${esc(s.color)}">${stale}
          <div class="main">
            <div class="ic"><ha-icon icon="${esc(s.icon)}"></ha-icon></div>
            <div class="txt">
              <div class="big" title="${esc(first.type)}">${esc(s.name)} ${esc(t.days(first.days))}${date}</div>
            </div>
          </div>
          ${rest.length ? `<div class="more">${rest.map((i) => {
            const rs = styleFor(i.type, types);
            return `<div class="row" style="--c:${esc(rs.color)}" title="${esc(i.type)}"><ha-icon icon="${esc(rs.icon)}"></ha-icon>${c.more_names ? `<span class="n">${esc(rs.name)}</span>` : ""}<span class="d">${esc(t.days(i.days))}</span></div>`;
          }).join("")}</div>` : ""}
        </div>`;
    }

    /** Läuft die Karte in der Vorschau des Karteneditors? (über Shadow-DOM-Grenzen hinweg suchen) */
    _isPreview() {
      if (this.preview === true || this.hasAttribute("preview")) return true;
      let n = this;
      for (let i = 0; n && i < 40; i++) {
        const tag = n.tagName;
        if (tag === "HUI-CARD-PREVIEW" || tag === "HUI-DIALOG-EDIT-CARD" || tag === "HUI-CARD-PICKER") return true;
        n = n.parentNode || n.host;
      }
      return false;
    }

    _render() {
      if (!this._config || !this._hass) return;
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      const c = this._config;
      const parts = [];
      if (c.show_weather !== false || c.show_clock) parts.push(this._weatherHtml());
      // Im Karteneditor (Vorschau) den Müllteil immer zeigen, auch wenn er nur für andere Benutzer gilt
      const editing = this._isPreview();
      if (editing ? c.show_waste !== false : wasteVisible(c, this._hass)) {
        const hiddenForMe = editing && !visibleBy(c, "waste_", this._hass);
        const w = this._wasteHtml();
        parts.push(hiddenForMe ? w.replace('class="sec waste', `title="${esc((isDe(this._hass) ? PERM.de : PERM.en).hidden)}" class="sec waste dimmed`) : w);
      }
      // Nichts sichtbar (z. B. Müll nur für andere Benutzer): Karte ausblenden, außer im Editor
      this.style.display = parts.length || editing ? "" : "none";
      if (!parts.length && editing) {
        parts.push(`<div class="sec empty">${isDe(this._hass) ? "Alle Teile ausgeblendet" : "All parts hidden"}</div>`);
      }

      const h = Number(c.height) > 0 ? `min-height:${Number(c.height)}px;` : "";
      const r = c.radius !== undefined && c.radius !== null && c.radius !== "" ? `border-radius:${Number(c.radius)}px;` : "";
      const cls = `card${isLight(c.card_style, this._hass) ? " light" : ""}${c.look === "soft" ? " soft" : ""}${c._embedded ? " embedded" : ""}`;
      // Tages-/Nachtfarbe für Texte; Symbole und Uhr nur, wenn eingeschaltet
      let night = "";
      const tint = tintOf(c, this._hass);
      if (tint) {
        const nc = colorOf(tint.color);
        // Symbole und Uhr behalten ihre Farben, außer es ist ausdrücklich eingeschaltet
        night += `--wp-weather-text:${nc};--wp-weather-muted:${nc};`;
        if (c.night_icons) night += `--wp-weather-icon:${nc};`;
        night += `--wp-text:${nc};`;
        if (c.night_icons) night += `--wp-icon:${nc};`;
      }
      // Uhr: eigene Farbe; nachts optional die Nachtfarbe; Sekunden etwas dunkler
      const clockNight = c.clock_night ?? c.night_clock;
      const clk = tint?.night && clockNight ? colorOf(tint.color) : c.clock_color ? colorOf(c.clock_color) : null;
      if (clk) night += `--wp-clock-text:${clk};--wp-clock-muted:color-mix(in srgb, ${clk} 70%, #000);`;
      this.shadowRoot.innerHTML = `<style>${CSS}${GLASS_CSS}${SOFT_CSS}
ha-card.card.embedded { padding-left: 4px !important; padding-right: 4px !important; }
ha-card.card.embedded { background: none !important; border: 0 !important; box-shadow: none !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
ha-card.card.embedded::before, ha-card.card.embedded::after { display: none !important; }
</style><ha-card class="${cls}" style="${esc(`${h}${r}${night}`)}">${parts.join('<div class="sep"></div>')}</ha-card>`;
      if (c.look !== "soft" && !c._embedded) glassLight(this.shadowRoot.querySelector("ha-card"));
      // Einfach-Klick: Details; Doppelklick/Doppeltippen: zwischen GPS- und Heimatwetter wechseln
      this.shadowRoot.querySelectorAll("[data-more]").forEach((el) => {
        el.addEventListener("click", () => {
          if (this._clickTimer) {
            clearTimeout(this._clickTimer);
            this._clickTimer = null;
            const gpsId = weatherIdFor(c, this._hass);
            if (gpsId && gpsId !== c.weather_entity && c.weather_entity) {
              this._useHome = !this._useHome;
              this._render();
            }
            return;
          }
          this._clickTimer = setTimeout(() => {
            this._clickTimer = null;
            this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId: el.dataset.more }, bubbles: true, composed: true }));
          }, 280);
        });
      });
      this._tick();
    }
  }

  /* ---------- Grafischer Editor ---------- */
  const EL = {
    de: {
      sec_weather: "Uhr und Wetter", sec_night: "Nachtfarbe (bei Sonnenuntergang)", colors_title: "Farben", day_title: "Tagesfarbe (Standard)", day_mode: "Eigene Tagesfarbe verwenden (sonst Farbe des HA-Designs)", day_color: "Tagesfarbe (Feld anklicken oder Hex-Wert eingeben)", night_sub: "Nachtfarbe (bei Sonnenuntergang)", night_central: "Zentrale Farben verwenden (Tages- und Nachtfarbe gleich für alle Glass-Karten mit diesem Schalter)", night_mode: "Bei Sonnenuntergang einfärben", night_icons: "Symbole einfärben (Tag und Nacht)", clock_title: "Uhr", clock_color: "Uhrfarbe (Feld anklicken oder Hex-Wert eingeben; Sekunden etwas dunkler)", clock_reset: "Designfarbe verwenden", clock_night: "Nachtfarbe folgen (nach Sonnenuntergang in der Nachtfarbe)", night_color: "Nachtfarbe (Feld anklicken oder Hex-Wert eingeben)", show_clock: "Uhr links neben dem Wetter anzeigen", clock_seconds: "Sekunden anzeigen", sec_waste: "Müllabfuhr", sec_look: "Darstellung",
      show_weather: "Wetter anzeigen", weather_follow_user: "Wetter am Standort des angemeldeten Benutzers (falls in Glass Cards eingerichtet)", weather_entity: "Wetter-Entität (bzw. Ersatz, wenn es für den Benutzer kein Standort-Wetter gibt)", weather_name: "Ortsname (optional, sonst Name der Entität)",
      show_waste: "Müllabfuhr anzeigen", entity: "Müll-Entität (Glass Cards oder Waste Collection Schedule)",
      waste_users: "Müllabfuhr sichtbar für (Haken = sieht die Müllabfuhr)",
      days: "Zeitraum (Tage)", count: "Anzahl weitere Leerungen",
      card_style: "Design", height: "Mindesthöhe (px, 0 = automatisch)", radius: "Eckenradius (px)", stale_dot: "Roter Punkt, wenn gespeicherte statt aktueller Termine gezeigt werden", show_date: "Datum der nächsten Leerung anzeigen", date_format: "Datumsformat (Auswahl oder eigenes Muster: DD, MM, YYYY, ddd, MMMM …)", date_auto: "Automatisch (Sprache und Region von Home Assistant)", more_position: "Weitere Leerungen", more_names: "Namen der weiteren Leerungen anzeigen", pos: [["below", "unter der nächsten Leerung"], ["side", "rechts daneben"]],
      match: "Erkennen an (Stichwörter, kommagetrennt)", name: "Anzeigename (optional)", icon: "Symbol", color: "Farbe",
      types: "Abfallarten", add: "Abfallart hinzufügen", reset: "Standard wiederherstellen",
      hint: "Die erste passende Zeile gilt. Groß-/Kleinschreibung egal.",
      look: "Stil", looks: [["glass", "Glas"], ["soft", "Soft (erhaben)"]], styles: [["prism_auto", "Automatisch (folgt Home Assistant)"], ["prism", "Dunkel"], ["prism_light", "Hell"]],
    },
    en: {
      sec_weather: "Clock and weather", sec_night: "Night color (after sunset)", colors_title: "Colors", day_title: "Day color (default)", day_mode: "Use own day color (else the HA theme color)", day_color: "Day color (click the swatch or enter a hex value)", night_sub: "Night color (after sunset)", night_central: "Use central colors (same day and night color for all Glass cards with this switch)", night_mode: "Tint after sunset", night_icons: "Tint icons (day and night)", clock_title: "Clock", clock_color: "Clock color (click the swatch or enter a hex value; seconds slightly darker)", clock_reset: "Use theme color", clock_night: "Follow night color (after sunset)", night_color: "Night color (click the swatch or enter a hex value)", show_clock: "Show clock left of the weather", clock_seconds: "Show seconds", sec_waste: "Waste pickup", sec_look: "Appearance",
      show_weather: "Show weather", weather_follow_user: "Weather at the location of the signed-in user (if set up in Glass Cards)", weather_entity: "Weather entity (fallback if the user has no location weather)", weather_name: "Location name (optional, else entity name)",
      show_waste: "Show waste pickup", entity: "Waste entity (Glass Cards or Waste Collection Schedule)",
      waste_users: "Waste pickup visible for (checked = sees it)",
      days: "Window (days)", count: "Number of further pickups",
      card_style: "Style", height: "Minimum height (px, 0 = auto)", radius: "Corner radius (px)", stale_dot: "Red dot when saved instead of current dates are shown", show_date: "Show date of next pickup", date_format: "Date format (pick one or type a pattern: DD, MM, YYYY, ddd, MMMM …)", date_auto: "Automatic (language and region of Home Assistant)", more_position: "Further pickups", more_names: "Show names of further pickups", pos: [["below", "below the next pickup"], ["side", "to the right"]],
      match: "Match (keywords, comma separated)", name: "Display name (optional)", icon: "Icon", color: "Color",
      types: "Waste types", add: "Add waste type", reset: "Restore defaults",
      hint: "The first matching row wins. Case does not matter.",
      look: "Look", looks: [["glass", "Glass"], ["soft", "Soft (raised)"]], styles: [["prism_auto", "Automatic (follows Home Assistant)"], ["prism", "Dark"], ["prism_light", "Light"]],
    },
  };

  class GlassWindowCardEditor extends HTMLElement {
    setConfig(config) {
      const migrated = migratePerm(config, "waste_");
      this._config = { ...DEFAULTS, ...migrated };
      // alte Schlüssel wurden umgestellt: einmal melden, damit „Speichern“ sie übernimmt
      if (migrated !== config) queueMicrotask(() => this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: this._config }, bubbles: true, composed: true })));
      if (!Array.isArray(this._config.types) || !this._config.types.length) this._config.types = DEFAULT_TYPES.map((x) => ({ ...x }));
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this.shadowRoot?.querySelectorAll("ha-form").forEach((f) => { f.hass = hass; });
      nightSync(this);
      if (!this._built) this._render();
    }

    get _l() { return isDe(this._hass) ? EL.de : EL.en; }

    _weatherSchema() {
      return [
        { name: "show_clock", selector: { boolean: {} } },
        { name: "clock_seconds", selector: { boolean: {} } },
        { name: "show_weather", selector: { boolean: {} } },
        { name: "weather_follow_user", selector: { boolean: {} } },
        { name: "weather_entity", selector: { entity: { domain: "weather" } } },
        { name: "weather_name", selector: { text: {} } },
      ];
    }

    _wasteSchema() {
      const l = this._l;
      return [
        { name: "show_waste", selector: { boolean: {} } },
        { name: "entity", selector: { entity: { filter: [{ integration: "glass_cards" }, { integration: "waste_collection_schedule", domain: "sensor" }] } } },
        { type: "grid", name: "", schema: [
          { name: "days", selector: { number: { min: 1, max: 90, step: 1, mode: "box" } } },
          { name: "count", selector: { number: { min: 0, max: 6, step: 1, mode: "box" } } },
        ] },
        { name: "show_date", selector: { boolean: {} } },
        { name: "stale_dot", selector: { boolean: {} } },
        { name: "date_format", selector: { select: { mode: "dropdown", custom_value: true, options: DATE_FORMATS.map((f) => ({ value: f, label: f === "auto" ? l.date_auto : `${fmtDate("2026-12-14", f, this._hass?.locale?.language || "de")}  (${f})` })) } } },
        { name: "more_position", selector: { select: { mode: "dropdown", options: l.pos.map(([value, label]) => ({ value, label })) } } },
        { name: "more_names", selector: { boolean: {} } },
      ];
    }

    _lookSchema() {
      const l = this._l;
      return [
        { name: "look", selector: { select: { mode: "dropdown", options: l.looks.map(([value, label]) => ({ value, label })) } } },
        { name: "card_style", selector: { select: { mode: "dropdown", options: l.styles.map(([value, label]) => ({ value, label })) } } },
        { type: "grid", name: "", schema: [
          { name: "height", selector: { number: { min: 0, max: 300, step: 1, mode: "box" } } },
          { name: "radius", selector: { number: { min: 0, max: 40, step: 1, mode: "box" } } },
        ] },
      ];
    }

    // unter der Farbe: was eingefärbt wird und unter welcher Bedingung
    _nightMoreSchema() {
      return [
        { name: "night_icons", selector: { boolean: {} } },
      ];
    }

    /** Uhr: Farbfeld + Hex, Knopf „Designfarbe verwenden“ (zurücksetzen) und Schalter „Nachtfarbe folgen“ */
    _clockBox(l) {
      const box = document.createElement("div");
      const head = document.createElement("div");
      head.className = "sub";
      head.textContent = l.clock_title;
      this._clockColor = colorRow(l.clock_color, this._config.clock_color || "#f4f4f5", (v) => this._update({ ...this._config, clock_color: v }));
      const reset = document.createElement("button");
      reset.textContent = l.clock_reset;
      reset.style.cssText = "margin: 2px 0 6px; padding: 4px 10px; font-size: 13px;";
      reset.addEventListener("click", () => {
        const { clock_color, ...rest } = this._config;
        this._update(rest);
        this._syncClock();
      });
      this._clockForm = this._form([{ name: "clock_night", selector: { boolean: {} } }], this._config, (v) => {
        const { night_clock, ...rest } = this._config;
        this._update({ ...rest, clock_night: !!v.clock_night });
      });
      box.append(head, this._clockColor, reset, this._clockForm);
      return box;
    }

    _syncClock() {
      if (!this._clockColor) return;
      this._clockColor.setValue(this._config.clock_color || "#f4f4f5");
      this._clockForm.data = { ...this._config, clock_night: !!(this._config.clock_night ?? this._config.night_clock) };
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
        [this._fWeather, this._fWaste, this._fLook].forEach((f) => { f.data = this._config; });
        nightSync(this);
        if (this._nightMore) this._nightMore.data = this._config;
        this._syncClock();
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
        ${SECTION_CSS}
      </style><div class="secs"></div>`;
      const merge = (v) => this._update({ ...this._config, ...v });
      const secW = section(l.sec_weather);
      const secM = section(l.sec_waste);
      const secL = section(l.sec_look);
      root.querySelector(".secs").append(secW, secM, secL);
      this._fWeather = this._form(this._weatherSchema(), this._config, merge);
      secW.querySelector(".sb").append(this._fWeather);
      this._fWaste = this._form(this._wasteSchema(), this._config, merge);
      const typesBox = document.createElement("div");
      typesBox.className = "types";
      typesBox.innerHTML = `<div class="sub2">${esc(l.types)}</div><div class="hint">${esc(l.hint)}</div><div class="list"></div>
        <div class="actions"><button class="add"><ha-icon icon="mdi:plus" style="--mdc-icon-size:18px"></ha-icon> ${esc(l.add)}</button><button class="reset">${esc(l.reset)}</button></div>`;
      secM.querySelector(".sb").append(this._fWaste, permEditor(this._hass, this._config, "waste_", false, (patch) => this._update(applyPatch(this._config, patch))), typesBox);
      this._fLook = this._form(this._lookSchema(), this._config, merge);
      const colorsHead = document.createElement("div");
      colorsHead.className = "sub2";
      colorsHead.textContent = l.colors_title;

      this._nightMore = this._form(this._nightMoreSchema(), this._config, merge);
      secL.querySelector(".sb").append(this._fLook, colorsHead, buildColorBox(this, l, (schema, cb) => this._form(schema, this._config, cb), [this._nightMore, this._clockBox(l)]));
      this._syncClock();

      const list = root.querySelector(".list");
      this._typeForms = types.map((tp, i) => {
        const box = document.createElement("div");
        box.className = "type";
        box.innerHTML = `<div class="bar"><ha-icon class="pv" icon="${esc(tp.icon || FALLBACK.icon)}" style="color:${esc(colorOf(tp.color))}"></ha-icon>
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

  if (!customElements.get(CARD)) customElements.define(CARD, GlassWindowCard);
  if (!customElements.get(`${CARD}-editor`)) customElements.define(`${CARD}-editor`, GlassWindowCardEditor);
  if (!customElements.get(LEGACY)) customElements.define(LEGACY, class extends GlassWindowCard {});
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === CARD)) {
    window.customCards.push({
      type: CARD, name: "Glass Window", preview: true,
      description: "Uhr, Wetter und Müllabfuhr auf einen Blick, im Glas-Look",
    });
  }
  console.info(`%c GLASS-WINDOW %c ${VERSION} `, "background:#4ade80;color:#052e16;border-radius:3px 0 0 3px", "background:#1e2024;color:#86efac;border-radius:0 3px 3px 0");
})();

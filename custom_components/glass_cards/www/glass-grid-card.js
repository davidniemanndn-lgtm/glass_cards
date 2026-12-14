/*
 * Glass Grid Card – Navigations-Buttons in einer gemeinsamen Karte im Glas-Look,
 * getrennt durch dezente Linien, mit horizontalen Trennern (Spacer).
 * Grafischer Editor: Buttons und Trenner anlegen, verschieben, löschen; Sichtbarkeit je Benutzer.
 */
(() => {
  const VERSION = "2026.12.81";
  const CARD = "glass-grid-card";
  // Symbolstil „Modern“: gefüllte Standardsymbole durch schlanke Umriss-Varianten ersetzen (nur Anzeige, die Konfiguration bleibt)
  const MODERN_ICONS = {
    "mdi:sofa": "mdi:sofa-outline", "mdi:bed": "mdi:bed-outline", "mdi:chair-rolling": "mdi:desk-lamp", "mdi:desk": "mdi:desk-lamp",
    "mdi:duck": "mdi:shower-head", "mdi:tree": "mdi:tree-outline", "mdi:shield": "mdi:shield-home-outline", "mdi:shield-home": "mdi:shield-home-outline",
    "mdi:home": "mdi:home-outline", "mdi:function": "mdi:function-variant", "mdi:printer-3d": "mdi:printer-3d-nozzle-outline",
    "mdi:tools": "mdi:wrench-outline", "mdi:wrench": "mdi:wrench-outline", "mdi:printer": "mdi:printer-outline", "mdi:lightbulb": "mdi:lightbulb-outline",
    "mdi:bell": "mdi:bell-outline", "mdi:cog": "mdi:cog-outline", "mdi:account": "mdi:account-outline", "mdi:calendar": "mdi:calendar-outline",
    "mdi:car": "mdi:car-outline", "mdi:heart": "mdi:heart-outline", "mdi:star": "mdi:star-outline", "mdi:lock": "mdi:lock-outline",
    "mdi:camera": "mdi:camera-outline", "mdi:information": "mdi:information-outline", "mdi:water": "mdi:water-outline", "mdi:flash": "mdi:flash-outline",
    "mdi:trash-can": "mdi:trash-can-outline", "mdi:delete": "mdi:delete-outline", "mdi:map-marker": "mdi:map-marker-outline", "mdi:flower": "mdi:flower-outline",
    "mdi:sprout": "mdi:sprout-outline", "mdi:battery": "mdi:battery-outline", "mdi:alarm-light": "mdi:alarm-light-outline", "mdi:music-note": "mdi:music-note-outline",
    "mdi:garage": "mdi:garage-variant", "mdi:silverware-fork-knife": "mdi:silverware-variant", "mdi:solar-power": "mdi:solar-power-variant-outline",
  };
  // Editor: Schalter „Name anzeigen“ (an = Standard) wird als hide_name gespeichert
  // Editor: Standardwerte der Karte sichtbar machen (leere Auswahl = Standard)
  const cardShow = (c) => ({ ...c, look: c.look || "glass", icon_style: c.icon_style || "standard", value_position: c.value_position || "top", value_pill: c.value_pill || "text", align: c.align || "center", card_style: c.card_style || "auto" });
  const withShow = (d) => ({ ...d, show_name: !d.hide_name, show_value: !d.hide_value, show_frost: !d.frost_hide, show_mold: !d.mold_hide,
    ...(d.type === "spacer" ? { spacer_style: d.spacer_style || "center" } : d.type === "card" ? { card_size: d.card_size || "full", ...(isCam(d.card) ? { ...camFields(d.card, d), cam_order: d.cam_order && d.cam_order.length ? d.cam_order : ["call", "door", "siren", "quality", "sound", "light", "talk", "reply", "full", "more"], cam_ring_tile: d.cam_ring_tile !== false, cam_ring_popup: d.cam_ring_popup !== false, cam_ring_open: !!d.cam_ring_open, cam_quality_text: !!d.cam_quality_text, cam_quality_badge: !!d.cam_quality_badge, cam_call_layout: d.cam_call_layout || (d.cam_call_big ? "row" : "normal"), cam_door_confirm: d.cam_door_confirm !== false, cam_cache: d.cam_cache !== false, cam_zoom: d.cam_zoom !== false, cam_ring_minutes: Number(d.cam_ring_minutes) || 5 } : {}) } : ["placeholder", "window", "group"].includes(d.type) ? {} : { tap_action: effTap(d), hold_action: d.hold_action || "none", gauge_mode: d.gauge_mode || "auto", graph_hours: String(d.graph_hours || "24"), graph_color: d.graph_color || "single", room_type: d.room_type || "living" }) });
  // eingebettete Kamera (picture-entity / picture-glance mit Kamera): Livestream oder Standbild, Pop-up oder Sprung
  const isCam = (card) => !!card && ["picture-entity", "picture-glance"].includes(card.type) && (String(card.entity || "").startsWith("camera.") || !!card.camera_image);
  const camFields = (card, it) => ({ cam_view: card.camera_view === "live" ? "live" : "still", cam_tap: it?.cam_popup === "glass" ? "glass" : card.tap_action?.action === "navigate" ? "navigate" : "popup", cam_path: card.tap_action?.navigation_path || "" });
  const applyCam = (card, v) => {
    const out = { ...card, camera_view: v.cam_view === "live" ? "live" : "auto" };
    out.tap_action = v.cam_tap === "navigate" ? { action: "navigate", navigation_path: v.cam_path || "" } : v.cam_tap === "glass" ? { action: "none" } : { action: "more-info" };
    return out;
  };

  /* Glass-Pop-up für Kameras: Livebild plus Knöpfe der Kamera (Sprechen, Ton, Sirene, Licht, Schnellantwort) */
  // Türklingel: Klingel-Entität am Gerät der Kamera finden (Reolink „Besucher“, Ereignis „doorbell“ u. a.)
  const RING_KEYS = ["visitor", "doorbell", "ring", "doorbell_press", "pressed"];
  const ringCache = {};
  const ringEntityOf = (hass, cam) => {
    const c = ringCache[cam];
    if (c && Date.now() - c.t < 60000) return c.id;
    const dev = hass?.entities?.[cam]?.device_id;
    const hit = dev ? Object.values(hass.entities).find((e) => e.device_id === dev && (
      (e.entity_id.startsWith("binary_sensor.") && RING_KEYS.includes(e.translation_key)) ||
      (e.entity_id.startsWith("event.") && (hass.states[e.entity_id]?.attributes?.device_class === "doorbell" || RING_KEYS.includes(e.translation_key))))) : null;
    // Glass-Cards-Türklingel (Sensor „Letztes Klingeln“), falls eingerichtet
    const gs = Object.entries(hass?.states || {}).find(([, st]) => st.attributes?.glass_cards_doorbell === cam);
    ringCache[cam] = { t: Date.now(), id: hit?.entity_id || null, gs: gs ? gs[0] : null };
    return ringCache[cam].id;
  };
  const RING_SEEN = {};
  /** Zeitpunkt (ms) des letzten Klingelns, 0 = keins bekannt */
  const lastRing = (hass, cam) => {
    const r = ringEntityOf(hass, cam);
    const gs = ringCache[cam]?.gs;
    let t = 0;
    const g = gs && hass.states[gs]?.state;
    if (g && !Number.isNaN(Date.parse(g))) t = Date.parse(g);
    if (!r) return t;
    const st = hass.states[r];
    if (r.startsWith("binary_sensor.") && st?.state === "on") RING_SEEN[r] = Math.max(RING_SEEN[r] || 0, Date.parse(st.last_changed) || Date.now());
    if (r.startsWith("event.") && st && !Number.isNaN(Date.parse(st.state))) t = Math.max(t, Date.parse(st.state));
    return Math.max(t, RING_SEEN[r] || 0);
  };
  const isDoorbell = (hass, cam) => !!ringEntityOf(hass, cam) || !!ringCache[cam]?.gs;
  // Laufende Sirenen seitenweit merken (Ende + Abschalt-Timer), damit ein neu geöffnetes Pop-up sie wieder anzeigt
  const SIREN_RUN = {};
  const camPopup = (getHass, entity, hide = [], noLabel = false, order = [], sirenSafe = false, opts = {}) => {
    const off = (k) => Array.isArray(hide) && hide.includes(k);
    const hass = getHass();
    if (!hass || !hass.states[entity]) return;
    const de = isDe(hass);
    const T = de
      ? { q_fluent: "Flüssig", q_hq: "HQ", q_auto: "Auto", quality: "Bildqualität (tippen zum Wechseln)", door: "Tür öffnen", door_arm: "Nochmal tippen, um die Tür zu öffnen", door_done: "Tür wird geöffnet", call: "Anrufen", hangup: "Auflegen", talk: "Sprechen", talk_on: "Beenden", sound: "Ton", siren: "Sirene", siren_arm: "Nochmal tippen, um die Sirene auszulösen", siren_off: "Sirene aus", siren_running: (n) => `Sirene läuft noch ${n} s – zum Ausschalten tippen`, light: "Licht", reply: "Antwort", full: "Vollbild", more: "Details", close: "Schließen", talk_https: "Sprechen geht nur über eine sichere Verbindung (https://, z. B. über deine externe Adresse oder die App).", talk_na: "Gegensprechen ist erst möglich, wenn das Livebild läuft." }
      : { q_fluent: "Smooth", q_hq: "HQ", q_auto: "Auto", quality: "Picture quality (tap to switch)", door: "Open door", door_arm: "Tap again to open the door", door_done: "Opening the door", call: "Answer", hangup: "Hang up", talk: "Talk", talk_on: "Stop", sound: "Sound", siren: "Siren", siren_arm: "Tap again to sound the siren", siren_off: "Siren off", siren_running: (n) => `Siren sounding for ${n} s more – tap to stop`, light: "Light", reply: "Reply", full: "Full screen", more: "Details", close: "Close", talk_https: "Talking needs a secure connection (https://, e.g. your external address or the app).", talk_na: "Talking works once the live image is running." };
    const root = document.querySelector("home-assistant")?.shadowRoot || document.body;
    root.querySelector(".gc-campop")?.remove();
    const dev = hass.entities?.[entity]?.device_id;
    const sib = dev ? Object.values(hass.entities).filter((e) => e.device_id === dev && !e.hidden && !e.entity_category && e.entity_id !== entity).map((e) => e.entity_id) : [];
    const pick = (dom) => sib.filter((id) => id.startsWith(`${dom}.`));
    const st0 = hass.states[entity];
    const ov = document.createElement("div");
    ov.className = `gc-campop${noLabel ? " nolbl" : ""}`;
    ov.innerHTML = `<style>
      .gc-campop { position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.55); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); font-family: var(--paper-font-body1_-_font-family, Roboto, sans-serif); }
      .gc-campop .pn { width: min(760px, 96vw); max-height: 96vh; overflow: auto; border-radius: 20px; background: rgba(28,30,34,0.78); -webkit-backdrop-filter: blur(24px) saturate(1.3); backdrop-filter: blur(24px) saturate(1.3); border: 1px solid rgba(255,255,255,0.12); box-shadow: 0 20px 60px rgba(0,0,0,0.55); color: #f1f5f9; }
      .gc-campop .hd { display: flex; align-items: center; gap: 10px; padding: 12px 14px 10px 18px; }
      .gc-campop .tt { flex: 1; font-size: 16px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gc-campop .x { width: 36px; height: 36px; border-radius: 50%; border: 0; background: rgba(255,255,255,0.08); color: inherit; cursor: pointer; display: flex; align-items: center; justify-content: center; }
      .gc-campop .vid { position: relative; background: #000; aspect-ratio: 16 / 9; display: flex; align-items: center; justify-content: center; overflow: hidden; }
      .gc-campop .vid ha-camera-stream { width: 100%; }
      /* Option cam_zoom: Bild mit Fingern zoomen und verschieben (Anzeigen wie Qualität bleiben fest) */
      .gc-campop .vid.zm { touch-action: none; }
      .gc-campop .vid.zm > :not(.qt):not(.qb) { transform: translate(var(--zx, 0px), var(--zy, 0px)) scale(var(--zs, 1)); transform-origin: center center; }
      .gc-campop .vid.zm.zoomed { cursor: grab; }
      .gc-campop .bar { display: flex; flex-wrap: nowrap; justify-content: space-evenly; gap: 4px; padding: 14px 8px 14px; }
      .gc-campop .bar.hasbig { align-items: flex-start; }
      .gc-campop .callrow { display: flex; justify-content: center; padding: 0 8px 18px; }
      .gc-campop .callrow:empty { display: none; }
      .gc-campop .callrow .cb { flex: 0 0 auto; max-width: none; }
      .gc-campop .callrow .ci { width: clamp(62px, 19vw, 78px); max-width: none; }
      .gc-campop .callrow ha-icon { --mdc-icon-size: clamp(30px, 9vw, 38px); }
      .gc-campop .qt { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); padding: 8px 16px; border-radius: 14px; background: rgba(0,0,0,0.6); -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px); color: #fff; font-size: 18px; font-weight: 700; display: flex; align-items: center; gap: 8px; pointer-events: none; opacity: 0; transition: opacity 0.25s; z-index: 3; }
      .gc-campop .qt.show { opacity: 1; }
      .gc-campop .qb { position: absolute; top: 8px; left: 8px; padding: 3px 9px; border-radius: 10px; background: rgba(0,0,0,0.55); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); color: #fff; font-size: 12px; font-weight: 700; pointer-events: none; z-index: 2; opacity: 0; transition: opacity 0.4s; }
      .gc-campop .qb.show { opacity: 1; }
      .gc-campop .ci .qtx { font-size: clamp(9px, 2.6vw, 12px); font-weight: 800; letter-spacing: -0.2px; line-height: 1; }
      .gc-campop .qt ha-icon { --mdc-icon-size: 22px; }
      .gc-campop .cb.big { flex: 1.7 1 0; max-width: 120px; }
      .gc-campop .cb.big .ci { max-width: clamp(58px, 17vw, 80px); }
      .gc-campop .cb.big ha-icon { --mdc-icon-size: clamp(28px, 8vw, 38px); }
      .gc-campop .bar { min-width: 0; overflow: hidden; }
      .gc-campop .pn { max-width: 96vw; box-sizing: border-box; }
      .gc-campop .cb { flex: 1 1 0; min-width: 0; max-width: 84px; display: flex; flex-direction: column; align-items: center; gap: 6px; background: none; border: 0; color: inherit; cursor: pointer; font: inherit; font-size: clamp(10px, 2.8vw, 12px); padding: 0; }
      .gc-campop .cl { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gc-campop.nolbl .cl { display: none; }
      .gc-campop.nolbl .bar { padding: 16px 8px 16px; }
      .gc-campop .ci { width: 100%; max-width: clamp(38px, 11vw, 52px); height: auto; aspect-ratio: 1; box-sizing: border-box; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #38bdf8; border: 1px solid rgba(56,189,248,0.55); background: radial-gradient(circle, rgba(56,189,248,0.14), rgba(56,189,248,0.04)); box-shadow: 0 0 14px rgba(56,189,248,0.25); --mdc-icon-size: clamp(18px, 5.4vw, 24px); transition: background .2s, color .2s; }
      .gc-campop .ci { position: relative; }
      .gc-campop .cnt { position: absolute; top: -4px; right: -6px; min-width: 20px; height: 20px; padding: 0 4px; box-sizing: border-box; border-radius: 10px; background: #ef4444; color: #fff; font-size: 11px; font-weight: 700; line-height: 20px; text-align: center; box-shadow: 0 0 8px rgba(239,68,68,0.6); }
      .gc-campop .cb.on .ci { background: #38bdf8; color: #0b1220; }
      .gc-campop.max .pn { width: 100vw; height: 100vh; height: 100dvh; max-height: none; border-radius: 0; display: flex; flex-direction: column; }
      .gc-campop.max .vid { flex: 1 1 auto; aspect-ratio: auto; min-height: 0; }
      .gc-campop.max .vid ha-camera-stream { height: 100%; }
      /* Vollbild am iPhone: Kopfzeile mit Schließen (✕) und Knopfleiste nicht unter Statusleiste bzw. Home-Balken */
      .gc-campop.max .pn { padding-top: env(safe-area-inset-top, 0px); padding-bottom: env(safe-area-inset-bottom, 0px); }
      .gc-campop .cb.door .ci { color: #fbbf24; border-color: rgba(251,191,36,0.7); box-shadow: 0 0 16px rgba(251,191,36,0.4); }
      .gc-campop .cb.door.on .ci { background: #fbbf24; color: #1f2937; }
      .gc-campop .cb.call .ci { color: #22c55e; border-color: rgba(34,197,94,0.7); box-shadow: 0 0 16px rgba(34,197,94,0.45); }
      .gc-campop .cb.call.on .ci { background: #ef4444; color: #fff; border-color: #ef4444; box-shadow: 0 0 16px rgba(239,68,68,0.55); }
      .gc-campop .cb.call.ring:not(.on) .ci { background: #22c55e; color: #fff; animation: gc-ring 1s ease-in-out infinite; }
      @keyframes gc-ring { 0%, 100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(34,197,94,0.7); } 50% { transform: scale(1.08); box-shadow: 0 0 0 10px rgba(34,197,94,0); } }
      .gc-campop .cb.warn .ci { color: #ef4444; border-color: rgba(239,68,68,0.7); box-shadow: 0 0 16px rgba(239,68,68,0.45); }
      .gc-campop .cb.warn.on .ci { background: #ef4444; color: #fff; }
      .gc-campop .cb.off { opacity: 0.45; }
      .gc-campop .msg { padding: 0 18px 14px; text-align: center; font-size: 12px; color: #cbd5e1; }
      .gc-campop .msg:empty, .gc-campop .menu[hidden] { display: none; }
      .gc-campop .menu { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; padding: 0 14px 14px; }
      .gc-campop .menu button { border-radius: 14px; border: 1px solid rgba(255,255,255,0.18); background: rgba(255,255,255,0.06); color: inherit; padding: 7px 12px; cursor: pointer; font: inherit; font-size: 13px; }
    </style><div class="pn"><div class="hd"><span class="tt"></span><button class="x" title="${esc(T.close)}"><ha-icon icon="mdi:close"></ha-icon></button></div><div class="vid"></div><div class="bar"></div><div class="callrow"></div><div class="menu" hidden></div><div class="msg"></div></div>`;
    ov.querySelector(".tt").textContent = (dev && (hass.devices?.[dev]?.name_by_user || hass.devices?.[dev]?.name)) || st0.attributes.friendly_name || entity;
    // Bildqualität: weitere Kamera-Entitäten desselben Geräts (Reolink: Flüssig = SD, HQ = HD, Auto = Adaptiv)
    const qKind = (id) => {
      const tk = hass.entities?.[id]?.translation_key || "";
      if (/_(sd|sub|fluent|flussig|fluessig)$/.test(id) || tk === "sub") return "fluent";
      if (/_(hd|main|clear|klar)$/.test(id) || tk === "main") return "hq";
      if (/_(adaptiv|adaptive|auto|ext)$/.test(id) || tk === "ext") return "auto";
      return "";
    };
    const qOrder = { fluent: 0, hq: 1, auto: 2, "": 3 };
    const streams = [entity, ...pick("camera")].filter((id, i, a) => a.indexOf(id) === i && hass.states[id] && hass.states[id].state !== "unavailable")
      .sort((a, b) => qOrder[qKind(a)] - qOrder[qKind(b)]);
    const qKey = `gc_cam_q_${entity}`;
    let cur = entity;
    try { const saved = localStorage.getItem(qKey); if (saved && streams.includes(saved)) cur = saved; } catch (e) { /* egal */ }
    const mkStream = (id) => {
      const el = document.createElement("ha-camera-stream");
      el.hass = getHass() || hass;
      el.stateObj = (getHass() || hass).states[id];
      el.muted = true;
      el.controls = false;
      return el;
    };
    let s = mkStream(cur);
    ov.querySelector(".vid").appendChild(s);
    // Kamera-Vorschau: gespeichertes Bild zeigen, bis der Livestream läuft
    if (opts?.cache !== false) snapCover(hass, entity, ov.querySelector(".vid"), ov.querySelector(".vid"), "contain");
    // Option: Bild mit zwei Fingern zoomen (bis 5-fach), vergrößert mit einem Finger verschieben, Doppeltippen = zurück
    if (opts?.zoom !== false) {
      const zv = ov.querySelector(".vid");
      zv.classList.add("zm");
      let z = 1, x = 0, y = 0, base = null, lastTap = 0, moved = false;
      const pts = new Map();
      const apply = () => {
        z = Math.min(5, Math.max(1, z));
        const r = zv.getBoundingClientRect();
        const mx = (r.width * (z - 1)) / 2, my = (r.height * (z - 1)) / 2;
        x = Math.max(-mx, Math.min(mx, x));
        y = Math.max(-my, Math.min(my, y));
        if (z === 1) { x = 0; y = 0; }
        zv.style.setProperty("--zs", String(z));
        zv.style.setProperty("--zx", `${x}px`);
        zv.style.setProperty("--zy", `${y}px`);
        zv.classList.toggle("zoomed", z > 1.01);
      };
      const snapNow = () => {
        const p = [...pts.values()];
        const mid = p.length > 1 ? { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 } : p[0];
        const d = p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0;
        base = { z, x, y, mid, d, n: p.length };
      };
      zv.addEventListener("pointerdown", (e) => {
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        try { zv.setPointerCapture(e.pointerId); } catch (err) { /* egal */ }
        if (pts.size === 1) moved = false;
        snapNow();
      });
      zv.addEventListener("pointermove", (e) => {
        if (!pts.has(e.pointerId) || !base) return;
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const p = [...pts.values()];
        if (p.length > 1 && base.n > 1 && base.d > 0) {
          const mid = { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 };
          const d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
          z = base.z * (d / base.d);
          const f = Math.min(5, Math.max(1, z)) / base.z;
          x = base.x * f + (mid.x - base.mid.x);
          y = base.y * f + (mid.y - base.mid.y);
          moved = true;
          apply();
        } else if (p.length === 1 && base.n === 1 && z > 1.01) {
          const dx = p[0].x - base.mid.x, dy = p[0].y - base.mid.y;
          if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
          x = base.x + dx;
          y = base.y + dy;
          apply();
        } else if (p.length === 1 && Math.abs(p[0].x - base.mid.x) + Math.abs(p[0].y - base.mid.y) > 10) moved = true;
      });
      const up = (e) => {
        if (!pts.has(e.pointerId)) return;
        pts.delete(e.pointerId);
        if (pts.size === 0) {
          const now = Date.now();
          if (!moved && now - lastTap < 320) { z = 1; apply(); lastTap = 0; }
          else lastTap = moved ? 0 : now;
          base = null;
        } else snapNow();
      };
      zv.addEventListener("pointerup", up);
      zv.addEventListener("pointercancel", up);
      zv.addEventListener("wheel", (e) => { e.preventDefault(); const z0 = z; z = z * Math.exp(-e.deltaY * 0.0015); apply(); const f = z / z0; x *= f; y *= f; apply(); }, { passive: false });
      // iPhone: Zoom der ganzen Seite im Bildbereich verhindern
      zv.addEventListener("gesturestart", (e) => e.preventDefault());
      zv.addEventListener("touchmove", (e) => { if (e.touches.length > 1 || z > 1.01) e.preventDefault(); }, { passive: false });
    }
    const bar = ov.querySelector(".bar");
    const msg = ov.querySelector(".msg");
    const menu = ov.querySelector(".menu");
    const say = (t) => { msg.textContent = t || ""; };
    const DEF = ["call", "door", "siren", "quality", "sound", "light", "talk", "reply", "full", "more"];
    const ord = (Array.isArray(order) ? order.filter((k) => DEF.includes(k)) : []);
    const anchors = {};
    [...ord, ...DEF.filter((k) => !ord.includes(k))].forEach((k) => { const a = document.createElement("span"); a.hidden = true; anchors[k] = a; bar.appendChild(a); });
    const grpOf = (key) => (key.includes(".") ? ({ siren: "siren", light: "light", select: "reply" })[key.split(".")[0]] || "more" : key);
    const btn = (key, icon, label, onClick, cls = "") => {
      const b = document.createElement("button");
      b.className = `cb ${cls}`;
      b.dataset.k = key;
      b.innerHTML = `<span class="ci"><ha-icon icon="${icon}"></ha-icon></span><span class="cl"></span>`;
      b.querySelector(".cl").textContent = label;
      b.title = label;
      b.addEventListener("click", (e) => { e.stopPropagation(); onClick(b); });
      bar.insertBefore(b, anchors[grpOf(key)] || null);
      return b;
    };
    let talking = false;
    const talkUI = () => {
      bar.querySelectorAll('.cb[data-k="talk"], .cb[data-k="call"]').forEach((el) => {
        const call = el.dataset.k === "call";
        el.classList.toggle("on", talking);
        el.querySelector("ha-icon").setAttribute("icon", call ? (talking ? "mdi:phone-hangup" : "mdi:phone") : (talking ? "mdi:microphone-off" : "mdi:microphone"));
        const l = call ? (talking ? T.hangup : T.call) : (talking ? T.talk_on : T.talk);
        el.querySelector(".cl").textContent = l;
        el.title = l;
      });
    };
    const setSound = (on) => { s.muted = !on; sound.classList.toggle("on", on); sound.querySelector("ha-icon")?.setAttribute("icon", on ? "mdi:volume-high" : "mdi:volume-off"); };
    const toggleTalk = async (withSound) => {
      if (!window.isSecureContext) { say(T.talk_https); return; }
      if (typeof s.toggleMicrophone !== "function") { say(T.talk_na); return; }
      try { await s.toggleMicrophone(); talking = !talking; } catch (e) { say(String(e?.message || e)); return; }
      if (talking && s.muted) setSound(true);
      else if (!talking && withSound) setSound(false);
      talkUI();
      say("");
    };
    // Gegensprechen (nur wenn die Kamera es kann); Telefon nur bei Türklingeln
    hass.callWS({ type: "camera/capabilities", entity_id: entity }).then((cap) => {
      if (!cap || !cap.two_way_audio) return;
      if (!off("talk")) {
        const b = btn("talk", "mdi:microphone", T.talk, () => toggleTalk(false), window.isSecureContext ? "" : "off");
        bar.insertBefore(b, anchors.talk);
      }
      if (!off("call") && isDoorbell(getHass(), entity)) {
        const b = btn("call", "mdi:phone", T.call, () => toggleTalk(true), window.isSecureContext ? "call" : "call off");
        // Option: groß unter der Reihe (mittig) oder groß in der Mitte der Reihe (oben bündig)
        if (opts.callLayout === "below") ov.querySelector(".callrow").appendChild(b);
        else if (opts.callLayout === "row") {
          b.classList.add("big");
          bar.classList.add("hasbig");
          const others = [...bar.querySelectorAll(":scope > .cb")].filter((x) => x !== b);
          bar.insertBefore(b, others[Math.floor(others.length / 2)] || null);
        } else bar.insertBefore(b, anchors.call);
      }
      talkUI();
    }).catch(() => {});
    // Sirene: erst scharf machen, dann auslösen
    (off("siren") ? [] : pick("siren")).forEach((id) => {
      // Reolink & Co. melden keinen Zustand ("unbekannt"): Ein/Aus deshalb selbst merken, Dauer begrenzen
      let armed = 0, sounding = false, cntT = null;
      const DUR = 15;
      const setOn = (el, on, endAt) => {
        sounding = on;
        el.dataset.local = "1";
        el.classList.toggle("on", on);
        el.querySelector(".cl").textContent = on ? T.siren_off : T.siren;
        el.title = on ? T.siren_off : T.siren;
        el.querySelector("ha-icon").setAttribute("icon", on ? "mdi:alarm-light-off" : "mdi:alarm-light");
        clearInterval(cntT);
        el.querySelector(".cnt")?.remove();
        if (on) {
          const end = endAt || Date.now() + DUR * 1000;
          const badge = document.createElement("span");
          badge.className = "cnt";
          el.querySelector(".ci").appendChild(badge);
          const upd = () => {
            if (!el.isConnected) { clearInterval(cntT); return; }
            const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
            badge.textContent = String(left);
            say(T.siren_running(left));
          };
          upd();
          cntT = setInterval(upd, 250);
        }
      };
      const stopRun = () => { clearTimeout(SIREN_RUN[id]?.stopT); delete SIREN_RUN[id]; };
      const sb = btn(id, "mdi:alarm-light", T.siren, (el) => {
        const h = getHass();
        if (sounding || h?.states[id]?.state === "on") {
          // zweimal senden: manche Kameras setzen den ersten Befehl verzögert oder gar nicht um
          h?.callService("siren", "turn_off", { entity_id: id });
          setTimeout(() => getHass()?.callService("siren", "turn_off", { entity_id: id }), 1500);
          stopRun();
          setOn(el, false);
          say("");
          return;
        }
        if (Date.now() - armed < 4000) {
          const sup = Number(h?.states[id]?.attributes?.supported_features) || 0;
          h?.callService("siren", "turn_on", { entity_id: id, ...(sup & 16 ? { duration: DUR } : {}) });
          armed = 0;
          stopRun();
          const end = Date.now() + DUR * 1000;
          setOn(el, true, end);
          SIREN_RUN[id] = { end, stopT: setTimeout(() => { getHass()?.callService("siren", "turn_off", { entity_id: id }); delete SIREN_RUN[id]; if (el.isConnected) { setOn(el, false); say(""); } }, DUR * 1000 + 500) };
          return;
        }
        // Option: Zustand unbekannt -> erstes Tippen schaltet vorsorglich aus (falls sie doch läuft)
        if (sirenSafe && h?.states[id]?.state !== "off") h?.callService("siren", "turn_off", { entity_id: id });
        armed = Date.now();
        say(T.siren_arm);
        setTimeout(() => { if (armed && Date.now() - armed >= 4000) say(""); }, 4100);
      }, "warn");
      // läuft sie noch von vorhin (Pop-up war zu)? Dann wieder als „an“ mit Restzeit zeigen
      if (sb && SIREN_RUN[id]?.end > Date.now()) setOn(sb, true, SIREN_RUN[id].end);
    });
    // Bildqualität wechseln (nur wenn das Gerät mehrere Streams hat)
    if (streams.length > 1 && !off("quality")) {
      const qLabel = (id) => ({ fluent: T.q_fluent, hq: T.q_hq, auto: T.q_auto })[qKind(id)] || (hass.states[id]?.attributes?.friendly_name || id);
      const qIcon = (id) => ({ fluent: "mdi:speedometer", hq: "mdi:high-definition", auto: "mdi:auto-mode" })[qKind(id)] || "mdi:video-switch";
      // Option: Qualität als Text im Kreis statt Symbol
      // Option: dauerhafte Qualitäts-Anzeige im Videobild (oben links)
      const qBadge = (id) => {
        if (!opts.qBadge) return;
        const vid = ov.querySelector(".vid");
        let b = vid.querySelector(".qb");
        if (!b) { b = document.createElement("div"); b.className = "qb"; vid.appendChild(b); }
        b.textContent = qLabel(id);
        // nur kurz zeigen (beim Öffnen und nach dem Umschalten), dann ausblenden
        b.classList.add("show");
        clearTimeout(b._t);
        b._t = setTimeout(() => b.classList.remove("show"), 3000);
      };
      const qFace = (el, id) => {
        qBadge(id);
        if (!opts.qText) return;
        const ci = el.querySelector(".ci");
        ci.querySelector("ha-icon").style.display = "none";
        let tx = ci.querySelector(".qtx");
        if (!tx) { tx = document.createElement("span"); tx.className = "qtx"; ci.appendChild(tx); }
        tx.textContent = qLabel(id);
      };
      const qb = btn("quality", qIcon(cur), qLabel(cur), async (el) => {
        if (talking) await toggleTalk(false);
        const next = streams[(streams.indexOf(cur) + 1) % streams.length];
        const muted = s.muted;
        const ns = mkStream(next);
        ns.muted = muted;
        s.replaceWith(ns);
        s = ns;
        cur = next;
        try { localStorage.setItem(qKey, next); } catch (e) { /* egal */ }
        el.querySelector("ha-icon").setAttribute("icon", qIcon(next));
        qFace(el, next);
        el.querySelector(".cl").textContent = qLabel(next);
        el.title = `${T.quality}: ${qLabel(next)}`;
        // kurze Einblendung der gewählten Qualität im Bild
        const vid = ov.querySelector(".vid");
        let qt = vid.querySelector(".qt");
        if (!qt) { qt = document.createElement("div"); qt.className = "qt"; qt.innerHTML = '<ha-icon></ha-icon><span></span>'; vid.appendChild(qt); }
        qt.querySelector("ha-icon").setAttribute("icon", qIcon(next));
        qt.querySelector("span").textContent = qLabel(next);
        qt.classList.add("show");
        clearTimeout(qt._t);
        qt._t = setTimeout(() => qt.classList.remove("show"), 1500);
      });
      qb.title = `${T.quality}: ${qLabel(cur)}`;
      qFace(qb, cur);
    }
    // Türöffner (eigene Entität): Schloss öffnen, Taster drücken, Skript/Schalter einschalten
    if (opts.door && !off("door") && hass.states[opts.door]) {
      let dArmed = 0;
      const doOpen = () => {
        const h = getHass();
        const id = opts.door;
        const dom = id.split(".")[0];
        if (dom === "lock") h?.callService("lock", (Number(h.states[id]?.attributes?.supported_features) & 1) ? "open" : "unlock", { entity_id: id });
        else if (dom === "button" || dom === "input_button") h?.callService(dom, "press", { entity_id: id });
        else if (dom === "script") h?.callService("script", "turn_on", { entity_id: id });
        else h?.callService(dom === "input_boolean" ? "input_boolean" : "homeassistant", "turn_on", { entity_id: id });
      };
      btn("door", "mdi:door-open", T.door, (el) => {
        if (opts.doorConfirm !== false && Date.now() - dArmed >= 4000) {
          dArmed = Date.now();
          say(T.door_arm);
          setTimeout(() => { if (dArmed && Date.now() - dArmed >= 4000) say(""); }, 4100);
          return;
        }
        dArmed = 0;
        doOpen();
        el.classList.add("on");
        say(T.door_done);
        setTimeout(() => { el.classList.remove("on"); say(""); }, 3000);
      }, "door");
    }
    // Platz fuer "Sprechen" (kommt asynchron, steht hinter Ton und Licht); die Sirene steht vorne
    // Ton an/aus
    const sound = off("sound") ? document.createElement("button") : btn("sound", "mdi:volume-off", T.sound, (el) => {
      s.muted = !s.muted;
      el.classList.toggle("on", !s.muted);
      el.querySelector("ha-icon").setAttribute("icon", s.muted ? "mdi:volume-off" : "mdi:volume-high");
    });
    // Licht / Flutlicht der Kamera
    (off("light") ? [] : pick("light")).forEach((id) => btn(id, "mdi:light-flood-down", T.light, () => getHass()?.callService("light", "toggle", { entity_id: id })));
    // Schnellantwort (Auswahl mit vorbereiteten Nachrichten)
    (off("reply") ? [] : pick("select")).forEach((id) => {
      const opts = hass.states[id]?.attributes?.options || [];
      if (!opts.length) return;
      btn(id, "mdi:message-reply-text-outline", T.reply, () => {
        if (!menu.hidden && menu.dataset.id === id) { menu.hidden = true; return; }
        menu.dataset.id = id;
        menu.innerHTML = "";
        opts.forEach((o) => {
          const m = document.createElement("button");
          m.textContent = o;
          m.addEventListener("click", (e) => { e.stopPropagation(); getHass()?.callService("select", "select_option", { entity_id: id, option: o }); menu.hidden = true; });
          menu.appendChild(m);
        });
        menu.hidden = false;
      });
    });
    // Vollbild: echtes Vollbild, am iPhone das Video selbst (nur das geht dort), sonst Pop-up bildschirmfüllend
    const findDeep = (root, sel) => {
      if (!root) return null;
      const hit = root.querySelector?.(sel);
      if (hit) return hit;
      for (const el of root.querySelectorAll?.("*") || []) { const r = el.shadowRoot && findDeep(el.shadowRoot, sel); if (r) return r; }
      return null;
    };
    if (!off("full")) btn("full", "mdi:fullscreen", T.full, (el) => {
      const v = ov.querySelector(".vid");
      if (document.fullscreenElement || document.webkitFullscreenElement) { (document.exitFullscreen || document.webkitExitFullscreen)?.call(document); return; }
      if (ov.classList.contains("max")) { ov.classList.remove("max"); el.querySelector("ha-icon").setAttribute("icon", "mdi:fullscreen"); return; }
      const fallback = () => {
        const vid = findDeep(s, "video");
        if (vid && typeof vid.webkitEnterFullscreen === "function") { try { vid.webkitEnterFullscreen(); return; } catch (e) { /* weiter */ } }
        ov.classList.add("max");
        el.querySelector("ha-icon").setAttribute("icon", "mdi:fullscreen-exit");
      };
      const can = document.fullscreenEnabled || document.webkitFullscreenEnabled;
      const req = v.requestFullscreen || v.webkitRequestFullscreen;
      if (can && req) { try { const r = req.call(v); if (r && r.catch) r.catch(fallback); return; } catch (e) { /* weiter */ } }
      fallback();
    });
    if (!off("more")) btn("more", "mdi:dots-horizontal", T.more, () => {
      close();
      const ev = new Event("hass-more-info", { bubbles: true, composed: true });
      ev.detail = { entityId: entity };
      (document.querySelector("home-assistant") || document.body).dispatchEvent(ev);
    });
    // Zustände (Licht, Sirene) laufend anzeigen
    const tick = () => {
      const h = getHass();
      if (!h) return;
      if (s.hass !== h) s.hass = h;
      bar.querySelectorAll(".cb").forEach((b) => {
        const id = b.dataset.k;
        if (id.includes(".") && !b.dataset.local) b.classList.toggle("on", h.states[id]?.state === "on");
      });
      const cb = bar.querySelector('.cb[data-k="call"]');
      if (cb) cb.classList.toggle("ring", opts.ring !== false && Date.now() - lastRing(h, entity) < (opts.minutes || 5) * 60000);
    };
    const iv = setInterval(tick, 1000);
    const ret = deepActive();
    const onKey = (e) => { if (e.key === "Escape") close(); };
    const close = () => {
      setTimeout(() => ret?.focus?.({ preventScroll: true }), 0);
      clearInterval(iv);
      ov.querySelectorAll(".cnt").forEach((c) => c.remove());
      document.removeEventListener("keydown", onKey);
      if (talking && typeof s.toggleMicrophone === "function") { try { s.toggleMicrophone(); } catch (e) { /* egal */ } }
      ov.remove();
    };
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    ov.querySelector(".x").addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    a11yDialog(ov, ov.querySelector(".tt")?.textContent || "");
    root.appendChild(ov);
    ov.querySelector(".x")?.focus({ preventScroll: true });
    tick();
  };
  /** Pop-up als Dialog für die Sprachausgabe kennzeichnen; Knöpfe ohne sichtbaren Text bekommen ihren Titel als Namen */
  const a11yDialog = (ov, label) => {
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    if (label) ov.setAttribute("aria-label", label);
    ov.querySelectorAll("button[title]").forEach((b) => { if (!b.getAttribute("aria-label")) b.setAttribute("aria-label", b.title); });
  };
  /** aktuell fokussiertes Element, auch in Shadow-DOMs (für die Rückkehr des Fokus nach dem Schließen) */
  const deepActive = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
  const fromShow = (v) => {
    const { show_name, show_value, show_frost, show_mold, ...rest } = v;
    if (show_value !== undefined) rest.hide_value = !show_value;
    if (show_name !== undefined) rest.hide_name = !show_name;
    if (show_frost !== undefined) rest.frost_hide = !show_frost;
    if (show_mold !== undefined) rest.mold_hide = !show_mold;
    return rest;
  };
  // Art des Messwerts (für Ringfarbe „Automatisch“ und passende Optionen im Editor)
  const kindOf = (hass, it) => {
    const st = hass?.states?.[it?.value_entity || it?.entity];
    if (!st) return "";
    const u = st.attributes.unit_of_measurement || "";
    const dc = st.attributes.device_class || "";
    if (dc === "temperature" || /°[CF]/.test(u)) return "temp";
    if (dc === "humidity" || dc === "moisture") return "hum";
    if (["power", "energy"].includes(dc) || /^(k|M)?W(h)?$/.test(u)) return "power";
    return Number.isFinite(Number(st.state)) ? "number" : "";
  };
  const autoMode = (kind) => ({ temp: "scale", hum: "humidity", power: "power" }[kind] || "single");
  /** Editor: Füllstand- und Warn-Optionen nur, wenn sie zum Messwert passen. */
  /** Editor-Schritte zum Messwert: Ring, Verlauf (Graph), Warnungen – nur passend zum Messwert. */
  const ringSchema = (it, hass, l) => {
    const kind = kindOf(hass, it);
    if (!kind) return [];
    const out = [];
    if (kind === "hum") out.push({ name: "room_type", selector: { select: { mode: "dropdown", options: l.room_types.map(([value, label]) => ({ value, label })) } } });
    out.push({ name: "gauge", selector: { boolean: {} } });
    if (it?.gauge) {
      const allowed = { temp: ["scale"], hum: ["humidity"], power: ["power"], number: ["power", "humidity", "scale"] }[kind] || [];
      const modes = l.gauge_modes.filter(([v]) => v === "auto" || v === "single" || allowed.includes(v));
      out.push(
        { name: "gauge_mode", selector: { select: { mode: "dropdown", options: modes.map(([value, label]) => ({ value, label })) } } },
        { type: "grid", name: "", schema: [
          { name: "gauge_min", selector: { number: { mode: "box", step: "any" } } },
          { name: "gauge_max", selector: { number: { mode: "box", step: "any" } } },
        ] },
      );
      if ((it.gauge_mode || "auto") !== "single") out.push({ name: "gauge_night", selector: { boolean: {} } });
    }
    return out;
  };
  const graphSchema = (it, hass, l) => {
    if (!kindOf(hass, it)) return [];
    const out = [{ name: "graph", selector: { boolean: {} } }];
    if (it?.graph) out.push({ type: "grid", name: "", schema: [
      { name: "graph_hours", selector: { select: { mode: "dropdown", options: l.graph_ranges.map(([value, label]) => ({ value, label })) } } },
      { name: "graph_color", selector: { select: { mode: "dropdown", options: l.graph_colors.map(([value, label]) => ({ value, label })) } } },
    ] });
    return out;
  };
  const warnSchema = (it, hass) => {
    const kind = kindOf(hass, it);
    const out = [];
    if (kind === "temp") out.push({ type: "grid", name: "", schema: [
      { name: "show_frost", selector: { boolean: {} } },
      { name: "frost_below", selector: { number: { mode: "box", step: "any" } } },
    ] });
    if (kind === "hum") out.push({ type: "grid", name: "", schema: [
      { name: "show_mold", selector: { boolean: {} } },
      { name: "mold_above", selector: { number: { mode: "box", step: "any" } } },
    ] });
    // weitere Warnungen (alle aus, solange keine Grenze gesetzt ist)
    const st = hass?.states?.[it?.value_entity || it?.entity];
    if (isCo2(st)) out.push({ name: "co2_above", selector: { number: { mode: "box", step: 1, unit_of_measurement: "ppm" } } });
    if (kind === "power" && isPowerW(st)) out.push({ name: "power_above", selector: { number: { mode: "box", step: "any", unit_of_measurement: st.attributes.unit_of_measurement || "W" } } });
    if (["binary_sensor", "cover"].includes(String(it?.entity || "").split(".")[0])) out.push({ name: "open_minutes", selector: { number: { mode: "box", min: 1, step: 1, unit_of_measurement: "min" } } });
    if (it?.entity || it?.value_entity) {
      out.push({ type: "grid", name: "", schema: [
        { name: "battery_below", selector: { number: { mode: "box", min: 1, max: 100, step: 1, unit_of_measurement: "%" } } },
        { name: "battery_entity", selector: { entity: { domain: "sensor", device_class: "battery" } } },
      ] });
      out.push({ name: "warn_unavailable", selector: { boolean: {} } });
    }
    if (out.length) out.push({ name: "warn_blink", selector: { boolean: {} } });
    return out;
  };
  const isCo2 = (st) => !!st && (st.attributes.device_class === "carbon_dioxide" || /^ppm$/i.test(st.attributes.unit_of_measurement || ""));
  const isPowerW = (st) => !!st && (st.attributes.device_class === "power" || /^(k|M)?W$/.test(st.attributes.unit_of_measurement || ""));
  /** Akku-Sensor zum Gerät der Entität (eigener Eintrag oder automatisch über das Gerät) */
  const batteryOf = (hass, it) => {
    if (it.battery_entity) return it.battery_entity;
    const reg = hass?.entities || {};
    const dev = reg[it.entity]?.device_id || reg[it.value_entity]?.device_id;
    if (!dev) return null;
    return Object.keys(reg).find((e) => reg[e].device_id === dev && hass.states[e]?.attributes?.device_class === "battery" && Number.isFinite(Number(hass.states[e].state))) || null;
  };
  // Warnarten: Farbe, Symbol in der Mitte, Text für die Sprachausgabe
  const WARN = {
    frost: { c: "#7dd3fc", i: "mdi:snowflake", de: "Frost", en: "Frost" },
    mold: { c: "#c084fc", i: "mdi:bacteria-outline", de: "Schimmelgefahr", en: "Mold risk" },
    unavail: { c: "#94a3b8", i: "mdi:lan-disconnect", de: "nicht erreichbar", en: "unavailable" },
    co2: { c: "#f59e0b", i: "mdi:molecule-co2", de: "CO₂ zu hoch, lüften", en: "CO₂ too high, ventilate" },
    power: { c: "#ef4444", i: "mdi:flash-alert", de: "Verbrauch hoch", en: "High consumption" },
    open: { c: "#fb923c", i: "mdi:door-open", de: "zu lange offen", en: "open too long" },
    battery: { c: "#f87171", i: "mdi:battery-alert-variant-outline", de: "Akku schwach", en: "Battery low" },
  };
  // Farbskalen (Anteil 0…1 → Farbe), gleiche Stufen wie die Ringe
  const SCALES = {
    scale: [[0, "#60a5fa"], [0.25, "#22d3ee"], [0.4, "#4ade80"], [0.52, "#a3e635"], [0.6, "#facc15"], [0.69, "#fb923c"], [0.77, "#ef4444"], [0.88, "#b91c1c"], [1, "#7f1d1d"]],
    cold: [[0, "#3b82f6"], [0.35, "#93c5fd"], [0.7, "#e0f2fe"], [1, "#ffffff"]],
    humidity: [[0, "#f97316"], [0.28, "#fbbf24"], [0.36, "#a3e635"], [0.42, "#4ade80"], [0.58, "#4ade80"], [0.64, "#22d3ee"], [0.72, "#3b82f6"], [0.86, "#6d28d9"], [1, "#4c1d95"]],
    power: [[0, "#4ade80"], [0.25, "#a3e635"], [0.45, "#facc15"], [0.65, "#fb923c"], [0.82, "#ef4444"], [1, "#7f1d1d"]],
  };
  const mix = (a, b, f) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * f)).join(",")})`; };
  const scaleColor = (stops, f) => {
    f = Math.max(0, Math.min(1, f));
    for (let i = 1; i < stops.length; i++) if (f <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (f - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0] || 1));
    return stops[stops.length - 1][1];
  };
  /** Farbe für einen Wert nach Skala; Temperatur unter null kalt (blau → weiß). */
  // Raumtypen für Luftfeuchte: trocken bis, ideal von/bis, Schimmel-Warnung ab (null = keine)
  const ROOMS = {
    living: { dry: 35, lo: 40, hi: 60, mold: 70 },
    bath: { dry: 35, lo: 40, hi: 65, mold: 75 },
    cellar: { dry: 40, lo: 45, hi: 65, mold: 70 },
    garage_heated: { dry: 35, lo: 40, hi: 65, mold: 75 },
    garage: { dry: 40, lo: 50, hi: 80, mold: 85 },
    outdoor: { dry: 30, lo: 40, hi: 90, mold: null },
  };
  const roomOf = (it) => ROOMS[it?.room_type] || null;
  /** Farbstufen der Luftfeuchte-Skala (Anteil 0…1) passend zum Raumtyp */
  const humStops = (it) => {
    const r = roomOf(it);
    if (!r) return SCALES.humidity;
    const f = (x) => Math.max(0, Math.min(1, x / 100));
    const m = r.mold ?? 100;
    const pts = [[0, "#f97316"], [f(r.dry), "#fbbf24"], [f(r.lo), "#4ade80"], [f(r.hi), "#4ade80"], [f((r.hi + m) / 2), "#22d3ee"], [f(m), "#3b82f6"], [f(Math.min(100, m + 8)), "#6d28d9"], [1, "#4c1d95"]];
    return pts.filter((p, i) => i === 0 || p[0] > pts[i - 1][0] || i === pts.length - 1);
  };
  const humGradient = (it) => `conic-gradient(from 180deg, ${humStops(it).map(([f, c]) => `${c} ${(f * 100).toFixed(1)}%`).join(", ")})`;
  const valueColor = (mode, v, lo, hi, it) => {
    if (mode === "humidity" && it) return scaleColor(humStops(it), (v - lo) / (hi - lo || 1));
    if (mode === "scalerel") return scaleColor(SCALES.scale, (v - lo) / (hi - lo || 1));
    if (mode === "scale" && lo < 0 && v < 0) return scaleColor(SCALES.cold, v / lo);
    if (mode === "scale" && lo < 0) return scaleColor(SCALES.scale, v / hi);
    return scaleColor(SCALES[mode] || SCALES.power, (v - lo) / (hi - lo || 1));
  };
  /** Bereich eines Messwerts: eigener (gauge_min/max) oder automatisch nach Einheit. */
  const rangeOf = (it, st) => {
    const unit = st?.attributes?.unit_of_measurement || "";
    const auto = unit === "%" ? [0, 100] : /°C/.test(unit) ? [-20, 40] : /°F/.test(unit) ? [-4, 104]
      : unit === "W" ? [0, 1000] : unit === "kW" ? [0, 5] : unit === "kWh" ? [0, 20] : unit === "Wh" ? [0, 1000] : [0, 100];
    const set = (x) => x !== undefined && x !== null && x !== "" && Number.isFinite(Number(x));
    return [set(it.gauge_min) ? Number(it.gauge_min) : auto[0], set(it.gauge_max) ? Number(it.gauge_max) : auto[1]];
  };
  const iconStyled = (icon, c) => (c?.icon_style === "modern" && MODERN_ICONS[icon]) || icon;
  // Einträge, die keine Buttons sind (Trenner, Platzhalter)
  const NOT_BTN = ["spacer", "placeholder", "window", "group", "card"];

  const DEFAULTS = { columns: 2, button_height: 100, icon_size: 56, radius: 12, card_style: "auto", night_mode: true, night_color: "#ff8c00" };
  /** Nur gültige CSS-Farben durchlassen, sonst null; Zeichen, die aus style="…" oder der Deklaration ausbrechen könnten, nie */
  const safeColor = (c) => {
    const s = (Array.isArray(c) ? `rgb(${c.join(",")})` : typeof c === "string" ? c : "").trim();
    return s && !/[<>"'`;{}\\]/.test(s) && window.CSS?.supports?.("color", s) ? s : null;
  };
  const toCss = safeColor;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const isDe = (hass) => (hass?.locale?.language || hass?.language || "de").startsWith("de");
  // Kamera-Vorschau: letztes Hintergrundbild von Home Assistant (Eintrag „Kamera-Vorschau“), sonst null
  const SNAP = {};
  const snapFetch = async (hass, cam) => {
    const c = SNAP[cam];
    if (c && Date.now() - c.at < 5000) return c.p;
    const p = (async () => {
      try {
        const r = await hass.fetchWithAuth(`/api/glass_cards/snapshot/${cam}`, { cache: "no-store" });
        if (!r.ok) return null;
        const t = Date.parse(r.headers.get("X-Glass-Time") || "") || 0;
        return { url: URL.createObjectURL(await r.blob()), t };
      } catch (e) { return null; }
    })();
    SNAP[cam] = { at: Date.now(), p };
    return p;
  };
  // eigenes Bild bzw. Video einer Karte schon sichtbar? (sucht durch die Shadow-DOMs)
  const mediaReady = (root, depth = 0) => {
    if (!root || depth > 8) return false;
    const r = root.shadowRoot || root;
    for (const el of r.querySelectorAll("img, video")) {
      if (el.tagName === "IMG" ? el.complete && el.naturalWidth > 0 : el.readyState >= 2) return true;
    }
    for (const el of r.querySelectorAll("*")) if (el.shadowRoot && mediaReady(el, depth + 1)) return true;
    return false;
  };
  const snapAge = (hass, t) => {
    const m = Math.round((Date.now() - t) / 60000);
    if (m < 3) return "";
    const d = new Date(t);
    const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    return isDe(hass) ? `Stand ${hm}` : `As of ${hm}`;
  };
  // Vorschaubild über ein Element legen, bis dessen eigenes Bild geladen ist (höchstens 30 s)
  const snapCover = async (hass, cam, host, media, fit) => {
    if (!cam || mediaReady(media)) return;
    const snap = await snapFetch(hass, cam);
    if (!snap || !host.isConnected || mediaReady(media)) return;
    const o = document.createElement("div");
    o.className = "gc-snap";
    o.style.cssText = "position:absolute;inset:0;left:0;top:0;transform:none;width:auto;height:auto;z-index:1;pointer-events:none;border-radius:inherit;overflow:hidden;transition:opacity .35s;background:#000";
    o.innerHTML = `<img alt="" style="width:100%;height:100%;object-fit:${fit === "contain" ? "contain" : "cover"};display:block"><span style="position:absolute;right:6px;bottom:6px;padding:1px 7px;border-radius:9px;background:rgba(0,0,0,.55);color:#fff;font-size:11px;font-weight:600;font-family:inherit"></span>`;
    o.querySelector("img").src = snap.url;
    const age = snapAge(hass, snap.t);
    const lab = o.querySelector("span");
    if (age) lab.textContent = age; else lab.remove();
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.appendChild(o);
    const t0 = Date.now();
    const iv = setInterval(() => {
      if (!o.isConnected || mediaReady(media) || Date.now() - t0 > 30000) {
        clearInterval(iv);
        o.style.opacity = "0";
        setTimeout(() => o.remove(), 400);
      }
    }, 250);
  };
  const isLight = (style, hass) =>
    style === "light" || ((style || "auto") === "auto" && hass?.themes?.darkMode === false);

  const visible = (item, hass) => visibleBy(item, "", hass);

  /** Farbe von Symbol/Text: Alarmanlage nach Zustand, sonst nachts (Sonne unter Horizont) die Nachtfarbe. */
  /** Farben eines Buttons: Text in Tages-/Nachtfarbe; Symbol nach Zustand (optional blinkend), sonst wie der Text. */
  const colorFor = (item, c, hass) => {
    const tint = tintOf(c, hass);
    const base = tint ? toCss(tint.color) : null;
    const rule = stateRule(item, hass, c);
    // Symbole: Zustandsfarbe > Nachtfarbe > eigene Symbolfarbe (icon_color) > Standard-Hellblau; die Tagesfarbe gilt nur für Text
    const icon = rule ? toCss(rule.color) : tint?.night ? base : c.icon_color ? toCss(c.icon_color) : null;
    return { icon, text: base, blink: rule && rule.blink ? Math.max(0.2, Number(rule.speed) || 1) : 0 };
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


  // Symbolfarbe nach Zustand (z. B. Alarmo): erster passender Eintrag gilt; „armed_*“ passt auf alles, was so beginnt
  const ALARM_STATES = ["disarmed", "arming", "pending", "triggered", "armed_home", "armed_away", "armed_night", "armed_vacation", "armed_custom_bypass", "armed_*"];
  // Schaltbare Entitäten: Rückmeldung „an“ färbt das Symbol (ohne eigene Liste)
  const ON_DOMAINS = ["switch", "light", "input_boolean", "fan", "automation", "siren", "humidifier"];
  const ON_STATES = ["on", "off", "unavailable"];
  const DEFAULT_ON_RULES = [{ state: "on", color: "#fbbf24", blink: false, speed: 1 }];
  const domainOf = (id) => String(id || "").split(".")[0];
  const DEFAULT_ALARM_RULES = [
    { state: "triggered", color: "#f87171", blink: true, speed: 0.6 },
    { state: "pending", color: "#fbbf24", blink: true, speed: 1 },
    { state: "arming", color: "#fbbf24", blink: false, speed: 1 },
    { state: "armed_*", color: "#4ade80", blink: false, speed: 1 },
  ];
  const matchState = (pattern, state) => {
    const p = String(pattern || "").trim();
    if (!p) return false;
    return p.split(",").map((x) => x.trim()).filter(Boolean).some((x) => (x.endsWith("*") ? String(state).startsWith(x.slice(0, -1)) : x === state));
  };
  /** Passender Messwert am selben Gerät wie die Entität: Leistung (W) vor Strom (A) vor Energie. */
  const suggestValue = (hass, entityId) => {
    const dev = hass?.entities?.[entityId]?.device_id;
    if (!dev) return "";
    const rank = (s) => { const dc = s.attributes.device_class; const u = s.attributes.unit_of_measurement;
      return dc === "power" || /^k?W$/.test(u || "") ? 3 : dc === "current" || u === "A" ? 2 : dc === "energy" ? 1 : 0; };
    const best = Object.values(hass.entities)
      .filter((e) => e.device_id === dev && e.entity_id.startsWith("sensor.") && !e.hidden && hass.states[e.entity_id])
      .map((e) => [e.entity_id, rank(hass.states[e.entity_id])])
      .filter(([, r]) => r > 0)
      .sort((a, b) => b[1] - a[1])[0];
    return best ? best[0] : "";
  };
  /** Neue Entität gewählt und noch kein Messwert: passenden vom selben Gerät eintragen. */
  const withValue = (hass, prevEntity, v) => (v.entity && v.entity !== prevEntity && !v.value_entity
    ? { ...v, value_entity: suggestValue(hass, v.entity) || undefined } : v);

  // Option binary_on_color (Karte): Anzeigen (Binärsensoren) bei „an“ wie Schalter gelb färben
  const rulesFor = (it, c) => (Array.isArray(it.state_colors) ? it.state_colors
    : domainOf(it.entity) === "alarm_control_panel" ? DEFAULT_ALARM_RULES
    : ON_DOMAINS.includes(domainOf(it.entity)) || (c?.binary_on_color && domainOf(it.entity) === "binary_sensor") ? DEFAULT_ON_RULES : []);
  const stateRule = (it, hass, c) => {
    const st = it.entity ? hass?.states?.[it.entity] : null;
    return st ? rulesFor(it, c).find((r) => matchState(r.state, st.state)) || null : null;
  };

  /** Editor für die Zustandsliste eines Buttons. */
  const rulesEditor = (l, it, hass, onChange, entityOf = () => it.entity) => {
    let rules = rulesFor(it).map((r) => ({ ...r }));
    const box = document.createElement("div");
    box.className = "rules";
    // Vorschläge passend zur Entität: Alarmanlage, schaltbar (an/aus) oder der aktuelle Zustand
    const dom = domainOf(it.entity);
    const states = new Set(dom === "alarm_control_panel" ? ALARM_STATES : ON_DOMAINS.includes(dom) ? ON_STATES : it.entity ? [] : [...ALARM_STATES, ...ON_STATES]);
    const cur = it.entity ? hass?.states?.[it.entity]?.state : null;
    if (cur) states.add(cur);
    const listId = `gs-${Math.random().toString(36).slice(2)}`;
    const emit = () => onChange(rules.map((r) => ({ state: r.state, color: r.color, blink: !!r.blink, speed: Number(r.speed) || 1 })));
    const draw = () => {
      box.innerHTML = `<style>
          .rules { margin-top: 10px; }
          .rules .rh { font-weight: 500; font-size: 14px; }
          .rules .hint { color: var(--secondary-text-color); font-size: 12px; margin: 2px 0 8px; }
          .rules .rrow { display: grid; grid-template-columns: minmax(0, 1fr) 40px 84px auto 64px 28px; gap: 6px; align-items: center; margin-bottom: 6px; }
          .rules input { height: 34px; box-sizing: border-box; border: 1px solid var(--divider-color); border-radius: 8px; background: var(--card-background-color); color: var(--primary-text-color); padding: 0 8px; font: inherit; font-size: 13px; min-width: 0; }
          .rules input.hex { font-family: var(--code-font-family, monospace); }
          .rules input[type=color] { padding: 2px; cursor: pointer; }
          .rules label { display: flex; align-items: center; gap: 4px; font-size: 13px; white-space: nowrap; }
          .rules label input { height: auto; }
          .rules .del { border: none; background: none; color: var(--secondary-text-color); cursor: pointer; padding: 0; line-height: 0; }
          .rules .add { font: inherit; cursor: pointer; border-radius: 10px; border: 1px solid var(--divider-color); background: none; color: var(--primary-text-color); padding: 6px 12px; }
        </style><div class="rh"></div><div class="hint"></div><datalist id="${listId}">${[...states].map((s) => `<option value="${esc(s)}"></option>`).join("")}</datalist><div class="list"></div><button class="add"></button>`;
      box.querySelector(".rh").textContent = l.state_colors;
      box.querySelector(".hint").textContent = l.rules_hint;
      box.querySelector(".add").textContent = l.add_state;
      const list = box.querySelector(".list");
      rules.forEach((r, i) => {
        const row = document.createElement("div");
        row.className = "rrow";
        row.innerHTML = `<input class="st" list="${listId}" placeholder="triggered"><input type="color" class="pc"><input class="hex" maxlength="7"><label><input type="checkbox" class="bl"><span></span></label><input type="number" class="sp" min="0.2" max="5" step="0.1" title="s"><button class="del" title="✕"><ha-icon icon="mdi:delete-outline" style="--mdc-icon-size:18px"></ha-icon></button>`;
        const [st, pc, hx, bl, sp] = ["st", "pc", "hex", "bl", "sp"].map((c) => row.querySelector(`.${c}`));
        st.value = r.state || "";
        pc.value = toHex(r.color);
        hx.value = toHex(r.color);
        bl.checked = !!r.blink;
        row.querySelector("label span").textContent = l.blink;
        sp.value = r.speed ?? 1;
        sp.disabled = !r.blink;
        sp.placeholder = l.speed;
        st.addEventListener("input", () => { r.state = st.value.trim(); emit(); });
        pc.addEventListener("input", () => { r.color = pc.value; hx.value = pc.value; emit(); });
        hx.addEventListener("input", () => {
          let v = hx.value.trim();
          if (v && v[0] !== "#") v = `#${v}`;
          if (/^#[0-9a-f]{6}$/i.test(v)) { r.color = v.toLowerCase(); pc.value = r.color; emit(); }
        });
        bl.addEventListener("change", () => { r.blink = bl.checked; sp.disabled = !bl.checked; emit(); });
        sp.addEventListener("input", () => { const n = Number(sp.value); if (n >= 0.2 && n <= 5) { r.speed = n; emit(); } });
        row.querySelector(".del").addEventListener("click", () => { rules.splice(i, 1); emit(); draw(); });
        list.appendChild(row);
      });
      box.querySelector(".add").addEventListener("click", () => {
        // Neuer Eintrag: aktueller Zustand (Rückmeldung) der Entität, sofern noch nicht in der Liste
        const ent = entityOf();
        const now = ent ? hass?.states?.[ent]?.state : "";
        const used = new Set(rules.map((r) => r.state));
        const guess = now && !used.has(now) ? now : ON_DOMAINS.includes(domainOf(ent)) ? ["on", "off"].find((s) => !used.has(s)) || "" : "";
        rules.push({ state: guess, color: guess === "on" ? "#fbbf24" : guess === "off" ? "#9ca3af" : "#f87171", blink: false, speed: 1 });
        emit();
        draw();
      });
    };
    draw();
    return box;
  };

  // Aktionen für Tippen/Halten und Modus beim Scharfschalten
  const MODE_LABELS = {
    de: { away: "Abwesend", home: "Zu Hause", night: "Nacht", vacation: "Urlaub", custom_bypass: "Benutzerdefiniert" },
    en: { away: "Away", home: "Home", night: "Night", vacation: "Vacation", custom_bypass: "Custom bypass" },
  };
  const actionSchema = (l) => {
    const acts = l.acts.map(([value, label]) => ({ value, label }));
    const modes = Object.entries(l.acts[0][1].startsWith("Navigieren") ? MODE_LABELS.de : MODE_LABELS.en).map(([value, label]) => ({ value, label }));
    return [
      { type: "grid", name: "", schema: [
        { name: "tap_action", selector: { select: { mode: "dropdown", options: acts } } },
        { name: "hold_action", selector: { select: { mode: "dropdown", options: acts } } },
      ] },
      { name: "alarm_mode", selector: { select: { mode: "dropdown", options: modes } } },
      { name: "confirm", selector: { boolean: {} } },
    ];
  };

  /** Editor eines Buttons (Kachelkarte und Einzelbutton gleich): Abschnitte Aussehen, Funktion, Messwert. */
  const effTap = (it) => it.tap_action || (it.navigation_path ? "navigate" : it.entity ? "more-info" : "navigate");
  const buttonSchema = (it, hass, l, spanMax, vp) => {
    const tap = effTap(it);
    const hold = it.hold_action || "none";
    const dom = String(it.entity || "").split(".")[0];
    const acts = [...l.acts, ...(dom === "vacuum" || tap === "vacuum" || hold === "vacuum" ? [["vacuum", l.act_vacuum]] : [])].map(([value, label]) => ({ value, label }));
    const sec = (name, schema, expanded = true) => ({ type: "expandable", name, flatten: true, expanded, schema });
    const look = [
      { type: "grid", name: "", schema: [
        { name: "name", selector: { text: {} } },
        { name: "icon", selector: { icon: {} } },
      ] },
      { type: "grid", name: "", schema: [
        { name: "show_name", selector: { boolean: {} } },
        { name: "big_icon", selector: { boolean: {} } },
      ] },
    ];
    if (it.entity) look.push({ name: "spin", selector: { boolean: {} } });
    if (spanMax) look.push({ name: "span", selector: { number: { min: 1, max: spanMax, step: 1, mode: "slider" } } });
    const fn = [
      { type: "grid", name: "", schema: [
        { name: "tap_action", selector: { select: { mode: "dropdown", options: acts } } },
        { name: "hold_action", selector: { select: { mode: "dropdown", options: acts } } },
      ] },
    ];
    if (tap === "navigate" || hold === "navigate") fn.push({ name: "navigation_path", selector: { navigation: {} } });
    fn.push({ name: "entity", selector: { entity: {} } });
    if ((tap === "toggle" || hold === "toggle") && ["alarm_control_panel", "lock"].includes(dom)) {
      const modes = Object.entries(l.acts[0][1].startsWith("Navigieren") ? MODE_LABELS.de : MODE_LABELS.en).map(([value, label]) => ({ value, label }));
      if (dom === "alarm_control_panel") fn.push({ name: "alarm_mode", selector: { select: { mode: "dropdown", options: modes } } });
    }
    if (tap === "toggle" || hold === "toggle") fn.push({ name: "confirm", selector: { boolean: {} } });
    const out = [sec("sec_btn_fn", fn), sec("sec_btn_look", look), sec("sec_btn_value", [{ name: "value_entity", selector: { entity: {} } }, ...(it.value_entity ? [{ name: "show_value", selector: { boolean: {} } }] : [])], !it.value_entity)];
    const ring = ringSchema(it, hass, l), graph = vp === "ring" ? [] : graphSchema(it, hass, l), warn = warnSchema(it, hass);
    if (ring.length) out.push(sec("sec_btn_ring", ring, !!it.gauge));
    if (graph.length) out.push(sec("sec_btn_graph", graph, !!it.graph));
    if (warn.length) out.push(sec("sec_btn_warn", warn, false));
    return out;
  };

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
  /**
   * Button-Einstellungen als einzelne aufklappbare Abschnitte (ha-expansion-panel) statt einem großen ha-form:
   * so lassen sich eigene Bereiche (Zustandsfarben, Berechtigungen) in bzw. zwischen die Abschnitte setzen.
   * mk(schema, data, onChange) baut ein ha-form; alle Abschnitte starten eingeklappt und werden fortlaufend nummeriert.
   * Rückgabe: Element mit data/schema wie ha-form, inSec(name) = Platz unter dem Formular eines Abschnitts,
   * addPanel(name, title, el) = eigener Abschnitt am Ende (title darf eine Funktion sein, z. B. für eine Kurzinfo).
   */
  const multiForm = (mk, label, schema, data, onChange) => {
    const root = document.createElement("div");
    root.className = "mf";
    const open = {}, slots = {}, extra = [];
    let cur = data, sch = [], forms = [];
    const panel = (name, title, expandedKey) => {
      if (customElements.get("ha-expansion-panel")) {
        const pn = document.createElement("ha-expansion-panel");
        pn.outlined = true;
        pn.header = title;
        pn.expanded = !!open[expandedKey];
        pn.addEventListener("expanded-changed", (e) => { if (e.target === pn) open[expandedKey] = e.detail.expanded; });
        pn.style.cssText = "display:block;margin:8px 0;";
        const body = document.createElement("div");
        body.style.cssText = "padding:4px 12px 12px;";
        pn.appendChild(body);
        return { el: pn, body, setTitle: (t) => { pn.header = t; } };
      }
      const d = section(title, !!open[expandedKey]);
      d.addEventListener("toggle", () => { open[expandedKey] = d.open; });
      return { el: d, body: d.querySelector(".sb"), setTitle: (t) => { d.querySelector("summary").textContent = t; } };
    };
    const strip = (t) => String(t ?? "").replace(/^\d+\.\s*/, "");
    const build = () => {
      root.innerHTML = "";
      forms = [];
      let n = 0, chunk = [];
      const flush = () => {
        if (!chunk.length) return;
        const f = mk(chunk, cur, (v) => { cur = v; forms.forEach((o) => { if (o !== f) o.data = v; }); onChange(v); });
        forms.push(f);
        root.appendChild(f);
        chunk = [];
      };
      let extrasDone = false;
      const addExtras = () => {
        if (extrasDone) return;
        extrasDone = true;
        for (const x of extra) {
          n += 1;
          const num = n;
          const pn = panel(x.name, "", x.name);
          x.retitle = () => pn.setTitle(`${num}. ${typeof x.title === "function" ? x.title() : x.title}`);
          x.retitle();
          pn.body.appendChild(x.el);
          root.appendChild(pn.el);
        }
      };
      for (const it of sch) {
        if (it.type !== "expandable") { chunk.push(it); continue; }
        flush();
        if (LAST.includes(it.name)) addExtras();
        n += 1;
        const pn = panel(it.name, `${n}. ${strip(label(it.name))}`, it.name);
        const f = mk(it.schema, cur, (v) => { cur = v; forms.forEach((o) => { if (o !== f) o.data = v; }); onChange(v); });
        forms.push(f);
        pn.body.appendChild(f);
        if (slots[it.name]) pn.body.appendChild(slots[it.name]);
        root.appendChild(pn.el);
      }
      flush();
      addExtras();
    };
    // Warnungen stehen ganz unten, nach den Berechtigungen
    const LAST = ["sec_btn_warn"];
    const order = (a) => [...a.filter((x) => !(x.type === "expandable" && LAST.includes(x.name))), ...a.filter((x) => x.type === "expandable" && LAST.includes(x.name))];
    const shape = (a) => JSON.stringify(a.map((x) => (x.type === "expandable" ? x.name : "-")));
    Object.defineProperty(root, "schema", {
      get: () => sch,
      set: (v) => {
        const old = sch;
        sch = order(v || []);
        if (forms.length && shape(old) === shape(sch)) {
          let k = 0, chunk = [];
          const next = [];
          for (const it of sch) { if (it.type !== "expandable") { chunk.push(it); continue; } if (chunk.length) { next.push(chunk); chunk = []; } next.push(it.schema); }
          if (chunk.length) next.push(chunk);
          next.forEach((s2) => { const f = forms[k++]; if (f && JSON.stringify(f.schema) !== JSON.stringify(s2)) f.schema = s2; });
        } else build();
      },
    });
    Object.defineProperty(root, "data", { get: () => cur, set: (v) => { cur = v; forms.forEach((f) => { f.data = v; }); } });
    root.inSec = (name) => { if (!slots[name]) { slots[name] = document.createElement("div"); build(); } return slots[name]; };
    root.addPanel = (name, title, el) => { const x = { name, title, el }; extra.push(x); build(); return () => x.retitle && x.retitle(); };
    root.schema = schema;
    return root;
  };
  /** Kurzinfo für den Abschnitt Berechtigungen: „für alle“ oder „eingeschränkt“ */
  const permShort = (hass, o) => {
    const de = isDe(hass);
    const lim = (visList(o, "").users || []).length || restrictedList(o).length;
    return `${de ? "Berechtigungen" : "Permissions"} · ${lim ? (de ? "eingeschränkt" : "restricted") : (de ? "alle Benutzer" : "all users")}`;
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
    /* Halo: dunklere Kacheln (wie der Hintergrund der Uhr-Wetter-Müll-Karte), erhaben nur durch den Schatten */
    ha-card.card.halo { --pz-surface: linear-gradient(145deg, rgba(255, 255, 255, 0.035), rgba(255, 255, 255, 0.004)); }
    ha-card.card.halo.light { --pz-surface: linear-gradient(145deg, #f6f8fb, #e9eef5); }
    .soft .btn.pr { background: var(--pz-inset-bg); box-shadow: var(--pz-inset); }
    @media (hover: hover) { .soft .btn:hover { background: var(--pz-surface); box-shadow: var(--pz-raised), 0 0 0 1px color-mix(in srgb, var(--pz-text) 12%, transparent); } }
    @media (hover: hover) { .soft .btn.pr { background: var(--pz-inset-bg); box-shadow: var(--pz-inset); } }
    /* Trenner und Trennlinien als eingelassene Rille */
    .soft .spacer { padding: 0 4px; min-height: 4px; margin: -3px 0; }
    .soft .spacer.titled { min-height: 24px; margin: 0; }
    .soft .spacer::before, .soft .spacer::after { height: 4px; border-radius: 4px; background: var(--pz-inset-bg); box-shadow: var(--pz-inset); }
    .soft .spacer:not(.titled)::after { display: none; }
    /* direkt unter Uhr · Wetter · Müll: Trenner mittig zwischen Bereich und Buttons */
    .soft .spacer.aw { margin: 2px 0 4px; }
    .soft .sep { height: 4px; border-radius: 4px; background: var(--pz-inset-bg) !important; box-shadow: var(--pz-inset); margin: 2px 0; }
    /* Halo: Kacheln wie Soft, Symbol im eingelassenen Kreis mit leuchtendem Ring */
    .halo .btn { gap: 8px; }
    .halo .btn ha-icon, .halo .btn ha-state-icon {
      --mdc-icon-size: calc(var(--pb-icon, 56px) * 0.56);
      width: calc(var(--pb-icon, 56px) * 0.95); height: calc(var(--pb-icon, 56px) * 0.95); box-sizing: border-box;
      display: flex; align-items: center; justify-content: center; border-radius: 50%;
      background: var(--pz-inset-bg); box-shadow: var(--pz-inset);
      border: 1.5px solid color-mix(in srgb, var(--bi, var(--pz-icon)) 55%, transparent);
      filter: drop-shadow(0 0 6px color-mix(in srgb, var(--bi, var(--pz-icon)) 55%, transparent));
    }
    .halo .btn .nm { font-size: 14px; font-weight: 600; }
  `;

  const CSS = `
    :host { display: block; }
    ha-card.card {
      --pz-text: #f4f4f5;
      --pz-icon: #38bdf8; /* Standard-Symbolfarbe: Hellblau wie Jalousie-/Thermostat-Karten */
      --pz-muted: #a1a1aa;
      --pz-inset-bg: rgba(0, 0, 0, 0.22);
      --pz-line: rgba(255, 255, 255, 0.08);
      --pz-ring: rgba(255, 255, 255, 0.09);
      --pz-base: var(--ha-card-background, var(--card-background-color, #1c1c1e));
      position: relative; box-sizing: border-box; overflow: hidden; padding: 0;
      color: var(--pz-text); font-family: var(--ha-font-family-body, Roboto, system-ui, sans-serif);
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), rgba(255, 255, 255, 0.018) 60px, rgba(0, 0, 0, 0.04) 140px), var(--pz-base);
      border: 1px solid var(--pz-ring);
      box-shadow: 0 24px 50px -22px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.07);
      backdrop-filter: blur(22px) saturate(140%); -webkit-backdrop-filter: blur(22px) saturate(140%);
    }
    ha-card.card.light {
      --pz-text: #1e293b;
      --pz-icon: #0284c7;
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
      position: relative;
      container-type: size; /* großes Symbol richtet sich auch nach der Kachelbreite */
      box-sizing: border-box; padding: 8px; min-width: 0; cursor: pointer;
      box-shadow: inset -1px -1px 0 var(--pz-line);
      -webkit-tap-highlight-color: transparent; transition: background .15s;
    }
    @media (hover: hover) { .btn:hover { background: rgba(255, 255, 255, 0.05); box-shadow: inset -1px -1px 0 var(--pz-line), inset 0 0 0 1px rgba(255, 255, 255, 0.09); } }
    .btn.pr { background: rgba(0, 0, 0, 0.18); }
    .btn ha-icon, .btn ha-state-icon { --mdc-icon-size: var(--pb-icon, 56px); color: var(--bi, var(--pz-icon, var(--pz-text))); }
    /* Messwert oben rechts (z. B. Leistung), als Glas-Pille */
    .btn .val { position: absolute; top: 8px; right: 8px; max-width: calc(100% - 16px); box-sizing: border-box;
      padding: 3px 10px; border-radius: 999px; font-size: 13px; font-weight: 600; line-height: 17px;
      font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      color: var(--bt, var(--pz-text)); background: rgba(255, 255, 255, 0.08); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.10); }
    ha-card.card.light .btn .val { background: rgba(15, 23, 42, 0.06); box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.10); }
    /* Wert-Pille oben rechts über dem Symbol-Ring zeichnen und deckend hinterlegen, damit der Ring sie nicht überdeckt (nicht beim großen Wert) */
    .btn .val:not(.ring):not(.below):not(.big) { z-index: 2; background: color-mix(in srgb, var(--pz-base) 86%, #ffffff 14%); }
    ha-card.card.light .btn .val:not(.ring):not(.below):not(.big) { background: color-mix(in srgb, #ffffff 90%, #0f172a 10%); }
    /* Option value_pill: corner = Pille eng in die Ecke, Inhalt rückt etwas nach unten; text = nur der Wert ohne Pille */
    ha-card.card.vp-corner .btn > .val:not(.ring):not(.below):not(.big) { top: 5px; right: 6px; padding: 2px 8px; font-size: 12px; line-height: 16px;
      background: color-mix(in srgb, var(--pz-base) 90%, #ffffff 10%); }
    ha-card.card.light.vp-corner .btn > .val:not(.ring):not(.below):not(.big) { background: color-mix(in srgb, #ffffff 92%, #0f172a 8%); }
    ha-card.card.vp-corner .btn:has(> .val:not(.ring):not(.below):not(.big)) > .in { translate: 0 min(11px, 8cqh); }
    ha-card.card.vp-text .btn > .val:not(.ring):not(.below):not(.big),
    ha-card.card.light.vp-text .btn > .val:not(.ring):not(.below):not(.big) { top: 7px; right: 10px; padding: 0; background: none; box-shadow: none; z-index: 2;
      text-shadow: 0 1px 4px var(--pz-base, rgba(0, 0, 0, 0.6)); }
    ha-card.card.al-right.vp-corner .btn > .val:not(.ring):not(.below):not(.big) { right: auto; left: 6px; }
    ha-card.card.al-right.vp-text .btn > .val:not(.ring):not(.below):not(.big) { right: auto; left: 10px; }
    /* Messwert unter dem Namen (value_position: bottom), für schmale Buttons */
    .btn .val.below { position: static; margin-top: 2px; max-width: 100%; }
    /* Einzelbutton in Soft/Halo: die erhabene Kachel ist selbst die Karte (kein doppelter Rahmen) */
    ha-card.card.soft.single { background: none; border: 0; box-shadow: none; backdrop-filter: none; -webkit-backdrop-filter: none; overflow: visible; }
    .soft.single .grid { padding: 0; }
    /* Ring als Füllstand (gauge): Kreis mit Bogen in Symbolfarbe, Rest dezent */
    ha-card.card .btn.gauge ha-icon, ha-card.card .btn.gauge ha-state-icon {
      width: calc(var(--pb-icon, 56px) * 0.95); height: calc(var(--pb-icon, 56px) * 0.95); box-sizing: border-box; border-radius: 50%;
      display: flex; align-items: center; justify-content: center; --mdc-icon-size: calc(var(--pb-icon, 56px) * 0.56);
      border: 0; box-shadow: none;
      background: radial-gradient(closest-side, var(--pz-base) 80%, transparent 82%),
        conic-gradient(from 180deg, var(--bi, var(--pz-icon, var(--pz-text))) var(--gp, 0%), color-mix(in srgb, var(--pz-text) 10%, transparent) 0);
      filter: drop-shadow(0 0 6px color-mix(in srgb, var(--bi, var(--pz-icon)) 45%, transparent));
    }
    /* Farbskala: Bogen nach gefühlter Temperatur (bei −20 … 40 °C): 0 °C blau, 10 °C türkis, 16 °C grün, 24 °C gelb, 28 °C orange, 31 °C rot, ab 35 °C dunkelrot */
    ha-card.card .btn.gauge.gscale ha-icon, ha-card.card .btn.gauge.gscale ha-state-icon {
      background: radial-gradient(closest-side, var(--pz-base) 80%, transparent 82%),
        conic-gradient(from 180deg, transparent var(--gp, 0%), color-mix(in srgb, var(--pz-text) 10%, #1c1c1e) 0),
        conic-gradient(from 180deg, #60a5fa, #22d3ee 25%, #4ade80 40%, #a3e635 52%, #facc15 60%, #fb923c 69%, #ef4444 77%, #b91c1c 88%, #7f1d1d);
      filter: none;
    }
    /* Name, darunter Wert (value_position: side): Symbol im Ring, rechts daneben Name groß und Wert */
    .vside.vbig .vb .nm { line-height: 20px; font-size: 17px; font-weight: 600; opacity: 1; text-align: inherit; }
    .vside .vb .sv { font-size: 13px; line-height: 16px; font-weight: 500; opacity: 0.75; font-variant-numeric: tabular-nums; white-space: nowrap; color: var(--bt, var(--pz-text)); }
    /* ohne Namen: der Wert ist die Hauptzeile */
    .vside .vb .sv:only-child { font-size: 19px; line-height: 22px; font-weight: 600; opacity: 1; }
    /* Symbol und Textblock immer auf gleicher Höhe (vertikal mittig zueinander) */
    ha-card.card.vbig .btn { align-items: center; }
    .vbig .in > .iw, .vbig .in > .vb { align-self: center; }
    .vbig .vb { display: flex; flex-direction: column; justify-content: center; gap: 1px; }
    /* Ausrichtung der Inhalte (align: left | center | right) */
    /* Inhalt als Block: Symbol, Name und Wert bleiben zueinander gleich, der Block wandert nach links, Mitte oder rechts */
    .btn > .in { display: flex; flex-direction: inherit; align-items: center; justify-content: center; gap: inherit; min-width: 0; max-width: 100%; }
    .vbig .in .vb { align-items: flex-start; text-align: left; }
    .al-left:not(.vbig) .btn { align-items: flex-start; padding-left: 16px; } .al-right:not(.vbig) .btn { align-items: flex-end; padding-right: 16px; }
    .al-left.vbig .btn { justify-content: flex-start; padding-left: 16px; } .al-right.vbig .btn { justify-content: flex-end; padding-right: 16px; }
    .al-right .btn > .val:not(.ring):not(.below):not(.big) { right: auto; left: 8px; }
    /* mit Graph: Inhalt oben (ohne eigene Ausrichtung links), etwas kleiner */
    .btn.hasgr { justify-content: flex-start; padding-top: 10px; }
    ha-card.card.vbig .btn.hasgr { align-items: flex-start; }
    ha-card.card:not(.al-center):not(.al-right) .btn.hasgr { padding-left: 14px; }
    ha-card.card:not(.al-center):not(.al-right).vbig .btn.hasgr { justify-content: flex-start; }
    ha-card.card:not(.al-center):not(.al-right):not(.vbig) .btn.hasgr { align-items: flex-start; }
    .btn.hasgr .val.big { font-size: 20px; line-height: 24px; }
    /* Drehendes Symbol (z. B. Lüfter an): Ring bleibt stehen, nur das Symbol darüber dreht sich */
    ha-card.card .btn.spin .iw > :is(ha-icon, ha-state-icon):not(.sicon):not(.wicon) { color: transparent !important; }
    ha-card.card .btn .iw > .sicon { position: absolute; inset: 0; margin: auto; width: auto !important; height: auto !important; display: flex;
      align-items: center; justify-content: center; --mdc-icon-size: calc(var(--pb-icon, 56px) * var(--sic, 1)) !important;
      background: none !important; border: 0 !important; box-shadow: none !important; filter: none !important;
      color: var(--bi, var(--pz-icon, var(--pz-text))); animation: gg-spin 1.4s linear infinite; pointer-events: none; }
    .halo .btn .iw > .sicon, .btn.gauge .iw > .sicon, .btn.wn .iw > .sicon { --sic: 0.56; }
    ha-card.card.warnon .btn .iw:has(.wicon) > .sicon { opacity: 0; }
    @keyframes gg-spin { to { transform: rotate(360deg); } }
    /* Verlauf (Graph) am unteren Rand, hinter dem Inhalt */
    .btn.hasgr { overflow: hidden; }
    .btn .gr { position: absolute; left: 0; right: 0; bottom: 0; width: 100%; height: 42%; pointer-events: none; z-index: 0; }
    .btn.hasgr > .in { position: relative; z-index: 1; }
    /* Farbskala Energie: wenig grün, viel rot */
    ha-card.card .btn.gauge.gscale.gpow ha-icon, ha-card.card .btn.gauge.gscale.gpow ha-state-icon {
      background: radial-gradient(closest-side, var(--pz-base) 80%, transparent 82%),
        conic-gradient(from 180deg, transparent var(--gp, 0%), color-mix(in srgb, var(--pz-text) 10%, #1c1c1e) 0),
        conic-gradient(from 180deg, #4ade80, #a3e635 25%, #facc15 45%, #fb923c 65%, #ef4444 82%, #7f1d1d);
    }
    /* Farbskala Luftfeuchte: trocken orange, ideal 40–60 % grün, feucht blau, über 70 % violett */
    ha-card.card .btn.gauge.gscale.ghum ha-icon, ha-card.card .btn.gauge.gscale.ghum ha-state-icon {
      background: radial-gradient(closest-side, var(--pz-base) 80%, transparent 82%),
        conic-gradient(from 180deg, transparent var(--gp, 0%), color-mix(in srgb, var(--pz-text) 10%, #1c1c1e) 0),
        var(--ghs, conic-gradient(from 180deg, #f97316, #fbbf24 28%, #a3e635 36%, #4ade80 42%, #4ade80 58%, #22d3ee 64%, #3b82f6 72%, #6d28d9 86%, #4c1d95));
    }
    /* Minus: Bogen läuft vom Nullpunkt gegen den Uhrzeigersinn, Farbskala von Blau (knapp unter null) bis Weiß (sehr kalt) */
    ha-card.card .btn.gauge.gneg ha-icon, ha-card.card .btn.gauge.gneg ha-state-icon {
      background: radial-gradient(closest-side, var(--pz-base) 80%, transparent 82%),
        conic-gradient(from 180deg, color-mix(in srgb, var(--pz-text) 10%, transparent) var(--gq, 100%), var(--bi, var(--pz-icon, var(--pz-text))) 0);
    }
    ha-card.card .btn.gauge.gscale.gneg ha-icon, ha-card.card .btn.gauge.gscale.gneg ha-state-icon {
      background: radial-gradient(closest-side, var(--pz-base) 80%, transparent 82%),
        conic-gradient(from 180deg, color-mix(in srgb, var(--pz-text) 10%, #1c1c1e) var(--gq, 100%), transparent 0),
        conic-gradient(from 180deg, #ffffff, #e0f2fe 30%, #93c5fd 65%, #3b82f6);
    }
    /* Warnung (Frost/Schimmel): ganzer Ring in Warnfarbe; 10 s nach dem Erscheinen blinkt das Warnsymbol in der Mitte */
    .iw { position: relative; display: inline-flex; flex: none; align-items: center; justify-content: center; }
    .btn.warn-frost { --wc: #7dd3fc; }
    .btn.warn-mold { --wc: #c084fc; }
    .btn.warn-unavail { --wc: #94a3b8; } .btn.warn-co2 { --wc: #f59e0b; } .btn.warn-power { --wc: #ef4444; }
    .btn.warn-open { --wc: #fb923c; } .btn.warn-battery { --wc: #f87171; }
    ha-card.card .btn.wn .iw > :is(ha-icon, ha-state-icon):not(.wicon) {
      width: calc(var(--pb-icon, 56px) * 0.95); height: calc(var(--pb-icon, 56px) * 0.95); box-sizing: border-box; border-radius: 50%;
      display: flex; align-items: center; justify-content: center; --mdc-icon-size: calc(var(--pb-icon, 56px) * 0.56);
      border: 0 !important; box-shadow: none !important;
      background: radial-gradient(closest-side, var(--pz-base) 80%, transparent 82%), var(--wc) !important;
      animation: gg-breathe 3.2s ease-in-out infinite;
    }
    /* mit Füllstand: Bogen bis zum Wert in Warnfarbe (Minus gegen den Uhrzeigersinn), Rest dezent */
    ha-card.card .btn.gauge.wn .iw > :is(ha-icon, ha-state-icon):not(.wicon) {
      background: radial-gradient(closest-side, var(--pz-base) 80%, transparent 82%),
        conic-gradient(from 180deg, var(--wc) var(--gp, 0%), color-mix(in srgb, var(--pz-text) 10%, transparent) 0) !important;
    }
    ha-card.card .btn.gauge.gneg.wn .iw > :is(ha-icon, ha-state-icon):not(.wicon) {
      background: radial-gradient(closest-side, var(--pz-base) 80%, transparent 82%),
        conic-gradient(from 180deg, color-mix(in srgb, var(--pz-text) 10%, transparent) var(--gq, 100%), var(--wc) 0) !important;
    }
    @keyframes gg-breathe {
      0%, 100% { filter: drop-shadow(0 0 2px color-mix(in srgb, var(--wc) 35%, transparent)); }
      50% { filter: drop-shadow(0 0 11px color-mix(in srgb, var(--wc) 95%, transparent)); }
    }
    ha-card.card .btn .iw ha-icon.wicon { position: absolute; inset: 0; margin: auto; width: auto !important; height: auto !important; display: flex;
      align-items: center; justify-content: center; --mdc-icon-size: calc(var(--pb-icon, 56px) * 0.56) !important; color: var(--wc) !important;
      background: none !important; border: 0 !important; box-shadow: none !important; filter: drop-shadow(0 0 5px var(--wc)) !important; opacity: 0; pointer-events: none; }
    ha-card.card.warnon .btn .iw ha-icon.wicon { opacity: 1; animation: gg-blink 1.4s ease-in-out infinite; }
    ha-card.card.warnon .btn .iw:has(.wicon) > :is(ha-icon, ha-state-icon):not(.wicon) { color: transparent !important; }
    /* Variante C (Wert groß): Warnung als kleines Abzeichen oben rechts am Ring */
    .vbig .iw { position: relative; display: inline-flex; flex: none; }
    ha-card.card.vbig .btn .iw ha-icon.frost { top: -7px; left: auto; right: -9px; --mdc-icon-size: 18px !important;
      width: 24px !important; height: 24px !important; display: flex !important; align-items: center; justify-content: center;
      border-radius: 50%; background: var(--pz-base) !important; box-shadow: 0 0 0 1px color-mix(in srgb, currentColor 45%, transparent) !important; }
    ha-card.card .btn ha-icon.frost.mold { color: #c084fc !important; filter: drop-shadow(0 0 5px rgba(192, 132, 252, 0.8)) !important; }
    /* Frost-Flocke oben links */
    ha-card.card .btn ha-icon.frost { position: absolute; top: 8px; left: 9px; width: auto !important; height: auto !important; --mdc-icon-size: 22px !important;
      background: none !important; border: 0 !important; box-shadow: none !important; color: #7dd3fc !important;
      filter: drop-shadow(0 0 5px rgba(125, 211, 252, 0.8)) !important; }
    /* Wert groß neben kleinem Symbol (value_position: big), z. B. für Temperatur */
    .vbig .btn { flex-direction: row; gap: 14px; }
    .vbig .vb { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; }
    .vbig .vb .nm { font-size: 12px; font-weight: 500; opacity: 0.7; text-align: left; }
    .btn .val.big { position: static; background: none; box-shadow: none; padding: 0; max-width: 100%;
      font-size: 26px; line-height: 30px; font-weight: 600; color: var(--bt, var(--pz-text)); }
    /* Plakette unten am Symbol bzw. Ring (value_position: ring) */
    .btn .val.ring { position: static; margin-top: -15px; z-index: 1; max-width: 100%; font-size: 13px; line-height: 17px; padding: 2px 9px;
      color: var(--bi, var(--pz-icon, var(--pz-text))); background: linear-gradient(180deg, rgba(255, 255, 255, 0.10), rgba(255, 255, 255, 0.03)), color-mix(in srgb, var(--pz-base) 35%, transparent);
      backdrop-filter: blur(4px) saturate(160%); -webkit-backdrop-filter: blur(4px) saturate(160%);
      box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--bi, var(--pz-icon, var(--pz-text))) 45%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.12); }
    .btn .nm { font-size: 16px; font-weight: 500; color: var(--bt, var(--pz-text)); text-align: center;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
    /* horizontaler Trenner über die ganze Breite */
    /* feine Lichtlinie, an den Enden ausgeblendet; mit Titel: Text mittig zwischen zwei Linien */
    .ph { min-width: 0; pointer-events: none; }
    /* Uhr · Wetter · Müll in der Kachelkarte: volle Breite */
    .win { grid-column: 1 / -1; min-width: 0; }
    .win > * { display: block; }
    /* eingebettete fremde Karte: ohne eigenen Rahmen, außer card_frame */
    /* eingebettete Karte in Buttongröße: Inhalt füllt die Kachel (Mitte, Rest abgeschnitten) */
    .win.bsz { grid-column: auto; position: relative; overflow: hidden; border-radius: 12px; min-width: 0; }
    .soft .win.bsz { border-radius: 16px; }
    .win.camg { cursor: pointer; }
    .win > .ringo, .win.bsz > .ringo { position: absolute; inset: 0; left: 0; top: 0; transform: none; width: auto; border-radius: inherit; border: 2px solid #22c55e; box-sizing: border-box; pointer-events: none; animation: gg-ringo 1.4s ease-in-out infinite; z-index: 2; }
    .win.emb:has(> .ringo) { position: relative; }
    .ringo .rb { position: absolute; top: 6px; left: 6px; display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px 2px 6px; border-radius: 12px; background: #22c55e; color: #fff; font-size: 12px; font-weight: 700; line-height: 20px; }
    .ringo ha-icon { --mdc-icon-size: 16px; display: inline-flex; }
    @keyframes gg-ringo { 0%, 100% { box-shadow: inset 0 0 0 0 rgba(34,197,94,0.6), 0 0 0 0 rgba(34,197,94,0.6); } 50% { box-shadow: inset 0 0 14px 2px rgba(34,197,94,0.5), 0 0 12px 2px rgba(34,197,94,0.5); } }
    .win.bsz > * { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); width: max(100%, calc(var(--bsz-h) * 16 / 9)); }
    .win.emb:not(.framed) { --ha-card-background: transparent; --card-background-color: transparent; --ha-card-box-shadow: none; --ha-card-border-width: 0; --ha-card-border-color: transparent; }
    /* Bereich: eingebettete Kachelkarte ohne eigenen Rahmen */
    ha-card.card.embedded { background: none !important; border: 0 !important; box-shadow: none !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; overflow: visible; }
    ha-card.card.embedded::before, ha-card.card.embedded::after { display: none !important; }
    .embedded .grid { padding: 0 !important; }
    .spacer {
      grid-column: 1 / -1; display: flex; align-items: center; gap: 12px; box-sizing: border-box;
      min-height: 22px; padding: 0 4%;
      font-size: 11px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: var(--pz-muted);
      --sp-line: rgba(255, 255, 255, 0.45);
    }
    ha-card.card.light .spacer { --sp-line: rgba(71, 85, 105, 0.55); }
    .spacer::before, .spacer::after { content: ""; flex: 1; height: 2px; border-radius: 1px; box-shadow: 0 0 6px color-mix(in srgb, var(--sp-line) 50%, transparent); }
    .spacer::before { background: linear-gradient(90deg, transparent, var(--sp-line) 30%, var(--sp-line)); }
    .spacer::after { background: linear-gradient(90deg, var(--sp-line), var(--sp-line) 70%, transparent); }
    .spacer:not(.titled) { gap: 0; }
    .spacer.titled { min-height: 32px; }
    .spacer .sl { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
    .spacer .sl { font-size: 13px; }
    .spacer .sl ha-icon { --mdc-icon-size: 19px; color: var(--pz-icon, var(--pz-muted)); }
    /* Kategorie: Symbol und Text links, Linie danach */
    .spacer.cat { font-size: 15px; letter-spacing: 0.04em; color: var(--pz-text); padding-top: 4px; }
    .spacer.cat::before { display: none; }
    .spacer.cat .sl { font-size: 15px; gap: 8px; }
    .spacer.cat .sl ha-icon { --mdc-icon-size: 21px; }
    /* Buttons direkt über einem Trenner ohne eigene untere Linie */
    .btn.nb { box-shadow: inset -1px 0 0 var(--pz-line); }
    /* Symbol blinkt im eingestellten Takt (Dauer eines Blinkzyklus) */
    .btn.blink ha-icon { animation: gg-blink var(--blink, 1s) ease-in-out infinite; }
    @keyframes gg-blink { 0%, 100% { opacity: 1; } 50% { opacity: 0.15; } }
    /* Warnsymbol (Frost/Schimmel) blinkt, wenn eingeschaltet */
    ha-card.card.warnon .btn ha-icon.frost.wblink { animation: gg-blink 1.4s ease-in-out infinite; }
    .empty { padding: 24px; text-align: center; color: var(--pz-muted); }
    .btn.hid { opacity: 0.4; }
    /* Barrierefreiheit: Rahmen nur bei Tastatur-Bedienung; Bewegungen aus, wenn das Gerät „Bewegung reduzieren“ wünscht */
    .btn:focus { outline: none; }
    .btn:focus-visible { outline: 2px solid var(--primary-color, #03a9f4); outline-offset: -3px; }
    @media (prefers-reduced-motion: reduce) {
      .btn, .btn *, .btn *::before, .btn *::after { animation: none !important; transition: none !important; }
    }
    .btn.ro { cursor: default; }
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
      applyCentral(this, this._config, this._hass);
      this._render();
    }

    /** Symbol des Buttons; ohne eigenes (oder nur dem Platzhalter) das Symbol der Entität. */
    /** Dreht sich das Symbol? Option spin (bei Lüftern automatisch), nur wenn die Entität an ist. */
    _spins(it) {
      const st = it.entity ? this._hass?.states?.[it.entity] : null;
      if (!st || st.state !== "on") return false;
      const auto = st.entity_id.startsWith("fan.") || /fan/.test(it.icon || st.attributes.icon || "");
      return it.spin ?? auto;
    }

    _icon(it) {
      const own = it.icon && !(it.icon === "mdi:gesture-tap-button" && it.entity) ? it.icon : "";
      if (own) return `<ha-icon icon="${esc(iconStyled(own, this._config))}"></ha-icon>`;
      if (it.entity && this._hass?.states?.[it.entity]) return `<ha-state-icon data-ent="${esc(it.entity)}"></ha-state-icon>`;
      return it.icon ? `<ha-icon icon="${esc(it.icon)}"></ha-icon>` : "";
    }

    /** Frost-Flocke (Glättewarnung): Messwert ist eine Zahl und liegt bei oder unter frost_below. */
    /** Warnung: "frost" (Wert bei/unter frost_below), "mold" (Wert bei/über mold_above) oder "". */
    /** Barrierefreiheit: Rolle, Tastatur-Fokus und vorgelesener Text (Name, Zustand, Messwert, Warnung); ändert nichts am Aussehen */
    _a11y(it, nm, wk, ro) {
      const h = this._hass;
      const de = isDe(h);
      const fmt = (e) => { const st = h?.states?.[e]; if (!st) return ""; try { return h.formatEntityState ? h.formatEntityState(st) : st.state; } catch (err) { return st.state; } };
      const parts = [nm || (de ? "Button" : "Button")];
      if (it.entity && it.entity !== it.value_entity) { const t = fmt(it.entity); if (t) parts.push(t); }
      if (it.value_entity && !it.hide_value) { const t = fmt(it.value_entity); if (t) parts.push(t); }
      if (wk) parts.push(`${de ? "Warnung" : "Warning"}: ${(WARN[wk] || {})[de ? "de" : "en"] || wk}`);
      if (ro) parts.push(de ? "nur ansehen" : "view only");
      const tap = it.tap_action || (it.navigation_path ? "navigate" : it.entity ? "more-info" : "none");
      const act = tap !== "none" || (it.hold_action && it.hold_action !== "none");
      return `role="${act ? "button" : "group"}"${act ? ' tabindex="0"' : ""}${ro && act ? ' aria-disabled="true"' : ""} aria-label="${esc(parts.join(", "))}"`;
    }

    _warn(it) {
      const hs = this._hass?.states || {};
      const set = (x) => x !== undefined && x !== null && x !== "";
      // nicht erreichbar (Option warn_unavailable)
      if (it.warn_unavailable && [it.entity, it.value_entity].some((e) => e && hs[e]?.state === "unavailable")) return "unavail";
      const st = hs[it.value_entity || it.entity];
      const v = Number(st?.state);
      if (Number.isFinite(v)) {
        if (!it.frost_hide && set(it.frost_below) && v <= Number(it.frost_below)) return "frost";
        const moldAt = set(it.mold_above) ? Number(it.mold_above) : roomOf(it)?.mold ?? null;
        if (!it.mold_hide && moldAt !== null && v >= moldAt) return "mold";
        if (set(it.co2_above) && isCo2(st) && v >= Number(it.co2_above)) return "co2";
        if (set(it.power_above) && isPowerW(st) && v >= Number(it.power_above)) return "power";
      }
      // zu lange offen: Tür/Fenster (an) bzw. Rollladen/Tor (offen) länger als open_minutes
      const es = hs[it.entity];
      if (set(it.open_minutes) && es && ["on", "open", "opening"].includes(es.state)) {
        const since = Date.parse(es.last_changed);
        const lim = Number(it.open_minutes) * 60000;
        if (Number.isFinite(since)) {
          if (Date.now() - since >= lim) return "open";
          // Kachel neu zeichnen, sobald die Zeit erreicht ist
          this._openT = this._openT || {};
          clearTimeout(this._openT[it.entity]);
          this._openT[it.entity] = setTimeout(() => this._render(), Math.min(lim - (Date.now() - since) + 500, 2147483000));
        }
      }
      if (set(it.battery_below)) {
        const be = batteryOf(this._hass, it);
        const b = Number(hs[be]?.state);
        if (be && Number.isFinite(b) && b <= Number(it.battery_below)) return "battery";
      }
      return "";
    }

    /** Verlauf (Graph) am unteren Rand des Buttons; Daten aus Verlauf bzw. Langzeitstatistik, alle 5 min neu. */
    _graph(it) {
      if (!it.graph || !it.value_entity || this._config?.value_position === "ring") return "";
      const hours = Number(it.graph_hours) || 24;
      const key = `${it.value_entity}|${hours}`;
      this._hist = this._hist || {};
      const c = this._hist[key];
      if (!c || (!c.loading && Date.now() - c.t > 300000)) this._loadHist(it.value_entity, hours, key);
      const pts = c?.pts;
      if (!pts || pts.length < 2) return "";
      const now = Date.now(), t0 = now - hours * 3600e3;
      const st = this._hass.states[it.value_entity];
      const cur = Number(st?.state);
      const p = Number.isFinite(cur) ? [...pts, [now, cur]] : pts;
      // auf höchstens 90 Punkte verdichten (Mittelwert je Zeitabschnitt)
      const n = 90, buckets = [];
      p.forEach(([ts, v]) => { const b = Math.min(n - 1, Math.max(0, Math.floor(((ts - t0) / (now - t0)) * n))); (buckets[b] = buckets[b] || []).push(v); });
      const pts2 = buckets.map((a, b) => (a ? [b / (n - 1), a.reduce((s, x) => s + x, 0) / a.length] : null)).filter(Boolean);
      if (pts2.length < 2) return "";
      const vals = pts2.map((q) => q[1]);
      let mn = Math.min(...vals), mx = Math.max(...vals);
      if (mx - mn < 1e-9) { mn -= 1; mx += 1; }
      const y = (v) => 29 - ((v - mn) / (mx - mn)) * 25;
      const line = pts2.map(([x, v], i) => `${i ? "L" : "M"}${(x * 100).toFixed(2)},${y(v).toFixed(2)}`).join("");
      const area = `${line}L${(pts2[pts2.length - 1][0] * 100).toFixed(2)},30L${(pts2[0][0] * 100).toFixed(2)},30Z`;
      const gid = `g${Math.random().toString(36).slice(2, 8)}`;
      const relative = it.graph_color === "range";
      const mode = it.graph_color === "scale" || relative ? (!it.gauge_mode || it.gauge_mode === "auto" ? autoMode(kindOf(this._hass, it)) : it.gauge_mode) : "single";
      let stroke, fillStops;
      if (mode === "single" || mode === "auto") {
        stroke = "var(--bi, var(--pz-icon, #38bdf8))";
        fillStops = `<stop offset="0" style="stop-color:var(--bi, var(--pz-icon, #38bdf8));stop-opacity:.35"/><stop offset="1" style="stop-color:var(--bi, var(--pz-icon, #38bdf8));stop-opacity:0"/>`;
      } else {
        // relativ: Farbskala auf den gezeigten Bereich strecken (Temperatur ohne Kältezweig)
        const [lo, hi] = relative ? [mn, mx] : rangeOf(it, st);
        const md = relative && mode === "scale" ? "scalerel" : mode;
        const stops = [0, 0.2, 0.4, 0.6, 0.8, 1].map((k) => `<stop offset="${k}" stop-color="${valueColor(md, mx - (mx - mn) * k, lo, hi, it)}"/>`).join("");
        stroke = `url(#${gid}s)`;
        fillStops = [0, 0.5, 1].map((k) => `<stop offset="${k}" stop-color="${valueColor(md, mx - (mx - mn) * k, lo, hi, it)}" stop-opacity="${0.32 - k * 0.3}"/>`).join("");
        return `<svg class="gr" viewBox="0 0 100 30" preserveAspectRatio="none"><defs><linearGradient id="${gid}s" gradientUnits="userSpaceOnUse" x1="0" y1="4" x2="0" y2="29">${stops}</linearGradient><linearGradient id="${gid}f" gradientUnits="userSpaceOnUse" x1="0" y1="4" x2="0" y2="30">${fillStops}</linearGradient></defs><path d="${area}" fill="url(#${gid}f)"/><path d="${line}" fill="none" stroke="${stroke}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
      }
      return `<svg class="gr" viewBox="0 0 100 30" preserveAspectRatio="none"><defs><linearGradient id="${gid}f" x1="0" y1="0" x2="0" y2="1">${fillStops}</linearGradient></defs><path d="${area}" fill="url(#${gid}f)"/><path d="${line}" fill="none" style="stroke:${stroke}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
    }

    async _loadHist(id, hours, key) {
      this._hist[key] = { ...(this._hist[key] || {}), loading: true, t: this._hist[key]?.t || 0 };
      const start = new Date(Date.now() - hours * 3600e3).toISOString();
      let pts = [];
      try {
        if (hours > 48) {
          const r = await this._hass.callWS({ type: "recorder/statistics_during_period", start_time: start, statistic_ids: [id], period: hours > 240 ? "day" : "hour", types: ["mean", "state"] });
          pts = (r?.[id] || []).map((s) => [typeof s.start === "number" ? s.start : Date.parse(s.start), Number(s.mean ?? s.state)]);
        }
        if (!pts.length) {
          const r = await this._hass.callWS({ type: "history/history_during_period", start_time: start, entity_ids: [id], minimal_response: true, no_attributes: true, significant_changes_only: false });
          pts = (r?.[id] || []).map((s) => [(s.lu ?? s.lc) * 1000, Number(s.s)]);
        }
      } catch (e) { /* ohne Verlauf kein Graph */ }
      this._hist[key] = { t: Date.now(), pts: pts.filter((q) => Number.isFinite(q[0]) && Number.isFinite(q[1])) };
      this._render();
    }

    /** Füllstand des Rings in Prozent (gauge), sonst null. Bereich: eigener, sonst % = 0–100, °C = 0–40, sonst 0–100. */
    _gauge(it) {
      if (!it.gauge) return null;
      const st = this._hass?.states?.[it.value_entity || it.entity];
      const v = Number(st?.state);
      if (!st || !Number.isFinite(v)) return null;
      const [lo, hi] = rangeOf(it, st);
      if (!(hi > lo)) return 0;
      // Bereich über null hinweg (z. B. −20 … 40 °C): Nullpunkt unten, plus im, minus gegen den Uhrzeigersinn (negativ = Minus)
      if (lo < 0 && hi > 0) return v >= 0 ? Math.round(Math.min(1, v / hi) * 100) : -Math.round(Math.min(1, v / lo) * 100);
      return Math.round(Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * 100);
    }

    /** Kleiner Messwert oben rechts (Zustand mit Einheit, z. B. „25 W“). */
    /** Messwert als Text mit Einheit (z. B. „45 W“). */
    _valText(it) {
      const st = this._hass?.states?.[it.value_entity];
      if (!st) return "";
      if (it.hide_value) return "";
      return this._hass.formatEntityState ? this._hass.formatEntityState(st)
        : `${st.state}${st.attributes.unit_of_measurement ? ` ${st.attributes.unit_of_measurement}` : ""}`;
    }

    _value(it, below = false) {
      if (it.hide_value) return "";
      const st = it.value_entity ? this._hass?.states?.[it.value_entity] : null;
      if (!st) return "";
      const txt = this._hass.formatEntityState ? this._hass.formatEntityState(st)
        : `${st.state}${st.attributes.unit_of_measurement ? ` ${st.attributes.unit_of_measurement}` : ""}`;
      return `<div class="val${below ? ` ${below}` : ""}" aria-hidden="true">${esc(txt)}</div>`;
    }

    set hass(hass) {
      this._hass = hass;
      Object.values(this._wins || {}).forEach((w) => { w.hass = hass; });
      applyCentral(this, this._config, hass);
      const ents = this._config.items.flatMap((i) => [i.entity, i.value_entity]).filter(Boolean);
      const key = [hass.states["sun.sun"]?.state, centralDesign(hass)?.last_updated, hass.themes?.darkMode, hass.user?.id, ...ents.map((e) => hass.states[e]?.state)].join("|");
      if (key !== this._last) { this._last = key; this._render(); }
      else this._ringTiles();
    }

    // Türklingel: Kamera-Kachel zeigt das Klingeln (Glocke + Uhrzeit, pulsierender Rand) für einige Minuten
    _ringTiles() {
      const c = this._config;
      if (!this.shadowRoot || !this._hass || !c?.items) return;
      let any = false;
      this.shadowRoot.querySelectorAll(".win[data-c]").forEach((slot) => {
        const it = c.items[Number(slot.dataset.c)];
        const cam = it?.card?.entity;
        let o = slot.querySelector(":scope > .ringo");
        const tileOn = it?.cam_ring_tile !== false;
        const autoOpen = !!it?.cam_ring_open && it.cam_popup === "glass";
        const t = cam && cam.startsWith("camera.") && (tileOn || autoOpen) ? lastRing(this._hass, cam) : 0;
        const on = t && Date.now() - t < (Number(it.cam_ring_minutes) || 5) * 60000;
        // Option: nach einem Klingeln das Pop-up beim Öffnen des Dashboards gleich zeigen (pro Klingeln einmal)
        if (on && autoOpen && slot._camOpen && document.visibilityState === "visible" && this.isConnected && this.offsetParent !== null) {
          const k = `gc_ring_open_${cam}`;
          let seen = 0;
          try { seen = Number(localStorage.getItem(k)) || 0; } catch (e) { /* egal */ }
          const root = document.querySelector("home-assistant")?.shadowRoot;
          if (t > seen && !root?.querySelector(".gc-campop")) {
            try { localStorage.setItem(k, String(t)); } catch (e) { /* egal */ }
            setTimeout(() => slot._camOpen({ stopPropagation() {} }), 300);
          }
        }
        if (!on || !tileOn) { o?.remove(); if (on) any = true; return; }
        any = true;
        if (!o) { o = document.createElement("div"); o.className = "ringo"; o.innerHTML = '<span class="rb"><ha-icon icon="mdi:bell-ring"></ha-icon><span class="rt"></span></span>'; slot.appendChild(o); }
        const d = new Date(t);
        o.querySelector(".rt").textContent = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
        o.title = isDe(this._hass) ? "Es hat geklingelt" : "Someone rang";
      });
      clearTimeout(this._ringT);
      if (any) this._ringT = setTimeout(() => this._ringTiles(), 15000);
    }

    // Warnsymbole blinken 3 s, sobald die Karte sichtbar wird (Laden, Hinscrollen)
    connectedCallback() {
      if (this._io || typeof IntersectionObserver === "undefined") return;
      this._io = new IntersectionObserver((entries) => {
        const vis = entries.some((e) => e.isIntersecting);
        if (vis && !this._seen) this._blinkWarn();
        this._seen = vis;
      }, { threshold: 0.3 });
      this._io.observe(this);
    }

    disconnectedCallback() {
      this._io?.disconnect();
      this._io = null;
      this._seen = false;
    }

    _blinkWarn() {
      this._warnUntil = Date.now() + 3000;
      this.shadowRoot?.querySelector("ha-card")?.classList.add("warnon");
      clearTimeout(this._warnT);
      this._warnT = setTimeout(() => this.shadowRoot?.querySelector("ha-card")?.classList.remove("warnon"), 3000);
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
      const preview = isPreviewEl(this);
      const items = c.items.filter((i) => preview || visible(i, this._hass));
      // Buttons in der Reihe direkt vor einem Trenner markieren (keine Doppellinie)
      // Breite eines Buttons in Spalten (1 … Spaltenzahl)
      const spanOf = (it) => Math.max(1, Math.min(cols, Math.round(Number(it.span) || 1)));
      const noBottom = new Set();
      let row = [];
      let pos = 0;
      items.forEach((it) => {
        if (it.type === "spacer" || it.type === "window" || it.type === "group" || (it.type === "card" && it.card_size !== "button")) {
          row.forEach((b) => noBottom.add(b));
          row = [];
          pos = 0;
          return;
        }
        const s = spanOf(it);
        if (pos + s > cols) { row = []; pos = 0; }
        row.push(it);
        pos += s;
      });
      const body = items.map((it) => {
        const idx = c.items.indexOf(it);
        if (it.type === "window") return `<div class="win" data-w="${idx}"></div>`;
        if (it.type === "group") return `<div class="win" data-g="${idx}"></div>`;
        if (it.type === "card") {
          if (it.card_size === "button") {
            const sp = spanOf(it);
            return `<div class="win emb bsz${it.card_frame ? " framed" : ""}${it.cam_popup === "glass" ? " camg" : ""}" data-c="${idx}" style="height:${h}px;--bsz-h:${h}px;${sp > 1 ? `grid-column:span ${sp};` : ""}"></div>`;
          }
          return `<div class="win emb${it.card_frame ? " framed" : ""}${it.cam_popup === "glass" ? " camg" : ""}" data-c="${idx}"></div>`;
        }
        if (it.type === "placeholder") {
          // leerer Bereich in Buttongröße: kein Rahmen, kein Inhalt, nicht klickbar
          const sp = spanOf(it);
          return `<div class="ph" style="height:${h}px;${sp > 1 ? `grid-column:span ${sp};` : ""}"></div>`;
        }
        if (it.type === "spacer") {
          // Trenner bzw. Kategorie: optional Text und Symbol, mittig zwischen Linien oder links als Überschrift
          const tl = it.title || it.icon;
          const lbl = `${it.icon ? `<ha-icon icon="${esc(iconStyled(it.icon, c))}"></ha-icon>` : ""}${it.title ? `<span>${esc(it.title)}</span>` : ""}`;
          // eigener Abstand oben/unten (px, auch negativ) zum Nachjustieren
          const num = (x) => (x === undefined || x === null || x === "" || !Number.isFinite(Number(x)) ? null : Number(x));
          const sa = num(it.space_above), sb = num(it.space_below);
          const sst = `${sa !== null ? `margin-top:${sa}px;` : ""}${sb !== null ? `margin-bottom:${sb}px;` : ""}`;
          const afterWin = c.items[idx - 1]?.type === "window" ? " aw" : "";
          return `<div class="spacer${tl ? " titled" : ""}${tl && it.spacer_style === "left" ? " cat" : ""}${afterWin}"${sst ? ` style="${sst}"` : ""}>${tl ? `<span class="sl">${lbl}</span>` : ""}</div>`;
        }
        const col = colorFor(it, c, this._hass);
        const span = spanOf(it);
        // Großes Symbol: füllt die Kachel (mit etwas Rand), ohne Namen noch größer
        const showName = !it.hide_name;
        const halo = c.look === "halo";
        const iconPx = it.big_icon
          ? Math.round(h * (halo ? (showName ? 0.56 : 0.69) : (showName ? 0.5 : 0.63)))
          : Math.max(16, Number(c.icon_size) || 56);
        const iconPxG = it.graph && it.value_entity && c.value_position !== "ring" ? Math.round(iconPx * 0.72) : iconPx;
        const gpv = this._gauge(it);
        const style = `height:${h}px;${roomOf(it) && (!it.gauge_mode || it.gauge_mode === "auto" ? autoMode(kindOf(this._hass, it)) : it.gauge_mode) === "humidity" ? `--ghs:${humGradient(it)};` : ""}${gpv !== null ? `--gp:${Math.abs(gpv)}%;--gq:${100 - Math.abs(gpv)}%;` : ""}${span > 1 ? `grid-column:span ${span};` : ""}--pb-icon:${it.big_icon ? `min(${iconPxG}px, ${halo ? 82 : 86}cqw)` : `${iconPxG}px`};${col.blink ? `--blink:${col.blink}s;` : ""}${col.icon ? `--bi:${col.icon};` : ""}${col.text ? `--bt:${col.text};` : ""}`;
        // ohne eigenen Namen: Name der Entität
        const nm = it.name || (it.entity ? this._hass?.states?.[it.entity]?.attributes?.friendly_name : "") || "";
        const nmShown = it.hide_name ? "" : nm;
        const hid = !visible(it, this._hass);
        const ro = viewOnlyBy(it, this._hass);
        const gp = this._gauge(it);
        const gm = !it.gauge_mode || it.gauge_mode === "auto" ? autoMode(kindOf(this._hass, it)) : it.gauge_mode;
        const wk = this._warn(it);
        return `<div class="btn${wk ? ` warn-${wk} wn` : ""}${this._spins(it) ? " spin" : ""}${it.graph && it.value_entity && c.value_position !== "ring" ? " hasgr" : ""}${noBottom.has(it) ? " nb" : ""}${gp !== null ? ` gauge${gp < 0 ? " gneg" : ""}${gm !== "single" && !(it.gauge_night && tintOf(c, this._hass)?.night) ? ` gscale${gm === "humidity" ? " ghum" : gm === "power" ? " gpow" : ""}` : ""}` : ""}${col.blink ? " blink" : ""}${hid ? " hid" : ""}${ro ? " ro" : ""}" data-i="${idx}" style="${esc(style)}" title="${esc(hid ? `${nm} – ${(isDe(this._hass) ? PERM.de : PERM.en).hidden}` : nm)}" ${this._a11y(it, nm, wk, ro)}>
            ${this._graph(it)}
            ${["bottom", "ring", "big", "side"].includes(c.value_position) ? "" : this._value(it)}
            <div class="in" aria-hidden="true"><span class="iw">${this._icon(it)}${this._spins(it) ? this._icon(it).replace(/^<(ha-[a-z-]+)/, "<$1 class=\"sicon\"") : ""}${wk && it.warn_blink ? `<ha-icon class="wicon" icon="${WARN[wk]?.i || "mdi:alert-outline"}"></ha-icon>` : ""}</span>
            ${c.value_position === "ring" ? this._value(it, "ring") : ""}
            ${c.value_position === "side"
              ? `<div class="vb">${nmShown ? `<div class="nm">${esc(nmShown)}</div>` : ""}${it.value_entity && !it.hide_value && this._hass?.states?.[it.value_entity] ? `<div class="sv">${esc(this._valText(it))}</div>` : ""}</div>`
              : c.value_position === "big"
              ? `<div class="vb">${this._value(it, "big")}${nmShown ? `<div class="nm">${esc(nmShown)}</div>` : ""}</div>`
              : `${nmShown ? `<div class="nm">${esc(nmShown)}</div>` : ""}${c.value_position === "bottom" ? this._value(it, "below") : ""}`}</div>
          </div>`;
      }).join("");
      const r = c.radius !== undefined && c.radius !== null && c.radius !== "" ? `border-radius:${Number(c.radius)}px;` : "";
      const cls = `card${isLight(c.card_style, this._hass) ? " light" : ""}${c.look === "soft" ? " soft" : c.look === "halo" ? " soft halo" : ""}${c._single ? " single" : ""}${c.value_position === "big" ? " vbig" : c.value_position === "side" ? " vbig vside" : ""}${(!c.value_position || c.value_position === "top") && c.value_pill !== "pill" ? ` vp-${c.value_pill === "corner" ? "corner" : "text"}` : ""}${c._embedded ? " embedded" : ""}${c.align === "left" ? " al-left" : c.align === "right" ? " al-right" : c.align === "center" ? " al-center" : ""}`;
      // nichts sichtbar (z. B. Button nur für andere Personen): Karte ausblenden, außer in der Editor-Vorschau
      this.style.display = items.length || isPreviewEl(this) ? "" : "none";
      this._focusI = this.shadowRoot.activeElement?.closest?.(".btn")?.dataset?.i ?? null;
      this.shadowRoot.innerHTML = `<style>${CSS}${GLASS_CSS}${SOFT_CSS}</style><ha-card class="${cls}${Date.now() < (this._warnUntil || 0) ? " warnon" : ""}" style="${r}">${
        items.length ? `<div class="grid" style="grid-template-columns:repeat(${cols}, minmax(0, 1fr))">${body}</div>`
          : `<div class="empty">${isDe(this._hass) ? "Keine Buttons – im Editor hinzufügen" : "No buttons – add some in the editor"}</div>`
      }</ha-card>`;
      // Uhr · Wetter · Müll eingebettet (gleiches Element weiterverwenden, Konfiguration nur bei Änderung setzen)
      this._wins = this._wins || {};
      this.shadowRoot.querySelectorAll(".win[data-w]").forEach((slot) => {
        const i = Number(slot.dataset.w);
        const it = c.items[i];
        let w = this._wins[i];
        if (!w) { w = document.createElement("glass-window-card"); this._wins[i] = w; }
        const { type, ...rest } = it;
        const cw = { ...rest, type: "custom:glass-window-card", _embedded: true, look: c.look === "glass" ? "glass" : "soft", card_style: c.card_style };
        const key = JSON.stringify(cw);
        if (w._gcKey !== key) { w._gcKey = key; try { w.setConfig(cw); } catch (e) { /* noch nicht geladen */ } }
        if (this._hass) w.hass = this._hass;
        slot.appendChild(w);
      });
      this.shadowRoot.querySelectorAll(".win[data-g]").forEach((slot) => {
        const i = Number(slot.dataset.g);
        const it = c.items[i];
        let w = this._wins[`g${i}`];
        if (!w) { w = document.createElement(CARD); this._wins[`g${i}`] = w; }
        const { type, ...rest } = it;
        const cw = { ...DEFAULTS, look: c.look, icon_style: c.icon_style, card_style: c.card_style, night_mode: c.night_mode, night_color: c.night_color, night_central: c.night_central, day_mode: c.day_mode, day_color: c.day_color, binary_on_color: c.binary_on_color, value_pill: c.value_pill, ...rest, items: it.items || [], _embedded: true };
        const key = JSON.stringify(cw);
        if (w._gcKey !== key) { w._gcKey = key; w.setConfig(cw); }
        if (this._hass) w.hass = this._hass;
        slot.appendChild(w);
      });
      // eingebettete fremde Karte (Kamera, Thermostat, andere Hersteller): über die HA-Kartenhelfer erzeugen
      this.shadowRoot.querySelectorAll(".win[data-c]").forEach((slot) => {
        const i = Number(slot.dataset.c);
        const it = c.items[i];
        const key = JSON.stringify(it.card || {});
        const w = this._wins[`c${i}`];
        if (!w || w._gcKey !== key) {
          this._cardLoading = this._cardLoading || {};
          if (this._cardLoading[i] !== key && window.loadCardHelpers) {
            this._cardLoading[i] = key;
            window.loadCardHelpers().then((hp) => {
              const el = hp.createCardElement(it.card && it.card.type ? it.card : { type: "markdown", content: "Karte im Editor festlegen" });
              el._gcKey = key;
              this._wins[`c${i}`] = el;
              this._render();
            });
          }
          if (!w) return;
        }
        if (this._hass) w.hass = this._hass;
        slot.appendChild(w);
        // Kamera-Vorschau: gespeichertes Hintergrundbild zeigen, bis das Bild der Kamera da ist (einmal je Kartenelement)
        if (isCam(it.card) && it.card.entity && it.cam_cache !== false && !w._gcSnap && this._hass) {
          w._gcSnap = true;
          setTimeout(() => snapCover(this._hass, it.card.entity, slot, w, it.card.fit_mode), 60);
        }
        if (it.cam_popup === "glass" && it.card?.entity) {
          // Tippen: am Handy unterdrückt der HA-Aktions-Handler den Klick, daher auch auf sein "action"-Ereignis hören
          const open = (e) => {
            e.stopPropagation();
            if (Date.now() - (slot._camT || 0) < 600) return;
            slot._camT = Date.now();
            camPopup(() => this._hass, it.card.entity, it.cam_hide || [], !!it.cam_nolabel, it.cam_order || [], !!it.cam_siren_safe, { ring: it.cam_ring_popup !== false, minutes: Number(it.cam_ring_minutes) || 5, door: it.cam_door || null, qText: !!it.cam_quality_text, qBadge: !!it.cam_quality_badge, callLayout: it.cam_call_layout || (it.cam_call_big ? "row" : "normal"), doorConfirm: it.cam_door_confirm !== false, cache: it.cam_cache !== false, zoom: it.cam_zoom !== false });
          };
          slot.onclick = open;
          slot._camOpen = open;
          if (!slot._camA) { slot._camA = true; slot.addEventListener("action", (e) => { if (!e.detail || e.detail.action === "tap") open(e); }); }
        }
      });
      this._ringTiles();
      // Symbol der Entität (wenn am Button keins gewählt ist)
      this.shadowRoot.querySelectorAll("ha-state-icon[data-ent]").forEach((el) => {
        el.hass = this._hass;
        el.stateObj = this._hass.states[el.dataset.ent];
      });
      if (c.look !== "soft" && c.look !== "halo" && !c._embedded) glassLight(this.shadowRoot.querySelector("ha-card"));
      // Tippen und Halten (ab 500 ms) unterscheiden
      this.shadowRoot.querySelectorAll(".btn").forEach((el) => {
        const it = c.items[Number(el.dataset.i)];
        let timer = null;
        let held = false;
        // Gedrückt-Optik erst nach kurzer Ruhe, nicht beim Wischen/Scrollen über den Button
        let prT = null, sx = 0, sy = 0;
        const unpress = () => { clearTimeout(prT); el.classList.remove("pr"); };
        el.addEventListener("pointerdown", (e) => {
          held = false;
          sx = e.clientX; sy = e.clientY;
          clearTimeout(timer);
          clearTimeout(prT);
          prT = setTimeout(() => el.classList.add("pr"), 120);
          timer = setTimeout(() => { held = true; this._action(it, "hold"); }, 500);
        });
        el.addEventListener("pointermove", (e) => { if (Math.abs(e.clientX - sx) + Math.abs(e.clientY - sy) > 8) { clearTimeout(timer); unpress(); } });
        const cancel = () => { clearTimeout(timer); unpress(); };
        el.addEventListener("pointerleave", cancel);
        el.addEventListener("pointercancel", cancel);
        el.addEventListener("pointerup", cancel);
        el.addEventListener("contextmenu", (e) => e.preventDefault());
        el.addEventListener("click", () => {
          if (!held) {
            el.classList.add("pr");
            setTimeout(() => el.classList.remove("pr"), 160);
            this._action(it, "tap");
          }
          held = false;
        });
        // Tastatur: Enter/Leertaste = Tippen, Umschalt+Enter = Gedrückthalten
        el.addEventListener("keydown", (e) => {
          if (e.target !== el || el.getAttribute("role") !== "button") return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            this._action(it, e.shiftKey && e.key === "Enter" ? "hold" : "tap");
          }
        });
      });
      // Tastatur-Fokus nach dem Neuzeichnen auf demselben Button lassen
      if (this._focusI !== undefined && this._focusI !== null) {
        const fi = this._focusI;
        this._focusI = null;
        const refocus = () => this.shadowRoot?.querySelector(`.btn[data-i="${fi}"]`)?.focus({ preventScroll: true });
        refocus();
        if (this.shadowRoot.activeElement?.dataset?.i !== fi) setTimeout(refocus, 0);
      }
    }

    /** Aktion eines Buttons: navigate, toggle, more-info oder none (Standard: Tippen navigiert, sonst Details) */
    _action(it, kind) {
      if (!it || viewOnlyBy(it, this._hass)) return;
      let act = kind === "hold" ? it.hold_action : it.tap_action;
      if (!act) act = kind === "hold" ? "none" : it.navigation_path ? "navigate" : it.entity ? "more-info" : "none";
      if (act === "none") return;
      if (act === "more-info" && it.entity) { this._moreInfo(it.entity); return; }
      if (act === "vacuum" && it.entity) { vacPopup(() => this._hass, { entity: it.entity, name: it.name || "", card_style: this._config?.card_style }); return; }
      if (act === "toggle" && it.entity) { this._toggle(it); return; }
      if (act === "navigate") {
        const path = it.navigation_path;
        if (!path) return;
        if (/^https?:\/\//.test(path)) { window.open(path, "_blank", "noopener"); return; }
        history.pushState(null, "", path);
        window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false }, bubbles: true, composed: true }));
      }
    }

    _moreInfo(entityId) {
      this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
    }

    /** Umschalten je nach Art der Entität; Codes werden nie gespeichert – bei Code-Pflicht öffnet sich die HA-Tastatur */
    _toggle(it) {
      const hass = this._hass;
      const st = hass.states[it.entity];
      if (!st) return;
      const domain = it.entity.split(".")[0];
      const de = isDe(hass);
      let service; let data = { entity_id: it.entity }; let svcDomain = domain; let label;
      if (domain === "alarm_control_panel") {
        const arming = st.state === "disarmed";
        const mode = it.alarm_mode || "away";
        const needsCode = st.attributes.code_format && (arming ? st.attributes.code_arm_required !== false : true);
        if (needsCode) { this._moreInfo(it.entity); return; }
        service = arming ? `alarm_arm_${mode}` : "alarm_disarm";
        label = arming ? (de ? `scharf schalten (${MODE_LABELS.de[mode] || mode})` : `arm (${MODE_LABELS.en[mode] || mode})`) : (de ? "unscharf schalten" : "disarm");
      } else if (domain === "lock") {
        if (st.attributes.code_format) { this._moreInfo(it.entity); return; }
        service = st.state === "locked" ? "unlock" : "lock";
        label = service === "lock" ? (de ? "abschließen" : "lock") : (de ? "aufschließen" : "unlock");
      } else if (domain === "cover") { service = "toggle"; label = de ? "umschalten" : "toggle"; }
      else if (domain === "scene" || domain === "script") { service = "turn_on"; label = de ? "ausführen" : "run"; }
      else if (domain === "button" || domain === "input_button") { service = "press"; label = de ? "drücken" : "press"; }
      else { svcDomain = "homeassistant"; service = "toggle"; label = de ? "umschalten" : "toggle"; }
      const ask = it.confirm ?? (domain === "alarm_control_panel" || domain === "lock");
      const name = it.name || st.attributes.friendly_name || it.entity;
      if (ask && !window.confirm(de ? `${name}: ${label}?` : `${name}: ${label}?`)) return;
      hass.callService(svcDomain, service, data).catch((e) => window.alert(e?.message || String(e)));
    }
  }

  /* ---------- Grafischer Editor ---------- */
  const EL = {
    de: {
      sec_look: "Darstellung", sec_button: "Button", columns: "Spalten", button_height: "Button-Höhe (px)", icon_size: "Symbolgröße (px)", radius: "Eckenradius (px)", card_style: "Design",
      night_title: "Nachtfarbe (bei Sonnenuntergang)", tap_action: "Beim Tippen", hold_action: "Beim Gedrückthalten", alarm_mode: "Modus beim Scharfschalten (Alarmanlage)", confirm: "Vor dem Schalten nachfragen (ohne Einstellung: bei Alarmanlage und Schloss ja)", act_vacuum: "Saugroboter-Steuerung im Glass-Pop-up", acts: [["navigate", "Navigieren zu Dashboard oder Link"], ["toggle", "Entität schalten (an/aus)"], ["more-info", "Details der Entität öffnen"], ["none", "Nichts"]], state_colors: "Symbolfarbe nach Zustand (nur das Symbol)", binary_on_color: "Anzeigen (Binärsensoren) bei „an“ gelb färben wie Schalter (z. B. Fenster offen, Bewegung erkannt)", rules_hint: "Zustand der Entität oben. Der erste passende Eintrag gilt, * am Ende passt auf alle, die so beginnen (z. B. armed_*). „Zustand hinzufügen“ trägt den aktuellen Zustand ein. Ohne eigene Liste: Schalter und Licht an = gelb; Alarmanlage ausgelöst rot blinkend, Verzögerung gelb blinkend, scharf grün.", add_state: "Zustand hinzufügen", blink: "Blinken", speed: "Takt (s)", colors_title: "Farben", day_title: "Tagesfarbe (Standard)", day_mode: "Eigene Tagesfarbe verwenden (sonst Farbe des HA-Designs)", day_color: "Tagesfarbe (Feld anklicken oder Hex-Wert eingeben)", night_sub: "Nachtfarbe (bei Sonnenuntergang)", night_central: "Zentrale Farben verwenden (Tages- und Nachtfarbe gleich für alle Glass-Karten mit diesem Schalter)", width_hint: "Die Breite stellst du im Tab „Layout“ ein (mindestens 3 von 12 Spalten).", night_mode: "Bei Sonnenuntergang einfärben", night_color: "Nachtfarbe (Feld anklicken oder Hex-Wert eingeben)",
      name: "Name", icon: "Symbol", group_title: "Bezeichnung",
      helpers: { name: "Leer = Name der Entität", room_type: "Bestimmt Idealbereich (grün) und Schimmel-Grenze", icon: "Leer = Symbol der Entität", span: "Leer = 1 Spalte", value_entity: "Leer = kein Messwert",
        gauge_min: "Leer = automatisch passend zur Einheit (°C −20, % 0, W 0)", gauge_max: "Leer = automatisch passend zur Einheit (°C 40, % 100, W 1000)",
        mold_above: "Leer = Grenze des Raumtyps", frost_below: "Leer = keine Frost-Warnung", co2_above: "Leer = keine CO₂-Warnung; üblich sind 1000 ppm (lüften)", power_above: "Leer = keine Verbrauchs-Warnung", open_minutes: "Leer = keine Warnung; gilt für Tür-/Fensterkontakte (an) und Rollläden/Tore (offen)", battery_below: "Leer = keine Akku-Warnung, z. B. 20", battery_entity: "Leer = automatisch der Akku des Geräts", warn_unavailable: "Grauer Ring, wenn das Gerät oder der Messwert nicht erreichbar ist", space_above: "Leer = Standardabstand", space_below: "Leer = Standardabstand",
        group_title: "Erscheint nur hier in der Liste, nicht auf der Karte", navigation_path: "Leer = kein Ziel", entity: "Leer = keine Entität" }, navigation_path: "Ziel: Dashboard oder Link",
      entity: "Entität (wird geschaltet bzw. bestimmt Symbol, Name und Farbe)", span: "Breite in Spalten", value_entity: "Messwert (optional, z. B. Temperatur, Luftfeuchte, Leistung)", sec_btn_look: "2. Aussehen", sec_btn_fn: "1. Funktion", sec_btn_value: "3. Messwert", show_value: "Wert anzeigen (aus: nur Ring und Graph)", spin: "Symbol dreht sich, wenn eingeschaltet (bei Lüftern automatisch)", room_type: "Raumtyp (Idealwerte für die Luftfeuchte)", room_types: [["living", "Wohnraum, beheizt (ideal 40–60 %, Schimmel ab 70 %)"], ["bath", "Bad / Feuchtraum (40–65 %, ab 75 %)"], ["cellar", "Keller (45–65 %, ab 70 %)"], ["garage_heated", "Garage, beheizt (40–65 %, ab 75 %)"], ["garage", "Garage, unbeheizt (50–80 %, ab 85 %)"], ["outdoor", "Außenbereich (40–90 %, keine Schimmel-Warnung)"]], sec_btn_ring: "4. Ring", sec_btn_graph: "5. Verlauf (Graph)", sec_btn_warn: "6. Warnungen",
      graph: "Verlauf als Graph anzeigen", graph_hours: "Zeitraum", graph_color: "Farbe des Graphen",
      graph_ranges: [["1", "1 Stunde"], ["6", "6 Stunden"], ["12", "12 Stunden"], ["24", "1 Tag"], ["48", "2 Tage"], ["168", "1 Woche"], ["720", "1 Monat"]],
      graph_colors: [["single", "Einfarbig (Standardfarbe Blau)"], ["scale", "Farbskala (wie der Ring)"], ["range", "Farbverlauf über den gezeigten Bereich"]], sec_card_style: "Stil", sec_card_type: "Button-Typ", sec_card_size: "Größe und Abstände", show_name: "Name anzeigen", big_icon: "Großes Symbol (füllt die Kachel)", gauge: "Ring als Füllstand (Diagramm des Messwerts)", gauge_min: "Füllstand von", gauge_max: "Füllstand bis", gauge_mode: "Ringfarbe", gauge_modes: [["auto", "Automatisch (passend zum Messwert)"], ["single", "Einfarbig (Symbolfarbe)"], ["scale", "Farbskala Temperatur (gefühlt, blau bis dunkelrot)"], ["humidity", "Farbskala Luftfeuchte (trocken – ideal – feucht)"], ["power", "Farbskala Energie (grün bis dunkelrot)"]], frost_below: "Frost-Warnung ab (°C)", mold_above: "Schimmel-Warnung ab (%)", show_frost: "Frost-Warnung (Ring eisblau, schimmert)", co2_above: "CO₂-Warnung ab (Ring gelb-orange)", power_above: "Verbrauchs-Warnung ab (Ring rot)", open_minutes: "Warnung, wenn länger offen als (Ring orange)", battery_below: "Akku-Warnung bei oder unter (Ring hellrot)", battery_entity: "Akku-Sensor (optional)", warn_unavailable: "Warnung, wenn nicht erreichbar", show_mold: "Schimmel-Warnung (Ring violett, schimmert)", warn_blink: "Warnsymbol 3 s blinkend in der Mitte, wenn die Karte ins Bild kommt", gauge_night: "Farbskala nachts in Nachtfarbe (sonst bleibt die Skala)",
      users: "Sichtbar für (Haken = sieht den Button)", title: "Titel (optional)",
      items: "Buttons, Trenner und Platzhalter", add: "Button hinzufügen", add_spacer: "Trenner hinzufügen", add_placeholder: "Platzhalter hinzufügen", placeholder: "Platzhalter", add_window: "Uhr · Wetter · Müll hinzufügen", window: "Uhr · Wetter · Müll", add_group: "Bereich hinzufügen", group: "Bereich", add_card: "Karte einbetten", duplicate: "Duplizieren", move_up: "Nach oben", move_down: "Nach unten", remove: "Entfernen", card: "Karte", card_frame: "Eigenen Rahmen der Karte behalten", card_hint: "Konfiguration der Karte wie im YAML-Editor von Home Assistant, z. B. type: picture-entity mit camera_view: live für einen Kamerastream.", card_size: "Größe", card_sizes: [["full", "Ganze Breite (Standard)"], ["button", "Wie ein Button"]], card_type: "Kartentyp", card_types: [["picture-entity", "Kamera / Bild einer Entität"], ["picture-glance", "Kamera mit Symbolleiste"], ["thermostat", "Thermostat"], ["tile", "Kachel"], ["entity", "Entität"], ["gauge", "Anzeige (Gauge)"], ["media-control", "Mediensteuerung"], ["weather-forecast", "Wettervorhersage"], ["history-graph", "Verlaufsdiagramm"], ["markdown", "Text (Markdown)"]], card_other: "Andere Karte (aus YAML)", cam_view: "Kamerabild", cam_views: [["live", "Livestream"], ["still", "Standbild (wird regelmäßig aktualisiert)"]], cam_tap: "Beim Tippen", cam_taps: [["popup", "Pop-up mit Livebild"], ["glass", "Glass-Pop-up mit Knöpfen (Sprechen, Sirene, Licht …)"], ["navigate", "Zu einem Dashboard springen"]], cam_path: "Ziel", cam_hide: "Knöpfe ausblenden (nur vorhandene werden gezeigt)", cam_nolabel: "Beschriftung der Knöpfe ausblenden (nur Symbole)", cam_quality_text: "Bildqualität als Text im Knopf (Flüssig/HQ/Auto statt Symbol)", cam_quality_badge: "Bildqualität beim Öffnen und Umschalten kurz oben links im Bild zeigen", cam_zoom: "Bild mit zwei Fingern zoomen und mit einem Finger verschieben (Doppeltippen = zurück; am Computer Mausrad)", cam_cache: "Beim Öffnen sofort das Hintergrundbild zeigen (braucht den Eintrag „Kamera-Vorschau“ in Glass Cards)", cam_siren_safe: "Sirene: erstes Tippen schaltet vorsorglich aus (falls ihr Zustand unbekannt ist)", cam_order: "Reihenfolge der Knöpfe (zum Verschieben ziehen)", cam_ring_tile: "Türklingel: Klingeln auf der Kachel anzeigen", cam_call_layout: "Türklingel: Telefon-Knopf", cam_call_layouts: [["normal", "Normal in der Reihe"], ["row", "Groß in der Mitte der Reihe"], ["below", "Groß mittig unter der Reihe"]], cam_ring_open: "Türklingel: nach dem Klingeln Pop-up beim Öffnen des Dashboards gleich zeigen", cam_door: "Türöffner (optional: Schloss, Taster, Schalter oder Skript)", cam_door_confirm: "Türöffner: zweimal tippen zum Öffnen (Sicherheitsabfrage)", cam_ring_popup: "Türklingel: Telefon-Knopf im Pop-up blinkt nach dem Klingeln", cam_ring_minutes: "Türklingel: Klingeln so lange anzeigen", cam_btns: [["call", "Telefon (nur Türklingeln)"], ["door", "Türöffner"], ["quality", "Bildqualität (Flüssig/HQ/Auto)"], ["siren", "Sirene"], ["sound", "Ton"], ["light", "Licht"], ["talk", "Sprechen"], ["reply", "Antwort"], ["full", "Vollbild"], ["more", "Details"]],
      spacer_style: "Darstellung des Trenners", space_above: "Abstand oben (px, negativ = näher)", space_below: "Abstand unten (px, negativ = näher)", spacer_styles: [["center", "Text mittig zwischen Linien"], ["left", "Kategorie (Symbol und Text links)"]], spacer: "Trenner", hint: "Mit den Pfeilen verschiebst du Buttons, Trenner und Platzhalter. Ein Platzhalter ist ein leerer Bereich in Buttongröße.",
      look: "Stil", looks: [["glass", "Glas"], ["soft", "Soft (erhaben)"], ["halo", "Halo (Symbol im leuchtenden Ring)"]], icon_style: "Symbolstil", align: "Ausrichtung", aligns: [["center", "Zentriert"], ["left", "Linksbündig"], ["right", "Rechtsbündig"]], value_pill: "Wertanzeige", value_pills: [["text", "Wertanzeige ohne Pille (Standard)"], ["corner", "Wertanzeige in Pille (Symbol rückt etwas nach unten)"], ["pill", "Wertanzeige in Pille über dem Symbol (bisherige Darstellung)"]], sec_btn_perm: "Berechtigungen", value_position: "Button-Typ", value_positions: [["top", "Kachel – Symbol oben, Wert oben rechts"], ["ring", "Plakette – Wert als Plakette am Symbol"], ["bottom", "Kachel mit Untertitel – Wert unter dem Namen"], ["big", "Anzeige – Wert groß neben dem Symbol"], ["side", "Zeile – Name und Wert neben dem Symbol"]], icon_styles: [["standard", "Standard (gefüllt)"], ["modern", "Modern (schlanke Umrisse)"]], styles: [["auto", "Automatisch (folgt Home Assistant)"], ["dark", "Dunkel"], ["light", "Hell"]],
    },
    en: {
      sec_look: "Appearance", sec_button: "Button", columns: "Columns", button_height: "Button height (px)", icon_size: "Icon size (px)", radius: "Corner radius (px)", card_style: "Style",
      night_title: "Night color (after sunset)", tap_action: "On tap", hold_action: "On hold", alarm_mode: "Arm mode (alarm panel)", confirm: "Ask before switching (default: yes for alarm panels and locks)", act_vacuum: "Robot vacuum controls in a Glass pop-up", acts: [["navigate", "Go to dashboard or link"], ["toggle", "Switch the entity (on/off)"], ["more-info", "Open entity details"], ["none", "Nothing"]], state_colors: "Icon color by state (icon only)", binary_on_color: "Color indicators (binary sensors) yellow when on, like switches (e.g. window open, motion detected)", rules_hint: "State of the entity above. The first matching row wins; * at the end matches everything starting like that (e.g. armed_*). “Add state” fills in the current state. Without an own list: switches and lights on = yellow; alarm panel triggered red blinking, pending yellow blinking, armed green.", add_state: "Add state", blink: "Blink", speed: "Interval (s)", colors_title: "Colors", day_title: "Day color (default)", day_mode: "Use own day color (else the HA theme color)", day_color: "Day color (click the swatch or enter a hex value)", night_sub: "Night color (after sunset)", night_central: "Use central colors (same day and night color for all Glass cards with this switch)", width_hint: "Set the width in the Layout tab (at least 3 of 12 columns).", night_mode: "Tint after sunset", night_color: "Night color (click the swatch or enter a hex value)",
      name: "Name", icon: "Icon", group_title: "Label",
      helpers: { name: "Empty = entity name", room_type: "Sets the ideal range (green) and the mold limit", icon: "Empty = entity icon", span: "Empty = 1 column", value_entity: "Empty = no value",
        gauge_min: "Empty = automatic by unit (°C −20, % 0, W 0)", gauge_max: "Empty = automatic by unit (°C 40, % 100, W 1000)",
        mold_above: "Empty = limit of the room type", frost_below: "Empty = no frost warning", co2_above: "Empty = no CO₂ warning; 1000 ppm is common (ventilate)", power_above: "Empty = no consumption warning", open_minutes: "Empty = no warning; for door/window contacts (on) and covers/gates (open)", battery_below: "Empty = no battery warning, e.g. 20", battery_entity: "Empty = the device's battery automatically", warn_unavailable: "Grey ring when the device or value is unavailable", space_above: "Empty = default spacing", space_below: "Empty = default spacing",
        group_title: "Only shown here in the list, not on the card", navigation_path: "Empty = no target", entity: "Empty = no entity" }, navigation_path: "Target: dashboard or link",
      entity: "Entity (switched, and sets icon, name and color)", span: "Width (columns)", value_entity: "Value (optional, e.g. temperature, humidity, power)", sec_btn_look: "2. Appearance", sec_btn_fn: "1. Function", sec_btn_value: "3. Value", show_value: "Show value (off: ring and graph only)", spin: "Icon spins while on (automatic for fans)", room_type: "Room type (ideal values for humidity)", room_types: [["living", "Living space, heated (ideal 40–60 %, mold from 70 %)"], ["bath", "Bathroom / wet room (40–65 %, from 75 %)"], ["cellar", "Cellar (45–65 %, from 70 %)"], ["garage_heated", "Garage, heated (40–65 %, from 75 %)"], ["garage", "Garage, unheated (50–80 %, from 85 %)"], ["outdoor", "Outdoor (40–90 %, no mold warning)"]], sec_btn_ring: "4. Ring", sec_btn_graph: "5. History (graph)", sec_btn_warn: "6. Warnings",
      graph: "Show history as a graph", graph_hours: "Period", graph_color: "Graph color",
      graph_ranges: [["1", "1 hour"], ["6", "6 hours"], ["12", "12 hours"], ["24", "1 day"], ["48", "2 days"], ["168", "1 week"], ["720", "1 month"]],
      graph_colors: [["single", "Single color (default blue)"], ["scale", "Color scale (like the ring)"], ["range", "Color gradient over the shown range"]], sec_card_style: "Style", sec_card_type: "Button type", sec_card_size: "Size and spacing", show_name: "Show name", big_icon: "Large icon (fills the tile)", gauge: "Ring as level gauge (chart of the value)", gauge_min: "Gauge from", gauge_max: "Gauge to", gauge_mode: "Ring color", gauge_modes: [["auto", "Automatic (matches the value)"], ["single", "Single color (icon color)"], ["scale", "Temperature color scale (felt, blue to dark red)"], ["humidity", "Humidity color scale (dry – ideal – humid)"], ["power", "Energy color scale (green to dark red)"]], frost_below: "Frost warning at or below (e.g. 4 °C)", mold_above: "Mold warning at or above (e.g. 70 %)", show_frost: "Frost warning (ice-blue ring, shimmering)", co2_above: "CO₂ warning from (amber ring)", power_above: "Consumption warning from (red ring)", open_minutes: "Warn when open longer than (orange ring)", battery_below: "Battery warning at or below (light red ring)", battery_entity: "Battery sensor (optional)", warn_unavailable: "Warn when unavailable", show_mold: "Mold warning (violet ring, shimmering)", warn_blink: "Warning icon blinks in the center for 3 s when the card comes into view", gauge_night: "Color scale uses the night color at night (otherwise the scale stays)",
      users: "Visible for (checked = sees the button)", title: "Title (optional)",
      items: "Buttons, spacers and placeholders", add: "Add button", add_spacer: "Add spacer", add_placeholder: "Add placeholder", placeholder: "Placeholder", add_window: "Add clock · weather · waste", window: "Clock · weather · waste", add_group: "Add section", group: "Section", add_card: "Embed card", duplicate: "Duplicate", move_up: "Move up", move_down: "Move down", remove: "Remove", card: "Card", card_frame: "Keep the card's own frame", card_hint: "Card configuration as in the Home Assistant YAML editor, e.g. type: picture-entity with camera_view: live for a camera stream.", card_size: "Size", card_sizes: [["full", "Full width (default)"], ["button", "Like a button"]], card_type: "Card type", card_types: [["picture-entity", "Camera / picture of an entity"], ["picture-glance", "Camera with toolbar"], ["thermostat", "Thermostat"], ["tile", "Tile"], ["entity", "Entity"], ["gauge", "Gauge"], ["media-control", "Media control"], ["weather-forecast", "Weather forecast"], ["history-graph", "History graph"], ["markdown", "Text (Markdown)"]], card_other: "Other card (from YAML)", cam_view: "Camera image", cam_views: [["live", "Live stream"], ["still", "Still image (refreshed regularly)"]], cam_tap: "On tap", cam_taps: [["popup", "Pop-up with live image"], ["glass", "Glass pop-up with buttons (talk, siren, light …)"], ["navigate", "Go to a dashboard"]], cam_path: "Target", cam_hide: "Hide buttons (only available ones are shown)", cam_nolabel: "Hide button labels (icons only)", cam_quality_text: "Picture quality as text in the button (instead of an icon)", cam_quality_badge: "Briefly show the picture quality at the top left when opening and switching", cam_zoom: "Pinch to zoom the picture and drag it with one finger (double-tap = reset; mouse wheel on a computer)", cam_cache: "Show the background image right away when opening (needs the Glass Cards entry \"Camera preview\")", cam_siren_safe: "Siren: first tap turns it off as a precaution (when its state is unknown)", cam_order: "Button order (drag to move)", cam_ring_tile: "Doorbell: show the ring on the tile", cam_call_layout: "Doorbell: phone button", cam_call_layouts: [["normal", "Normal in the row"], ["row", "Large in the middle of the row"], ["below", "Large, centered below the row"]], cam_ring_open: "Doorbell: open the pop-up right away when the dashboard is opened after a ring", cam_door: "Door opener (optional: lock, button, switch or script)", cam_door_confirm: "Door opener: tap twice to open (safety check)", cam_ring_popup: "Doorbell: phone button in the pop-up blinks after a ring", cam_ring_minutes: "Doorbell: show the ring for", cam_btns: [["call", "Phone (doorbells only)"], ["door", "Door opener"], ["quality", "Picture quality (smooth/HQ/auto)"], ["siren", "Siren"], ["sound", "Sound"], ["light", "Light"], ["talk", "Talk"], ["reply", "Reply"], ["full", "Full screen"], ["more", "Details"]],
      spacer_style: "Spacer style", space_above: "Space above (px, negative = closer)", space_below: "Space below (px, negative = closer)", spacer_styles: [["center", "Text centered between lines"], ["left", "Category (icon and text on the left)"]], spacer: "Spacer", hint: "Use the arrows to move buttons, spacers and placeholders. A placeholder is an empty area the size of a button.",
      look: "Look", looks: [["glass", "Glass"], ["soft", "Soft (raised)"], ["halo", "Halo (icon in a glowing ring)"]], icon_style: "Icon style", align: "Alignment", aligns: [["center", "Centered"], ["left", "Left"], ["right", "Right"]], value_pill: "Value display", value_pills: [["text", "Value without pill (default)"], ["corner", "Value in a pill (icon moves down a little)"], ["pill", "Value in a pill over the icon (previous look)"]], sec_btn_perm: "Permissions", value_position: "Button type", value_positions: [["top", "Tile – icon on top, value top right"], ["ring", "Badge – value as a badge on the icon"], ["bottom", "Tile with subtitle – value below the name"], ["big", "Display – large value next to the icon"], ["side", "Row – name and value next to the icon"]], icon_styles: [["standard", "Standard (filled)"], ["modern", "Modern (slim outlines)"]], styles: [["auto", "Automatic (follows Home Assistant)"], ["dark", "Dark"], ["light", "Light"]],
    },
  };

  // Karten-Editor: Klingel-/Erkennungs-Meldungen der Kamera als Übersicht; Ändern über denselben
  // Einstellungsdialog wie unter Integrationen (die Einstellungen bleiben im Eintrag, gelten überall).
  const NT = {
    de: { title: "Benachrichtigungen", hint: "Gilt für diese Kamera auf allen Dashboards (Einstellungen der Integration Glass Cards).", none: "Für diese Kamera ist noch keine Klingel- oder Erkennungs-Meldung eingerichtet.", setup: "In Glass Cards einrichten", open: "Einstellungen öffnen", save: "Speichern", cancel: "Abbrechen", test: "Test-Meldung senden", sent: "Test-Meldung gesendet an: ", saved: "Gespeichert.", doorbell: "Klingel", detection: "Erkennung", off: "Benachrichtigung aus", photo: "Foto", live: "Live-Bild", noimg: "ohne Bild", sec: "mit Sekunden", nobody: "kein Gerät gewählt", admin: "Nur Admins können die Benachrichtigungen sehen und ändern.", err: "Fehler: ", loading: "Lädt …", disabled: "Eintrag deaktiviert" },
    en: { title: "Notifications", hint: "Applies to this camera on all dashboards (settings of the Glass Cards integration).", none: "No doorbell or detection notification is set up for this camera yet.", setup: "Set up in Glass Cards", open: "Open settings", save: "Save", cancel: "Cancel", test: "Send test notification", sent: "Test notification sent to: ", saved: "Saved.", doorbell: "Doorbell", detection: "Detection", off: "notifications off", photo: "snapshot", live: "live image", noimg: "no image", sec: "with seconds", nobody: "no device chosen", admin: "Only admins can see and change the notifications.", err: "Error: ", loading: "Loading …", disabled: "entry disabled" },
  };
  const notifyName = (hass, svc) => {
    const slug = String(svc).replace(/^mobile_app_/, "");
    const dev = Object.values(hass.devices || {}).find((d) => (d.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") === slug);
    return dev ? dev.name_by_user || dev.name : slug.replace(/_/g, " ");
  };
  const camNotifyPanel = (hass, camera) => {
    const t = NT[isDe(hass) ? "de" : "en"];
    const sec = section(t.title, false);
    const sb = sec.querySelector(".sb");
    const msg = (text, cls = "hint") => { const d = document.createElement("div"); d.className = cls; d.textContent = text; return d; };
    const btn = (text, fn, primary) => { const b = document.createElement("button"); b.type = "button"; b.textContent = text; b.style.cssText = `margin:6px 8px 0 0;padding:6px 12px;border-radius:8px;border:1px solid var(--divider-color);cursor:pointer;font:inherit;background:${primary ? "var(--primary-color)" : "transparent"};color:${primary ? "var(--text-primary-color,#fff)" : "var(--primary-text-color)"}`; b.addEventListener("click", fn); return b; };
    if (!hass?.user?.is_admin) { sb.appendChild(msg(t.admin)); return sec; }
    const flowUrl = (id) => `config/config_entries/options/flow${id ? `/${id}` : ""}`;
    const summary = (e) => {
      const o = e.options || {};
      const kind = e.kind === "doorbell" ? t.doorbell : t.detection;
      if (e.disabled) return `${kind}: ${t.disabled}`;
      if (o.notify_on === false) return `${kind}: ${t.off}`;
      const targets = o.targets || [];
      if (!targets.length) return `${kind}: ${t.nobody}`;
      const parts = targets.map((s) => {
        const img = o.image === false ? t.noimg : (o.image_still || []).includes(s) ? t.photo : t.live;
        return [notifyName(hass, s), img, ...((o.time_seconds || []).includes(s) ? [t.sec] : [])].join(" · ");
      });
      const what = e.kind === "detection" && (o.detect || []).length ? ` (${o.detect.map((id) => hass.states[id]?.attributes?.friendly_name || id).join(", ")})` : "";
      return `${kind}${what}: ${parts.join("; ")}`;
    };
    const labels = (ldz) => (s) => {
      const base = "component.glass_cards.options.step.settings";
      return ldz(`${base}.data.${s.name}`) || ldz(`${base}.sections.${s.name}.name`) || ldz(`${base}.sections.notifications.data.${s.name}`) || s.name;
    };
    const helpers = (ldz) => (s) => {
      const base = "component.glass_cards.options.step.settings";
      return ldz(`${base}.data_description.${s.name}`) || ldz(`${base}.sections.notifications.data_description.${s.name}`) || undefined;
    };
    const defaults = (schema) => {
      const d = {};
      for (const s of schema || []) {
        if (s.type === "expandable") { d[s.name] = defaults(s.schema); continue; }
        const v = s.description?.suggested_value ?? s.default;
        if (v !== undefined) d[s.name] = v;
      }
      return d;
    };
    const edit = async (e, row) => {
      row.querySelectorAll("button").forEach((b) => (b.disabled = true));
      const box = document.createElement("div");
      box.style.cssText = "margin-top:8px;padding:10px;border:1px solid var(--divider-color);border-radius:10px";
      box.appendChild(msg(t.loading));
      row.appendChild(box);
      let flowId = null;
      try {
        const ldz = await hass.loadBackendTranslation("options", "glass_cards");
        const init = await hass.callApi("POST", flowUrl(), { handler: e.entry_id });
        flowId = init.flow_id;
        const step = await hass.callApi("POST", flowUrl(flowId), { next_step_id: "settings" });
        if (step.type !== "form") throw new Error(step.reason || step.type);
        box.textContent = "";
        const f = document.createElement("ha-form");
        f.hass = hass;
        f.schema = step.data_schema;
        f.data = defaults(step.data_schema);
        f.computeLabel = labels(ldz);
        f.computeHelper = helpers(ldz);
        f.addEventListener("value-changed", (ev) => { ev.stopPropagation(); f.data = ev.detail.value; });
        const close = async (cancel) => {
          if (cancel && flowId) { try { await hass.callApi("DELETE", flowUrl(flowId)); } catch (_) { /* schon beendet */ } }
          box.remove();
          row.querySelectorAll("button").forEach((b) => (b.disabled = false));
        };
        const save = btn(t.save, async () => {
          save.disabled = true;
          try {
            const r = await hass.callApi("POST", flowUrl(flowId), f.data);
            if (r.type === "form") { f.schema = r.data_schema; f.error = r.errors; save.disabled = false; return; }
            flowId = null;
            await close(false);
            await load(t.saved);
          } catch (err) { save.disabled = false; box.appendChild(msg(t.err + (err?.body?.message || err?.message || err), "hint")); }
        }, true);
        box.append(f, save, btn(t.cancel, () => close(true)));
      } catch (err) {
        if (flowId) { try { await hass.callApi("DELETE", flowUrl(flowId)); } catch (_) { /* egal */ } }
        box.textContent = t.err + (err?.body?.message || err?.message || err);
        row.querySelectorAll("button").forEach((b) => (b.disabled = false));
      }
    };
    const test = async (e, row) => {
      try {
        const init = await hass.callApi("POST", flowUrl(), { handler: e.entry_id });
        const r = await hass.callApi("POST", flowUrl(init.flow_id), { next_step_id: "test" });
        row.appendChild(msg(r.reason === "test_sent" ? t.sent + (r.description_placeholders?.targets || "").split(", ").map((s) => notifyName(hass, s)).join(", ") : t.err + (r.reason || r.type)));
      } catch (err) { row.appendChild(msg(t.err + (err?.body?.message || err?.message || err))); }
    };
    const load = async (note) => {
      sb.textContent = "";
      sb.appendChild(msg(t.hint));
      let list = [];
      try { list = await hass.callWS({ type: "glass_cards/camera_notify", camera }); }
      catch (err) { sb.appendChild(msg(t.err + (err?.message || err?.code || err))); return; }
      if (!list.length) {
        sb.appendChild(msg(t.none));
        const a = document.createElement("a");
        a.href = "/config/integrations/integration/glass_cards";
        a.textContent = t.setup;
        a.style.cssText = "display:inline-block;margin-top:6px;color:var(--primary-color)";
        sb.appendChild(a);
        return;
      }
      for (const e of list) {
        const row = document.createElement("div");
        row.style.cssText = "padding:8px 0;border-top:1px solid var(--divider-color)";
        const head = document.createElement("div");
        head.style.cssText = "font-weight:500";
        head.textContent = e.title;
        row.append(head, msg(summary(e)), btn(t.open, () => edit(e, row), true));
        if (!e.disabled && e.options?.notify_on !== false && (e.options?.targets || []).length) row.appendChild(btn(t.test, () => test(e, row)));
        sb.appendChild(row);
      }
      if (note) sb.appendChild(msg(note));
    };
    sec.addEventListener("toggle", () => { if (sec.open && !sec._loaded) { sec._loaded = true; load(); } });
    return sec;
  };

  class GlassGridCardEditor extends HTMLElement {
    setConfig(config) {
      const items = Array.isArray(config.items) ? config.items : [];
      const migrated = items.map((it) => migratePerm(it, ""));
      this._config = { ...DEFAULTS, ...config, items: migrated };
      if (migrated.some((it, i) => it !== items[i])) {
        queueMicrotask(() => this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: this._config }, bubbles: true, composed: true })));
      }
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this.shadowRoot?.querySelectorAll("ha-form").forEach((f) => { f.hass = hass; });
      nightSync(this);
      if (!this._built) this._render();
    }

    get _l() { return isDe(this._hass) ? EL.de : EL.en; }

    _mainSchema() {
      const l = this._l;
      const sel = (name, list) => ({ name, selector: { select: { mode: "dropdown", options: list.map(([value, label]) => ({ value, label })) } } });
      const num = (name, min, max) => ({ name, selector: { number: { min, max, step: 1, mode: "box" } } });
      return [
        ...(this._config?._nested ? [] : [
        { type: "expandable", name: "sec_card_style", flatten: true, expanded: true, schema: [
          sel("look", l.looks), sel("icon_style", l.icon_styles), sel("card_style", l.styles),
          { name: "binary_on_color", selector: { boolean: {} } },
        ] },
        ]),
        { type: "expandable", name: "sec_card_type", flatten: true, expanded: true, schema: [
          sel("value_position", l.value_positions), ...((this._config?.value_position || "top") === "top" ? [sel("value_pill", l.value_pills)] : []), sel("align", l.aligns),
        ] },
        { type: "expandable", name: "sec_card_size", flatten: true, expanded: false, schema: [
          { type: "grid", name: "", schema: [num("columns", 1, 8), num("button_height", 40, 300)] },
          { type: "grid", name: "", schema: [num("icon_size", 16, 120), num("radius", 0, 40)] },
        ] },
      ];
    }

    _itemSchema(it) {
      if (it.type === "spacer") return [
        { type: "grid", name: "", schema: [
          { name: "title", selector: { text: {} } },
          { name: "icon", selector: { icon: {} } },
        ] },
        { name: "spacer_style", selector: { select: { mode: "dropdown", options: this._l.spacer_styles.map(([value, label]) => ({ value, label })) } } },
        { type: "grid", name: "", schema: [
          { name: "space_above", selector: { number: { min: -40, max: 60, step: 1, mode: "box", unit_of_measurement: "px" } } },
          { name: "space_below", selector: { number: { min: -40, max: 60, step: 1, mode: "box", unit_of_measurement: "px" } } },
        ] },
      ];
      if (it.type === "window") return [];
      if (it.type === "card") {
        const sc = [{ name: "card_size", selector: { select: { mode: "dropdown", options: this._l.card_sizes.map(([value, label]) => ({ value, label })) } } }];
        if (it.card_size === "button") sc.push({ name: "span", selector: { number: { min: 1, max: Math.max(1, Math.min(8, Number(this._config.columns) || 2)), step: 1, mode: "slider" } } });
        sc.push({ name: "card_frame", selector: { boolean: {} } });
        if (isCam(it.card)) {
          const cf = { ...camFields(it.card, it), ...(it.cam_tap ? { cam_tap: it.cam_tap } : {}) };
          sc.push({ name: "cam_view", selector: { select: { mode: "dropdown", options: this._l.cam_views.map(([value, label]) => ({ value, label })) } } });
          sc.push({ name: "cam_tap", selector: { select: { mode: "dropdown", options: this._l.cam_taps.map(([value, label]) => ({ value, label })) } } });
          sc.push({ name: "cam_cache", selector: { boolean: {} } });
          if (cf.cam_tap === "glass") sc.push({ name: "cam_zoom", selector: { boolean: {} } });
          if (cf.cam_tap === "navigate") sc.push({ name: "cam_path", selector: { navigation: {} } });
          if (cf.cam_tap === "glass") sc.push({ name: "cam_hide", selector: { select: { multiple: true, mode: "list", options: this._l.cam_btns.map(([value, label]) => ({ value, label })) } } });
          if (cf.cam_tap === "glass") sc.push({ name: "cam_order", selector: { select: { multiple: true, reorder: true, mode: "dropdown", options: this._l.cam_btns.map(([value, label]) => ({ value, label })) } } });
          if (cf.cam_tap === "glass") sc.push({ name: "cam_nolabel", selector: { boolean: {} } });
          if (cf.cam_tap === "glass") sc.push({ name: "cam_quality_text", selector: { boolean: {} } });
          if (cf.cam_tap === "glass") sc.push({ name: "cam_quality_badge", selector: { boolean: {} } });
          if (cf.cam_tap === "glass") sc.push({ name: "cam_siren_safe", selector: { boolean: {} } });
          if (cf.cam_tap === "glass") sc.push({ name: "cam_door", selector: { entity: { filter: [{ domain: ["lock", "button", "input_button", "switch", "input_boolean", "script"] }] } } });
          if (cf.cam_tap === "glass" && it.cam_door) sc.push({ name: "cam_door_confirm", selector: { boolean: {} } });
          if (isDoorbell(this._hass, it.card.entity)) {
            sc.push({ name: "cam_ring_tile", selector: { boolean: {} } });
            if (cf.cam_tap === "glass") sc.push({ name: "cam_ring_popup", selector: { boolean: {} } });
            if (cf.cam_tap === "glass") sc.push({ name: "cam_ring_open", selector: { boolean: {} } });
            if (cf.cam_tap === "glass") sc.push({ name: "cam_call_layout", selector: { select: { mode: "dropdown", options: this._l.cam_call_layouts.map(([value, label]) => ({ value, label })) } } });
            sc.push({ name: "cam_ring_minutes", selector: { number: { min: 1, max: 60, step: 1, mode: "box", unit_of_measurement: "min" } } });
          }
        }
        return sc;
      }
      if (it.type === "group") return [{ name: "group_title", selector: { text: {} } }];
      if (it.type === "placeholder") return [{ name: "span", selector: { number: { min: 1, max: Math.max(1, Math.min(8, Number(this._config.columns) || 2)), step: 1, mode: "slider" } } }];
      return buttonSchema(it, this._hass, this._l, Math.max(1, Math.min(8, Number(this._config.columns) || 2)), this._config.value_position);
    }

    _form(schema, data, onChange) {
      const f = document.createElement("ha-form");
      f.hass = this._hass;
      f.schema = schema;
      f.data = data;
      f.computeLabel = (s) => this._l[s.name] ?? s.name;
      f.computeHelper = (s) => this._l.helpers?.[s.name];
      f.addEventListener("value-changed", (e) => { e.stopPropagation(); onChange(e.detail.value); });
      return f;
    }

    /** Symbol in der Button-Liste: eigenes, sonst das der Entität, sonst Platzhalter. */
    _pv(box, it) {
      const pv = box.querySelector(".pv");
      const own = it.icon && !(it.icon === "mdi:gesture-tap-button" && it.entity) ? it.icon : "";
      const st = it.entity ? this._hass?.states?.[it.entity] : null;
      if (!own && st) {
        pv.innerHTML = "<ha-state-icon></ha-state-icon>";
        const el = pv.firstChild;
        el.hass = this._hass;
        el.stateObj = st;
      } else {
        pv.innerHTML = `<ha-icon icon="${esc(iconStyled(own, this._config) || "mdi:gesture-tap-button")}"></ha-icon>`;
      }
    }

    _label(it) {
      if (it.type === "placeholder") return `— ${this._l.placeholder} —`;
      if (it.type === "window") return `— ${this._l.window} —`;
      if (it.type === "card") return `— ${this._l.card}: ${String(it.card?.type || "?").replace("custom:", "")} —`;
      if (it.type === "group") return `— ${this._l.group}${it.group_title || it.title ? `: ${it.group_title || it.title}` : ""} (${(it.items || []).filter((x) => !NOT_BTN.includes(x.type)).length}) —`;
      return it.type === "spacer" ? `— ${this._l.spacer}${it.title ? `: ${it.title}` : ""} —` : (it.name || (it.entity && this._hass?.states?.[it.entity]?.attributes?.friendly_name) || it.navigation_path || "…");
    }

    _render() {
      if (!this._config || !this._hass) return;
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      const items = this._config.items;
      // Formulare behalten, solange sich nur Werte ändern (sonst springt der Fokus beim Tippen)
      if (this._built && this._sig === items.map((i) => i.type || "button").join(",")) {
        nightSync(this);
        this._main.data = cardShow(this._config);
        { const sch = this._mainSchema(); if (JSON.stringify(sch) !== JSON.stringify(this._main.schema)) this._main.schema = sch; }
        this._forms.forEach((f, i) => { f.data = withShow(items[i]); });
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
        .bar .pv { display: inline-flex; --mdc-icon-size: 22px; }
        .bar .sp { flex: 1; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .body { padding: 0 10px 10px; display: none; }
        .it.open .body { display: block; }
        button { font: inherit; cursor: pointer; border-radius: 10px; border: 1px solid var(--divider-color); background: none; color: var(--primary-text-color); padding: 6px 12px; }
        button[disabled] { opacity: .35; cursor: default; }
        button.ib { padding: 2px 6px; line-height: 0; }
        button.ib ha-icon { --mdc-icon-size: 18px; }
        .actions { display: flex; gap: 8px; flex-wrap: wrap; }
        .items { margin-top: 0; }
        ${SECTION_CSS}
      </style><div class="secs"></div>`;
      const secL = section(l.sec_look);
      const secI = section(l.items);
      root.querySelector(".secs").append(secL, secI);
      this._main = this._form(this._mainSchema(), cardShow(this._config), (v) => this._update({ ...v, items: this._config.items }));
      const colorsHead = document.createElement("div");
      colorsHead.className = "sub2";
      colorsHead.textContent = l.colors_title;
      if (this._config._nested) secL.querySelector(".sb").append(this._main);
      else secL.querySelector(".sb").append(this._main, colorsHead, buildColorBox(this, l, (schema, cb) => this._form(schema, this._config, cb)));
      const itemsBox = document.createElement("div");
      itemsBox.className = "items";
      itemsBox.innerHTML = `<div class="hint">${esc(l.hint)}</div><div class="list"></div>
        <div class="actions"><button class="add">${esc(l.add)}</button><button class="add-sp">${esc(l.add_spacer)}</button><button class="add-ph">${esc(l.add_placeholder)}</button><button class="add-win">${esc(l.add_window)}</button><button class="add-grp">${esc(l.add_group)}</button><button class="add-card">${esc(l.add_card)}</button></div>`;
      secI.querySelector(".sb").append(itemsBox);

      const list = root.querySelector(".list");
      this._open = this._open ?? -1;
      this._forms = items.map((it, i) => {
        const box = document.createElement("div");
        box.className = `it${it.type === "spacer" || it.type === "placeholder" ? " spacer" : ""}${this._open === i ? " open" : ""}`;
        box.innerHTML = `<div class="bar">${it.type === "spacer" ? '<ha-icon class="pv" icon="mdi:minus"></ha-icon>' : it.type === "placeholder" ? '<ha-icon class="pv" icon="mdi:checkbox-blank-outline"></ha-icon>' : it.type === "window" ? '<ha-icon class="pv" icon="mdi:weather-partly-cloudy"></ha-icon>' : it.type === "group" ? '<ha-icon class="pv" icon="mdi:view-grid-outline"></ha-icon>' : it.type === "card" ? '<ha-icon class="pv" icon="mdi:card-outline"></ha-icon>' : `<span class="pv"></span>`}
          <span class="sp">${esc(this._label(it))}</span>
          <button class="ib" data-a="up" ${i === 0 ? "disabled" : ""} title="${esc(this._l.move_up)}" aria-label="${esc(this._l.move_up)}"><ha-icon icon="mdi:arrow-up"></ha-icon></button>
          <button class="ib" data-a="down" ${i === items.length - 1 ? "disabled" : ""} title="${esc(this._l.move_down)}" aria-label="${esc(this._l.move_down)}"><ha-icon icon="mdi:arrow-down"></ha-icon></button>
          <button class="ib" data-a="dup" title="${esc(this._l.duplicate)}" aria-label="${esc(this._l.duplicate)}"><ha-icon icon="mdi:content-copy"></ha-icon></button>
          <button class="ib" data-a="del" title="${esc(this._l.remove)}" aria-label="${esc(this._l.remove)}"><ha-icon icon="mdi:delete-outline"></ha-icon></button></div><div class="body"></div>`;
        // Aufklappen auch per Tastatur (Enter/Leertaste) und für die Sprachausgabe
        const barEl = box.querySelector(".bar");
        barEl.setAttribute("role", "button");
        barEl.tabIndex = 0;
        barEl.setAttribute("aria-expanded", String(this._open === i));
        barEl.addEventListener("keydown", (e) => { if (e.target === barEl && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); barEl.click(); } });
        if (!NOT_BTN.includes(it.type)) this._pv(box, it);
        box.querySelector(".bar").addEventListener("click", (e) => {
          if (e.target.closest("button")) return;
          this._open = this._open === i ? -1 : i;
          this.shadowRoot.querySelectorAll(".it").forEach((el, j) => { el.classList.toggle("open", j === this._open); el.querySelector(".bar")?.setAttribute("aria-expanded", String(j === this._open)); });
        });
        box.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => this._move(i, b.dataset.a)));
        const f = (NOT_BTN.includes(it.type) ? (sc, d, cb) => this._form(sc, d, cb) : (sc, d, cb) => multiForm((s2, d2, cb2) => this._form(s2, d2, cb2), (n) => this._l[n] ?? n, sc, d, cb))(this._itemSchema(it), withShow(it), (v1) => {
          const v0 = fromShow(v1);
          const v = withValue(this._hass, this._config.items[i]?.entity, v0);
          if (v !== v0) queueMicrotask(() => { f.data = withShow(v); });
          // Felder passend zum Messwert und zu den Schaltern neu aufbauen
          const sch = this._itemSchema({ ...v, type: it.type || "button" });
          if (JSON.stringify(sch) !== JSON.stringify(f.schema)) queueMicrotask(() => { f.schema = sch; });
          if (it.type === "card") {
            const curCard = this._config.items[i]?.card || {};
            const { cam_view, cam_tap, cam_path, hide_value: _hv, hide_name: _hn, frost_hide: _fh, mold_hide: _mh, ...vr } = v;
            const card = isCam(curCard) && cam_view !== undefined ? applyCam(curCard, { cam_view, cam_tap, cam_path }) : curCard;
            if (isCam(curCard) && cam_tap !== undefined) { if (cam_tap === "glass") vr.cam_popup = "glass"; else delete vr.cam_popup; }
            const nextC = this._config.items.map((x, j) => (j === i ? { ...vr, card, type: "card" } : x));
            const schC = this._itemSchema({ ...vr, card, cam_tap, type: "card" });
            if (JSON.stringify(schC) !== JSON.stringify(f.schema)) queueMicrotask(() => { f.schema = schC; });
            if (box._ce && JSON.stringify(card) !== JSON.stringify(curCard)) box._ce.value = card;
            this._update({ ...this._config, items: nextC });
            return;
          }
          const next = this._config.items.map((x, j) => (j === i ? { ...v, type: it.type || "button" } : x));
          if (!NOT_BTN.includes(it.type)) this._pv(box, v);
          box.querySelector(".sp").textContent = this._label({ ...v, type: it.type });
          this._update({ ...this._config, items: next });
        });
        box.querySelector(".body").appendChild(f);
        if (it.type === "card") {
          // Konfiguration der eingebetteten Karte als YAML (wie im HA-Karteneditor)
          const setCard = (card) => {
            const next = this._config.items.map((x, j) => (j === i ? { ...x, card } : x));
            this._update({ ...this._config, items: next });
            const nd = withShow(next[i]);
            queueMicrotask(() => { f.data = nd; f.schema = this._itemSchema(next[i]); });
          };
          // Kartentyp wählen (bekannte Typen; andere bleiben über YAML möglich)
          const cur = String(it.card?.type || "picture-entity");
          const known = this._l.card_types.map(([v]) => v);
          const tf = this._form([{ name: "card_type", selector: { select: { mode: "dropdown", options: [...this._l.card_types.map(([value, label]) => ({ value, label })), ...(known.includes(cur) ? [] : [{ value: cur, label: `${cur.replace("custom:", "")} – ${this._l.card_other}` }])] } } }],
            { card_type: cur }, (v) => {
              if (!v.card_type || v.card_type === cur) return;
              const keep = it.card?.entity ? { entity: it.card.entity } : {};
              const base = v.card_type === "picture-entity" ? { camera_view: "live", show_name: false, show_state: false } : {};
              this._open = i; this._built = false;
              setCard({ type: v.card_type, ...keep, ...base });
            });
          box.querySelector(".body").prepend(tf);
          if (customElements.get("hui-card-element-editor")) {
            // derselbe Editor wie beim Bearbeiten einer HA-Karte (mit Code-Ansicht, falls die Karte keinen hat)
            const ce = document.createElement("hui-card-element-editor");
            ce.hass = this._hass;
            ce.lovelace = this.lovelace || { config: { views: [] }, editMode: true };
            ce.value = it.card || { type: "picture-entity", entity: "", camera_view: "live" };
            ce.addEventListener("config-changed", (e) => {
              e.stopPropagation();
              const cfgC = e.detail?.config;
              if (!cfgC || typeof cfgC !== "object" || e.detail.error) return;
              setCard(cfgC);
            });
            box._ce = ce;
            box.querySelector(".body").appendChild(ce);
          } else {
          const hint = document.createElement("div");
          hint.className = "hint";
          hint.textContent = this._l.card_hint;
          const ye = document.createElement("ha-yaml-editor");
          ye.hass = this._hass;
          ye.defaultValue = it.card || { type: "picture-entity", entity: "", camera_view: "live" };
          ye.addEventListener("value-changed", (e) => {
            e.stopPropagation();
            if (e.detail.isValid === false || !e.detail.value || typeof e.detail.value !== "object") return;
            const next = this._config.items.map((x, j) => (j === i ? { ...x, card: e.detail.value } : x));
            this._update({ ...this._config, items: next });
          });
          box.querySelector(".body").append(hint, ye);
          }
        }
        if (it.type === "card" && isCam(it.card) && String(it.card?.entity || "").startsWith("camera.")) {
          // Benachrichtigungen der Kamera (Klingel/Erkennung): Übersicht und Einstellungen direkt hier
          box.querySelector(".body").appendChild(camNotifyPanel(this._hass, it.card.entity));
        }
        if (it.type === "group") {
          // Bereich: eigener Editor einer Kachelkarte (Button-Typ, Buttons usw.)
          const ge = document.createElement(`${CARD}-editor`);
          ge.hass = this._hass;
          const { type, ...rest } = it;
          ge.setConfig({ ...DEFAULTS, value_pill: this._config.value_pill, ...rest, items: it.items || [], type: `custom:${CARD}`, _nested: true });
          ge.addEventListener("config-changed", (e) => {
            e.stopPropagation();
            const { type: _t, _nested, look: _lk, icon_style: _is, card_style: _cs, night_mode: _nm, night_color: _nc, night_central: _ncl, day_mode: _dm, day_color: _dc, central_set: _cset, ...cfgG } = e.detail.config;
            const next = this._config.items.map((x, j) => (j === i ? { ...cfgG, type: "group" } : x));
            this._update({ ...this._config, items: next });
          });
          box.querySelector(".body").appendChild(ge);
        }
        if (it.type === "window") {
          // Einstellungen der Uhr-Wetter-Müll-Karte direkt hier
          const we = document.createElement("glass-window-card-editor");
          we.hass = this._hass;
          const { type, ...rest } = it;
          we.setConfig({ ...rest, type: "custom:glass-window-card" });
          we.addEventListener("config-changed", (e) => {
            e.stopPropagation();
            const { type: _t, ...cfgW } = e.detail.config;
            const next = this._config.items.map((x, j) => (j === i ? { ...cfgW, type: "window" } : x));
            this._update({ ...this._config, items: next });
          });
          box.querySelector(".body").appendChild(we);
        }
        if (!NOT_BTN.includes(it.type)) {
          // Zustandsfarben gehören zum Aussehen; Benutzerrechte als eigener, eingeklappter Abschnitt am Ende
          f.inSec("sec_btn_look").appendChild(rulesEditor(l, it, this._hass, (rules) => {
            const next = this._config.items.map((x, j) => (j === i ? { ...x, state_colors: rules } : x));
            this._update({ ...this._config, items: next });
          }, () => this._config.items[i]?.entity));
          let retitle = () => {};
          retitle = f.addPanel("sec_btn_perm", () => permShort(this._hass, this._config.items[i] || it), permEditor(this._hass, it, "", true, (patch) => {
            const next = this._config.items.map((x, j) => (j === i ? applyPatch(x, patch) : x));
            this._update({ ...this._config, items: next });
            queueMicrotask(retitle);
          }));
        }
        list.appendChild(box);
        return f;
      });
      itemsBox.querySelector(".actions .add").addEventListener("click", () => {
        this._open = items.length;
        this._built = false;
        this._update({ ...this._config, items: [...items, { type: "button", name: "", icon: "mdi:gesture-tap-button", navigation_path: "" }] });
      });
      itemsBox.querySelector(".actions .add-sp").addEventListener("click", () => {
        this._built = false;
        this._update({ ...this._config, items: [...items, { type: "spacer" }] });
      });
      itemsBox.querySelector(".actions .add-card").addEventListener("click", () => {
        this._open = items.length;
        this._built = false;
        this._update({ ...this._config, items: [...items, { type: "card", card: { type: "picture-entity", entity: "", camera_view: "live", show_name: false, show_state: false } }] });
      });
      itemsBox.querySelector(".actions .add-grp").addEventListener("click", () => {
        this._open = items.length;
        this._built = false;
        this._update({ ...this._config, items: [...items, { type: "group", columns: 2, value_position: "side", items: [] }] });
      });
      itemsBox.querySelector(".actions .add-win").addEventListener("click", () => {
        this._open = items.length;
        this._built = false;
        this._update({ ...this._config, items: [...items, { type: "window", show_clock: true, show_weather: true, show_waste: true }] });
      });
      itemsBox.querySelector(".actions .add-ph").addEventListener("click", () => {
        this._built = false;
        this._update({ ...this._config, items: [...items, { type: "placeholder" }] });
      });
    }

    _move(i, a) {
      const items = [...this._config.items];
      if (a === "del") { items.splice(i, 1); this._open = -1; }
      else if (a === "dup") { items.splice(i + 1, 0, JSON.parse(JSON.stringify(items[i]))); this._open = i + 1; }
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
        ...DEFAULTS, ...config, columns: 1, _single: true,
        items: [{ type: "button", name: config.name || "", icon: config.icon || "", navigation_path: config.navigation_path || "", entity: config.entity || "", value_entity: config.value_entity || "", hide_name: config.hide_name, big_icon: config.big_icon, gauge: config.gauge, gauge_min: config.gauge_min, gauge_max: config.gauge_max, gauge_mode: config.gauge_mode, frost_below: config.frost_below, mold_above: config.mold_above, frost_hide: config.frost_hide, mold_hide: config.mold_hide, warn_blink: config.warn_blink, room_type: config.room_type, hide_value: config.hide_value, spin: config.spin, graph: config.graph, graph_hours: config.graph_hours, graph_color: config.graph_color, gauge_night: config.gauge_night, state_colors: config.state_colors, users: config.users, visible_users: config.visible_users, visible_mode: config.visible_mode, view_only_users: config.view_only_users, restricted_users: config.restricted_users, restricted_mode: config.restricted_mode, tap_action: config.tap_action, hold_action: config.hold_action, alarm_mode: config.alarm_mode, confirm: config.confirm }],
      });
    }

    getCardSize() { return 2; }
    // Standard halbe Breite; schmaler als 3 von 12 Spalten sieht der Button nicht mehr gut aus
    getGridOptions() { return { columns: 6, rows: "auto", min_columns: 3, max_columns: 12 }; }
  }

  class GlassButtonCardEditor extends HTMLElement {
    setConfig(config) {
      const { items, columns, ...rest } = config || {};
      const migrated = migratePerm(rest, "");
      this._config = { ...DEFAULTS, ...migrated };
      delete this._config.columns;
      if (migrated !== rest) queueMicrotask(() => this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: this._config }, bubbles: true, composed: true })));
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
      return buttonSchema(this._config, this._hass, l, 0, this._config.value_position);
    }

    _lookSchema() {
      const l = this._l;
      const sel = (name, list) => ({ name, selector: { select: { mode: "dropdown", options: list.map(([value, label]) => ({ value, label })) } } });
      const num = (name, min, max) => ({ name, selector: { number: { min, max, step: 1, mode: "box" } } });
      return [
        { type: "expandable", name: "sec_card_style", flatten: true, expanded: true, schema: [
          sel("look", l.looks), sel("icon_style", l.icon_styles), sel("card_style", l.styles),
          { name: "binary_on_color", selector: { boolean: {} } },
        ] },
        { type: "expandable", name: "sec_card_type", flatten: true, expanded: true, schema: [
          sel("value_position", l.value_positions), ...((this._config?.value_position || "top") === "top" ? [sel("value_pill", l.value_pills)] : []), sel("align", l.aligns),
        ] },
        { type: "expandable", name: "sec_card_size", flatten: true, expanded: false, schema: [
          { type: "grid", name: "", schema: [num("button_height", 40, 300), num("icon_size", 16, 120)] },
          num("radius", 0, 40),
        ] },
      ];
    }

    _form(schema, onChange) {
      const f = document.createElement("ha-form");
      f.hass = this._hass;
      f.schema = schema;
      f.data = cardShow(withShow(this._config));
      f.computeLabel = (s) => this._l[s.name] ?? s.name;
      f.computeHelper = (s) => this._l.helpers?.[s.name];
      f.addEventListener("value-changed", (e) => { e.stopPropagation(); onChange(e.detail.value); });
      return f;
    }

    _render() {
      if (!this._config || !this._hass) return;
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      if (this._built) {
        this._main.data = cardShow(withShow(this._config));
        const sch = this._schema();
        if (JSON.stringify(sch) !== JSON.stringify(this._main.schema)) this._main.schema = sch;
        this._fLook.data = cardShow(this._config);
        nightSync(this);
        return;
      }
      this._built = true;
      const l = this._l;
      this.shadowRoot.innerHTML = `<style>
          .head { font-weight: 500; margin-bottom: 4px; }
          .hint { color: var(--secondary-text-color); font-size: 12px; margin-top: 12px; }
          ${SECTION_CSS}
        </style><div class="secs"></div><div class="hint">${esc(l.width_hint)}</div>`;
      const merge = (v) => this._update({ ...this._config, ...withValue(this._hass, this._config.entity, fromShow(v)) });
      const secB = section(l.sec_button);
      const secL = section(l.sec_look);
      this.shadowRoot.querySelector(".secs").append(secB, secL);
      this._main = multiForm((sc, d, cb) => { const f = this._form(sc, cb); f.data = d; return f; }, (n) => this._l[n] ?? n, this._schema(), cardShow(withShow(this._config)), merge);
      // Zustandsfarben gehören zum Aussehen; Benutzerrechte als eigener, eingeklappter Abschnitt am Ende
      this._main.inSec("sec_btn_look").appendChild(rulesEditor(l, this._config, this._hass, (rules) => this._update({ ...this._config, state_colors: rules }), () => this._config.entity));
      let retitle = () => {};
      retitle = this._main.addPanel("sec_btn_perm", () => permShort(this._hass, this._config), permEditor(this._hass, this._config, "", true, (patch) => { this._update(applyPatch(this._config, patch)); queueMicrotask(retitle); }));
      secB.querySelector(".sb").append(this._main);
      this._fLook = this._form(this._lookSchema(), merge);
      const colorsHead = document.createElement("div");
      colorsHead.className = "sub2";
      colorsHead.textContent = l.colors_title;
      secL.querySelector(".sb").append(this._fLook, colorsHead, buildColorBox(this, l, (schema, cb) => this._form(schema, cb)));
    }

    _update(config) {
      this._config = config;
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      this._render();
    }
  }

  if (!customElements.get(BTN)) customElements.define(BTN, GlassButtonCard);
  if (!customElements.get(`${BTN}-editor`)) customElements.define(`${BTN}-editor`, GlassButtonCardEditor);

  /* ---------- Glass Saugroboter: Steuerung einer vacuum-Entität (eigene Karte, in der Kachelkarte einbettbar, Pop-up am Button) ---------- */
  const VAC = "glass-vacuum-card";
  const VAC_BTNS = ["start", "pause", "stop", "home", "locate"];
  const VT = {
    de: {
      start: "Start", resume: "Weiter", pause: "Pause", stop: "Stopp", home: "Station", locate: "Orten", mode: "Reinigungsmodus", rooms: "Räume",
      battery: "Akku", low: "Akku schwach", error: "Fehler", again: "Nochmal tippen zum Starten", room_go: (n) => `${n} wird gereinigt`, sent: "Befehl gesendet",
      not_found: "Saugroboter nicht gefunden", close: "Schließen", view_only: "Nur ansehen",
      st: { cleaning: "Reinigt", docked: "In der Station", returning: "Fährt zur Station", paused: "Pausiert", idle: "Bereit", error: "Fehler", unavailable: "Nicht erreichbar", unknown: "Unbekannt" },
      modes: { "Vacuum & Mop": "Saugen & Wischen", "Vacuum-Only": "Nur Saugen", "Vacuum Only": "Nur Saugen", Mopping: "Nur Wischen", "Mop Only": "Nur Wischen", "Mop after Vacuum": "Erst Saugen, dann Wischen" },
      words: { idle: "Bereit", cleaning: "Reinigt", docked: "In der Station", charging: "Lädt", full_charge: "Voll geladen", not_charging: "Lädt nicht", paused: "Pausiert", running: "Läuft", stopped: "Gestoppt", mapping: "Kartiert", returning: "Fährt zur Station", seeking_charger: "Sucht die Station" },
    },
    en: {
      start: "Start", resume: "Resume", pause: "Pause", stop: "Stop", home: "Dock", locate: "Locate", mode: "Cleaning mode", rooms: "Rooms",
      battery: "Battery", low: "Battery low", error: "Error", again: "Tap again to start", room_go: (n) => `Cleaning ${n}`, sent: "Command sent",
      not_found: "Robot vacuum not found", close: "Close", view_only: "View only",
      st: { cleaning: "Cleaning", docked: "Docked", returning: "Returning", paused: "Paused", idle: "Idle", error: "Error", unavailable: "Unavailable", unknown: "Unknown" },
      modes: {},
      words: { full_charge: "Fully charged", not_charging: "Not charging", seeking_charger: "Looking for the dock" },
    },
  };
  const vacT = (hass) => (isDe(hass) ? VT.de : VT.en);
  /** zugehörige Entitäten am Gerät des Roboters finden; eigene Angaben in der Karte haben Vorrang */
  const vacParts = (hass, cfg) => {
    const ent = cfg.entity;
    const dev = hass?.entities?.[ent]?.device_id;
    const sib = dev ? Object.values(hass.entities).filter((e) => e.device_id === dev && e.entity_id !== ent && !e.hidden) : [];
    const find = (f) => sib.find(f)?.entity_id;
    const dc = (id) => hass.states[id]?.attributes?.device_class;
    const tk = (e, k) => e.translation_key === k;
    return {
      mode: cfg.mode_entity || find((e) => e.entity_id.startsWith("select.") && /clean_mode|mode/.test(e.translation_key || "")) || find((e) => e.entity_id.startsWith("select.")),
      battery: cfg.battery_entity || find((e) => e.entity_id.startsWith("sensor.") && dc(e.entity_id) === "battery"),
      charge: cfg.charge_entity || find((e) => tk(e, "battery_charge_state")),
      phase: cfg.phase_entity || find((e) => tk(e, "current_phase")),
      error: cfg.error_entity || find((e) => tk(e, "operational_error")),
      low: find((e) => e.entity_id.startsWith("binary_sensor.") && dc(e.entity_id) === "battery"),
    };
  };
  /** Zustandstext: HA-Übersetzung, sonst eigene Wörter, sonst der Rohwert lesbar gemacht */
  const vacText = (hass, id) => {
    const st = id && hass.states[id];
    if (!st || ["unknown", "unavailable"].includes(st.state)) return "";
    const T = vacT(hass);
    const f = hass.formatEntityState ? hass.formatEntityState(st) : st.state;
    if (f && f !== st.state) return f;
    const k = String(st.state).toLowerCase().replace(/[\s-]+/g, "_");
    return T.words[k] || String(st.state).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
  };
  const vacError = (hass, p, st) => {
    const e = p.error && hass.states[p.error];
    const bad = e && !["no_error", "none", "ok", "unknown", "unavailable", ""].includes(String(e.state).toLowerCase());
    if (bad) return vacText(hass, p.error);
    if (st?.state === "error") return vacT(hass).st.error;
    return "";
  };
  const VAC_ICONS = { start: "mdi:play", resume: "mdi:play", pause: "mdi:pause", stop: "mdi:stop", home: "mdi:home-import-outline", locate: "mdi:map-marker-radius-outline" };
  const VAC_SVC = { start: "start", resume: "start", pause: "pause", stop: "stop", home: "return_to_base", locate: "locate" };
  const VAC_CSS = `
    ha-card.card { padding: 14px 14px 16px; }
    .vh { display: flex; align-items: center; gap: 12px; }
    .vi { width: 46px; height: 46px; flex: 0 0 auto; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: var(--vac-acc); background: color-mix(in srgb, var(--vac-acc) 14%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--vac-acc) 45%, transparent); }
    .vi ha-icon { --mdc-icon-size: 26px; }
    .vi.run ha-icon { animation: vac-spin 3s linear infinite; }
    @keyframes vac-spin { to { transform: rotate(360deg); } }
    .vt { flex: 1; min-width: 0; }
    .vn { font-size: 16px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .vs { font-size: 13px; color: var(--pz-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 2px; }
    .vb { display: flex; align-items: center; gap: 4px; font-size: 14px; font-weight: 600; padding: 5px 10px; border-radius: 12px; background: var(--pz-inset-bg); white-space: nowrap; }
    .vb ha-icon { --mdc-icon-size: 18px; }
    .vb.low { color: #f59e0b; }
    .verr { display: flex; align-items: center; gap: 10px; margin-top: 12px; padding: 10px 12px; border-radius: 12px; background: rgba(239, 68, 68, 0.16); box-shadow: inset 0 0 0 1px rgba(239, 68, 68, 0.55); color: #fca5a5; font-size: 14px; font-weight: 600; }
    ha-card.card.light .verr { color: #b91c1c; }
    .verr ha-icon { --mdc-icon-size: 22px; color: #ef4444; animation: vac-blink 1.2s ease-in-out infinite; }
    @keyframes vac-blink { 50% { opacity: 0.35; } }
    .vbar { display: flex; justify-content: space-between; gap: 6px; margin-top: 16px; }
    .vc { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 6px; background: none; border: 0; padding: 0; color: inherit; font: inherit; font-size: 12px; cursor: pointer; }
    .vc .ci { width: 100%; max-width: 52px; aspect-ratio: 1; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: var(--vac-acc); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--vac-acc) 50%, transparent); background: color-mix(in srgb, var(--vac-acc) 10%, transparent); transition: transform 0.12s; }
    .vc .ci ha-icon { --mdc-icon-size: 24px; }
    .vc.main .ci { background: var(--vac-acc); color: #0b1220; }
    .vc:active .ci { transform: scale(0.92); }
    .vc[disabled] { opacity: 0.38; cursor: default; }
    .vc .cl { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--pz-muted); }
    .vh2 { font-size: 12px; font-weight: 600; letter-spacing: 0.4px; text-transform: uppercase; color: var(--pz-muted); margin: 16px 2px 8px; }
    .vchips { display: flex; flex-wrap: wrap; gap: 8px; }
    .vchip { border: 0; border-radius: 14px; padding: 8px 12px; font: inherit; font-size: 13px; color: inherit; background: var(--pz-inset-bg); cursor: pointer; box-shadow: inset 0 0 0 1px var(--pz-line); display: flex; align-items: center; gap: 6px; }
    .vchip ha-icon { --mdc-icon-size: 18px; color: var(--vac-acc); }
    .vchip.on { box-shadow: inset 0 0 0 1.5px var(--vac-acc); color: var(--vac-acc); font-weight: 600; }
    .vchip.arm { background: var(--vac-acc); color: #0b1220; }
    .vchip.arm ha-icon { color: #0b1220; }
    .vchip[disabled] { opacity: 0.45; cursor: default; }
    .vmsg { min-height: 0; margin-top: 10px; font-size: 12px; text-align: center; color: var(--pz-muted); }
    .vmsg:empty { display: none; }
    .vro { font-size: 11px; color: var(--pz-muted); display: flex; align-items: center; gap: 4px; margin-top: 10px; justify-content: center; }
    .vro ha-icon { --mdc-icon-size: 14px; }
    .vnf { padding: 8px; color: var(--pz-muted); }
  `;

  class GlassVacuumCard extends HTMLElement {
    static getConfigElement() { return document.createElement(`${VAC}-editor`); }
    static getStubConfig(hass) {
      const e = Object.keys(hass?.states || {}).find((id) => id.startsWith("vacuum.")) || "";
      return { entity: e };
    }

    setConfig(config) {
      if (!config) throw new Error("Invalid configuration");
      this._config = { card_style: "auto", look: "glass", radius: 12, night_mode: false, room_confirm: true, show_mode: true, show_phase: true, ...config };
      this._sig = null;
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this._render();
    }

    getCardSize() { return 4; }
    getGridOptions() { return { columns: 12, rows: "auto", min_columns: 6 }; }

    _sigOf() {
      const h = this._hass;
      const p = vacParts(h, this._config);
      const ids = [this._config.entity, ...Object.values(p), "sun.sun"].filter(Boolean);
      return JSON.stringify([ids.map((id) => [h.states[id]?.state, h.states[id]?.attributes?.options]), h.user?.id, h.themes?.darkMode, this._arm, this._msg, h.locale?.language]);
    }

    _render() {
      const c = this._config, hass = this._hass;
      if (!c || !hass) return;
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      if (!visibleBy(c, "", hass) && !isPreviewEl(this)) { this.style.display = "none"; this._sig = null; return; }
      this.style.display = "";
      const sig = this._sigOf();
      if (sig === this._sig) return;
      this._sig = sig;
      const T = vacT(hass);
      const st = hass.states[c.entity];
      const light = isLight(c.card_style, hass);
      const tint = tintOf(c, hass);
      const acc = (tint && toCss(tint.color)) || (light ? "#0284c7" : "#38bdf8");
      const cls = `card${light ? " light" : ""}${c.look === "soft" ? " soft" : c.look === "halo" ? " soft halo" : ""}`;
      const style = `--vac-acc:${acc};border-radius:${Number(c.radius ?? 12)}px;`;
      if (!st) {
        this.shadowRoot.innerHTML = `<style>${CSS}${GLASS_CSS}${SOFT_CSS}${VAC_CSS}</style><ha-card class="${cls}" style="${esc(style)}"><div class="vnf">${esc(T.not_found)}${c.entity ? `: ${esc(c.entity)}` : ""}</div></ha-card>`;
        return;
      }
      const ro = viewOnlyBy(c, hass);
      const p = vacParts(hass, c);
      const s = st.state;
      const run = s === "cleaning" || s === "returning";
      const stText = T.st[s] || vacText(hass, c.entity);
      const phase = c.show_phase !== false ? vacText(hass, p.phase) : "";
      const charge = vacText(hass, p.charge);
      const sub = [stText, phase && phase !== stText ? phase : "", s === "docked" && charge ? charge : ""].filter(Boolean).join(" · ");
      const bat = p.battery ? Number(hass.states[p.battery]?.state) : NaN;
      const low = (p.low && hass.states[p.low]?.state === "on") || (Number.isFinite(bat) && bat <= 15);
      const batIcon = !Number.isFinite(bat) ? "mdi:battery-unknown" : s === "docked" && charge && !/not/i.test(hass.states[p.charge]?.state || "") ? "mdi:battery-charging" : `mdi:battery${bat >= 95 ? "" : `-${Math.max(10, Math.round(bat / 10) * 10)}`}`;
      const err = vacError(hass, p, st);
      const avail = s !== "unavailable";
      const btns = (Array.isArray(c.buttons) && c.buttons.length ? c.buttons : VAC_BTNS).filter((b) => VAC_BTNS.includes(b));
      const can = { start: avail && s !== "cleaning", pause: avail && run, stop: avail && (run || s === "paused"), home: avail && s !== "docked" && s !== "returning", locate: avail };
      const btn = (b) => {
        const k = b === "start" && s === "paused" ? "resume" : b;
        return `<button class="vc${b === "start" ? " main" : ""}" data-b="${k}" ${ro || !can[b] ? "disabled" : ""}><span class="ci"><ha-icon icon="${VAC_ICONS[k]}"></ha-icon></span><span class="cl">${esc(T[k])}</span></button>`;
      };
      const ms = p.mode && hass.states[p.mode];
      const modeHtml = c.show_mode !== false && ms && Array.isArray(ms.attributes.options) ? `<div class="vh2">${esc(T.mode)}</div><div class="vchips">${ms.attributes.options.map((o) => `<button class="vchip${o === ms.state ? " on" : ""}" data-m="${esc(o)}" ${ro || !avail ? "disabled" : ""}>${esc((hass.formatEntityState && hass.formatEntityState(ms, o) !== o ? hass.formatEntityState(ms, o) : null) || T.modes[o] || o)}</button>`).join("")}</div>` : "";
      const rooms = (Array.isArray(c.rooms) ? c.rooms : []).filter((a) => hass.areas?.[a]);
      const roomHtml = rooms.length ? `<div class="vh2">${esc(T.rooms)}</div><div class="vchips">${rooms.map((a) => `<button class="vchip${this._arm === a ? " arm" : ""}" data-r="${esc(a)}" ${ro || !avail || s === "cleaning" ? "disabled" : ""}><ha-icon icon="${esc(hass.areas[a].icon || "mdi:floor-plan")}"></ha-icon>${esc(this._arm === a ? T.again : hass.areas[a].name)}</button>`).join("")}</div>` : "";
      const name = c.name || st.attributes.friendly_name || c.entity;
      this.shadowRoot.innerHTML = `<style>${CSS}${GLASS_CSS}${SOFT_CSS}${VAC_CSS}</style><ha-card class="${cls}" style="${esc(style)}">
        <div class="vh"><div class="vi${s === "cleaning" ? " run" : ""}"><ha-icon icon="${esc(st.attributes.icon || "mdi:robot-vacuum")}"></ha-icon></div>
          <div class="vt"><div class="vn">${esc(name)}</div><div class="vs">${esc(sub)}</div></div>
          ${Number.isFinite(bat) ? `<div class="vb${low ? " low" : ""}" title="${esc(low ? T.low : T.battery)}"><ha-icon icon="${batIcon}"></ha-icon>${Math.round(bat)} %</div>` : ""}</div>
        ${err ? `<div class="verr"><ha-icon icon="mdi:alert-circle"></ha-icon><span>${esc(T.error)}: ${esc(err)}</span></div>` : low ? `<div class="verr"><ha-icon icon="mdi:battery-alert-variant-outline"></ha-icon><span>${esc(T.low)}</span></div>` : ""}
        ${btns.length ? `<div class="vbar">${btns.map(btn).join("")}</div>` : ""}
        ${modeHtml}${roomHtml}
        <div class="vmsg">${esc(this._msg || "")}</div>
        ${ro ? `<div class="vro"><ha-icon icon="mdi:eye-outline"></ha-icon>${esc(T.view_only)}</div>` : ""}
      </ha-card>`;
      if (ro) return;
      const call = (svc, data) => this._hass.callService("vacuum", svc, { entity_id: c.entity, ...data })
        .then(() => this._flash(T.sent)).catch((e) => this._flash(e?.message || String(e)));
      this.shadowRoot.querySelectorAll(".vc[data-b]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); call(VAC_SVC[b.dataset.b]); }));
      this.shadowRoot.querySelectorAll(".vchip[data-m]").forEach((b) => b.addEventListener("click", (e) => {
        e.stopPropagation();
        this._hass.callService("select", "select_option", { entity_id: p.mode, option: b.dataset.m }).catch((er) => this._flash(er?.message || String(er)));
      }));
      this.shadowRoot.querySelectorAll(".vchip[data-r]").forEach((b) => b.addEventListener("click", (e) => {
        e.stopPropagation();
        const a = b.dataset.r;
        if (c.room_confirm !== false && this._arm !== a) {
          this._arm = a;
          clearTimeout(this._armT);
          this._armT = setTimeout(() => { this._arm = null; this._render(); }, 4000);
          this._render();
          return;
        }
        this._arm = null;
        clearTimeout(this._armT);
        call("clean_area", { cleaning_area_id: [a] }).then(() => this._flash(T.room_go(this._hass.areas?.[a]?.name || a)));
      }));
    }

    _flash(msg) {
      this._msg = msg;
      clearTimeout(this._msgT);
      this._msgT = setTimeout(() => { this._msg = ""; this._render(); }, 3000);
      this._render();
    }
  }

  /** Pop-up am Button (Tippen: „Saugroboter-Steuerung im Glass-Pop-up“) – zeigt dieselbe Karte */
  const vacPopup = (getHass, cfg) => {
    const hass = getHass();
    if (!hass?.states?.[cfg.entity]) return;
    const root = document.querySelector("home-assistant")?.shadowRoot || document.body;
    root.querySelector(".gc-vacpop")?.remove();
    const ov = document.createElement("div");
    ov.className = "gc-vacpop";
    ov.innerHTML = `<style>
      .gc-vacpop { position: fixed; inset: 0; z-index: 9999; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.55); -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
      .gc-vacpop .pn { position: relative; width: min(460px, 94vw); max-height: 92vh; overflow: auto; border-radius: 22px; }
      .gc-vacpop .x { position: absolute; top: 12px; right: 12px; z-index: 5; width: 34px; height: 34px; border-radius: 50%; border: 0; background: rgba(255,255,255,0.10); color: #f1f5f9; cursor: pointer; display: flex; align-items: center; justify-content: center; }
      .gc-vacpop glass-vacuum-card { display: block; padding-right: 0; }
    </style><div class="pn"><button class="x" title="${esc(vacT(hass).close)}"><ha-icon icon="mdi:close"></ha-icon></button></div>`;
    const card = document.createElement(VAC);
    card.setConfig({ ...cfg, radius: 22 });
    card.hass = hass;
    card.style.cssText = "display:block";
    ov.querySelector(".pn").prepend(card);
    // Platz für das Schließen-Kreuz neben dem Akku
    requestAnimationFrame(() => card.shadowRoot?.querySelector(".vh")?.style.setProperty("padding-right", "40px"));
    const iv = setInterval(() => { const h = getHass(); if (h) card.hass = h; card.shadowRoot?.querySelector(".vh")?.style.setProperty("padding-right", "40px"); }, 1000);
    const ret = deepActive();
    const onKey = (e) => { if (e.key === "Escape") close(); };
    const close = () => { clearInterval(iv); ov.remove(); window.removeEventListener("popstate", close); document.removeEventListener("keydown", onKey); ret?.focus?.({ preventScroll: true }); };
    ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
    ov.querySelector(".x").addEventListener("click", close);
    window.addEventListener("popstate", close);
    document.addEventListener("keydown", onKey);
    a11yDialog(ov, cfg.name || hass.states[cfg.entity]?.attributes?.friendly_name || "");
    root.appendChild(ov);
    ov.querySelector(".x")?.focus({ preventScroll: true });
  };

  const VEL = {
    de: {
      sec_vac: "Saugroboter", sec_show: "Anzeige", sec_rooms: "Räume", sec_parts: "Zugehörige Entitäten", sec_look: "Darstellung", sec_perm: "Benutzerrechte",
      entity: "Saugroboter (vacuum-Entität)", name: "Name (optional)", buttons: "Knöpfe", show_mode: "Reinigungsmodus zur Auswahl zeigen", show_phase: "Aktuelle Phase zeigen",
      rooms: "Raum-Knöpfe (HA-Bereiche, Reinigung über „Bereich reinigen“)", room_confirm: "Raum erst nach zweitem Tippen starten",
      mode_entity: "Reinigungsmodus (select)", battery_entity: "Akku (%)", charge_entity: "Ladezustand", phase_entity: "Aktuelle Phase", error_entity: "Fehler",
      card_style: "Design", look: "Stil", radius: "Eckenradius (px)",
      helpers: { mode_entity: "Leer = automatisch vom Gerät des Roboters", battery_entity: "Leer = automatisch vom Gerät des Roboters", charge_entity: "Leer = automatisch", phase_entity: "Leer = automatisch", error_entity: "Leer = automatisch", rooms: "Leer = keine Raum-Knöpfe. Die Räume müssen in HA den Räumen des Roboters zugeordnet sein." },
      btn_names: [["start", "Start / Weiter"], ["pause", "Pause"], ["stop", "Stopp"], ["home", "Zur Station"], ["locate", "Orten (Ton)"]],
    },
    en: {
      sec_vac: "Robot vacuum", sec_show: "Display", sec_rooms: "Rooms", sec_parts: "Related entities", sec_look: "Appearance", sec_perm: "User permissions",
      entity: "Robot vacuum (vacuum entity)", name: "Name (optional)", buttons: "Buttons", show_mode: "Show cleaning mode selection", show_phase: "Show current phase",
      rooms: "Room buttons (HA areas, cleaned via “Clean area”)", room_confirm: "Start a room only after a second tap",
      mode_entity: "Cleaning mode (select)", battery_entity: "Battery (%)", charge_entity: "Charge state", phase_entity: "Current phase", error_entity: "Error",
      card_style: "Style", look: "Look", radius: "Corner radius (px)",
      helpers: { mode_entity: "Empty = automatic from the robot's device", battery_entity: "Empty = automatic from the robot's device", charge_entity: "Empty = automatic", phase_entity: "Empty = automatic", error_entity: "Empty = automatic", rooms: "Empty = no room buttons. The areas must be mapped to the robot's rooms in HA." },
      btn_names: [["start", "Start / Resume"], ["pause", "Pause"], ["stop", "Stop"], ["home", "Return to dock"], ["locate", "Locate (sound)"]],
    },
  };

  class GlassVacuumCardEditor extends HTMLElement {
    setConfig(config) {
      const migrated = migratePerm(config || {}, "");
      this._config = { ...migrated };
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this.shadowRoot?.querySelectorAll("ha-form").forEach((f) => { f.hass = hass; });
      if (!this._built) this._render();
    }

    get _l() { return isDe(this._hass) ? VEL.de : VEL.en; }
    get _el() { return isDe(this._hass) ? EL.de : EL.en; }

    _data() {
      const c = this._config;
      return { card_style: "auto", look: "glass", radius: 12, room_confirm: true, show_mode: true, show_phase: true, buttons: VAC_BTNS, ...c };
    }

    _form(schema) {
      const f = document.createElement("ha-form");
      f.hass = this._hass;
      f.schema = schema;
      f.data = this._data();
      f.computeLabel = (s) => this._l[s.name] ?? s.name;
      f.computeHelper = (s) => this._l.helpers?.[s.name];
      f.addEventListener("value-changed", (e) => { e.stopPropagation(); this._update({ ...this._config, ...e.detail.value }); });
      return f;
    }

    _render() {
      if (!this._config || !this._hass) return;
      if (!this.shadowRoot) this.attachShadow({ mode: "open" });
      if (this._built) {
        this.shadowRoot.querySelectorAll("ha-form").forEach((f) => { f.data = this._data(); });
        return;
      }
      this._built = true;
      const l = this._l, el = this._el;
      const sel = (name, list) => ({ name, selector: { select: { mode: "dropdown", options: list.map(([value, label]) => ({ value, label })) } } });
      const ent = (name, domain) => ({ name, selector: { entity: { domain } } });
      this.shadowRoot.innerHTML = `<style>${SECTION_CSS}</style><div class="secs"></div>`;
      const box = this.shadowRoot.querySelector(".secs");
      const add = (title, schema, open, extra) => {
        const s = section(title, open);
        s.querySelector(".sb").append(...(schema ? [this._form(schema)] : []), ...(extra || []));
        box.append(s);
      };
      add(l.sec_vac, [ent("entity", "vacuum"), { name: "name", selector: { text: {} } }], true);
      add(l.sec_show, [
        { name: "buttons", selector: { select: { multiple: true, mode: "list", options: l.btn_names.map(([value, label]) => ({ value, label })) } } },
        { type: "grid", name: "", schema: [{ name: "show_mode", selector: { boolean: {} } }, { name: "show_phase", selector: { boolean: {} } }] },
      ], true);
      add(l.sec_rooms, [{ name: "rooms", selector: { area: { multiple: true } } }, { name: "room_confirm", selector: { boolean: {} } }], true);
      add(l.sec_parts, [ent("mode_entity", "select"), ent("battery_entity", "sensor"), ent("charge_entity", "sensor"), ent("phase_entity", "sensor"), ent("error_entity", "sensor")], false);
      add(l.sec_look, [sel("card_style", el.styles), sel("look", el.looks), { name: "radius", selector: { number: { min: 0, max: 40, step: 1, mode: "box" } } }], false);
      add(l.sec_perm, null, false, [permEditor(this._hass, this._config, "", true, (patch) => this._update(applyPatch(this._config, patch)))]);
    }

    _update(config) {
      Object.keys(config).forEach((k) => { if (config[k] === "" || config[k] === undefined) delete config[k]; });
      this._config = config;
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      this._render();
    }
  }

  if (!customElements.get(VAC)) customElements.define(VAC, GlassVacuumCard);
  if (!customElements.get(`${VAC}-editor`)) customElements.define(`${VAC}-editor`, GlassVacuumCardEditor);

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
  if (!window.customCards.some((c) => c.type === VAC)) {
    window.customCards.push({
      type: VAC, name: "Glass Saugroboter", preview: true,
      description: "Steuerung eines Saugroboters im Glas-Look: Zustand, Akku, Modus, Knöpfe, Räume",
    });
  }
  console.info(`%c GLASS-GRID %c ${VERSION} `, "background:#38bdf8;color:#082f49;border-radius:3px 0 0 3px", "background:#1e2024;color:#7dd3fc;border-radius:0 3px 3px 0");
})();

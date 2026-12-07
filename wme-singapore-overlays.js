// ==UserScript==
// @name         WME Singapore Overlays
// @namespace    https://github.com/cheesetofu/WME-Singapore-Overlays
// @version      1.2.0
// @description  Singapore reference maps for the Waze Map Editor: OneMap (SLA) or OpenStreetMap as a comparison layer, in one "Singapore Overlays" tab. For comparison only: neither map's data may be copied into Waze.
// @author       Ketchup
// @license      MIT
// @match        https://www.waze.com/editor*
// @match        https://www.waze.com/*/editor*
// @match        https://beta.waze.com/editor*
// @match        https://beta.waze.com/*/editor*
// @exclude      https://www.waze.com/user/editor*
// @grant        none
// @run-at       document-end
// ==/UserScript==

/*
 * Replaces the separate "WME OneMap Overlay" and "WME OSM Overlay" scripts.
 * Settings from those scripts are carried over the first time this one runs.
 *
 * Sources (each switched on and off independently):
 *   OneMap  https://www.onemap.gov.sg/maps/tiles/Default_HD/{z}/{x}/{y}.png
 *           © OneMap / Singapore Land Authority, Singapore Open Data Licence.
 *           Singapore only, z11–19. HD tiles drawn in 256 px slots.
 *   OSM     https://tile.openstreetmap.org/{z}/{x}/{y}.png
 *           © OpenStreetMap contributors, ODbL. OSMF Tile Usage Policy:
 *           attribution shown, Referer always sent, no prefetch.
 *
 * Licensing: both maps are shown for COMPARISON ONLY.
 *   - OSM's ODbL is incompatible with the Waze map licence.
 *   - OneMap's licence requires visible credit wherever its data is used, and
 *     the Waze map doesn't give it; until Waze approves OneMap as a source,
 *     nothing should be copied from it either.
 *   Commercial maps (e.g. StreetDirectory) are deliberately not included.
 *
 * Alignment: both use WME's own projection, so tiles line up exactly with
 * WME's grid. Where a map's *data* is shifted (OSM in Singapore was largely
 * traced from aerial imagery, and imagery offsets vary by area), each source
 * has its own saved "Line up" nudge.
 *
 * Adapted from WME NLSC Overlay (MIT, © 2026 Waze Community Taiwan).
 */

(function () {
  "use strict";

  if (window.top !== window.self) return;

  const SCRIPT_ID = "wme-singapore-overlays";
  const SCRIPT_NAME = "WME Singapore Overlays";
  const SCRIPT_VERSION = "1.2.0";
  const STORAGE_KEY = SCRIPT_ID + ":state";
  const OLD_KEYS = { onemap: "wme-onemap-overlay:state", osm: "wme-osm-overlay:state" };
  const HEX_RE = /^#[0-9a-fA-F]{6}$/;
  const SG_BBOX = { west: 103.55, south: 1.13, east: 104.15, north: 1.5 };

  const SOURCES = {
    onemap: {
      id: "onemap",
      title: "OneMap",
      layerName: "SG · OneMap",
      url: "https://www.onemap.gov.sg/maps/tiles/Default_HD/${z}/${x}/${y}.png",
      minZ: 11,
      maxZ: 19,
      sgOnly: true,
      defaultOpacity: 0.5,
      lines: true,
      attribution:
        'Map data © <a href="https://www.onemap.gov.sg/" target="_blank" rel="noopener">OneMap</a> · Singapore Land Authority',
      notice:
        "For comparison only, until Waze approves OneMap as a source. OneMap's licence requires credit wherever its data is used, and the Waze map doesn't give it. Spot differences here, then confirm with WME's imagery and Street View.",
      credit:
        'Map data © <a href="https://www.onemap.gov.sg/" target="_blank" rel="noopener">OneMap</a>, Singapore Land Authority, under the <a href="https://www.onemap.gov.sg/legal/opendatalicence.html" target="_blank" rel="noopener">Singapore Open Data Licence</a>. Singapore only, zoom 11 and closer.',
    },
    osm: {
      id: "osm",
      title: "OpenStreetMap",
      layerName: "SG · OpenStreetMap",
      url: "https://tile.openstreetmap.org/${z}/${x}/${y}.png",
      minZ: 0,
      maxZ: 19,
      sgOnly: false,
      defaultOpacity: 0.5,
      lines: false,
      referrer: true,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
      notice:
        "For comparison only. OpenStreetMap's licence (ODbL) doesn't allow its data to be copied into Waze. Spot differences here, then confirm with WME's imagery and Street View.",
      credit:
        'Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors, ODbL. Something wrong on OSM? <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Report or fix it there</a>.',
    },
  };
  const IDS = Object.keys(SOURCES);

  // ---------------------------------------------------------------------------
  // State (with one-time migration from the old separate scripts)
  // ---------------------------------------------------------------------------

  function freshSourceState(src) {
    return { visible: false, opacity: src.defaultOpacity, above: false, color: null, nudgeE: 0, nudgeN: 0 };
  }

  // keepAbove: only this script's own saved choice is kept; "Draw above roads & places"
  // always starts off otherwise (including settings carried over from the old scripts).
  function cleanSourceState(raw, src, keepAbove) {
    const s = freshSourceState(src);
    if (!raw || typeof raw !== "object") return s;
    if (typeof raw.visible === "boolean") s.visible = raw.visible;
    if (typeof raw.opacity === "number" && raw.opacity >= 0 && raw.opacity <= 1) s.opacity = raw.opacity;
    if (keepAbove && typeof raw.above === "boolean") s.above = raw.above;
    if (src.lines && typeof raw.color === "string" && HEX_RE.test(raw.color)) s.color = raw.color;
    if (Number.isFinite(raw.nudgeE) && Math.abs(raw.nudgeE) <= 50) s.nudgeE = raw.nudgeE;
    if (Number.isFinite(raw.nudgeN) && Math.abs(raw.nudgeN) <= 50) s.nudgeN = raw.nudgeN;
    return s;
  }

  const readJSON = (key) => {
    try {
      return JSON.parse(localStorage.getItem(key) || "null");
    } catch (e) {
      return null;
    }
  };

  const SCHEMA = 2; // 2: each overlay switched on/off independently

  function loadState() {
    const saved = readJSON(STORAGE_KEY);
    if (saved && typeof saved === "object") {
      const current = saved.schema === SCHEMA;
      const s = { schema: SCHEMA, migrated: !!saved.migrated };
      for (const id of IDS) {
        s[id] = cleanSourceState(saved[id], SOURCES[id], current);
        // v1.x kept one "active" overlay instead of a switch per overlay
        if (!current) s[id].visible = saved.active === id;
      }
      return s;
    }
    // First run: carry settings over from the old scripts (their keys are left untouched).
    const old = { onemap: readJSON(OLD_KEYS.onemap), osm: readJSON(OLD_KEYS.osm) };
    const s = { schema: SCHEMA, migrated: !!(old.onemap || old.osm) };
    for (const id of IDS) s[id] = cleanSourceState(old[id], SOURCES[id], false);
    return s;
  }

  const saveState = (s) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch (e) {
      /* ignore */
    }
  };

  // ---------------------------------------------------------------------------
  // Lines-only colour (OneMap): knock out the pale background, recolour lines
  // ---------------------------------------------------------------------------

  const SVG_NS = "http://www.w3.org/2000/svg";
  const FILTER_ID = SCRIPT_ID + "-lines";

  function filterFor(color) {
    if (!color || !HEX_RE.test(color)) return "";
    let f = document.getElementById(FILTER_ID);
    if (!f) {
      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("aria-hidden", "true");
      svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
      const defs = document.createElementNS(SVG_NS, "defs");
      f = document.createElementNS(SVG_NS, "filter");
      f.id = FILTER_ID;
      f.setAttribute("color-interpolation-filters", "sRGB");
      const m = document.createElementNS(SVG_NS, "feColorMatrix");
      m.setAttribute("type", "matrix");
      m.setAttribute("result", "m");
      const ct = document.createElementNS(SVG_NS, "feComponentTransfer");
      ct.setAttribute("in", "m");
      ct.setAttribute("result", "t");
      const fa = document.createElementNS(SVG_NS, "feFuncA");
      fa.setAttribute("type", "linear");
      fa.setAttribute("slope", "2.6");
      fa.setAttribute("intercept", "-0.45");
      ct.appendChild(fa);
      const comp = document.createElementNS(SVG_NS, "feComposite");
      comp.setAttribute("in", "t");
      comp.setAttribute("in2", "SourceGraphic");
      comp.setAttribute("operator", "in");
      f.append(m, ct, comp);
      defs.appendChild(f);
      svg.appendChild(defs);
      document.body.appendChild(svg);
    }
    const n = parseInt(color.slice(1), 16);
    const r = ((n >> 16) & 255) / 255;
    const g = ((n >> 8) & 255) / 255;
    const b = (n & 255) / 255;
    f.querySelector("feColorMatrix").setAttribute("values", `0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  -0.2126 -0.7152 -0.0722 0 1`);
    return "url(#" + FILTER_ID + ")";
  }

  // ---------------------------------------------------------------------------
  // Layer ordering: above imagery, below WME's editor layers (or above them).
  // Only moves our own layer, only when out of place, and never fights.
  // ---------------------------------------------------------------------------

  const isImagery = (l, base) =>
    !!l && (l === base || l.isBaseLayer === true || l.name === "satellite_imagery" || l.project === "earthengine-legacy");
  const isOtherOverlay = (l, ours) => l !== ours && l.wmeTileOverlay === true;

  function placeLayer(olMap, ours, above) {
    const layers = olMap.layers;
    const base = olMap.baseLayer;
    const idx = layers.indexOf(ours);
    if (idx < 0) return false;
    let lastImagery = -1;
    layers.forEach((l, i) => {
      if (l !== ours && !isOtherOverlay(l, ours) && isImagery(l, base)) lastImagery = Math.max(lastImagery, i);
    });
    // Only editor layers ABOVE the imagery count: WME keeps some below it.
    let firstEditor = layers.length;
    let lastEditor = -1;
    layers.forEach((l, i) => {
      if (l === ours || isOtherOverlay(l, ours) || isImagery(l, base) || i < lastImagery) return;
      firstEditor = Math.min(firstEditor, i);
      lastEditor = Math.max(lastEditor, i);
    });
    if (above) {
      if (idx > lastEditor) return false;
      olMap.setLayerIndex(ours, layers.length - 1);
      return true;
    }
    if (idx > lastImagery && idx < firstEditor) return false;
    olMap.setLayerIndex(ours, idx < lastImagery ? lastImagery : lastImagery + 1);
    return true;
  }

  // ---------------------------------------------------------------------------
  // UI helpers
  // ---------------------------------------------------------------------------

  const CSS_TEXT = `
.sgo-panel { font-size: 13px; padding: 0 12px 12px; }
.sgo-panel h4 { margin: 8px 0 10px; font-size: 14px; font-weight: 600; }
.sgo-card { margin: 10px 0; padding: 10px 12px; border-radius: 10px; border: 1px solid rgba(128,128,128,.3); }
.sgo-card-on { border-color: #34c759; box-shadow: 0 0 0 1px #34c759 inset; }
.sgo-card-head { display: flex; align-items: center; justify-content: space-between; margin: 0 0 8px; }
.sgo-card-title { font-size: 14px; font-weight: 600; }
.sgo-credit { font-size: 11px; opacity: .65; margin-top: 10px; line-height: 1.4; }
.sgo-notice { margin: 0 0 10px; padding: 8px 10px; border-radius: 8px; font-size: 12px; line-height: 1.4; background: rgba(255,149,0,.14); border: 1px solid rgba(255,149,0,.45); }
.sgo-warn { margin: 0 0 10px; padding: 8px 10px; border-radius: 8px; font-size: 12px; line-height: 1.4; background: rgba(255,59,48,.10); border: 1px solid rgba(255,59,48,.45); }
.sgo-row { display: flex; align-items: center; gap: 10px; margin: 10px 0; }
.sgo-row > span.sgo-grow { flex: 1; }
.sgo-toggle { position: relative; display: inline-block; width: 38px; height: 22px; flex-shrink: 0; cursor: pointer; }
.sgo-toggle input { opacity: 0; width: 0; height: 0; position: absolute; }
.sgo-toggle i { position: absolute; inset: 0; background: rgba(120,120,128,.32); border-radius: 22px; transition: background .2s; }
.sgo-toggle i::before { content: ""; position: absolute; width: 18px; height: 18px; left: 2px; top: 2px; background: #fff; border-radius: 50%; transition: transform .2s; box-shadow: 0 1px 3px rgba(0,0,0,.25); }
.sgo-toggle input:checked + i { background: #34c759; }
.sgo-toggle input:checked + i::before { transform: translateX(16px); }
.sgo-slider { flex: 1; }
.sgo-value { min-width: 38px; text-align: right; font-variant-numeric: tabular-nums; font-size: 12px; opacity: .75; }
.sgo-label { font-size: 12px; font-weight: 600; margin: 14px 0 6px; }
.sgo-help { font-size: 11px; opacity: .65; line-height: 1.4; margin-top: 4px; }
.sgo-chips { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.sgo-chip { width: 22px; height: 22px; border-radius: 50%; border: 1px solid rgba(128,128,128,.35); cursor: pointer; padding: 0; position: relative; background: transparent; }
.sgo-chip.selected { box-shadow: 0 0 0 2px var(--background_default, #fff), 0 0 0 4px #2d6cdf; }
.sgo-chip-original::after { content: ""; position: absolute; inset: 3px; border-radius: 50%; background: linear-gradient(135deg, transparent 45%, rgba(128,128,128,.7) 47%, rgba(128,128,128,.7) 53%, transparent 55%); }
.sgo-color-input { width: 28px; height: 22px; border: 1px solid rgba(128,128,128,.35); border-radius: 4px; padding: 0; background: transparent; cursor: pointer; }
.sgo-nudge { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.sgo-nudge button { width: 28px; height: 24px; padding: 0; cursor: pointer; }
.sgo-nudge span { font-variant-numeric: tabular-nums; font-size: 12px; margin-left: 6px; }
.sgo-credit a, #sgo-attrib a { color: inherit; }
#sgo-attrib { position: absolute; left: 8px; bottom: 28px; z-index: 1000; font-size: 10px; padding: 2px 6px; border-radius: 4px; background: rgba(255,255,255,.75); color: #333; }
`;

  function el(tag, props, ...children) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === "class") e.className = v;
      else if (k === "html") e.innerHTML = v; // only ever fixed strings from this file
      else if (k in e) e[k] = v;
      else e.setAttribute(k, v);
    }
    for (const c of children) if (c != null) e.append(c);
    return e;
  }

  function toggleSwitch(checked, onChange) {
    const cb = el("input", { type: "checkbox", checked });
    cb.addEventListener("change", () => onChange(cb.checked));
    return { cb, node: el("label", { class: "sgo-toggle" }, cb, el("i")) };
  }

  const PRESETS = ["#ff3b30", "#ff9500", "#ffcc00", "#34c759", "#00c7ff", "#ff2d92"];

  // ---------------------------------------------------------------------------
  // Main
  // ---------------------------------------------------------------------------

  async function main() {
    await window.SDK_INITIALIZED;
    const sdk = window.getWmeSdk({ scriptId: SCRIPT_ID, scriptName: SCRIPT_NAME });
    const OL = window.OpenLayers || window.OL;
    const olMap = window.W?.map?.getOLMap?.() ?? window.W?.map?.olMap;
    if (!OL || !olMap) {
      console.warn("[" + SCRIPT_ID + "] OpenLayers map unavailable");
      return;
    }

    document.head.appendChild(el("style", { textContent: CSS_TEXT }));
    const state = loadState();
    saveState(state);

    // --- Tile layers -------------------------------------------------------
    const A = 6378137;
    const D2R = Math.PI / 180;
    const RES_Z0 = 156543.033928041;
    const mx = (lon) => A * lon * D2R;
    const my = (lat) => A * Math.log(Math.tan(Math.PI / 4 + (lat * D2R) / 2));
    const sg = { left: mx(SG_BBOX.west), right: mx(SG_BBOX.east), bottom: my(SG_BBOX.south), top: my(SG_BBOX.north) };
    const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

    const layers = {};
    for (const id of IDS) {
      const src = SOURCES[id];
      const serverResolutions = [];
      for (let z = 0; z <= src.maxZ; z++) serverResolutions.push(RES_Z0 / Math.pow(2, z));
      const opts = {
        sphericalMercator: true,
        isBaseLayer: false,
        opacity: state[id].opacity,
        visibility: state[id].visible,
        serverResolutions,
        // OL2's XYZ constructor defaults to z0–18 before it sees serverResolutions;
        // without these the layer hides itself from z19 up.
        alwaysInRange: true,
        numZoomLevels: 24,
        buffer: 0, // no off-screen prefetch
        transitionEffect: "resize",
        displayInLayerSwitcher: false,
      };
      if (src.referrer) {
        // OSM's tile policy requires a Referer; send the origin even if the page opts out.
        opts.tileOptions = {
          eventListeners: {
            beforeload: function () {
              const img = this.getImage();
              if (img) img.referrerPolicy = "strict-origin-when-cross-origin";
            },
          },
        };
      }
      const layer = new OL.Layer.XYZ(src.layerName, src.url, opts);
      layer.wmeTileOverlay = true;
      layer.wmeSgOverlay = id;
      const baseGetURL = layer.getURL;
      layer.getURL = function (b) {
        // A tile OpenLayers had queued before the layer was hidden must not hit the network.
        if (!this.getVisibility()) return BLANK;
        if (src.sgOnly && (b.right < sg.left || b.left > sg.right || b.top < sg.bottom || b.bottom > sg.top)) return BLANK;
        if (src.minZ && typeof this.getXYZ === "function" && this.getXYZ(b).z < src.minZ) return BLANK;
        return baseGetURL.call(this, b);
      };
      olMap.addLayer(layer);
      layers[id] = layer;
    }

    // --- Nudge (per source): shift the layer by ground metres ----------------
    function applyNudge(id) {
      const layer = layers[id];
      if (!layer || !layer.div) return;
      const { nudgeE, nudgeN } = state[id];
      if (!nudgeE && !nudgeN) {
        layer.div.style.transform = "";
        return;
      }
      const res = olMap.getResolution();
      const c = olMap.getCenter();
      const lat = c ? (2 * Math.atan(Math.exp(c.lat / A)) - Math.PI / 2) / D2R : 1.35;
      const k = 1 / Math.cos(lat * D2R) / res; // ground metres -> screen px
      layer.div.style.transform = "translate(" + (nudgeE * k).toFixed(2) + "px," + (-nudgeN * k).toFixed(2) + "px)";
    }
    const applyAllNudges = () => IDS.forEach(applyNudge);
    olMap.events.register("moveend", null, applyAllNudges);
    olMap.events.register("zoomend", null, applyAllNudges);

    function applyStyle(id) {
      const layer = layers[id];
      layer.setOpacity(state[id].opacity);
      if (SOURCES[id].lines && layer.div) layer.div.style.filter = filterFor(state[id].color);
      applyNudge(id);
    }
    IDS.forEach(applyStyle);

    // --- Ordering, with a brake against ever fighting over position -----------
    const recentMoves = [];
    let pausedUntil = 0;
    let busy = false;
    let pending = false;
    const doPlace = () => {
      if (busy || Date.now() < pausedUntil) return;
      busy = true;
      try {
        let moved = false;
        for (const id of IDS) if (placeLayer(olMap, layers[id], state[id].above)) moved = true;
        if (moved) {
          const now = Date.now();
          recentMoves.push(now);
          while (recentMoves.length && now - recentMoves[0] > 10000) recentMoves.shift();
          if (recentMoves.length > 8) {
            pausedUntil = now + 60000;
            recentMoves.length = 0;
            console.warn("[" + SCRIPT_ID + "] layer position keeps being changed by something else; pausing re-ordering for 60 s");
          }
        }
      } finally {
        busy = false;
      }
    };
    const schedulePlace = () => {
      if (pending) return;
      pending = true;
      setTimeout(() => {
        pending = false;
        doPlace();
      }, 50);
    };
    doPlace();
    for (const ev of ["addlayer", "removelayer", "changelayer", "changebaselayer"]) {
      try {
        olMap.events.register(ev, null, schedulePlace);
      } catch (e) {
        /* ignore */
      }
    }
    const timer = setInterval(schedulePlace, 2000);
    window.addEventListener("pagehide", () => clearInterval(timer));

    // --- Attribution on the map ---------------------------------------------
    const attrib = el("div", { id: "sgo-attrib" });
    const updateAttrib = () => {
      const on = IDS.filter((id) => state[id].visible);
      if (!on.length) return attrib.remove();
      attrib.innerHTML = on.map((id) => SOURCES[id].attribution).join(" &nbsp;|&nbsp; ");
      if (!attrib.isConnected) (olMap.div || document.body).append(attrib);
    };

    // --- Switching overlays on and off (each independently) ------------------
    const listeners = [];
    let syncing = false;
    function setVisible(id, v) {
      if (!IDS.includes(id) || state[id].visible === v) return;
      state[id].visible = v;
      saveState(state);
      layers[id].setVisibility(v);
      // Drop tiles OpenLayers had queued for a layer that's now hidden: off means no requests.
      if (!v) {
        try {
          olMap.tileManager?.clearTileQueue?.({ object: layers[id] });
        } catch (e) {
          /* ignore */
        }
      }
      updateAttrib();
      syncing = true;
      try {
        sdk.LayerSwitcher.setLayerCheckboxChecked({ name: SOURCES[id].layerName, isChecked: v });
      } catch (e) {
        /* ignore */
      }
      syncing = false;
      listeners.forEach((fn) => fn(id, v));
      schedulePlace();
    }

    for (const sid of IDS) {
      try {
        sdk.LayerSwitcher.addLayerCheckbox({ name: SOURCES[sid].layerName, isChecked: state[sid].visible });
      } catch (e) {
        console.warn("[" + SCRIPT_ID + "] addLayerCheckbox failed for " + sid, e);
      }
    }
    sdk.Events.on({
      eventName: "wme-layer-checkbox-toggled",
      eventHandler: ({ name, checked }) => {
        if (syncing) return;
        const sid = IDS.find((x) => SOURCES[x].layerName === name);
        if (!sid) return;
        setVisible(sid, !!checked);
      },
    });
    updateAttrib();

    // --- Sidebar: one "Singapore Overlays" tab, one card per overlay ---------
    const { tabLabel, tabPane } = await sdk.Sidebar.registerScriptTab();
    tabLabel.textContent = "Singapore Overlays";
    tabLabel.title = SCRIPT_NAME;
    tabPane.classList.add("sgo-panel");
    tabPane.append(el("h4", null, "Singapore Overlays v" + SCRIPT_VERSION));

    const oldWarn = el("div", { class: "sgo-warn" });
    oldWarn.style.display = "none";
    tabPane.append(oldWarn);

    function nudgeText(s) {
      const e = s.nudgeE, n = s.nudgeN;
      if (!e && !n) return "No shift";
      return (e ? Math.abs(e) + " m " + (e > 0 ? "E" : "W") : "") + (e && n ? ", " : "") + (n ? Math.abs(n) + " m " + (n > 0 ? "N" : "S") : "");
    }

    const cards = {};
    function buildCard(id) {
      const src = SOURCES[id];
      const s = state[id];
      const card = el("div", { class: "sgo-card" });

      // Header: name + on/off switch (exclusive with the other overlay)
      const onOff = toggleSwitch(state[id].visible, (v) => setVisible(id, v));
      card.append(el("div", { class: "sgo-card-head" }, el("span", { class: "sgo-card-title" }, src.title), onOff.node));
      card.append(el("div", { class: "sgo-notice" }, src.notice));

      // Opacity
      const slider = el("input", { type: "range", min: 0, max: 100, step: 1, class: "sgo-slider", value: Math.round(s.opacity * 100) });
      const val = el("span", { class: "sgo-value" }, slider.value + "%");
      slider.addEventListener("input", () => {
        val.textContent = slider.value + "%";
        s.opacity = Number(slider.value) / 100;
        layers[id].setOpacity(s.opacity);
        saveState(state);
      });
      card.append(el("div", { class: "sgo-row" }, el("span", null, "Opacity"), slider, val));

      // Position
      const above = toggleSwitch(s.above, (v) => {
        s.above = v;
        saveState(state);
        doPlace();
      });
      card.append(el("div", { class: "sgo-row" }, above.node, el("span", { class: "sgo-grow" }, "Draw above roads & places")));

      // Lines-only colour (OneMap)
      if (src.lines) {
        card.append(el("div", { class: "sgo-label" }, "Lines only"));
        const chips = el("div", { class: "sgo-chips" });
        const all = [];
        const input = el("input", { type: "color", class: "sgo-color-input", title: "Custom colour", value: s.color || "#ff3b30" });
        const setColor = (c) => {
          s.color = c;
          if (layers[id].div) layers[id].div.style.filter = filterFor(c);
          saveState(state);
          all.forEach((ch) => ch.classList.toggle("selected", (ch.dataset.color || null) === (c || null)));
          if (c) input.value = c;
        };
        const orig = el("button", { type: "button", class: "sgo-chip sgo-chip-original", title: "Original map colours" });
        orig.dataset.color = "";
        all.push(orig);
        for (const hex of PRESETS) {
          const ch = el("button", { type: "button", class: "sgo-chip", title: hex });
          ch.style.backgroundColor = hex;
          ch.dataset.color = hex;
          all.push(ch);
        }
        all.forEach((ch) => {
          ch.addEventListener("click", () => setColor(ch.dataset.color || null));
          chips.append(ch);
        });
        input.addEventListener("input", () => setColor(input.value.toLowerCase()));
        chips.append(input);
        card.append(chips, el("div", { class: "sgo-help" }, "Hides the map background and recolours roads, outlines and labels, so differences stand out."));
        all.forEach((ch) => ch.classList.toggle("selected", (ch.dataset.color || null) === (s.color || null)));
      }

      // Line up (nudge)
      card.append(el("div", { class: "sgo-label" }, "Line up (1 m per click)"));
      const label = el("span", null, nudgeText(s));
      const nudge = (de, dn) => {
        s.nudgeE = de === null ? 0 : Math.max(-50, Math.min(50, s.nudgeE + de));
        s.nudgeN = dn === null ? 0 : Math.max(-50, Math.min(50, s.nudgeN + dn));
        saveState(state);
        label.textContent = nudgeText(s);
        applyNudge(id);
      };
      const btn = (t, title, fn) => {
        const b = el("button", { type: "button", title }, t);
        b.addEventListener("click", fn);
        return b;
      };
      card.append(
        el(
          "div",
          { class: "sgo-nudge" },
          btn("←", "Move 1 m west", () => nudge(-1, 0)),
          btn("↑", "Move 1 m north", () => nudge(0, 1)),
          btn("↓", "Move 1 m south", () => nudge(0, -1)),
          btn("→", "Move 1 m east", () => nudge(1, 0)),
          btn("⟲", "Reset", () => nudge(null, null)),
          label
        ),
        el(
          "div",
          { class: "sgo-help" },
          id === "osm"
            ? "OSM in Singapore was largely traced from aerial imagery, so it can sit a few metres off, by different amounts in different areas. Line it up against WME's imagery where you're working."
            : "Only moves this map, not WME's roads."
        )
      );
      card.append(el("div", { class: "sgo-credit", html: src.credit }));
      cards[id] = { card, onOff: onOff.cb };
      return card;
    }

    for (const id of IDS) tabPane.append(buildCard(id));

    // Keep each card's switch and highlight in step (e.g. when toggled from the Layers menu)
    function syncCard(id) {
      cards[id].onOff.checked = state[id].visible;
      cards[id].card.classList.toggle("sgo-card-on", state[id].visible);
    }
    listeners.push(syncCard);
    IDS.forEach(syncCard);

    // --- Warn if the old separate scripts are still running ---------------
    function checkOldScripts() {
      const names = new Set(olMap.layers.filter((l) => !l.wmeSgOverlay).map((l) => l.name));
      const found = [];
      if (names.has("OneMap (Default HD)")) found.push("WME OneMap Overlay");
      if (names.has("OpenStreetMap")) found.push("WME OSM Overlay");
      if (found.length) {
        oldWarn.textContent =
          "Also running: " + found.join(" and ") + ". This script replaces " + (found.length > 1 ? "them" : "it") +
          " (your settings were carried over), so turn " + (found.length > 1 ? "them" : "it") + " off in Tampermonkey to avoid duplicate layers.";
        oldWarn.style.display = "";
      } else oldWarn.style.display = "none";
    }
    setTimeout(checkOldScripts, 3000);
    olMap.events.register("addlayer", null, () => setTimeout(checkOldScripts, 100));

    console.log("[" + SCRIPT_ID + "] ready" + (state.migrated ? " (settings carried over from the old scripts)" : ""));
  }

  (function waitForSdk(tries) {
    if (window.SDK_INITIALIZED) return main().catch((e) => console.error("[" + SCRIPT_ID + "]", e));
    if (tries > 200) return console.warn("[" + SCRIPT_ID + "] gave up waiting for WME SDK");
    setTimeout(() => waitForSdk(tries + 1), 100);
  })(0);
})();

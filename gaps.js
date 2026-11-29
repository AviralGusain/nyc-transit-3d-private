// Model-result views (data/model/results/gap_web.json, scripts/export_web.py):
//  - gap:    the Transit Gap Score. "Need" colors every hexagon by people who live or work
//            beyond a comfortable walk to the subway (night = residents, day = workers +
//            students + a x residents). "Opportunity" colors candidate sites by the new riders
//            a station would add, per time window. Stations picked one at a time are numbered;
//            sites outside the range of the training stations are dotted.
//  - errors: each station's held-out prediction (its whole neighborhood unseen in training)
//            against its real weekday entries.
// Overlays in the gap view: the planned lines (data/proposals.geojson: Interborough Express, Second
// Avenue Subway Phase 2, Utica Avenue) and the MTA's 2045 expansion candidates
// (data/model/published/mta_2045_projects.geojson, scripts/validate_external.py), each with the
// MTA's forecast next to our scores for its area.

const Gaps = (() => {
  const NEED_BANDS = [
    { max: 0, color: "#1f1a2b", label: "none" },
    { max: 1000, color: "#3b1458", label: "under 1,000" },
    { max: 5000, color: "#6d1f73", label: "1,000–5,000" },
    { max: 10000, color: "#a3306e", label: "5,000–10,000" },
    { max: 20000, color: "#e0583f", label: "10,000–20,000" },
    { max: 40000, color: "#f9a23a", label: "20,000–40,000" },
    { max: Infinity, color: "#fde68a", label: "40,000+" },
  ];
  const OPP_BANDS = [
    { max: 1000, color: "#0d2b3e", label: "under 1,000" },
    { max: 2500, color: "#145a6e", label: "1,000–2,500" },
    { max: 5000, color: "#1f8a8a", label: "2,500–5,000" },
    { max: 7500, color: "#5cc08a", label: "5,000–7,500" },
    { max: Infinity, color: "#d8f27a", label: "7,500+" },
  ];
  const ERR_BANDS = [   // predicted / actual - 1
    { max: -0.5, color: "#2c5aa0", label: "over 50% too low" },
    { max: -0.2, color: "#7fa6d9", label: "20–50% too low" },
    { max: 0.2, color: "#e6e6e6", label: "within 20%" },
    { max: 0.5, color: "#f0a36b", label: "20–50% too high" },
    { max: Infinity, color: "#c8402d", label: "over 50% too high" },
  ];
  const WINDOWS = {
    daily_2025: "Daily", am_peak: "AM peak", midday: "Midday", pm_peak: "PM peak", night: "Night",
  };
  const LAYERS = {
    gap: ["gap-fill", "gap-line", "gap-oor", "gap-picks", "gap-pick-labels"],
    errors: ["err-dots"],
  };

  const OVERLAYS = { plans: ["gap-plans", "gap-plans-label"], mta: ["gap-mta-line", "gap-mta-pts"] };
  const PLAN_COLOR = "#5ad1ff";
  const MTA_COLOR = "#ff5fd2";   // distinct from every subway line colour

  // Cell sizes (hexagon circumradius). 500 m is the main analysis; 250 m and 1 km come from the
  // hexagon-size experiment (scripts/run_grid.py, data/grids/), loaded the first time they are picked.
  const GRIDS = {
    250: { label: "250 m", web: "data/grids/r250/model/results/gap_web.json", hex: "data/grids/r250/hexgrid.geojson" },
    500: { label: "500 m", web: "data/model/results/gap_web.json", hex: "data/hexgrid.geojson" },
    1000: { label: "1 km", web: "data/grids/r1000/model/results/gap_web.json", hex: "data/grids/r1000/hexgrid.geojson" },
  };
  const MAIN_SIZE = "500";

  let map;
  let popup;
  let web = null;        // results of the grid on screen
  let grid = null;
  let mainWeb = null;    // the main grid's results: station errors and MTA projects come from here
  const cache = {};
  const state = { mode: "need", need: "night", window: "daily_2025", showOor: true, plans: true, mta: false,
                  size: MAIN_SIZE };

  const n0 = (x) => (x == null ? "–" : Math.round(x).toLocaleString());

  function bandFill(bands, none = "rgba(0,0,0,0)") {
    const expr = ["step", ["coalesce", ["get", "v"], -1], none, 0, bands[0].color];
    bands.slice(0, -1).forEach((b, i) => expr.push(b.max + 0.001, bands[i + 1].color));
    return expr;
  }

  function shares(values, bands) {
    const v = values.filter((x) => x != null);
    let lo = -Infinity;
    return bands.map(({ max }) => {
      const s = v.filter((x) => x > lo && x <= max).length / Math.max(v.length, 1);
      lo = max;
      return s;
    });
  }

  // ---------- data ----------

  // One grid's results joined onto its hexagons (fetched once, then cached).
  async function fetchGrid(size) {
    if (!cache[size]) {
      const src = GRIDS[size];
      const get = (url) => fetch(url, { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });
      const [w, g] = await Promise.all([get(src.web), get(src.hex)]);
      for (const f of g.features) f.properties = { hex_id: f.properties.hex_id, ...(w.hexes[f.properties.hex_id] || {}) };
      cache[size] = { web: w, grid: g };
    }
    return cache[size];
  }

  async function setSize(size, el) {
    try {
      const c = await fetchGrid(size);
      state.size = size;
      web = c.web;
      grid = c.grid;
    } catch {
      el.querySelector(".legend-note").textContent = `${GRIDS[size].label} results not found: run scripts/run_grid.py, `
        + "then NYC_GRID=r" + size + " python scripts/export_web.py.";
      return;
    }
    popup.remove();
    refresh();
    gapLegend(el);
  }

  async function load() {
    try {
      const c = await fetchGrid(MAIN_SIZE);
      web = mainWeb = c.web;
      grid = c.grid;
    } catch {
      return;
    }
    map.addSource("gap", { type: "geojson", data: withValues() });
    map.addLayer({ id: "gap-fill", type: "fill", source: "gap", layout: { visibility: "none" },
      paint: { "fill-color": bandFill(NEED_BANDS), "fill-opacity": 0.88 } }, "subway-glow");
    map.addLayer({ id: "gap-line", type: "line", source: "gap", layout: { visibility: "none" },
      paint: { "line-color": "rgba(0,0,0,0.35)", "line-width": 0.4 } }, "subway-glow");
    map.addLayer({ id: "gap-oor", type: "line", source: "gap", filter: ["==", ["get", "oor"], 1],
      layout: { visibility: "none" },
      paint: { "line-color": "#ffffff", "line-width": 1, "line-dasharray": [1, 1.5], "line-opacity": 0.8 } });
    map.addLayer({ id: "gap-picks", type: "line", source: "gap", filter: ["has", "pk"], layout: { visibility: "none" },
      paint: { "line-color": "#ff3b3b", "line-width": 2.2 } });
    map.addLayer({ id: "gap-pick-labels", type: "symbol", source: "gap", filter: ["has", "pk"],
      layout: { visibility: "none", "text-field": ["to-string", ["get", "pk"]], "text-size": 13,
        "text-font": ["Noto Sans Bold"], "text-allow-overlap": true },
      paint: { "text-color": "#fff", "text-halo-color": "#ff3b3b", "text-halo-width": 2 } });

    await loadOverlays();

    if (mainWeb.stations) {
      map.addSource("err", { type: "geojson", data: {
        type: "FeatureCollection",
        features: mainWeb.stations.map(([name, lon, lat, actual, pred]) => ({
          type: "Feature", geometry: { type: "Point", coordinates: [lon, lat] },
          properties: { name, actual, pred, v: pred / actual - 1 },
        })),
      } });
      map.addLayer({ id: "err-dots", type: "circle", source: "err", layout: { visibility: "none",
        "circle-sort-key": ["-", 0, ["get", "actual"]] },
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"],
            10, ["max", 2.5, ["*", 0.025, ["sqrt", ["get", "actual"]]]],
            14, ["max", 4, ["*", 0.08, ["sqrt", ["get", "actual"]]]]],
          // errors run negative to positive, so step straight through the band edges
          "circle-color": ["step", ["get", "v"], ERR_BANDS[0].color,
            ...ERR_BANDS.slice(0, -1).flatMap((b, i) => [b.max, ERR_BANDS[i + 1].color])],
          "circle-stroke-color": "rgba(0,0,0,0.6)", "circle-stroke-width": 0.6, "circle-opacity": 0.9,
        } });
    }

    map.on("mousemove", "gap-fill", (e) => {
      // an overlay under the cursor gets the popup instead of the hexagon
      const over = Object.values(OVERLAYS).flat().filter((id) => map.getLayer(id)
        && map.getLayoutProperty(id, "visibility") === "visible");
      if (over.length && map.queryRenderedFeatures(e.point, { layers: over }).length) return;
      hexPopup(e);
    });
    map.on("mouseleave", "gap-fill", () => popup.remove());
    map.on("mousemove", "err-dots", (e) => {
      const p = e.features[0].properties;
      const pct = Math.round((p.pred / p.actual - 1) * 100);
      showPopup(e.lngLat, p.name, [["Actual weekday entries", n0(p.actual)], ["Held-out prediction", n0(p.pred)],
        ["Error", `${pct > 0 ? "+" : ""}${pct}%`]]);
    });
    map.on("mouseleave", "err-dots", () => popup.remove());
  }

  // Planned lines and the MTA's 2045 expansion candidates, drawn over the hexagons.
  async function loadOverlays() {
    const get = (url) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [plans, mta] = await Promise.all([get("data/proposals.geojson"), get("data/model/published/mta_2045_projects.geojson")]);
    if (plans) {
      map.addSource("plans", { type: "geojson", data: plans });
      map.addLayer({ id: "gap-plans", type: "line", source: "plans", layout: { visibility: "none", "line-cap": "round" },
        paint: { "line-color": PLAN_COLOR, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2.5, 14, 5],
          "line-dasharray": [2, 1.2], "line-opacity": 0.95 } }, "gap-picks");
      map.addLayer({ id: "gap-plans-label", type: "symbol", source: "plans",
        layout: { visibility: "none", "symbol-placement": "line", "text-field": ["get", "name"], "text-size": 11,
          "text-font": ["Noto Sans Bold"] },
        paint: { "text-color": PLAN_COLOR, "text-halo-color": "#0e1116", "text-halo-width": 1.5 } });
      map.on("mousemove", "gap-plans", (e) => {
        const p = e.features[0].properties;
        showPopup(e.lngLat, p.name, [["Source", p.source || "–"],
          ["Our check", "top 20 sites are 3.1x more likely than chance to lie within 800 m of a planned line"]]);
      });
      map.on("mouseleave", "gap-plans", () => popup.remove());
    }
    if (mta && mainWeb.mta_projects) {
      for (const f of mta.features) f.properties = { ...f.properties, ...(mainWeb.mta_projects[f.properties.project] || {}) };
      map.addSource("mta", { type: "geojson", data: mta });
      map.addLayer({ id: "gap-mta-line", type: "line", source: "mta",
        filter: ["in", ["geometry-type"], ["literal", ["LineString", "MultiLineString"]]],
        layout: { visibility: "none", "line-cap": "round" },
        // a wide translucent band under the planned-line dashes (several projects follow those alignments)
        paint: { "line-color": MTA_COLOR, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 8, 14, 18],
          "line-opacity": 0.4, "line-blur": 1 } },
        map.getLayer("gap-plans") ? "gap-plans" : "gap-picks");
      map.addLayer({ id: "gap-mta-pts", type: "circle", source: "mta",
        filter: ["in", ["geometry-type"], ["literal", ["Point", "MultiPoint"]]],
        layout: { visibility: "none" },
        paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 5, 14, 9], "circle-color": MTA_COLOR,
          "circle-stroke-color": "#0e1116", "circle-stroke-width": 1.5 } });
      const pct = (x) => (x == null ? "–" : `${Math.round(x * 100)}th percentile`);
      const mtaPopup = (e) => {
        const p = e.features[0].properties;
        showPopup(e.lngLat, p.project, [
          ["MTA 2045 daily riders", n0(p.riders)],
          ["MTA 2045 new riders", n0(p.new)],
          ["MTA: riders from equity areas", p.equity == null ? "–" : `${Math.round(p.equity * 100)}%`],
          ["Our need (night), its area", pct(p.need)],
          ["Our opportunity, its area", p.opp == null ? "no candidate sites (already served)" : pct(p.opp)],
          ["Our best site there", p.best == null ? "–" : `${n0(p.best)} new riders`],
          ["Of our top 50 sites", n0(p.top50)],
          ["Source", `MTA 20-Year Needs Assessment, Comparative Evaluation, p. ${p.page}`],
        ]);
      };
      for (const id of OVERLAYS.mta) {
        map.on("mousemove", id, mtaPopup);
        map.on("mouseleave", id, () => popup.remove());
      }
    }
  }

  function showOverlays(on) {
    for (const [key, ids] of Object.entries(OVERLAYS)) {
      ids.forEach((id) => map.getLayer(id) && map.setLayoutProperty(id, "visibility", on && state[key] ? "visible" : "none"));
    }
  }

  // The value each hexagon is colored by, for the current mode.
  function value(p) {
    if (state.mode === "need") return state.need === "night" ? p.nn : p.nd;
    if (p.el == null) return null;            // has a station already
    if (p.el === 0) return -0.5;              // park, airport, Staten Island: shown grey
    return p[`o_${state.window}`];
  }

  function withValues() {
    for (const f of grid.features) f.properties.v = value(f.properties);
    return grid;
  }

  function refresh() {
    map.getSource("gap").setData(withValues());
    const opp = state.mode === "opportunity";
    map.setPaintProperty("gap-fill", "fill-color", opp
      ? ["case", ["==", ["get", "v"], -0.5], "#2a2f3a", bandFill(OPP_BANDS)]
      : bandFill(NEED_BANDS));
    map.setLayoutProperty("gap-oor", "visibility", opp && state.showOor ? "visible" : "none");
  }

  // ---------- popups ----------

  function showPopup(lngLat, title, rows) {
    const wrap = document.createElement("div");
    wrap.innerHTML = `<div class="popup-title"></div><table class="popup-table"></table>`;
    wrap.querySelector(".popup-title").textContent = title;
    const table = wrap.querySelector("table");
    for (const [k, v] of rows) {
      const tr = table.insertRow();
      tr.insertCell().textContent = k;
      tr.insertCell().textContent = v;
    }
    popup.setLngLat(lngLat).setDOMContent(wrap).addTo(map);
  }

  function hexPopup(e) {
    const p = e.features[0].properties;
    const rows = [
      ["Underserved, night", `${n0(p.un)} residents (${n0(p.nn)} per km²)`],
      ["Underserved, day", `${n0(p.ud)} people (${n0(p.nd)} per km²)`],
    ];
    if (p.el != null) {
      rows.push(["Predicted riders, daily", `${n0(p.p_daily_2025)}${p.lo != null ? ` (90%: ${n0(p.lo)}–${n0(p.hi)})` : ""}`]);
      for (const [w, lab] of Object.entries(WINDOWS)) rows.push([`New riders, ${lab.toLowerCase()}`, n0(p[`o_${w}`])]);
      if (p.pk) rows.push(["Picked", `#${p.pk} when picking one at a time`]);
      if (p.oor === 1) rows.push(["Caution", "outside the range of the training stations"]);
      if (p.el === 0) rows.push(["Not ranked", "park, airport, cemetery or Staten Island"]);
    } else {
      rows.push(["Subway", "has a station already"]);
    }
    showPopup(e.lngLat, `Hexagon ${p.hex_id} (${GRIDS[state.size].label})`, rows);
  }

  // ---------- legends ----------

  function bandRows(bands, s) {
    return bands.map((b, i) => `<div class="legend-band"><i style="background:${b.color}"></i><span>${b.label}</span>
      <b>${Math.round(s[i] * 100)}%</b></div>`).join("");
  }

  function gapLegend(el) {
    if (!web) {
      el.innerHTML = `<b>Model results not found.</b><br>Run <code>python scripts/export_web.py</code>.`;
      return;
    }
    const props = grid.features.map((f) => f.properties);
    const opp = state.mode === "opportunity";
    const vals = props.map((p) => p.v).filter((v) => v == null || v >= 0);
    const bands = opp ? OPP_BANDS : NEED_BANDS;
    const total = props.reduce((s, p) => s + ((state.need === "night" ? p.un : p.ud) || 0), 0);
    const other = state.size !== MAIN_SIZE;
    el.innerHTML = `<div class="legend-title">Transit gaps</div>
      <div class="seg" title="Hexagon size">${Object.entries(GRIDS).map(([k, g]) =>
        `<button type="button" data-size="${k}" class="${k === state.size ? "active" : ""}">${g.label}</button>`).join("")}</div>
      <div class="seg">${[["need", "Need"], ["opportunity", "Opportunity"]].map(([k, v]) =>
        `<button type="button" data-mode="${k}" class="${k === state.mode ? "active" : ""}">${v}</button>`).join("")}</div>
      ${opp
        ? `<div class="seg">${Object.entries(WINDOWS).map(([k, v]) =>
            `<button type="button" data-window="${k}" class="${k === state.window ? "active" : ""}">${v}</button>`).join("")}</div>`
        : `<div class="seg">${[["night", "Night"], ["day", "Day"]].map(([k, v]) =>
            `<button type="button" data-need="${k}" class="${k === state.need ? "active" : ""}">${v}</button>`).join("")}</div>`}
      ${bandRows(bands, shares(vals.filter((v) => v != null), bands))}
      ${opp && !other ? `<label class="legend-band"><input type="checkbox" data-oor ${state.showOor ? "checked" : ""} />
          <span>dotted: outside the training range</span></label>` : ""}
      <div class="legend-band"><i style="background:none;border:2px solid #ff3b3b"></i><span>stations picked one at a time (numbered)</span></div>
      <label class="legend-band"><input type="checkbox" data-overlay="plans" ${state.plans ? "checked" : ""} />
        <i style="background:${PLAN_COLOR}"></i><span>planned lines (IBX, Second Ave Ph 2, Utica)</span></label>
      <label class="legend-band"><input type="checkbox" data-overlay="mta" ${state.mta ? "checked" : ""} />
        <i style="background:${MTA_COLOR};border-radius:50%"></i><span>MTA 2045 expansion candidates (hover)</span></label>
      <div class="legend-note">${opp
        ? `New riders a station at the hexagon center would add (${WINDOWS[state.window].toLowerCase()} entries,
           model ${web.model}): predicted riders × share of its 800 m walk area not already near rail. Grey = not ranked
           (parks, airports, Staten Island); clear = has a station. Share of candidate sites.`
        : `People per km² ${state.need === "night" ? "living" : "living or working"} beyond a comfortable walk to a
           subway entrance (0 within ${web.near_m} m, full weight from ${web.far_m} m). ${state.need === "night"
             ? "Night = residents." : `Day = workers + students + ${web.a} × residents.`}
           ${n0(total)} people underserved. Share of hexagons.`}
        ${other ? `<br><b>${GRIDS[state.size].label} cells</b> (${n0(grid.features.length)}), from the hexagon-size
           experiment: the whole pipeline rebuilt on this cell size. The main analysis uses 500 m; 90% intervals and
           out-of-range flags exist only there.` : ""}</div>`;
    el.querySelectorAll("[data-size]").forEach((b) => (b.onclick = () => setSize(b.dataset.size, el)));
    el.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { state.mode = b.dataset.mode; refresh(); gapLegend(el); }));
    el.querySelectorAll("[data-need]").forEach((b) => (b.onclick = () => { state.need = b.dataset.need; refresh(); gapLegend(el); }));
    el.querySelectorAll("[data-window]").forEach((b) => (b.onclick = () => { state.window = b.dataset.window; refresh(); gapLegend(el); }));
    el.querySelectorAll("[data-overlay]").forEach((cb) => (cb.onchange = () => {
      state[cb.dataset.overlay] = cb.checked;
      showOverlays(true);
    }));
    const oor = el.querySelector("[data-oor]");
    if (oor) oor.onchange = () => { state.showOor = oor.checked; refresh(); };
  }

  function errorsLegend(el) {
    if (!mainWeb || !mainWeb.stations) {
      el.innerHTML = `<b>Held-out predictions not found.</b><br>Run <code>python scripts/export_web.py</code>.`;
      return;
    }
    const errs = mainWeb.stations.map(([, , , a, p]) => p / a - 1);
    const med = errs.map(Math.abs).sort((a, b) => a - b)[Math.floor(errs.length / 2)];
    el.innerHTML = `<div class="legend-title">Where the model is wrong</div>
      ${bandRows(ERR_BANDS, shares(errs, ERR_BANDS))}
      <div class="legend-note">Each station's prediction from a model that never saw its neighborhood
        (${mainWeb.model}), against its real 2025 weekday entries. Circle size = entries. Typical miss
        ${Math.round(med * 100)}%. Hubs tend to be too low, the Rockaways (closed for months) too high.</div>`;
  }

  return {
    views: Object.keys(LAYERS),
    async init(mapInstance) {
      map = mapInstance;
      popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 8, maxWidth: "300px" });
      await load();
    },
    show(name) {
      for (const [view, ids] of Object.entries(LAYERS)) {
        ids.forEach((id) => map.getLayer(id) && map.setLayoutProperty(id, "visibility", view === name ? "visible" : "none"));
      }
      if (name === "gap" && web) refresh();
      showOverlays(name === "gap");
    },
    renderLegend(name, el) {
      (name === "gap" ? gapLegend : errorsLegend)(el);
    },
  };
})();

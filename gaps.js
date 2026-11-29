// Model-result views (data/model/results/gap_web.json, scripts/export_web.py):
//  - gap, mode "need" (Transit need): every hexagon colored by people who live or work beyond a
//            comfortable walk to the subway (night = residents, day = workers + students + a x residents).
//  - gap, mode "opportunity" (Where to build): candidate sites colored by the new riders a station
//            would add, per time window. The ten sites picked one at a time are numbered; sites outside
//            the range of the training stations are dotted.
//  - errors: each station's held-out prediction (its whole neighborhood unseen in training)
//            against its real weekday entries.
// Overlays in both gap modes: the planned lines (data/proposals.geojson: Interborough Express, Second
// Avenue Subway Phase 2, Utica Avenue) and the MTA's 2045 expansion candidates
// (data/model/published/mta_2045_projects.geojson, scripts/validate_external.py), each with the
// MTA's forecast next to our scores for its area.

const Gaps = (() => {
  // Same colours and breaks as people per km² (views.js), so the same density looks the same.
  const A = UI.RAMP.amber;
  const NEED_BANDS = [{ max: 0, color: UI.NONE, label: "nobody" },
    ...UI.bandsFrom([1000, 5000, 10000, 20000, 40000, Infinity], [A[0], A[1], A[2], A[3], A[4], A[5]])];
  // New daily riders. Shorter time windows scale these breaks by their share of the day (see oppBands).
  const OPP_LIMITS = [1000, 2500, 5000, 7500, Infinity];
  const E = UI.RAMP.error;
  const ERR_BANDS = [   // predicted / actual - 1
    { max: -0.5, color: E[0], label: "over 50% too low" },
    { max: -0.2, color: E[1], label: "20–50% too low" },
    { max: 0.2, color: E[2], label: "within 20%" },
    { max: 0.5, color: E[3], label: "20–50% too high" },
    { max: Infinity, color: E[4], label: "over 50% too high" },
  ];
  const WINDOWS = {
    daily_2025: "Daily", am_peak: "AM peak", midday: "Midday", pm_peak: "PM peak", night: "Night",
  };
  const WINDOW_NOUN = {
    daily_2025: "daily", am_peak: "AM-peak", midday: "midday", pm_peak: "PM-peak", night: "night-time",
  };
  const LAYERS = {
    gap: ["gap-fill", "gap-hit", "gap-line", "gap-oor", "gap-picks", "gap-pick-dots", "gap-pick-labels"],
    errors: ["err-dots"],
  };
  const PICK_LAYERS = ["gap-picks", "gap-pick-dots", "gap-pick-labels"];

  const OVERLAYS = { plans: ["gap-plans-casing", "gap-plans", "gap-plans-label"], mta: ["gap-mta-line", "gap-mta-pts"] };
  const MTA_COLOR = "#e24d8b";

  // Cell sizes (hexagon circumradius). 500 m is the main analysis; 250 m and 1 km come from the
  // hexagon-size experiment (scripts/run_grid.py, data/grids/), loaded the first time they are picked.
  const GRIDS = {
    250: { label: "250 m", web: "data/grids/r250/model/results/gap_web.json", hex: "data/grids/r250/hexgrid.geojson" },
    500: { label: "500 m", web: "data/model/results/gap_web.json", hex: "data/hexgrid.geojson" },
    1000: { label: "1 km", web: "data/grids/r1000/model/results/gap_web.json", hex: "data/grids/r1000/hexgrid.geojson" },
  };
  const MAIN_SIZE = "500";

  let map;
  let web = null;        // results of the grid on screen
  let grid = null;
  let mainWeb = null;    // the main grid's results: station errors and MTA projects come from here
  let shown = null;      // "gap" or "errors" while one is on screen
  let loadingSize = null;
  let threeD = true;
  const cache = {};
  const state = { mode: "need", need: "night", window: "daily_2025", showOor: true, plans: true, mta: false,
                  size: MAIN_SIZE };

  const n0 = UI.n0;

  // ---------- data ----------

  // One grid's results joined onto its hexagons (fetched once, then cached).
  async function fetchGrid(size) {
    if (!cache[size]) {
      const src = GRIDS[size];
      const get = (url) => fetch(url, { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(url); return r.json(); });
      const [w, g] = await Promise.all([get(src.web), get(src.hex)]);
      for (const f of g.features) {
        const c0 = f.properties.center;
        f.properties = { hex_id: f.properties.hex_id, borough: f.properties.borough,
          center: typeof c0 === "string" ? JSON.parse(c0) : c0, ...(w.hexes[f.properties.hex_id] || {}) };
      }
      // Pick numbers sit on a point at each picked hexagon's centre.
      const picks = {
        type: "FeatureCollection",
        features: g.features.filter((f) => f.properties.pk).map((f) => {
          const ring = f.geometry.type === "Polygon" ? f.geometry.coordinates[0] : f.geometry.coordinates[0][0];
          const pts = ring.slice(0, -1);
          const c = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
          return { type: "Feature", geometry: { type: "Point", coordinates: c }, properties: f.properties };
        }),
      };
      cache[size] = { web: w, grid: g, picks, factors: windowFactors(g) };
    }
    return cache[size];
  }

  // Each window's new riders as a share of daily new riders, over the candidate sites.
  function windowFactors(g) {
    const sum = (k) => g.features.reduce((s, f) => s + (f.properties.el === 1 ? f.properties[`o_${k}`] || 0 : 0), 0);
    const daily = sum("daily_2025") || 1;
    return Object.fromEntries(Object.keys(WINDOWS).map((k) => [k, sum(k) / daily]));
  }

  function oppBands() {
    const f = cache[state.size].factors[state.window] || 1;
    const limits = [];
    for (const x of OPP_LIMITS) {
      let v = x === Infinity ? Infinity : UI.nice(x * f);
      if (limits.length && v <= limits[limits.length - 1]) v = limits[limits.length - 1] * 1.5;
      limits.push(v);
    }
    return UI.bandsFrom(limits, UI.RAMP.teal);
  }

  async function setSize(size, el) {
    if (!cache[size]) {
      loadingSize = size;
      gapLegend(el);
    }
    try {
      const c = await fetchGrid(size);
      state.size = size;
      web = c.web;
      grid = c.grid;
    } catch {
      loadingSize = null;
      gapLegend(el, `${GRIDS[size].label} results not found. Run scripts/run_grid.py, then NYC_GRID=r${size} python scripts/export_web.py.`);
      return;
    }
    loadingSize = null;
    UI.hidePopup();
    map.getSource("gap-picks").setData(cache[size].picks);
    refresh();
    if (shown === "gap") { gapLegend(el); Story.refreshNotes(); }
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
    map.addSource("gap-picks", { type: "geojson", data: cache[MAIN_SIZE].picks });
    // Columns: colour and height both show the value. Hexagons with a station (no value in Where to
    // build) are left out of the columns; "gap-hit" covers every hexagon on the ground for hovering.
    map.addLayer({ id: "gap-fill", type: "fill-extrusion", source: "gap", filter: ["has", "v"], layout: { visibility: "none" },
      paint: { "fill-extrusion-color": UI.stepFill("v", NEED_BANDS.slice(1), UI.NONE, UI.NONE),
        "fill-extrusion-height": 0, "fill-extrusion-opacity": 0.92, "fill-extrusion-vertical-gradient": true } }, "subway-glow");
    map.addLayer({ id: "gap-hit", type: "fill", source: "gap", layout: { visibility: "none" },
      paint: { "fill-color": "#000", "fill-opacity": 0 } }, "subway-glow");
    map.addLayer({ id: "gap-line", type: "line", source: "gap", layout: { visibility: "none" },
      paint: { "line-color": "rgba(0,0,0,0.35)", "line-width": 0.4 } }, "subway-glow");
    map.addLayer({ id: "gap-oor", type: "line", source: "gap", filter: ["==", ["get", "oor"], 1],
      layout: { visibility: "none" },
      paint: { "line-color": "#f4f4f1", "line-width": 1, "line-dasharray": [1, 2], "line-opacity": 0.7 } });
    // Picked sites: a white outline on the hexagon and a numbered white bullet at its centre.
    map.addLayer({ id: "gap-picks", type: "line", source: "gap", filter: ["has", "pk"], layout: { visibility: "none" },
      paint: { "line-color": "#f4f4f1", "line-width": 2 } });

    await loadOverlays();

    map.addLayer({ id: "gap-pick-dots", type: "circle", source: "gap-picks", layout: { visibility: "none" },
      paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 9, 14, 13], "circle-color": "#f4f4f1",
        "circle-stroke-color": "#060911", "circle-stroke-width": 1.5 } });
    map.addLayer({ id: "gap-pick-labels", type: "symbol", source: "gap-picks",
      layout: { visibility: "none", "text-field": ["to-string", ["get", "pk"]],
        "text-size": ["interpolate", ["linear"], ["zoom"], 10, 11, 14, 14],
        "text-font": ["Noto Sans Bold"], "text-allow-overlap": true, "text-ignore-placement": true },
      paint: { "text-color": "#060911" } });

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
            10, ["max", 3, ["*", 0.03, ["sqrt", ["get", "actual"]]]],
            14, ["max", 5, ["*", 0.09, ["sqrt", ["get", "actual"]]]]],
          // errors run negative to positive, so step straight through the band edges
          "circle-color": ["step", ["get", "v"], ERR_BANDS[0].color,
            ...ERR_BANDS.slice(0, -1).flatMap((b, i) => [b.max, ERR_BANDS[i + 1].color])],
          "circle-stroke-color": "#0a0b0d", "circle-stroke-width": 1, "circle-opacity": 0.95,
        } });
      UI.onHover("err-dots", 65, (f) => {
        const p = f.properties;
        const pct = Math.round((p.pred / p.actual - 1) * 100);
        return {
          title: p.name,
          sub: "Held-out prediction, 2025 weekdays",
          lead: [`${pct > 0 ? "+" : ""}${pct}%`, pct > 20 ? "predicted too high" : pct < -20 ? "predicted too low" : "about right"],
          rows: [["Actual weekday entries", n0(p.actual)], ["Predicted", n0(p.pred)]],
        };
      });
    }

    UI.onHover("gap-fill", 21, (f) => hexPopup(f.properties));
    UI.onHover("gap-hit", 20, (f) => hexPopup(f.properties));
    UI.onHover("gap-pick-dots", 60, (f) => hexPopup(f.properties));
  }

  // Planned lines and the MTA's 2045 expansion candidates, drawn over the hexagons.
  async function loadOverlays() {
    const get = (url) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [plans, mta] = await Promise.all([get("data/proposals.geojson"), get("data/model/published/mta_2045_projects.geojson")]);
    if (mta && mainWeb.mta_projects) {
      for (const f of mta.features) f.properties = { ...f.properties, ...(mainWeb.mta_projects[f.properties.project] || {}) };
      map.addSource("mta", { type: "geojson", data: mta });
      map.addLayer({ id: "gap-mta-line", type: "line", source: "mta",
        filter: ["in", ["geometry-type"], ["literal", ["LineString", "MultiLineString"]]],
        layout: { visibility: "none", "line-cap": "round" },
        // a wide translucent band under the planned-line dashes (several projects follow those alignments)
        paint: { "line-color": MTA_COLOR, "line-width": ["interpolate", ["linear"], ["zoom"], 10, 8, 14, 18],
          "line-opacity": 0.5, "line-blur": 1 } }, "gap-picks");
      map.addLayer({ id: "gap-mta-pts", type: "circle", source: "mta",
        filter: ["in", ["geometry-type"], ["literal", ["Point", "MultiPoint"]]],
        layout: { visibility: "none" },
        paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 6, 14, 10], "circle-color": MTA_COLOR,
          "circle-stroke-color": "#0a0b0d", "circle-stroke-width": 1.5 } });
      const mtaPopup = (f) => {
        const p = f.properties;
        const pct = (x) => (x == null ? "–" : `${UI.ordinal(Math.round(x * 100))} percentile`);
        return {
          title: p.project,
          sub: "MTA 2045 expansion candidate",
          lead: [n0(p.riders), "daily riders in 2045, MTA forecast"],
          rows: [
            ["New riders, MTA forecast", n0(p.new)],
            ["Riders from equity areas", p.equity == null ? "–" : `${Math.round(p.equity * 100)}%`],
            ["Our need here (night)", pct(p.need)],
            ["Our opportunity here", p.opp == null ? "already served" : pct(p.opp)],
            ["Our best site here", p.best == null ? "–" : `${n0(p.best)} new riders`],
            ["Of our top 50 sites", n0(p.top50)],
          ],
          notes: [`Source: MTA 20-Year Needs Assessment, Comparative Evaluation, p. ${p.page}.`],
        };
      };
      UI.onHover("gap-mta-pts", 90, mtaPopup);
      UI.onHover("gap-mta-line", 80, mtaPopup);
    }
    if (plans) {
      map.addSource("plans", { type: "geojson", data: plans });
      // White dashes on a dark casing read over every fill colour.
      map.addLayer({ id: "gap-plans-casing", type: "line", source: "plans", layout: { visibility: "none", "line-cap": "round" },
        paint: { "line-color": "#0a0b0d", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 5, 14, 8], "line-opacity": 0.8 } }, "gap-picks");
      map.addLayer({ id: "gap-plans", type: "line", source: "plans", layout: { visibility: "none", "line-cap": "butt" },
        paint: { "line-color": "#f4f4f1", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2.5, 14, 4.5],
          "line-dasharray": [2, 1.4] } }, "gap-picks");
      map.addLayer({ id: "gap-plans-label", type: "symbol", source: "plans",
        layout: { visibility: "none", "symbol-placement": "line", "text-field": ["get", "name"], "text-size": 12,
          "text-font": ["Noto Sans Bold"] },
        paint: { "text-color": "#f4f4f1", "text-halo-color": "#0a0b0d", "text-halo-width": 2 } });
      // Planned lines rank above the MTA band: several MTA projects follow the same alignment.
      UI.onHover("gap-plans", 85, (f) => {
        const p = f.properties;
        return {
          title: p.name,
          sub: "Planned line",
          notes: ["Our top 20 sites are 3.1 times as likely as chance to lie within 800 m of a planned line.",
            p.source ? `Source: ${String(p.source).replace(/^https?:\/\//, "").replace(/\/$/, "")}` : ""].filter(Boolean),
        };
      });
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
    for (const f of grid.features) {
      const v = value(f.properties);
      if (v == null) delete f.properties.v; else f.properties.v = v;
    }
    return grid;
  }

  // Column height in meters: need per km² capped at 40,000; new riders against the top band of
  // the current window, so every window rises to a similar height.
  function heightExpr() {
    if (!threeD) return 0;
    if (state.mode === "need") return ["*", ["min", ["max", ["get", "v"], 0], 40000], 0.06];
    const top = oppBands()[3].max;
    return ["*", ["/", ["min", ["max", ["get", "v"], 0], top * 1.4], top], 2200];
  }

  function refresh() {
    map.getSource("gap").setData(withValues());
    const opp = state.mode === "opportunity";
    map.setPaintProperty("gap-fill", "fill-extrusion-color", opp
      ? ["case", ["==", ["get", "v"], -0.5], UI.NOT_RANKED, UI.stepFill("v", oppBands())]
      : UI.stepFill("v", NEED_BANDS.slice(1), UI.NONE, UI.NONE));
    map.setPaintProperty("gap-fill", "fill-extrusion-height", heightExpr());
    if (shown === "gap") {
      map.setLayoutProperty("gap-oor", "visibility", opp && state.showOor ? "visible" : "none");
      PICK_LAYERS.forEach((id) => map.setLayoutProperty(id, "visibility", opp ? "visible" : "none"));
    }
  }

  // ---------- popups ----------

  function hexPopup(p) {
    const size = GRIDS[state.size].label;
    const name = state.size === MAIN_SIZE ? Views.nta(p.hex_id) : null;
    const c = { title: name || p.borough || "Hexagon", sub: `${name ? `${p.borough}, ` : ""}${size} hexagon${p.pk ? `, site #${p.pk} picked` : ""}`, rows: [], notes: [] };
    if (state.mode === "need") {
      const night = state.need === "night";
      c.lead = [n0(night ? p.un : p.ud), night ? "residents beyond an easy walk" : "people beyond an easy walk by day"];
      c.rows.push(["Per km²", n0(night ? p.nn : p.nd)], [night ? "By day" : "At night", n0(night ? p.ud : p.un)]);
      if (p.el == null) c.notes.push("This hexagon has a subway station.");
      return c;
    }
    if (p.el == null) return { ...c, notes: ["Has a subway station already, so it is not a candidate."] };
    if (p.el === 0) return { ...c, notes: ["Not ranked: park, airport, cemetery or Staten Island."] };
    const w = state.window;
    c.lead = [n0(p[`o_${w}`]), `new ${WINDOW_NOUN[w]} riders`];
    c.rows.push(["Predicted daily riders", `${n0(p.p_daily_2025)}`]);
    if (p.lo != null) c.rows.push(["90% range", `${n0(p.lo)}–${n0(p.hi)}`]);
    for (const [k, lab] of Object.entries(WINDOWS)) if (k !== w) c.rows.push([`New riders, ${lab.toLowerCase()}`, n0(p[`o_${k}`])]);
    c.rows.push(["Residents beyond a walk", n0(p.un)]);
    if (p.pk) c.notes.push(`Picked #${p.pk} when choosing ten sites one at a time, each counting only riders the earlier picks don't already serve.`);
    if (p.oor === 1) c.notes.push("Caution: outside the range of the stations the model was trained on.");
    return c;
  }

  // ---------- legends ----------

  const SIZE_OPTIONS = () => Object.entries(GRIDS).map(([k, g]) => [k, loadingSize === k ? "Loading…" : g.label]);

  function overlayToggles() {
    return `<div class="symbols">
      ${UI.toggle("overlay", "plans", state.plans, "Planned lines: IBX, Second Ave Phase 2, Utica Ave", `<span class="sym dash"></span>`)}
      ${UI.toggle("overlay", "mta", state.mta, "MTA 2045 expansion candidates", `<span class="sym band-mta"></span>`)}
    </div>`;
  }

  function gapLegend(el, error = "") {
    if (!web) {
      el.innerHTML = UI.card({ title: "Transit gaps", body: UI.message("Model results not found.", "Run <code>python scripts/export_web.py</code>.") });
      return;
    }
    const props = grid.features.map((f) => f.properties);
    const opp = state.mode === "opportunity";
    const other = state.size !== MAIN_SIZE;
    const sizeSeg = `<div class="control-label">Hexagon size</div>${UI.seg("size", SIZE_OPTIONS(), state.size, "Hexagon size")}`;
    const sizeNote = other ? `<p><b>${GRIDS[state.size].label} cells</b> (${n0(grid.features.length)}) come from the hexagon-size experiment: the whole pipeline rebuilt on this cell size. The main analysis uses 500 m; 90% ranges and out-of-range flags exist only there.</p>` : "";
    let html;
    if (opp) {
      const bands = oppBands();
      const vals = props.map((p) => p.v).filter((v) => v != null && v >= 0);
      const f = cache[state.size].factors[state.window];
      const best = props.filter((p) => p.el === 1 && p.v != null).sort((a, b) => b.v - a.v)[0];
      const topPick = best && { o: best.v, name: (state.size === MAIN_SIZE && Views.nta(best.hex_id)) || best.borough };
      html = UI.card({
        title: "Where would a new station add the most riders?",
        stat: topPick ? [UI.n0(topPick.o), `new ${WINDOW_NOUN[state.window]} riders at the best site, ${topPick.name}.`] : null,
        controls: UI.seg("window", Object.entries(WINDOWS), state.window, "Time window") + sizeSeg,
        body: UI.bands(bands, UI.shares(vals, bands), { caption: `New ${WINDOW_NOUN[state.window]} riders a station here would add`, shareLabel: "of candidate sites" })
          + `<div class="symbols">
            <div class="sym-row"><span class="sym pick">1</span>The ten sites picked one at a time</div>
            ${other ? "" : UI.toggle("oor", "1", state.showOor, "Outside the range of the training stations", `<span class="sym dotted"></span>`)}
            <div class="sym-row"><i class="sw" style="background:${UI.NOT_RANKED}"></i>Not ranked (parks, airports, Staten Island)</div>
            <div class="sym-row"><i class="sw" style="background:transparent;border:1px solid var(--rule)"></i>Clear: has a station already</div>
          </div>` + overlayToggles(),
        takeaway: "Picking sites one at a time, each counting only riders the earlier ones don't already serve, lands on known transit deserts. Our top 20 are <b>3.1 times</b> as likely as chance to lie within 800 m of a line that is already planned.",
        more: `<p>New riders = predicted riders of a station at the hexagon's centre × the share of its 800 m walk area not already near rail. Model: ${UI.esc(web.model)}, with a held-out R² of 0.65 (log ridership) on neighborhoods it never saw and 0.55 on whole unseen boroughs.</p>
          ${state.window !== "daily_2025" ? `<p>The ${WINDOWS[state.window]} window carries ${Math.round(f * 100)}% of daily new riders, so its colour breaks are scaled by that much. Colours show where within this window; compare windows by the numbers.</p>` : ""}
          <p>Back-test: predicted as if new, the Second Avenue Subway's three stations come out 15% low.</p>${sizeNote}`,
      });
    } else {
      const night = state.need === "night";
      const vals = props.map((p) => p.v);
      const total = props.reduce((s, p) => s + ((night ? p.un : p.ud) || 0), 0);
      html = UI.card({
        title: "Who lives or works beyond an easy walk?",
        stat: [UI.big(total), night ? "residents live beyond an easy walk to the subway." : "people spend the day beyond an easy walk to the subway."],
        controls: UI.seg("need", [["night", "Night: residents"], ["day", "Day: everyone there"]], state.need, "Time of day") + sizeSeg,
        body: UI.bands(NEED_BANDS, UI.shares(vals, NEED_BANDS), { caption: `Underserved ${night ? "residents" : "people"} per km²` })
          + overlayToggles(),
        takeaway: `This is the Transit Gap Score from our proposal: ${night ? "residents" : "workers, students and half the residents"}, weighted by how far they are from an entrance. Taller, brighter columns are bigger gaps.`,
        more: `<p>Each person counts 0 within ${web.near_m} m of a subway entrance and fully from ${web.far_m} m, rising in between. ${night
          ? "Night counts residents." : `Day counts workers + students + ${web.a} × residents.`} This is the Transit Gap Score from our proposal.</p>${sizeNote}`,
      });
    }
    el.innerHTML = html + (error ? UI.message("", error) : "");
    el.querySelectorAll("[data-size]").forEach((b) => (b.onclick = () => { Story.pause(); if (!loadingSize) setSize(b.dataset.size, el); }));
    el.querySelectorAll("[data-need]").forEach((b) => (b.onclick = () => { Story.pause(); state.need = b.dataset.need; refresh(); gapLegend(el); Story.refreshNotes(); }));
    el.querySelectorAll("[data-window]").forEach((b) => (b.onclick = () => { Story.pause(); state.window = b.dataset.window; refresh(); gapLegend(el); Story.refreshNotes(); }));
    el.querySelectorAll("[data-overlay]").forEach((cb) => (cb.onchange = () => {
      state[cb.dataset.overlay] = cb.checked;
      showOverlays(true);
    }));
    const oor = el.querySelector("[data-oor]");
    if (oor) oor.onchange = () => { state.showOor = oor.checked; refresh(); };
  }

  function errorsLegend(el) {
    if (!mainWeb || !mainWeb.stations) {
      el.innerHTML = UI.card({ title: "Where is the model wrong?", body: UI.message("Held-out predictions not found.", "Run <code>python scripts/export_web.py</code>.") });
      return;
    }
    const errs = mainWeb.stations.map(([, , , a, p]) => p / a - 1);
    const med = errs.map(Math.abs).sort((a, b) => a - b)[Math.floor(errs.length / 2)];
    el.innerHTML = UI.card({
      title: "Where is the model wrong?",
      stat: [`${Math.round(med * 100)}%`, "is how far off the typical station is, predicted by a model that never saw its neighborhood."],
      body: UI.bands(ERR_BANDS, UI.shares(errs, ERR_BANDS), { caption: "Prediction against real 2025 weekday entries", shareLabel: "of stations" })
        + `<div class="symbols"><div class="sym-row"><span class="sym ring" style="border-width:1px"></span>Circle size: weekday entries</div></div>`,
      takeaway: "Big transfer hubs come out too low: their crowds come from the trains, which the model is not allowed to see. The Rockaways come out too high: they were closed for months in 2025.",
      more: `<p>Each station is predicted by a model that never saw its neighborhood (${UI.esc(mainWeb.model)}, five folds held out by neighborhood). Held-out R² 0.65 on neighborhoods, 0.55 on whole boroughs.</p>
        <p>The model sees where a station sits in the network but not its service level, so transfer hubs, whose crowds come from the trains, are under-predicted.</p>`,
    });
  }

  // ---------- callouts ----------

  function notes(name) {
    if (!web) return [];
    if (name === "errors" && mainWeb.stations) {
      const st = mainWeb.stations.map(([n, lon, lat, a, p]) => ({ n, at: [lon, lat], a, e: p / a - 1 }));
      const hub = st.filter((x) => x.e < -0.3).sort((x, y) => y.a - x.a)[0];
      const rock = st.filter((x) => x.at[1] < 40.61 && x.at[0] > -73.96).sort((x, y) => y.e - x.e)[0];
      return [hub && { at: hub.at, title: hub.n, num: `${Math.round(hub.e * 100)}%`, text: "a hub, predicted too low" },
        rock && { at: rock.at, title: rock.n, num: `+${Math.round(rock.e * 100)}%`, text: "the Rockaways, closed for months" }].filter(Boolean);
    }
    if (name !== "gap") return [];
    const props = grid.features.map((f) => f.properties);
    const place = (p) => (state.size === MAIN_SIZE && Views.nta(p.hex_id)) || p.borough;
    if (state.mode === "need") {
      const k = state.need === "night" ? "un" : "ud";
      const seen = new Set();
      return props.filter((p) => p[k] != null).sort((a, b) => b[k] - a[k])
        .filter((p) => { const n = place(p); if (seen.has(n)) return false; seen.add(n); return true; }).slice(0, 2)
        .map((p) => ({ at: p.center, title: place(p), num: UI.short(p[k]), text: state.need === "night" ? "residents beyond an easy walk" : "people beyond an easy walk by day" }));
    }
    return props.filter((p) => p.pk && p.pk <= 3).sort((a, b) => a.pk - b.pk)
      .map((p) => ({ at: p.center, title: `${p.pk}. ${place(p)}`, num: UI.short(p[`o_${state.window}`]), text: `new ${WINDOW_NOUN[state.window]} riders` }));
  }

  // Where to fly for each picked site, for the tour: the picks in order.
  function picks() {
    return grid ? grid.features.map((f) => f.properties).filter((p) => p.pk).sort((a, b) => a.pk - b.pk).map((p) => p.center) : [];
  }

  return {
    picks,
    views: Object.keys(LAYERS),
    async init(mapInstance) {
      map = mapInstance;
      await load();
    },
    set3D(on) {
      threeD = on;
      if (web && map.getLayer("gap-fill")) map.setPaintProperty("gap-fill", "fill-extrusion-height", heightExpr());
    },
    notes(name) { return notes(name); },
    setMode(mode) {
      state.mode = mode;
      if (web && map.getSource("gap")) refresh();
    },
    show(name) {
      shown = Object.keys(LAYERS).includes(name) ? name : null;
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

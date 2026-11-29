// Model-result views (data/model/results/gap_web.json, scripts/export_web.py):
//  - gap:    the Transit Gap Score. "Need" colors every hexagon by people who live or work
//            beyond a comfortable walk to the subway (night = residents, day = workers +
//            students + a x residents). "Opportunity" colors candidate sites by the new riders
//            a station would add, per time window. Stations picked one at a time are numbered;
//            sites outside the range of the training stations are dotted.
//  - errors: each station's held-out prediction (its whole neighborhood unseen in training)
//            against its real weekday entries.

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

  let map;
  let popup;
  let web = null;
  let grid = null;
  const state = { mode: "need", need: "night", window: "daily_2025", showOor: true };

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

  async function load() {
    try {
      const [w, g] = await Promise.all([
        fetch("data/model/results/gap_web.json", { cache: "no-store" }).then((r) => { if (!r.ok) throw 0; return r.json(); }),
        fetch("data/hexgrid.geojson", { cache: "no-store" }).then((r) => r.json()),
      ]);
      web = w;
      grid = g;
    } catch {
      return;
    }
    for (const f of grid.features) {
      f.properties = { hex_id: f.properties.hex_id, ...(web.hexes[f.properties.hex_id] || {}) };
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

    if (web.stations) {
      map.addSource("err", { type: "geojson", data: {
        type: "FeatureCollection",
        features: web.stations.map(([name, lon, lat, actual, pred]) => ({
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

    map.on("mousemove", "gap-fill", (e) => hexPopup(e));
    map.on("mouseleave", "gap-fill", () => popup.remove());
    map.on("mousemove", "err-dots", (e) => {
      const p = e.features[0].properties;
      const pct = Math.round((p.pred / p.actual - 1) * 100);
      showPopup(e.lngLat, p.name, [["Actual weekday entries", n0(p.actual)], ["Held-out prediction", n0(p.pred)],
        ["Error", `${pct > 0 ? "+" : ""}${pct}%`]]);
    });
    map.on("mouseleave", "err-dots", () => popup.remove());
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
    showPopup(e.lngLat, `Hexagon ${p.hex_id}`, rows);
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
    el.innerHTML = `<div class="legend-title">Transit gaps</div>
      <div class="seg">${[["need", "Need"], ["opportunity", "Opportunity"]].map(([k, v]) =>
        `<button type="button" data-mode="${k}" class="${k === state.mode ? "active" : ""}">${v}</button>`).join("")}</div>
      ${opp
        ? `<div class="seg">${Object.entries(WINDOWS).map(([k, v]) =>
            `<button type="button" data-window="${k}" class="${k === state.window ? "active" : ""}">${v}</button>`).join("")}</div>`
        : `<div class="seg">${[["night", "Night"], ["day", "Day"]].map(([k, v]) =>
            `<button type="button" data-need="${k}" class="${k === state.need ? "active" : ""}">${v}</button>`).join("")}</div>`}
      ${bandRows(bands, shares(vals.filter((v) => v != null), bands))}
      ${opp ? `<label class="legend-band"><input type="checkbox" data-oor ${state.showOor ? "checked" : ""} />
          <span>dotted: outside the training range</span></label>` : ""}
      <div class="legend-band"><i style="background:none;border:2px solid #ff3b3b"></i><span>stations picked one at a time (numbered)</span></div>
      <div class="legend-note">${opp
        ? `New riders a station at the hexagon center would add (${WINDOWS[state.window].toLowerCase()} entries,
           model ${web.model}): predicted riders × share of its 800 m walk area not already near rail. Grey = not ranked
           (parks, airports, Staten Island); clear = has a station. Share of candidate sites.`
        : `People per km² ${state.need === "night" ? "living" : "living or working"} beyond a comfortable walk to a
           subway entrance (0 within ${web.near_m} m, full weight from ${web.far_m} m). ${state.need === "night"
             ? "Night = residents." : `Day = workers + students + ${web.a} × residents.`}
           ${n0(total)} people underserved. Share of hexagons.`}</div>`;
    el.querySelectorAll("[data-mode]").forEach((b) => (b.onclick = () => { state.mode = b.dataset.mode; refresh(); gapLegend(el); }));
    el.querySelectorAll("[data-need]").forEach((b) => (b.onclick = () => { state.need = b.dataset.need; refresh(); gapLegend(el); }));
    el.querySelectorAll("[data-window]").forEach((b) => (b.onclick = () => { state.window = b.dataset.window; refresh(); gapLegend(el); }));
    const oor = el.querySelector("[data-oor]");
    if (oor) oor.onchange = () => { state.showOor = oor.checked; refresh(); };
  }

  function errorsLegend(el) {
    if (!web || !web.stations) {
      el.innerHTML = `<b>Held-out predictions not found.</b><br>Run <code>python scripts/export_web.py</code>.`;
      return;
    }
    const errs = web.stations.map(([, , , a, p]) => p / a - 1);
    const med = errs.map(Math.abs).sort((a, b) => a - b)[Math.floor(errs.length / 2)];
    el.innerHTML = `<div class="legend-title">Where the model is wrong</div>
      ${bandRows(ERR_BANDS, shares(errs, ERR_BANDS))}
      <div class="legend-note">Each station's prediction from a model that never saw its neighborhood
        (${web.model}), against its real 2025 weekday entries. Circle size = entries. Typical miss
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
    },
    renderLegend(name, el) {
      (name === "gap" ? gapLegend : errorsLegend)(el);
    },
  };
})();

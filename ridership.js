// "Ridership by hour" view: subway entries at each station complex in each clock hour,
// averaged over the last 6 months. Each station is a circle whose area is proportional to
// its entries in the selected hour; a day-type switch, an hour slider, a clickable citywide
// chart and a play button step through the day.
// Ridership is counted at stations, so it is drawn at stations, not spread over hexagons
// or smoothed into a heatmap (which would suggest coverage where there is no station).
// Data: data/ridership/hourly_web.json (scripts/features_ridership_hourly.py).

const Ridership = (() => {
  const RAMP = UI.RAMP.amber;   // same family as people per km²
  const GRADIENT = RAMP;
  const DAY_TYPES = { weekday: "Weekday", saturday: "Saturday", sunday: "Sunday" };
  const LAYERS = ["ridership-circles"];
  // Circle radius = sqrt(entries per hour) × this factor, which grows with zoom.
  const SCALE_STOPS = [[10, 0.2], [12, 0.33], [14, 0.6], [16, 1.2]];

  let map;
  let rides = null;   // hourly_web.json, plus byId
  let norm = 1;       // entries per hour at the top of the color scale
  const state = { day: "weekday", hour: 8, playing: null };

  const fmtHour = (h) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 || h === 24 ? " am" : " pm"}`;
  const hourLabel = (h) => `${fmtHour(h)}–${fmtHour(h + 1)}`;
  const n0 = UI.n0;

  function scaleAt(zoom) {
    if (zoom <= SCALE_STOPS[0][0]) return SCALE_STOPS[0][1];
    for (let i = 1; i < SCALE_STOPS.length; i++) {
      const [z1, s1] = SCALE_STOPS[i];
      const [z0, s0] = SCALE_STOPS[i - 1];
      if (zoom <= z1) return s0 + ((zoom - z0) / (z1 - z0)) * (s1 - s0);
    }
    return SCALE_STOPS[SCALE_STOPS.length - 1][1];
  }

  // 24 bars with the selected hour in white and an hour axis underneath. Returns an SVG string.
  function bars(values, hour, { w = 300, h = 64, clickable = false, axis = true } = {}) {
    const max = Math.max(...values, 1);
    const bw = w / 24;
    const ax = axis ? 14 : 0;
    const plot = h - ax;
    const ticks = axis ? [[0, "12a"], [6, "6a"], [12, "12p"], [18, "6p"], [23, "11p"]].map(([i, t]) =>
      `<text x="${i * bw + bw / 2}" y="${h - 2}" text-anchor="middle">${t}</text>`).join("") : "";
    return `<svg class="hour-bars" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img"
      aria-label="Entries by hour of the day">${values.map((v, i) => {
      const bh = Math.max(1, (v / max) * (plot - 2));
      return `<rect ${clickable ? `data-hour="${i}"` : ""} x="${i * bw + 1}" y="${plot - bh}" width="${bw - 2}" height="${bh}"
        rx="1.5" fill="${i === hour ? "#f4f4f1" : "#55555c"}"><title>${hourLabel(i)}: ${n0(v)}</title></rect>`;
    }).join("")}${clickable ? values.map((_, i) =>
      `<rect data-hour="${i}" x="${i * bw}" y="0" width="${bw}" height="${plot}" fill="transparent"><title>${hourLabel(i)}: ${n0(values[i])}</title></rect>`).join("") : ""}${ticks}</svg>`;
  }

  function features() {
    return {
      type: "FeatureCollection",
      features: rides.complexes.map((c) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates: [c.lon, c.lat] },
        properties: { id: c.id, v: c[state.day][state.hour] },
      })),
    };
  }

  async function load() {
    try {
      const r = await fetch("data/ridership/hourly_web.json", { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      rides = await r.json();
    } catch {
      return;
    }
    rides.byId = new Map(rides.complexes.map((c) => [c.id, c]));
    // Color saturates at the 99th percentile of all weekday station-hours (rush hour at big hubs).
    const all = rides.complexes.flatMap((c) => c.weekday).filter((x) => x > 0).sort((a, b) => a - b);
    norm = all[Math.floor(all.length * 0.99)] || 1;

    const stops = RAMP.flatMap((c, i) => [i / (RAMP.length - 1), c]);
    map.addSource("ridership-hourly", { type: "geojson", data: features() });
    map.addLayer({
      id: "ridership-circles", type: "circle", source: "ridership-hourly",
      layout: { visibility: "none", "circle-sort-key": ["-", 0, ["get", "v"]] },   // small circles on top
      paint: {
        // ["zoom"] may only appear at the top level, so interpolate between per-zoom size formulas.
        "circle-radius": ["interpolate", ["linear"], ["zoom"],
          ...SCALE_STOPS.flatMap(([z, k]) => [z, ["max", 2, ["*", ["sqrt", ["get", "v"]], k]]])],
        "circle-color": ["interpolate", ["linear"], ["min", 1, ["sqrt", ["/", ["get", "v"], norm]]], ...stops],
        "circle-opacity": 0.88,
        "circle-stroke-color": "#0a0b0d",
        "circle-stroke-width": 0.8,
      },
    }, "subway-station-labels");

    UI.onHover("ridership-circles", 65, (f) => {
      const c = rides.byId.get(f.properties.id);
      const day = c[state.day];
      const chart = document.createElement("div");
      chart.innerHTML = bars(day, state.hour, { w: 240, h: 50 });
      return {
        title: c.name,
        sub: `${DAY_TYPES[state.day]}, ${hourLabel(state.hour)}`,
        lead: [n0(day[state.hour]), "entries in this hour"],
        rows: [[`${DAY_TYPES[state.day]} total`, `${n0(day.reduce((s, x) => s + x, 0))} entries`]],
        after: chart.firstChild,
      };
    });
    // Keep the size key in the legend true to the circles on screen.
    map.on("zoomend", () => {
      const el = document.getElementById("legend");
      if (map.getLayoutProperty("ridership-circles", "visibility") === "visible" && el.querySelector("[data-sizes]")) {
        el.querySelector("[data-sizes]").innerHTML = sizeKey();
      }
    });
  }

  // ---------- Legend + controls ----------

  function sizeKey() {
    const k = scaleAt(map.getZoom());
    return [100, 1000, 5000, 10000].map((v) => {
      const r = Math.max(2, Math.sqrt(v) * k);
      return `<span class="size-key"><svg width="${2 * r + 2}" height="${2 * r + 2}" aria-hidden="true">
        <circle cx="${r + 1}" cy="${r + 1}" r="${r}" fill="none" stroke="#bdbdb8" stroke-width="1"/></svg>
        ${v.toLocaleString("en-US")}</span>`;
    }).join("");
  }

  function setHour(h, el) {
    state.hour = ((h % 24) + 24) % 24;
    map.getSource("ridership-hourly").setData(features());
    if (el) update(el);
  }

  function stopPlay(el) {
    const was = state.playing;
    clearInterval(state.playing);
    state.playing = null;
    const b = el && el.querySelector("[data-play]");
    if (b) { b.textContent = "▶ Play"; b.setAttribute("aria-pressed", "false"); }
    if (was && Views.current === "ridership") Story.refreshNotes();
  }

  // Callouts: the busiest station in the chosen hour, and the busiest outside Manhattan.
  function notes() {
    if (!rides || state.playing) return [];
    const at = (c) => [c.lon, c.lat];
    const sorted = rides.complexes.slice().sort((a, b) => b[state.day][state.hour] - a[state.day][state.hour]);
    const outside = sorted.find((c) => c.lon > -73.93 || c.lat < 40.70);
    return [sorted[0], outside].filter(Boolean).map((c) => ({
      at: at(c), title: c.name, num: UI.short(c[state.day][state.hour]), text: `entries, ${hourLabel(state.hour)}`,
    }));
  }

  function renderLegend(el) {
    if (!rides) {
      el.innerHTML = UI.card({ title: "When and where do people ride?",
        body: UI.message("Hourly ridership not found.", "Run <code>python scripts/features_ridership_hourly.py</code>.") });
      return;
    }
    el.innerHTML = UI.card({
      title: "When and where do people ride?",
      stat: ["<span data-stat></span>", "<span data-stat-label></span>"],
      controls: UI.seg("day", Object.entries(DAY_TYPES), state.day, "Day type")
        + `<div class="hour-head"><b data-hour-label></b><span data-hour-total></span></div>
        <div data-bars></div>
        <div class="slider-row">
          <button type="button" class="play" data-play aria-pressed="false">▶ Play</button>
          <input type="range" min="0" max="23" step="1" data-slider aria-label="Hour of day" />
        </div>`,
      body: `<div class="scale-caption">Circle area: entries at the station in that hour</div>
        <div class="size-keys" data-sizes>${sizeKey()}</div>
        ${UI.ramp(GRADIENT, ["few", `${n0(norm)}+ an hour`])}`,
      takeaway: `<span data-take></span> Press Play to watch the morning and evening rush.`,
      more: `<p>Mean entries at each station complex in each clock hour, ${UI.esc(rides.period)}: ${rides.days.weekday} weekdays,
        ${rides.days.saturday} Saturdays and ${rides.days.sunday} Sundays.</p><p>Source: ${UI.esc(rides.source)}.</p>
        <p>These weekday totals are what the model is trained to predict.</p>`,
    });
    el.querySelectorAll("[data-day]").forEach((b) => (b.onclick = () => {
      Story.pause();
      state.day = b.dataset.day;
      setHour(state.hour, el);
      Story.refreshNotes();
    }));
    el.querySelector("[data-slider]").oninput = (e) => {
      Story.pause();
      stopPlay(el);
      setHour(+e.target.value, el);
      Story.refreshNotes();
    };
    el.querySelector("[data-play]").onclick = () => {
      if (state.playing) return stopPlay(el);
      Story.pause();
      startPlay(el);
    };
    update(el);
  }

  function startPlay(el, ms = 800) {
    const b = el.querySelector("[data-play]");
    if (b) { b.textContent = "❚❚ Pause"; b.setAttribute("aria-pressed", "true"); }
    Story.clearNotes();
    state.playing = setInterval(() => setHour(state.hour + 1, el), ms);
  }

  // For the tour: run the day from a given hour without pausing the tour.
  function tourPlay(hour, ms) {
    const el = document.getElementById("legend");
    if (!rides || !el.querySelector("[data-play]")) return;
    clearInterval(state.playing);
    state.playing = null;
    setHour(hour, el);
    startPlay(el, ms);
  }

  function update(el) {
    const city = rides.citywide[state.day];
    const total = city.reduce((s, x) => s + x, 0);
    el.querySelectorAll("[data-day]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.day === state.day)));
    el.querySelector("[data-hour-label]").textContent = `${DAY_TYPES[state.day]}, ${hourLabel(state.hour)}`;
    el.querySelector("[data-hour-total]").textContent = `${n0(city[state.hour])} entries`;
    el.querySelector("[data-take]").innerHTML =
      `This hour carries <b>${Math.round((city[state.hour] / total) * 100)}%</b> of ${state.day === "weekday" ? "a weekday" : `a ${DAY_TYPES[state.day]}`}'s ${UI.big(total)} entries.`;
    el.querySelector("[data-slider]").value = state.hour;
    const box = el.querySelector("[data-bars]");
    box.innerHTML = bars(city, state.hour, { clickable: true });
    box.querySelectorAll("rect[data-hour]").forEach((r) => (r.onclick = () => {
      Story.pause();
      stopPlay(el);
      setHour(+r.dataset.hour, el);
      Story.refreshNotes();
    }));
    el.querySelector("[data-stat]").textContent = n0(city[state.hour]);
    el.querySelector("[data-stat-label]").textContent = `entries across the city on ${state.day === "weekday" ? "weekdays" : `${DAY_TYPES[state.day]}s`}, ${hourLabel(state.hour)}.`;
  }

  return {
    async init(mapInstance) {
      map = mapInstance;
      await load();
    },
    show(name) {
      const on = name === "ridership";
      LAYERS.forEach((id) => map.getLayer(id) && map.setLayoutProperty(id, "visibility", on ? "visible" : "none"));
      if (!on) stopPlay(document.getElementById("legend"));
    },
    renderLegend,
    notes,
    tourPlay,
    stop: () => stopPlay(document.getElementById("legend")),
  };
})();

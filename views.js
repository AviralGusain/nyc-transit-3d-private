// The story as a line of stops (the rail), view switching, the camera, keyboard and URL, and the
// keys for the views drawn from the hexagon grid: the 3D city, night lights, the hex grid, distance
// to the subway (straight line and walking) and people per km² (residents, workers, students, or the
// daytime mix). Ridership by hour is in ridership.js; Transit need, Where to build and Model error
// are in gaps.js.
// Data: scripts/build_hexgrid.py, scripts/gee_ntl.py and data/features/*.csv.

const Views = (() => {
  const NYC_BOUNDS = [[-74.26, 40.49], [-73.70, 40.92]];
  const NTL_RAMP = ["#000000", "#1a0b3d", "#5c1a6b", "#b8326b", "#f0703a", "#fbc54a", "#fff7d6"];

  // Each stop on the rail shows one view (and, for the two gap stops, one mode of it).
  const STOPS = {
    city: { view: "city" },
    people: { view: "population" },
    access: { view: "walk" },
    ridership: { view: "ridership" },
    need: { view: "gap", gap: "need" },
    build: { view: "gap", gap: "opportunity" },
    errors: { view: "errors" },
    night: { view: "night" },
    hex: { view: "hex" },
  };
  const STORY = ["city", "people", "access", "ridership", "need", "build", "errors"];

  // Straight-line or walking distance to the subway, in meters.
  const DIST_BANDS = UI.bandsFrom([400, 800, 1600, 3200, Infinity], UI.RAMP.blue,
    { first: "under 400", unit: " m" });
  // People per km² of land: one scale for residents, workers, students and the daytime mix, so
  // switching between them compares like with like. Transit need (gaps.js) uses the same colours.
  const POP_BANDS = [{ max: 0, color: UI.NONE, label: "nobody" },
    ...UI.bandsFrom([1000, 5000, 10000, 20000, 40000, 80000, Infinity], UI.RAMP.amber)];
  const PEOPLE = {
    residents: { label: "Residents", noun: "residents", src: "2020 Census, by block" },
    workers: { label: "Workers", noun: "jobs", src: "LODES 2021, by workplace" },
    students: { label: "Students", noun: "students", src: "NCES CCD 2023-24, PSS 2021-22 and IPEDS fall 2023, counted at the school" },
    daytime: { label: "Daytime", noun: "people by day", src: "workers + students + a × residents" },
  };
  const SCHOOL_KINDS = { public: "Public school", charter: "Charter school", private: "Private school", college: "College" };
  const people = { mode: "residents", a: 0.5 };   // a: share of residents assumed to stay near home by day
  let grid = null;

  let map;
  let ready = false;
  let current = null;        // the view on screen
  let stop = null;           // the stop on the rail
  let ntlMeta = null;        // null until loaded; false if not generated yet
  let hasHexNtl = false;
  const stats = {};          // per view: { median, shares }

  const VIEW_LAYERS = {
    city: ["buildings-3d"],
    night: ["ntl-raster", "night-hit"],
    hex: ["hex-fill", "hex-line"],
    distance: ["dist-fill", "dist-line"],
    walk: ["walk-fill", "walk-line"],
    population: ["pop-fill", "pop-line"],
  };

  // ---------- Data ----------

  async function loadNtl() {
    try {
      const r = await fetch("data/ntl/ntl_web.json", { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      ntlMeta = await r.json();
    } catch {
      ntlMeta = false;
      return;
    }
    const [w, s, e, n] = ntlMeta.bounds;
    map.addSource("ntl", {
      type: "image",
      url: "data/ntl/ntl_web.png",
      coordinates: [[w, n], [e, n], [e, s], [w, s]],
    });
    map.addLayer({
      id: "ntl-raster", type: "raster", source: "ntl",
      layout: { visibility: "none" },
      paint: { "raster-opacity": 0.95, "raster-resampling": "linear", "raster-fade-duration": 0 },
    }, "subway-glow");
  }

  // Feature tables start with '#' comment lines (sources, column meanings), then plain CSV.
  async function loadFeatureCsv(name) {
    try {
      const r = await fetch(`data/features/${name}.csv`, { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const lines = (await r.text()).split(/\r?\n/).filter((l) => l && !l.startsWith("#"));
      const cols = lines[0].split(",");
      const rows = new Map();
      for (const line of lines.slice(1)) {
        const vals = line.split(",");
        rows.set(vals[0], Object.fromEntries(cols.map((c, i) => [c, vals[i] === "" ? null : +vals[i]])));
      }
      return rows;
    } catch {
      return new Map();
    }
  }

  function bandStats(values, bands) {
    const v = values.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b);
    return { median: v[Math.floor(v.length / 2)], shares: UI.shares(v, bands) };
  }

  // Density for the selected group, written onto every hexagon as `dens`.
  function peopleValue(p, mode = people.mode) {
    if (p.population == null) return null;
    const v = { residents: p.population, workers: p.jobs, students: p.students || 0 };
    return mode === "daytime" ? v.workers + v.students + people.a * v.residents : v[mode];
  }

  function updatePeople() {
    const props = grid.features.map((f) => f.properties);
    for (const p of props) {
      const v = peopleValue(p);
      p.dens = v == null || !p.land_km2 ? null : v / p.land_km2;
    }
    stats.population = bandStats(props.map((p) => p.dens), POP_BANDS);
    stats.population.total = props.reduce((s, p) => s + (peopleValue(p) || 0), 0);
    map.getSource("hexgrid").setData(grid);
    show(["school-dots"], current === "population" && people.mode === "students");
  }

  async function loadSchools() {
    try {
      const r = await fetch("data/students/students_web.json", { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const data = await r.json();
      map.addSource("schools", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: data.points.map(([lon, lat, n, kind, name]) => ({
            type: "Feature", geometry: { type: "Point", coordinates: [lon, lat] }, properties: { n, kind, name },
          })),
        },
      });
    } catch {
      return;
    }
    // Four kinds can't be told apart by colour alone on a map, so: schools are white dots,
    // colleges are dark dots with a white ring; the popup names the exact kind.
    const college = ["==", ["get", "kind"], "college"];
    map.addLayer({
      id: "school-dots", type: "circle", source: "schools", minzoom: 12.5,
      layout: { visibility: "none", "circle-sort-key": ["-", 0, ["get", "n"]] },
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["sqrt", ["get", "n"]], 0, 2.5, 30, 5, 230, 20],
        "circle-color": ["case", college, "#111112", "#f4f4f1"],
        "circle-opacity": 0.92,
        "circle-stroke-color": ["case", college, "#f4f4f1", "#111112"],
        "circle-stroke-width": ["case", college, 2.5, 1.2],
      },
    });
    UI.onHover("school-dots", 75, (f) => {
      const p = f.properties;
      return { title: p.name, sub: SCHOOL_KINDS[p.kind] || p.kind, lead: [UI.n0(p.n), "students"] };
    });
  }

  async function loadHexes() {
    const [gridData, demo, walk, stud] = await Promise.all([
      fetch("data/hexgrid.geojson", { cache: "no-store" }).then((r) => r.json()),
      loadFeatureCsv("demographics"),
      loadFeatureCsv("walk"),
      loadFeatureCsv("students"),
    ]);
    grid = gridData;
    hasHexNtl = grid.features.some((f) => f.properties.ntl_mean != null);
    for (const f of grid.features) {
      const p = f.properties;
      const d = demo.get(p.hex_id) || {};
      const w = walk.get(p.hex_id) || {};
      const s = stud.get(p.hex_id) || {};
      p.population = d.population ?? null;
      p.jobs = d.jobs ?? null;
      p.pop_density = d.pop_density ?? null;
      p.students = s.students ?? null;
      p.students_college = s.students_college ?? null;
      p.walk_m = w.walk_to_entrance_m ?? null;
      p.walk_capped = w.walk_capped ?? 0;
    }
    map.addSource("hexgrid", { type: "geojson", data: grid });

    const props = grid.features.map((f) => f.properties);
    stats.distance = bandStats(props.map((p) => p.nearest_station_m), DIST_BANDS);
    stats.walk = bandStats(props.map((p) => p.walk_m), DIST_BANDS);
    stats.farWalk = props.reduce((s, p) => s + (p.walk_m > 1200 ? p.population || 0 : 0), 0);
    updatePeople();

    // Night lights on a log scale (radiance spans ~1 to 300+), else station count.
    const fill = hasHexNtl
      ? ["interpolate", ["linear"], ["ln", ["+", ["coalesce", ["get", "ntl_mean"], 0], 1]],
          0, NTL_RAMP[0], 1.5, NTL_RAMP[1], 2.5, NTL_RAMP[2], 3.3, NTL_RAMP[3], 4.1, NTL_RAMP[4], 4.9, NTL_RAMP[5], 5.7, NTL_RAMP[6]]
      : ["step", ["get", "stations"], UI.NONE, 1, UI.RAMP.blue[1], 2, UI.RAMP.blue[2], 4, UI.RAMP.blue[4]];

    map.addLayer({
      id: "hex-fill", type: "fill", source: "hexgrid",
      layout: { visibility: "none" },
      paint: { "fill-color": fill, "fill-opacity": 0.85 },
    }, "subway-glow");
    map.addLayer({
      id: "hex-line", type: "line", source: "hexgrid",
      layout: { visibility: "none" },
      paint: {
        "line-color": ["case", [">", ["get", "stations"], 0], "rgba(255,255,255,0.9)", "rgba(0,0,0,0.35)"],
        "line-width": ["case", [">", ["get", "stations"], 0], 1.6, 0.6],
      },
    }, "subway-glow");
    // Invisible hexagons over the night-light image, so hovering it can report each cell's radiance.
    map.addLayer({
      id: "night-hit", type: "fill", source: "hexgrid",
      layout: { visibility: "none" },
      paint: { "fill-color": "#000", "fill-opacity": 0 },
    }, "subway-glow");

    // Banded choropleths: straight-line distance, walking distance, people per km².
    for (const [id, prop, bands, zero] of [
      ["dist", "nearest_station_m", DIST_BANDS, null],
      ["walk", "walk_m", DIST_BANDS, null],
      ["pop", "dens", POP_BANDS.slice(1), UI.NONE],
    ]) {
      map.addLayer({
        id: `${id}-fill`, type: "fill", source: "hexgrid",
        layout: { visibility: "none" },
        paint: { "fill-color": UI.stepFill(prop, bands, UI.NONE, zero), "fill-opacity": 0.9 },
      }, "subway-glow");
      map.addLayer({
        id: `${id}-line`, type: "line", source: "hexgrid",
        layout: { visibility: "none" },
        paint: { "line-color": "rgba(0,0,0,0.35)", "line-width": 0.5 },
      }, "subway-glow");
    }

    for (const layer of ["hex-fill", "dist-fill", "walk-fill", "pop-fill", "night-hit"]) {
      UI.onHover(layer, 20, (f) => hexPopup(f.properties));
    }
  }

  // One popup per hexagon, leading with what the current view shows.
  function hexPopup(p) {
    const names = JSON.parse(p.station_names || "[]");
    const stationText = names.length
      ? `${names.slice(0, 2).join(", ")}${names.length > 2 ? ` and ${names.length - 2} more` : ""}` : "none";
    const walkText = p.walk_m == null ? "–" : p.walk_capped ? "over 5 km" : UI.km(p.walk_m);
    const c = { title: p.borough, sub: `500 m hexagon${names.length ? `, ${names.length} station${names.length > 1 ? "s" : ""}` : ""}`, rows: [] };
    if (current === "population") {
      const m = PEOPLE[people.mode];
      c.lead = [UI.n0(p.dens), `${m.noun} per km²`];
      if (p.population != null) {
        c.rows.push(["Residents", UI.n0(p.population)], ["Jobs", UI.n0(p.jobs)],
          ["Students", `${UI.n0(p.students)}${p.students_college ? ` (${UI.n0(p.students_college)} college)` : ""}`],
          [`Daytime, a = ${people.a.toFixed(2)}`, UI.n0(peopleValue(p, "daytime"))]);
      }
    } else if (current === "distance" || current === "walk") {
      const walking = current === "walk";
      c.lead = walking ? [walkText, "walk to the nearest entrance"] : [UI.km(p.nearest_station_m), "to the nearest station, straight line"];
      c.rows.push(walking ? ["Straight line", UI.km(p.nearest_station_m)] : ["Walking", walkText],
        ["Residents", UI.n0(p.population)], ["Stations in this cell", stationText]);
    } else {
      if (p.ntl_mean != null) c.lead = [(+p.ntl_mean).toFixed(1), "nW/cm²/sr mean night light"];
      c.rows.push(["Land area", `${p.land_km2} km²`], ["Stations in this cell", stationText]);
      if (p.ntl_mean != null) c.rows.push(["Lit pixels", `${(+p.lit_pixels).toFixed(1)} of ${(+p.pixels).toFixed(1)}`]);
    }
    return c;
  }

  // ---------- Switching ----------

  function show(ids, on) {
    ids.forEach((id) => map.getLayer(id) && map.setLayoutProperty(id, "visibility", on ? "visible" : "none"));
  }

  function railState(id, busy = false) {
    document.querySelectorAll("[data-stop]").forEach((b) => {
      const on = b.dataset.stop === id;
      b.classList.toggle("active", on);
      if (on) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
      b.setAttribute("aria-busy", String(on && busy));
    });
    const active = document.querySelector(`.stop[data-stop="${id}"]`);
    if (active && window.innerWidth <= 760) active.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }

  // Space the map leaves for the rail and the key, so fitBounds centres the city in what is visible.
  function padding() {
    const W = window.innerWidth, H = window.innerHeight;
    if (document.body.classList.contains("ui-hidden")) return { top: 30, bottom: 30, left: 30, right: 30 };
    const rail = document.getElementById("rail");
    const key = document.getElementById("legend");
    const keyOn = key.innerHTML.trim() !== "";
    let p;
    if (W <= 760) {
      p = { top: rail.offsetHeight + 10, bottom: (keyOn ? Math.min(key.offsetHeight, H * 0.46) : 0) + 10, left: 10, right: 10 };
    } else {
      p = { top: 30, bottom: 30, left: rail.offsetWidth + 30, right: (keyOn ? key.offsetWidth + 16 : 0) + 30 };
    }
    // Never ask for more padding than the map has room for.
    if (p.left + p.right > W * 0.8) { const k = (W * 0.8) / (p.left + p.right); p.left *= k; p.right *= k; }
    if (p.top + p.bottom > H * 0.8) { const k = (H * 0.8) / (p.top + p.bottom); p.top *= k; p.bottom *= k; }
    return p;
  }

  function go(id, { fromHash = false } = {}) {
    if (!STOPS[id]) id = "city";
    stop = id;
    if (!fromHash) history.replaceState(null, "", `#${id}${id === "access" && current === "distance" ? "/straight" : ""}`);
    if (!ready) {
      railState(id, true);
      const name = document.querySelector(`[data-stop="${id}"] .stop-name`)?.textContent
        || document.querySelector(`[data-stop="${id}"]`)?.textContent || "";
      legend(UI.card({ title: name, body: UI.message("Loading the data for this view…") }));
      return;
    }
    railState(id);
    const s = STOPS[id];
    if (s.gap) Gaps.setMode(s.gap);
    let view = s.view;
    if (id === "access" && (current === "distance" || location.hash.endsWith("/straight"))) view = "distance";
    setView(view);
  }

  function setView(name) {
    if (name === "night" && ntlMeta === false) {
      legend(UI.card({ title: "Night lights", body: UI.message("Night-light data not generated yet.",
        "Run <code>python scripts/gee_ntl.py --project YOUR-ID</code> after signing in to Earth Engine.") }));
      return;
    }
    const prev = current;
    current = name;
    UI.hidePopup();

    for (const [view, ids] of Object.entries(VIEW_LAYERS)) show(ids, view === name);
    show(["buildings-3d"], name === "city" && document.getElementById("tg-buildings").checked);
    show(["school-dots"], name === "population" && people.mode === "students");
    Ridership.show(name);
    Gaps.show(name);

    // Official colours in the 3D city; elsewhere the network is quiet grey context. Ridership and
    // model error draw their own circles at the stations, so the station dots step aside there.
    Network.set(name === "city" ? "color" : "context", { stations: !["ridership", "errors"].includes(name) });

    renderLegend();

    const pad = padding();
    if (name === "city") {
      map.easeTo({ center: [-73.94, 40.72], zoom: 11, pitch: 50, bearing: -20, padding: pad, duration: 1500 });
    } else if (!prev || prev === "city" || map.getPitch() > 5) {
      // Coming from the 3D city: frame the whole city from above. Between flat views, keep the
      // camera, so the same place can be compared across views.
      map.fitBounds(NYC_BOUNDS, { pitch: 0, bearing: 0, padding: pad, duration: 1500 });
    } else {
      map.easeTo({ padding: pad, duration: 300 });
    }
  }

  // ---------- Keys ----------

  function legend(html) {
    const el = document.getElementById("legend");
    el.innerHTML = html || "";
  }

  function renderLegend() {
    const el = document.getElementById("legend");
    if (current === "ridership") return Ridership.renderLegend(el);
    if (Gaps.views.includes(current)) return Gaps.renderLegend(current, el);
    legend({ city: cityKey, night: nightKey, hex: hexKey, distance: accessKey, walk: accessKey, population: peopleKey }[current]());
    bindKey(el);
  }

  function cityKey() {
    return UI.card({
      title: "The subway, live",
      body: `<div class="symbols">
          <div class="sym-row"><span class="sym dot" style="background:#ee352e;border:2px solid #fff;width:14px;height:14px"></span>A train, where the live feed puts it now</div>
          <div class="sym-row"><span class="sym dot" style="background:#fff;border:1.5px solid #111;width:10px;height:10px"></span>A station</div>
          <div class="sym-row"><span class="sym dash" style="border-top-style:solid;border-color:#00933c"></span>Lines in their official colours</div>
        </div>`,
      controls: `<div class="control-label">Fly to</div><div class="fly">${["Midtown", "Lower Manhattan", "Brooklyn", "Queens / LIC"]
        .map((n) => `<button type="button" data-fly="${n}">${n}</button>`).join("")}</div>`,
      takeaway: "Every 30 seconds the MTA's real-time feed says where each train is heading next.",
      more: `<p>The feeds give each train's upcoming stops and predicted arrival times, not GPS positions. Each train is placed between its previous and next station by time, along the real track.</p>
        <p>Hover a train for its destination and next stop, or a station for the lines that stop there.</p>`,
    });
  }

  function nightKey() {
    return UI.card({
      title: "Night-time light from space",
      body: UI.ramp(NTL_RAMP, ["0", "6", "45", "300+"], "Radiance in nW/cm²/sr, log scale"),
      takeaway: "Light at night tracks where people and activity are. The model uses it as one input.",
      more: `<p>${UI.esc(ntlMeta.source)}.</p><p>Hover the map for each hexagon's mean radiance.</p>`,
    });
  }

  function hexKey() {
    const body = hasHexNtl
      ? UI.ramp(NTL_RAMP, ["0", "6", "45", "300+"], "Mean night light in each hexagon, nW/cm²/sr")
      : `<div class="symbols">${[[UI.NONE, "0"], [UI.RAMP.blue[1], "1"], [UI.RAMP.blue[2], "2–3"], [UI.RAMP.blue[4], "4+"]]
          .map(([c, l]) => `<div class="sym-row"><i class="sw" style="background:${c}"></i>${l} stations</div>`).join("")}</div>`;
    return UI.card({
      title: "The analysis grid",
      body: `${body}<div class="symbols"><div class="sym-row"><span class="sym" style="border:1.6px solid #fff"></span>Hexagon with a subway station</div></div>`,
      takeaway: `${UI.n0(grid.features.length)} hexagons, 500 m from centre to corner, cut to the shoreline. Every number in the model is counted per hexagon.`,
      more: "<p>Hexagons tile the city evenly and every neighbour is the same distance away, which suits counting people within a walk. The Transit need view can switch to 250 m and 1 km cells.</p>",
    });
  }

  function accessKey() {
    const walking = current === "walk";
    const s = stats[current];
    if (walking && s.median == null) {
      return UI.card({ title: "Who is far from the subway?", body: UI.message("Walking data not found.", "Run <code>python scripts/features_walk.py</code>.") });
    }
    return UI.card({
      title: "Who is far from the subway?",
      controls: UI.seg("access", [["walk", "Walking"], ["distance", "Straight line"]], current, "Distance measured"),
      body: UI.bands(DIST_BANDS, s.shares, {
        caption: walking ? "Walk from the hexagon's centre to the nearest entrance" : "Straight line from the hexagon's centre to the nearest station",
      }),
      takeaway: walking
        ? `<b>${UI.big(stats.farWalk)}</b> residents live more than a 1.2 km walk from a subway entrance. Half of all hexagons are within ${UI.km(s.median)} on foot.`
        : `Half of all hexagons are within ${UI.km(s.median)} of a station in a straight line. On foot it is ${UI.km(stats.walk.median)}.`,
      more: walking
        ? "<p>Walking routes follow streets and paths (OpenStreetMap) to the nearest station entrance, not the station's centre. Walks over 5 km are capped.</p>"
        : "<p>Straight-line distance understates the walk: rivers, rail yards and highways force detours.</p>",
    });
  }

  function peopleKey() {
    const s = stats.population;
    if (s.median == null) {
      return UI.card({ title: "Where do people live, work and study?", body: UI.message("Population data not found.", "Run <code>python scripts/features_demographics.py</code>.") });
    }
    const m = PEOPLE[people.mode];
    const students = people.mode === "students";
    const zoomedOut = map.getZoom() < 12.5;
    return UI.card({
      title: "Where do people live, work and study?",
      controls: UI.seg("people", Object.entries(PEOPLE).map(([k, v]) => [k, v.label]), people.mode, "Group")
        + (people.mode === "daytime" ? `<div class="slider-row"><label for="a-slider">Residents at home by day, a</label>
          <input id="a-slider" type="range" min="0" max="1" step="0.05" value="${people.a}" data-a />
          <output data-a-label>${people.a.toFixed(2)}</output></div>` : ""),
      body: `<div data-pop-body>${peopleBody(m, s)}</div>`
        + (students ? `<div class="symbols">
          <div class="sym-row"><span class="sym school"></span>School (public, charter or private), sized by students</div>
          <div class="sym-row"><span class="sym ring"></span>College</div>
          ${zoomedOut ? `<div class="sym-row" style="color:var(--text-2)">Zoom in to see each school.</div>` : ""}</div>` : ""),
      takeaway: `<span data-pop-take>${peopleTakeaway(m, s)}</span>`,
      more: `<p>Source: ${m.src}.</p>${people.mode === "daytime"
        ? "<p>Daytime population = workers + students + a × residents. a is the share of residents assumed to stay near home during the day. It is an assumption, not something the model learns.</p>"
        : students ? "<p>Students are counted where they study, not where they live.</p>" : ""}`,
    });
  }

  function peopleBody(m, s) {
    return UI.bands(POP_BANDS, s.shares, { caption: `${m.label === "Daytime" ? "People by day" : m.label} per km² of land` });
  }
  function peopleTakeaway(m, s) {
    return people.mode === "daytime"
      ? `With a = ${people.a.toFixed(2)}, <b>${UI.big(s.total)}</b> people are in the city on a weekday.`
      : `<b>${UI.big(s.total)}</b> ${m.noun} in the grid.`;
  }

  // Wire up the controls in the current key.
  function bindKey(el) {
    el.querySelectorAll("[data-access]").forEach((b) => (b.onclick = () => {
      setView(b.dataset.access);
      history.replaceState(null, "", `#access${b.dataset.access === "distance" ? "/straight" : ""}`);
    }));
    el.querySelectorAll("[data-fly]").forEach((b) => (b.onclick = () => {
      document.querySelector("#views button") && [...document.querySelectorAll("#views button")]
        .find((x) => x.textContent === b.dataset.fly)?.click();
    }));
    el.querySelectorAll("[data-people]").forEach((b) => (b.onclick = () => {
      people.mode = b.dataset.people;
      updatePeople();
      renderLegend();
    }));
    const slider = el.querySelector("[data-a]");
    if (slider) {
      slider.oninput = () => {
        people.a = +slider.value;
        updatePeople();
        el.querySelector("[data-a-label]").textContent = people.a.toFixed(2);
        el.querySelector("[data-pop-body]").innerHTML = peopleBody(PEOPLE[people.mode], stats.population);
        el.querySelector("[data-pop-take]").innerHTML = peopleTakeaway(PEOPLE[people.mode], stats.population);
      };
    }
  }

  // ---------- Navigation: rail, keyboard, URL, hiding the panels ----------

  function step(dir) {
    const i = STORY.indexOf(stop);
    const next = STORY[Math.min(STORY.length - 1, Math.max(0, (i < 0 ? 0 : i) + dir))];
    if (next !== stop) go(next);
  }

  function setHidden(hidden) {
    document.body.classList.toggle("ui-hidden", hidden);
    document.getElementById("ui-show").hidden = !hidden;
    if (map && map.loaded()) map.easeTo({ padding: padding(), duration: 300 });
  }

  function fromHash() {
    return (location.hash.slice(1).split("/")[0]) || "city";
  }

  function bindNav(mapInstance) {
    map = mapInstance;
    document.querySelectorAll("[data-stop]").forEach((b) => (b.onclick = () => go(b.dataset.stop)));
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.closest("input, textarea, select")) return;
      if (e.key === "ArrowRight" || e.key === "ArrowDown" && e.target.closest(".stops")) { e.preventDefault(); step(1); }
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp" && e.target.closest(".stops")) { e.preventDefault(); step(-1); }
      else if (e.key === "h" || e.key === "H") setHidden(!document.body.classList.contains("ui-hidden"));
    });
    window.addEventListener("hashchange", () => { if (fromHash() !== stop) go(fromHash(), { fromHash: true }); });
    document.getElementById("ui-hide").onclick = () => setHidden(true);
    document.getElementById("ui-show").onclick = () => setHidden(false);
    // On a phone the key is a bottom sheet; tapping its title folds it away.
    document.getElementById("legend").addEventListener("click", (e) => {
      if (window.innerWidth <= 760 && e.target.closest(".key-title")) {
        document.getElementById("legend").classList.toggle("collapsed");
        if (map.loaded()) map.easeTo({ padding: padding(), duration: 300 });
      }
    });
    map.on("zoomend", () => {
      // The "zoom in to see each school" hint depends on the zoom.
      if (current === "population" && people.mode === "students") renderLegend();
    });
    go(fromHash(), { fromHash: true });
  }

  return {
    async init(mapInstance) {
      map = mapInstance;
      await Promise.all([loadNtl(), loadHexes(), Ridership.init(map), Gaps.init(map)]);
      await loadSchools();
      ready = true;
      go(stop || fromHash(), { fromHash: true });
    },
    bindNav,
    padding,
    get current() { return current; },
  };
})();

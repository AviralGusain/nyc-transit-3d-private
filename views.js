// Layers and chapter cards for the views drawn from the hexagon grid: the 3D city, night lights,
// the hex grid, distance to the subway (walking and straight line) and people per km² (residents,
// workers, students, or the daytime mix, shown as 3D columns). Chapters, camera and tour are in
// story.js; Ridership by hour is in ridership.js; Transit need, Where to build and Model error in gaps.js.
// Data: scripts/build_hexgrid.py, scripts/gee_ntl.py and data/features/*.csv.

const Views = (() => {
  const NTL_RAMP = ["#000000", "#1a0b3d", "#5c1a6b", "#b8326b", "#f0703a", "#fbc54a", "#fff7d6"];

  // Straight-line or walking distance to the subway, in meters.
  const DIST_BANDS = UI.bandsFrom([400, 800, 1600, 3200, Infinity], UI.RAMP.blue, { first: "under 400", unit: " m" });
  // People per km² of land: one scale for residents, workers, students and the daytime mix, so
  // switching between them compares like with like. Transit need (gaps.js) uses the same colours.
  const POP_BANDS = [{ max: 0, color: UI.NONE, label: "nobody", short: "0" },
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
  const nta = new Map();   // hex_id -> neighborhood name (2020 NTA)

  let map;
  let current = null;
  let ntlMeta = null;      // null until loaded; false if not generated yet
  let hasHexNtl = false;
  let threeD = true;
  const stats = {};

  const VIEW_LAYERS = {
    city: ["buildings-3d"],
    night: ["ntl-raster", "night-hit"],
    hex: ["hex-fill", "hex-line"],
    distance: ["dist-fill", "dist-line"],
    walk: ["walk-fill", "walk-line"],
    population: ["pop-fill", "pop-line"],
  };
  // Column height: people per km², capped, in meters.
  const POP_HEIGHT = ["*", ["min", ["coalesce", ["get", "dens"], 0], 100000], 0.022];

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
    map.addSource("ntl", { type: "image", url: "data/ntl/ntl_web.png", coordinates: [[w, n], [e, n], [e, s], [w, s]] });
    map.addLayer({
      id: "ntl-raster", type: "raster", source: "ntl",
      layout: { visibility: "none" },
      paint: { "raster-opacity": 0.95, "raster-resampling": "linear", "raster-fade-duration": 0 },
    }, "subway-glow");
  }

  // Feature tables start with '#' comment lines (sources, column meanings), then plain CSV.
  async function loadCsv(name, { numeric = true } = {}) {
    try {
      const r = await fetch(`data/features/${name}.csv`, { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const lines = (await r.text()).split(/\r?\n/).filter((l) => l && !l.startsWith("#"));
      const cols = lines[0].split(",");
      const rows = new Map();
      for (const line of lines.slice(1)) {
        const vals = line.split(",");
        rows.set(vals[0], Object.fromEntries(cols.map((c, i) => [c, vals[i] === "" ? null : numeric ? +vals[i] : vals[i]])));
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
        "circle-color": ["case", college, "#060911", "#eef1f7"],
        "circle-opacity": 0.95,
        "circle-stroke-color": ["case", college, "#eef1f7", "#060911"],
        "circle-stroke-width": ["case", college, 2.5, 1.2],
      },
    });
    UI.onHover("school-dots", 75, (f) => {
      const p = f.properties;
      return { title: p.name, sub: SCHOOL_KINDS[p.kind] || p.kind, lead: [UI.n0(p.n), "students"] };
    });
  }

  async function loadHexes() {
    const [gridData, demo, walk, stud, hoods] = await Promise.all([
      fetch("data/hexgrid.geojson", { cache: "no-store" }).then((r) => r.json()),
      loadCsv("demographics"),
      loadCsv("walk"),
      loadCsv("students"),
      loadCsv("neighborhoods", { numeric: false }),
    ]);
    grid = gridData;
    for (const [id, row] of hoods) nta.set(id, row.ntaname);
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
      p.nta = nta.get(p.hex_id) || null;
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

    map.addLayer({ id: "hex-fill", type: "fill", source: "hexgrid", layout: { visibility: "none" },
      paint: { "fill-color": fill, "fill-opacity": 0.85 } }, "subway-glow");
    map.addLayer({ id: "hex-line", type: "line", source: "hexgrid", layout: { visibility: "none" },
      paint: {
        "line-color": ["case", [">", ["get", "stations"], 0], "rgba(255,255,255,0.9)", "rgba(0,0,0,0.35)"],
        "line-width": ["case", [">", ["get", "stations"], 0], 1.6, 0.6],
      } }, "subway-glow");
    // Invisible hexagons over the night-light image, so hovering it can report each cell's radiance.
    map.addLayer({ id: "night-hit", type: "fill", source: "hexgrid", layout: { visibility: "none" },
      paint: { "fill-color": "#000", "fill-opacity": 0 } }, "subway-glow");

    for (const [id, prop] of [["dist", "nearest_station_m"], ["walk", "walk_m"]]) {
      map.addLayer({ id: `${id}-fill`, type: "fill", source: "hexgrid", layout: { visibility: "none" },
        paint: { "fill-color": UI.stepFill(prop, DIST_BANDS, UI.NONE), "fill-opacity": 0.9 } }, "subway-glow");
      map.addLayer({ id: `${id}-line`, type: "line", source: "hexgrid", layout: { visibility: "none" },
        paint: { "line-color": "rgba(0,0,0,0.35)", "line-width": 0.5 } }, "subway-glow");
    }
    // People rise as columns: colour and height both show people per km².
    map.addLayer({ id: "pop-fill", type: "fill-extrusion", source: "hexgrid", layout: { visibility: "none" },
      paint: {
        "fill-extrusion-color": UI.stepFill("dens", POP_BANDS.slice(1), UI.NONE, UI.NONE),
        "fill-extrusion-height": POP_HEIGHT,
        "fill-extrusion-opacity": 0.92,
        "fill-extrusion-vertical-gradient": true,
      } }, "subway-glow");
    map.addLayer({ id: "pop-line", type: "line", source: "hexgrid", layout: { visibility: "none" },
      paint: { "line-color": "rgba(0,0,0,0.35)", "line-width": 0.5 } }, "subway-glow");

    for (const layer of ["hex-fill", "dist-fill", "walk-fill", "pop-fill", "night-hit"]) {
      UI.onHover(layer, 20, (f) => hexPopup(f.properties));
    }
  }

  const place = (p) => (p.nta ? `${p.nta}, ${p.borough}` : p.borough);

  // One popup per hexagon, leading with what the current view shows.
  function hexPopup(p) {
    const names = JSON.parse(p.station_names || "[]");
    const stationText = names.length
      ? `${names.slice(0, 2).join(", ")}${names.length > 2 ? ` and ${names.length - 2} more` : ""}` : "none";
    const walkText = p.walk_m == null ? "–" : p.walk_capped ? "over 5 km" : UI.km(p.walk_m);
    const c = { title: p.nta || p.borough, sub: `${p.borough}, 500 m hexagon${names.length ? `, ${names.length} station${names.length > 1 ? "s" : ""}` : ""}`, rows: [] };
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

  function setView(name) {
    if (name === "night" && ntlMeta === false) {
      legend(UI.card({ title: "Night lights", body: UI.message("Night-light data not generated yet.",
        "Run <code>python scripts/gee_ntl.py --project YOUR-ID</code> after signing in to Earth Engine.") }));
      return;
    }
    current = name;
    UI.hidePopup();
    for (const [view, ids] of Object.entries(VIEW_LAYERS)) show(ids, view === name);
    show(["pop-line"], name === "population" && !threeD);
    show(["buildings-3d"], name === "city" && document.getElementById("tg-buildings").checked);
    show(["school-dots"], name === "population" && people.mode === "students");
    Ridership.show(name);
    Gaps.show(name);
    // Official colours in the 3D city; elsewhere the network is quiet grey context. Ridership and
    // model error draw their own circles at the stations, so the station dots step aside there.
    Network.set(name === "city" ? "color" : "context", { stations: !["ridership", "errors"].includes(name) });
    renderLegend();
  }

  function set3D(on) {
    threeD = on;
    if (map.getLayer("pop-fill")) map.setPaintProperty("pop-fill", "fill-extrusion-height", on ? POP_HEIGHT : 0);
    show(["pop-line"], current === "population" && !on);
  }

  // ---------- Chapter cards ----------

  function legend(html) {
    document.getElementById("legend").innerHTML = html || "";
  }

  function renderLegend() {
    const el = document.getElementById("legend");
    if (current === "ridership") return Ridership.renderLegend(el);
    if (Gaps.views.includes(current)) return Gaps.renderLegend(current, el);
    legend({ city: cityKey, night: nightKey, hex: hexKey, distance: accessKey, walk: accessKey, population: peopleKey }[current]());
    bindKey(el);
  }

  function cityKey() {
    const n = Realtime.count;
    return UI.card({
      title: "The subway, live",
      stat: n ? [UI.n0(n), "trains running right now, each placed from the MTA's live feed."] : null,
      takeaway: "424 station complexes and about 4.2 million entries on a weekday. This is the network as it is; the next six chapters ask where it falls short.",
      body: `<div class="symbols">
          <div class="sym-row"><span class="sym dot" style="background:#ee352e;border:2px solid #fff;width:14px;height:14px"></span>A train, where the live feed puts it now</div>
          <div class="sym-row"><span class="sym dot" style="background:#fff;border:1.5px solid #060911;width:10px;height:10px"></span>A station</div>
        </div>`,
      more: `<p>The feeds give each train's upcoming stops and predicted arrival times, not GPS positions. Each train is placed between its previous and next station by time, along the real track, and the feed is read again every 30 seconds.</p>
        <p>Hover a train for its destination and next stop, or a station for the lines that stop there.</p>`,
    });
  }

  function nightKey() {
    return UI.card({
      title: "The city's lights from space",
      takeaway: "Light at night tracks where people and activity are. It is one of the satellite measures in the feature table.",
      body: UI.ramp(NTL_RAMP, ["0", "6", "45", "300+"], "Radiance in nW/cm²/sr, log scale"),
      more: `<p>${UI.esc(ntlMeta.source)}.</p><p>Hover the map for each hexagon's mean radiance.</p>`,
    });
  }

  function hexKey() {
    const body = hasHexNtl
      ? UI.ramp(NTL_RAMP, ["0", "6", "45", "300+"], "Mean night light in each hexagon, nW/cm²/sr")
      : "";
    return UI.card({
      title: "The analysis grid",
      stat: [UI.n0(grid.features.length), "hexagons, 500 m from centre to corner, cut to the shoreline."],
      takeaway: "Every number in the model is counted per hexagon. Outlined hexagons have a subway station: 322 do, 1,080 don't.",
      body,
      more: "<p>Hexagons tile the city evenly and every neighbour is the same distance away, which suits counting people within a walk. The Transit need chapter can switch to 250 m and 1 km cells.</p>",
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
      stat: [UI.big(stats.farWalk), "New Yorkers live more than a 1.2 km walk from a subway entrance."],
      takeaway: walking
        ? `Half of the city's hexagons are within ${UI.km(s.median)} of an entrance on foot. Rivers, rail yards and highways make the walk longer than the map suggests.`
        : `In a straight line, half of all hexagons are within ${UI.km(s.median)} of a station. On foot it is ${UI.km(stats.walk.median)}.`,
      controls: UI.seg("access", [["walk", "Walking"], ["distance", "Straight line"]], current, "Distance measured"),
      body: UI.bands(DIST_BANDS, s.shares, {
        caption: walking ? "Walk from each hexagon's centre to the nearest entrance, metres" : "Straight line to the nearest station, metres",
      }),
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
    return UI.card({
      title: "Where do people live, work and study?",
      stat: [`<span data-pop-total>${UI.big(s.total)}</span>`, people.mode === "daytime"
        ? "people in the city on a weekday, counting workers, students and the residents who stay home."
        : `${m.noun} in the city, counted per hexagon.`],
      takeaway: "Height and colour both show people per km². Homes spread across the boroughs; jobs pile up in Manhattan. A station has to serve both.",
      controls: UI.seg("people", Object.entries(PEOPLE).map(([k, v]) => [k, v.label]), people.mode, "Group")
        + (people.mode === "daytime" ? `<div class="slider-row"><label for="a-slider">Residents home by day, a</label>
          <input id="a-slider" type="range" min="0" max="1" step="0.05" value="${people.a}" data-a />
          <output data-a-label>${people.a.toFixed(2)}</output></div>` : ""),
      body: `<div data-pop-body>${peopleBody(m, s)}</div>`
        + (students ? `<div class="symbols">
          <div class="sym-row"><span class="sym school"></span>School, sized by students (zoom in)</div>
          <div class="sym-row"><span class="sym ring"></span>College</div></div>` : ""),
      more: `<p>Source: ${m.src}.</p>${people.mode === "daytime"
        ? "<p>Daytime population = workers + students + a × residents. a is the share of residents assumed to stay near home during the day. It is an assumption, not something the model learns.</p>"
        : students ? "<p>Students are counted where they study, not where they live.</p>" : ""}`,
    });
  }

  function peopleBody(m, s) {
    return UI.bands(POP_BANDS, s.shares, { caption: `${m.label === "Daytime" ? "People by day" : m.label} per km² of land` });
  }

  function bindKey(el) {
    el.querySelectorAll("[data-access]").forEach((b) => (b.onclick = () => {
      Story.pause();
      setView(b.dataset.access);
      Story.refreshNotes();
    }));
    el.querySelectorAll("[data-people]").forEach((b) => (b.onclick = () => {
      Story.pause();
      people.mode = b.dataset.people;
      updatePeople();
      renderLegend();
      Story.refreshNotes();
    }));
    const slider = el.querySelector("[data-a]");
    if (slider) {
      slider.oninput = () => {
        people.a = +slider.value;
        updatePeople();
        el.querySelector("[data-a-label]").textContent = people.a.toFixed(2);
        el.querySelector("[data-pop-body]").innerHTML = peopleBody(PEOPLE[people.mode], stats.population);
        el.querySelector("[data-pop-total]").textContent = UI.big(stats.population.total);
      };
    }
  }

  // ---------- Callouts ----------

  const center = (p) => (typeof p.center === "string" ? JSON.parse(p.center) : p.center);

  // The top hexagons by some value, at most one per neighborhood.
  function topHexes(value, n, filter = () => true) {
    const seen = new Set();
    return grid.features.map((f) => f.properties).filter((p) => filter(p) && value(p) != null)
      .sort((a, b) => value(b) - value(a))
      .filter((p) => { const k = p.nta || p.hex_id; if (seen.has(k)) return false; seen.add(k); return true; })
      .slice(0, n);
  }

  function notes() {
    if (!grid) return [];
    if (current === "population") {
      const m = PEOPLE[people.mode];
      const top = topHexes((p) => p.dens, 1);
      const outside = topHexes((p) => p.dens, 1, (p) => p.borough !== "Manhattan");
      return [...top, ...outside].map((p) => ({ at: center(p), title: p.nta, num: UI.short(p.dens), text: `${m.noun} per km²` }));
    }
    if (current === "walk" || current === "distance") {
      return topHexes((p) => p.population, 2, (p) => p.walk_m > 1200 && p.borough !== "Staten Island")
        .map((p) => ({ at: center(p), title: p.nta, num: UI.short(p.population), text: `residents, ${UI.km(p.walk_m)} walk from the subway` }));
    }
    return [];
  }

  return {
    async init(mapInstance) {
      map = mapInstance;
      await Promise.all([loadNtl(), loadHexes(), Ridership.init(map), Gaps.init(map)]);
      await loadSchools();
    },
    setView,
    set3D,
    notes,
    nta: (id) => nta.get(id),
    renderLegend: () => renderLegend(),
    get current() { return current; },
  };
})();

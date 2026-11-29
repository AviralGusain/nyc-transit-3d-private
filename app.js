// NYC Transit Gaps: MapLibre GL + OpenFreeMap (no API key required).
// This file sets up the map: a night-blue basemap, 3D buildings, the subway network (official colours
// in the 3D city, a grey context layer in the analysis views), the map-settings panel and fly-to.

const STYLE_URL = "https://tiles.openfreemap.org/styles/dark";

const FLY = {
  "Overview":        { center: [-73.94, 40.72], zoom: 11, pitch: 50, bearing: -20 },
  "Midtown":         { center: [-73.985, 40.755], zoom: 15, pitch: 65, bearing: 29 },
  "Lower Manhattan": { center: [-74.010, 40.708], zoom: 15.3, pitch: 65, bearing: -30 },
  "Brooklyn":        { center: [-73.985, 40.692], zoom: 14.5, pitch: 60, bearing: 10 },
  "Queens / LIC":    { center: [-73.945, 40.747], zoom: 14.5, pitch: 60, bearing: -40 },
  "Bronx":           { center: [-73.900, 40.835], zoom: 13.5, pitch: 55, bearing: 0 },
};

const map = new maplibregl.Map({
  container: "map",
  style: STYLE_URL,
  ...FLY["Overview"],
  maxPitch: 80,
  antialias: true,
  attributionControl: { compact: true },
  // The arrow keys step through the chapters (story.js), so they don't also pan the map.
  keyboard: false,
  // With browser zoom below 100% (devicePixelRatio < 1) the canvas otherwise ends up smaller than the window.
  pixelRatio: Math.max(window.devicePixelRatio, 1),
});
window.map = map;

map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-right");

let routes = [];                 // line features' properties, in MTA sort order
const hiddenRoutes = new Set();  // route_ids currently toggled off

// The chapters can be clicked before the data arrives; Story queues the choice until it is ready.
Story.bind(map);

map.on("load", async () => {
  const [lines, stations] = await Promise.all([
    fetch("data/subway-lines.geojson").then((r) => r.json()),
    fetch("data/subway-stations.geojson").then((r) => r.json()),
  ]);
  routes = lines.features.map((f) => f.properties);

  restyleBasemap();
  addBuildings();
  addSubway(lines, stations);
  UI.initPopup(map);
  setupHovers();
  buildSettings();
  Realtime.init(map, routes)
    .then(() => { applyRouteFilter(); Network.apply(); })
    .catch((err) => console.error("Live trains unavailable", err));
  Views.init(map).then(() => Story.ready());

  map.setSky({
    "sky-color": "#04060c",
    "horizon-color": "#15203a",
    "fog-color": "#060911",
    "sky-horizon-blend": 0.6,
    "horizon-fog-blend": 0.7,
    "fog-ground-blend": 0.4,
  });
});

// ---------- Basemap ----------

// OpenFreeMap's dark style draws water lighter than land; flip that so the five boroughs read as
// land masses, tint everything night blue, keep roads faint and place names readable but quiet.
function restyleBasemap() {
  const set = (id, prop, value) => { if (map.getLayer(id)) map.setPaintProperty(id, prop, value); };
  set("background", "background-color", "#0e1320");
  set("water", "fill-color", "#060911");
  set("waterway", "line-color", "#060911");
  set("landuse_residential", "fill-color", "#101626");
  set("landcover_wood", "fill-color", "#0f1a1f");
  set("landuse_park", "fill-color", "#0f1a1f");
  set("aeroway-area", "fill-color", "#141a2a");
  set("road_area_pier", "fill-color", "#0e1320");
  set("road_pier", "line-color", "#0e1320");
  set("highway_path", "line-color", "#141b2b");
  set("highway_minor", "line-color", "#161d2e");
  set("highway_major_casing", "line-color", "rgba(150,170,220,0.06)");
  set("highway_major_inner", "line-color", "#1a2233");
  set("highway_major_subtle", "line-color", "#1b2335");
  set("highway_motorway_casing", "line-color", "rgba(150,170,220,0.08)");
  set("highway_motorway_inner", "line-color", "#1f2840");
  set("highway_motorway_subtle", "line-color", "#1a2235");
  for (const id of ["railway", "railway_transit", "railway_minor"]) set(id, "line-color", "#1d2539");
  for (const id of ["railway_dashline", "railway_transit_dashline", "railway_minor_dashline"]) set(id, "line-color", "#0e1320");
  for (const id of ["highway_name_other", "highway_name_motorway"]) {
    set(id, "text-color", "#4b5670");
    set(id, "text-halo-color", "#0e1320");
  }
  for (const l of map.getStyle().layers) {
    if (l.type === "symbol" && l.id.startsWith("place_")) {
      set(l.id, "text-color", "#7d889f");
      set(l.id, "text-halo-color", "#060911");
      set(l.id, "text-halo-width", 1.2);
    }
    if (l.id.startsWith("boundary_")) set(l.id, "line-color", "#2a3550");
  }
  set("water_name", "text-color", "#36415a");
}

function addBuildings() {
  // Replace the flat building footprints with extruded ones.
  if (map.getLayer("building")) map.removeLayer("building");

  map.addLayer({
    id: "buildings-3d",
    type: "fill-extrusion",
    source: "openmaptiles",
    "source-layer": "building",
    minzoom: 12,
    paint: {
      "fill-extrusion-color": [
        "interpolate", ["linear"], ["coalesce", ["get", "render_height"], 0],
        0, "#1a2133",
        50, "#232c42",
        150, "#2f3a55",
        300, "#43506f",
      ],
      "fill-extrusion-height": ["coalesce", ["get", "render_height"], 0],
      "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
      "fill-extrusion-opacity": 0.9,
    },
  });
}

// ---------- Subway network ----------

const LINE_WIDTH = ["interpolate", ["linear"], ["zoom"], 10, 1.5, 13, 3, 16, 6];
const LINE_WIDTH_CONTEXT = ["interpolate", ["linear"], ["zoom"], 10, 0.8, 13, 1.6, 16, 3.5];

function addSubway(lines, stations) {
  map.addSource("subway-lines", { type: "geojson", data: lines });
  map.addSource("subway-stations", { type: "geojson", data: stations });

  // Soft glow underneath each line (3D city only).
  map.addLayer({
    id: "subway-glow",
    type: "line",
    source: "subway-lines",
    layout: { "line-join": "round", "line-cap": "round" },
    paint: {
      "line-color": ["get", "color"],
      "line-width": ["interpolate", ["linear"], ["zoom"], 10, 6, 15, 18],
      "line-blur": ["interpolate", ["linear"], ["zoom"], 10, 4, 15, 12],
      "line-opacity": 0.3,
    },
  });

  map.addLayer({
    id: "subway-lines",
    type: "line",
    source: "subway-lines",
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": ["get", "color"], "line-width": LINE_WIDTH },
  });

  map.addLayer({
    id: "subway-stations",
    type: "circle",
    source: "subway-stations",
    minzoom: 11,
    paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 2, 15, 6],
      "circle-color": "#ffffff",
      "circle-stroke-color": "#060911",
      "circle-stroke-width": 1.5,
    },
  });

  map.addLayer({
    id: "subway-station-labels",
    type: "symbol",
    source: "subway-stations",
    minzoom: 14,
    layout: {
      "text-field": ["get", "name"],
      "text-font": ["Noto Sans Regular"],
      "text-size": 12,
      "text-offset": [0, 1.2],
      "text-anchor": "top",
      "text-optional": true,
    },
    paint: {
      "text-color": "#e8e8e4",
      "text-halo-color": "#060911",
      "text-halo-width": 1.5,
    },
  });
}

// Two looks for the network. "color": official colours, glow, white stations and live trains
// (the 3D city). "context": thin grey lines and small grey stations that sit quietly over the data.
const Network = {
  mode: "color",
  stations: true,
  set(mode, { stations = true } = {}) {
    this.mode = mode;
    this.stations = stations;
    this.apply();
  },
  apply() {
    if (!map.getLayer("subway-lines")) return;
    const color = this.mode === "color";
    map.setPaintProperty("subway-lines", "line-color", color ? ["get", "color"] : "#7884a0");
    map.setPaintProperty("subway-lines", "line-width", color ? LINE_WIDTH : LINE_WIDTH_CONTEXT);
    map.setPaintProperty("subway-lines", "line-opacity", color ? 1 : 0.7);
    map.setLayoutProperty("subway-glow", "visibility", color ? "visible" : "none");
    // In context mode stations are beads on the grey lines, darker than any data dot (schools are white).
    map.setPaintProperty("subway-stations", "circle-color", color ? "#ffffff" : "#8d97ad");
    map.setPaintProperty("subway-stations", "circle-radius",
      color ? ["interpolate", ["linear"], ["zoom"], 11, 2, 15, 6] : ["interpolate", ["linear"], ["zoom"], 11, 1.5, 15, 3.5]);
    map.setPaintProperty("subway-stations", "circle-stroke-width", color ? 1.5 : 1);
    map.setPaintProperty("subway-station-labels", "text-color", color ? "#eef1f7" : "#aeb6c7");
    const showStations = this.stations && document.getElementById("tg-stations").checked;
    ["subway-stations", "subway-station-labels"].forEach((id) =>
      map.setLayoutProperty(id, "visibility", showStations ? "visible" : "none"));
    if (map.getLayer("trains")) Realtime.setEnabled(color && document.getElementById("tg-trains").checked);
  },
};

// ---------- Popups for the network ----------

function bulletEl(props, tag = "button") {
  const el = document.createElement(tag);
  el.className = "bullet" + (props.name.length > 1 ? " wide" : "");
  el.textContent = props.name;
  el.style.background = props.color;
  el.style.color = props.text_color;
  el.title = props.long_name;
  return el;
}

function setupHovers() {
  // Stations: name, the lines that stop there, and the structure.
  UI.onHover("subway-stations", 70, (f) => {
    const p = f.properties;
    const row = document.createElement("div");
    row.className = "pop-routes";
    for (const name of String(p.routes).split(" ").filter(Boolean)) {
      const r = routes.find((x) => x.name === name);
      if (r) row.appendChild(bulletEl(r, "span"));
    }
    return { title: p.name, sub: `${p.line} line, ${String(p.structure).toLowerCase()}${p.ada ? ", accessible" : ""}`, node: row };
  });

  // Lines, in the 3D city only: every route on the track under the cursor (the 4, 5, 6 and 6X share one).
  UI.onHover("subway-lines", 40, (f, all, e) => {
    if (Network.mode !== "color") return null;
    const here = [...new Map(all.filter((x) => x.layer.id === "subway-lines")
      .map((x) => [x.properties.route_id, x.properties])).values()];
    const row = document.createElement("div");
    row.className = "pop-routes";
    here.forEach((p) => row.appendChild(bulletEl(p, "span")));
    return here.length === 1
      ? { title: `${here[0].name} train`, sub: here[0].long_name, node: row, at: e.lngLat }
      : { title: `${here.length} lines share this track`, sub: here.map((p) => p.long_name).join("; "), node: row, at: e.lngLat };
  });
}

// ---------- Map settings ----------

function buildSettings() {
  const routesEl = document.getElementById("routes");
  for (const props of routes) {
    const b = bulletEl(props);
    b.type = "button";
    b.dataset.route = props.route_id;
    b.setAttribute("aria-pressed", "true");
    b.addEventListener("click", () => {
      hiddenRoutes.has(props.route_id) ? hiddenRoutes.delete(props.route_id) : hiddenRoutes.add(props.route_id);
      applyRouteFilter();
    });
    routesEl.appendChild(b);
  }

  document.getElementById("all-on").onclick = () => { hiddenRoutes.clear(); applyRouteFilter(); };
  document.getElementById("all-off").onclick = () => {
    routes.forEach((r) => hiddenRoutes.add(r.route_id));
    applyRouteFilter();
  };

  const flyEl = document.getElementById("views");
  for (const [name, view] of Object.entries(FLY)) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = name;
    b.onclick = () => { Story.pause(); map.flyTo({ ...view, padding: Story.padding(), duration: 3000, essential: true }); };
    flyEl.appendChild(b);
  }

  // Buildings only belong to the 3D city view.
  document.getElementById("tg-buildings").onchange = (e) =>
    map.setLayoutProperty("buildings-3d", "visibility", e.target.checked && Views.current === "city" ? "visible" : "none");
  document.getElementById("tg-3d").onchange = (e) => Story.set3D(e.target.checked);
  document.getElementById("tg-notes").onchange = (e) => document.body.classList.toggle("no-notes", !e.target.checked);
  document.querySelectorAll("#settings [data-chapter]").forEach((b) => (b.onclick = () => Story.go(b.dataset.chapter)));
  document.getElementById("tg-stations").onchange = () => Network.apply();
  document.getElementById("tg-trains").onchange = () => Network.apply();
  document.getElementById("tg-rotate").onchange = (e) => (e.target.checked ? startRotate() : stopRotate());

  const panel = document.getElementById("settings");
  const toggle = document.getElementById("settings-toggle");
  const setOpen = (open) => {
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
  };
  toggle.onclick = () => setOpen(panel.hidden);
  document.getElementById("settings-close").onclick = () => setOpen(false);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setOpen(false);
  });
}

function applyRouteFilter() {
  const filter = hiddenRoutes.size
    ? ["!", ["in", ["get", "route_id"], ["literal", [...hiddenRoutes]]]]
    : null;
  ["subway-lines", "subway-glow", ...Realtime.LAYERS].forEach((id) => {
    if (map.getLayer(id)) map.setFilter(id, filter);
  });
  // A station stays while at least one of its lines is shown. Its `routes` is a space-separated
  // list of route names, so match " N " inside " N W ".
  const shown = [...new Set(routes.filter((r) => !hiddenRoutes.has(r.route_id)).map((r) => r.name))];
  const stationFilter = !hiddenRoutes.size ? null
    : shown.length ? ["any", ...shown.map((n) => ["in", ` ${n} `, ["concat", " ", ["to-string", ["get", "routes"]], " "]])]
    : ["==", 1, 0];
  ["subway-stations", "subway-station-labels"].forEach((id) => map.getLayer(id) && map.setFilter(id, stationFilter));
  document.querySelectorAll("#routes .bullet").forEach((b) => {
    const off = hiddenRoutes.has(b.dataset.route);
    b.classList.toggle("off", off);
    b.setAttribute("aria-pressed", String(!off));
  });
}

// ---------- Auto-rotate ----------

let rotating = false;

function startRotate() {
  rotating = true;
  const step = () => {
    if (!rotating) return;
    map.rotateTo(map.getBearing() + 0.08, { duration: 0 });
    requestAnimationFrame(step);
  };
  step();
}

function stopRotate() {
  rotating = false;
  document.getElementById("tg-rotate").checked = false;
}

// Stop auto-rotate as soon as the user grabs the map.
map.on("mousedown", stopRotate);
map.on("touchstart", stopRotate);

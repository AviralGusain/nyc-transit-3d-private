// The story: an opening over the live city, seven chapters with their own camera and colour,
// callouts on the map, and a tour that plays the chapters by itself (for the video).
// Each chapter shows one view from views.js / ridership.js / gaps.js; this file only decides which,
// where the camera goes, and what is pointed out.

const Story = (() => {
  const A = UI.RAMP;
  const NYC_BOUNDS = [[-74.26, 40.49], [-73.70, 40.92]];
  // Each chapter frames an area of the city (bounds) for whatever window it is in, then tilts:
  // bump = extra zoom once tilted. "flat" = the whole city from straight above.
  const ALL = [[-74.06, 40.56], [-73.74, 40.90]];      // the four boroughs east of Staten Island
  const CHAPTERS = [
    { id: "city", view: "city", name: "The city, live", accent: "#eef1f7",
      camera: { bounds: [[-74.012, 40.715], [-73.955, 40.785]], pitch: 62, bearing: -28, bump: 0.2, minZoom: 13.3 }, tour: 10000 },
    { id: "people", view: "population", name: "Where people are", accent: A.amber[4],
      camera: { bounds: ALL, pitch: 55, bearing: -20, bump: 0.15 }, tour: 11000 },
    { id: "access", view: "walk", name: "Who is far", accent: A.blue[3], camera: "flat", tour: 10000 },
    { id: "ridership", view: "ridership", name: "Ridership", accent: A.amber[5],
      camera: { bounds: [[-74.03, 40.60], [-73.78, 40.88]], pitch: 38, bearing: -14, bump: 0.1 }, tour: 14000 },
    { id: "need", view: "gap", gap: "need", name: "Transit need", accent: A.amber[3],
      camera: { bounds: ALL, pitch: 56, bearing: 22, bump: 0.15 }, tour: 11000 },
    { id: "build", view: "gap", gap: "opportunity", name: "Where to build", accent: A.teal[3],
      camera: { bounds: ALL, pitch: 52, bearing: -16, bump: 0.15 }, tour: 26000 },
    { id: "errors", view: "errors", name: "Where it breaks", accent: A.error[4], camera: "flat", tour: 11000 },
  ];
  const EXTRA = {
    night: { id: "night", view: "night", name: "Night lights", accent: "#fbc54a", camera: "flat" },
    hex: { id: "hex", view: "hex", name: "Hex grid", accent: "#eef1f7", camera: "flat" },
  };
  const byId = (id) => CHAPTERS.find((c) => c.id === id) || EXTRA[id];

  let map;
  let ready = false;
  let pending = null;
  let chapter = null;
  let notes = [];
  let tour = { playing: false, timers: [], want: false };
  let spin = null;

  const $ = (s) => document.querySelector(s);
  const narrow = () => window.innerWidth <= 760;

  // ---------- camera ----------

  function padding() {
    const W = window.innerWidth, H = window.innerHeight;
    if (document.body.classList.contains("ui-hidden") || document.body.classList.contains("intro")) {
      return { top: 40, bottom: 40, left: 40, right: 40 };
    }
    let p;
    if (narrow()) {
      const top = $("#top").offsetHeight + 8;
      const story = $("#story").offsetHeight;
      p = { top, bottom: Math.min(story, H * 0.55) + 8, left: 10, right: 10 };
    } else {
      p = { top: 90, bottom: 40, left: $("#story").offsetWidth + 60, right: 60 };
    }
    if (p.left + p.right > W * 0.8) { const k = (W * 0.8) / (p.left + p.right); p.left *= k; p.right *= k; }
    if (p.top + p.bottom > H * 0.8) { const k = (H * 0.8) / (p.top + p.bottom); p.top *= k; p.bottom *= k; }
    return p;
  }

  // Centre and zoom that fit lon/lat bounds, rotated by `bearing`, into the padded window. Computed
  // here in Web Mercator (map.cameraForBounds also subtracts the padding the map already carries).
  function fit([[w, s], [e, n]], pad, bearing = 0) {
    const W = Math.max(window.innerWidth - pad.left - pad.right, 50);
    const H = Math.max(window.innerHeight - pad.top - pad.bottom, 50);
    const mx = (lon) => (lon + 180) / 360;
    const my = (lat) => { const t = Math.sin((lat * Math.PI) / 180); return 0.5 - Math.log((1 + t) / (1 - t)) / (4 * Math.PI); };
    const dx = mx(e) - mx(w), dy = my(s) - my(n);
    const b = Math.abs((bearing * Math.PI) / 180);
    const rw = dx * Math.abs(Math.cos(b)) + dy * Math.abs(Math.sin(b));
    const rh = dx * Math.abs(Math.sin(b)) + dy * Math.abs(Math.cos(b));
    const cy = (my(s) + my(n)) / 2;
    return {
      center: [(mx(w) + mx(e)) / 2 * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * cy))) * 180) / Math.PI],
      zoom: Math.log2(Math.min(W / (rw * 512), H / (rh * 512))),
    };
  }

  function camera(c, extra = {}) {
    const pad = padding();
    if (c === "flat") c = { bounds: NYC_BOUNDS, pitch: 0, bearing: 0 };
    const f = fit(c.bounds, pad, c.bearing);
    return { center: f.center, zoom: Math.max(f.zoom + (c.bump || 0), c.minZoom || 0), pitch: c.pitch, bearing: c.bearing, padding: pad, ...extra };
  }

  function move(c, { duration = 2600, extra = {} } = {}) {
    map.flyTo({ ...camera(c, extra), duration, essential: true, curve: 1.3 });
  }

  // ---------- chapters ----------

  function buildStrip() {
    $("#chapters").innerHTML = CHAPTERS.map((c, i) => `<button type="button" class="chapter" data-chapter="${c.id}"
        style="--chapter:${c.accent}" aria-label="Chapter ${i + 1}: ${c.name}">
        <span class="track"><span class="fill"></span></span>
        <span class="ch-label"><b>${i + 1}</b><span>${c.name}</span></span>
      </button>`).join("");
    document.querySelectorAll("#chapters [data-chapter]").forEach((b) => (b.onclick = () => { pause(); go(b.dataset.chapter); }));
  }

  function stripState(id) {
    const i = CHAPTERS.findIndex((c) => c.id === id);
    document.querySelectorAll("#chapters .chapter").forEach((b, k) => {
      b.classList.toggle("done", i >= 0 && k < i);
      b.classList.remove("active");
      if (k === i) { void b.offsetWidth; b.classList.add("active"); b.setAttribute("aria-current", "step"); }
      else b.removeAttribute("aria-current");
    });
    $(".step-btn[data-action=prev]").disabled = i <= 0;
    $(".step-btn[data-action=next]").disabled = i < 0 || i >= CHAPTERS.length - 1;
  }

  function head(c) {
    const i = CHAPTERS.indexOf(c);
    $(".ch-num").textContent = i >= 0 ? String(i + 1).padStart(2, "0") : "Data";
    $(".ch-name").textContent = c.name;
    $(".ch-pos").textContent = i >= 0 ? i + 1 : "–";
    $(".story-foot").style.visibility = i >= 0 ? "" : "hidden";
    document.body.style.setProperty("--accent", c.accent);
  }

  function go(id, { fromHash = false, tourStep = false } = {}) {
    const c = byId(id) || CHAPTERS[0];
    leaveIntro();
    chapter = c;
    if (!fromHash) history.replaceState(null, "", `#${c.id}`);
    head(c);
    stripState(c.id);
    clearNotes();
    if (!ready) {
      pending = c.id;
      document.getElementById("legend").innerHTML = UI.card({ title: c.name, body: UI.message("Loading the data for this chapter…") });
      return;
    }
    if (!tourStep) pause();
    if (c.gap) Gaps.setMode(c.gap);
    Views.setView(c.view);
    stopSpin();
    move(c.camera);
    map.once("moveend", () => { if (chapter === c) refreshNotes(); });
  }

  function step(dir) {
    const i = CHAPTERS.indexOf(chapter);
    const next = CHAPTERS[Math.min(CHAPTERS.length - 1, Math.max(0, (i < 0 ? 0 : i) + dir))];
    if (next !== chapter) { pause(); go(next.id); }
  }

  // ---------- callouts ----------

  function clearNotes() {
    notes.forEach((m) => m.remove());
    notes = [];
  }

  function refreshNotes() {
    clearNotes();
    if (!ready || !chapter) return;
    const v = Views.current;
    let list = [];
    if (v === "population" || v === "walk" || v === "distance") list = Views.notes();
    else if (v === "ridership") list = Ridership.notes();
    else if (v === "gap" || v === "errors") list = Gaps.notes(v);
    if (narrow()) list = list.slice(0, 1);
    for (const n of list) {
      if (!n || !n.at) continue;
      const el = document.createElement("div");
      el.className = "note";
      el.innerHTML = `<div class="note-inner"><div class="note-label"><b></b><span class="n"></span><span class="t"></span></div>
        <div class="note-stem"></div><div class="note-dot"></div></div>`;
      el.querySelector("b").textContent = n.title;
      el.querySelector(".n").textContent = n.num || "";
      el.querySelector(".t").textContent = n.text || "";
      notes.push(new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat(n.at).addTo(map));
    }
    // Labels that would overlap an earlier one get a longer stem, so they stack instead.
    const boxes = [];
    for (const m of notes) {
      const pt = map.project(m.getLngLat());
      const label = m.getElement().querySelector(".note-label");
      const stem = m.getElement().querySelector(".note-stem");
      const w = label.offsetWidth || 210, h = label.offsetHeight || 56;
      let len = 34;
      const box = () => ({ x0: pt.x - w / 2, x1: pt.x + w / 2, y1: pt.y - len - 6, y0: pt.y - len - 6 - h });
      for (let tries = 0; tries < 4 && boxes.some((b) => { const a = box(); return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0; }); tries++) len += h + 10;
      stem.style.height = `${len}px`;
      boxes.push(box());
    }
  }

  // ---------- opening ----------

  function spinCity() {
    stopSpin();
    const tick = () => {
      map.rotateTo(map.getBearing() + 0.035, { duration: 0 });
      spin = requestAnimationFrame(tick);
    };
    spin = requestAnimationFrame(tick);
  }
  function stopSpin() {
    if (spin) cancelAnimationFrame(spin);
    spin = null;
  }

  function leaveIntro() {
    if (!document.body.classList.contains("intro")) return;
    document.body.classList.remove("intro");
    stopSpin();
  }

  function home() {
    pause();
    clearNotes();
    chapter = null;
    history.replaceState(null, "", location.pathname);
    document.body.classList.add("intro");
    if (ready) Views.setView("city");
    map.flyTo({ ...heroCamera(), duration: 2500, essential: true });
    map.once("moveend", () => { if (document.body.classList.contains("intro")) spinCity(); });
  }

  // ---------- tour ----------

  function later(ms, fn) { tour.timers.push(setTimeout(fn, ms)); }

  function play() {
    if (!ready) { tour.want = true; go(chapter && CHAPTERS.includes(chapter) ? chapter.id : "city", { tourStep: true }); setTourUi(true); return; }
    tour.playing = true;
    setTourUi(true);
    const start = chapter && CHAPTERS.includes(chapter) && !document.body.classList.contains("intro") ? CHAPTERS.indexOf(chapter) : 0;
    runChapter(start);
  }

  function setTourUi(on) {
    document.body.classList.toggle("touring", on);
    $("#tour-btn").setAttribute("aria-pressed", String(on));
    $("#tour-btn").textContent = on ? "❚❚ Pause" : "▶ Tour";
  }

  function runChapter(i) {
    tour.timers.forEach(clearTimeout);
    tour.timers = [];
    if (i >= CHAPTERS.length) return pause();
    const c = CHAPTERS[i];
    document.body.style.setProperty("--dur", `${c.tour}ms`);
    go(c.id, { tourStep: true });
    if (c.id === "city") later(2700, () => { if (tour.playing) spinCity(); });
    if (c.id === "ridership") later(2800, () => Ridership.tourPlay(5, 600));
    if (c.id === "build") {
      // Fly to the first three picked sites, then back out.
      const sites = Gaps.picks().slice(0, 3);
      sites.forEach((at, k) => later(6500 + k * 6000, () => {
        if (!tour.playing) return;
        map.flyTo({ center: at, zoom: 12.9, pitch: 58, bearing: -16 + k * 25, padding: padding(), duration: 2400, essential: true });
      }));
    }
    later(c.tour, () => { if (tour.playing) { stopSpin(); Ridership.stop(); runChapter(i + 1); } });
  }

  function pause() {
    if (!tour.playing && !tour.want) return;
    tour.playing = false;
    tour.want = false;
    tour.timers.forEach(clearTimeout);
    tour.timers = [];
    stopSpin();
    setTourUi(false);
  }

  // ---------- wiring ----------

  function set3D(on) {
    Views.set3D(on);
    Gaps.set3D(on);
  }

  function setHidden(hidden) {
    document.body.classList.toggle("ui-hidden", hidden);
    $("#ui-show").hidden = !hidden;
    // Re-frame the chapter for the space the panels left (or now take).
    if (ready && chapter) { move(chapter.camera, { duration: 900 }); map.once("moveend", () => refreshNotes()); }
  }

  function bind(mapInstance) {
    map = mapInstance;
    buildStrip();
    document.querySelectorAll("[data-action]").forEach((b) => (b.onclick = () => {
      const a = b.dataset.action;
      if (a === "tour") play();
      else if (a === "explore") go("city");
      else if (a === "home") home();
      else if (a === "prev") step(-1);
      else if (a === "next") step(1);
    }));
    $("#tour-btn").onclick = () => (tour.playing || tour.want ? pause() : play());
    $(".fold").onclick = () => {
      document.body.classList.toggle("folded");
      $(".fold").textContent = document.body.classList.contains("folded") ? "+" : "–";
    };
    $("#ui-show").onclick = () => setHidden(false);
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target instanceof Element ? e.target : document.body;
      if (t.closest("input, textarea, select")) return;
      if (e.key === "ArrowRight") { e.preventDefault(); step(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); }
      else if (e.key === " " && !t.closest("button, summary")) { e.preventDefault(); tour.playing ? pause() : play(); }
      else if (e.key === "h" || e.key === "H") setHidden(!document.body.classList.contains("ui-hidden"));
    });
    // Any hand on the map pauses the tour.
    for (const ev of ["mousedown", "wheel", "touchstart"]) map.on(ev, (e) => { if (e.originalEvent) pause(); });
    window.addEventListener("hashchange", () => {
      const id = location.hash.slice(1);
      if (byId(id) && (!chapter || chapter.id !== id)) go(id, { fromHash: true });
    });

    for (const ev of ["mousedown", "touchstart"]) map.on(ev, () => stopSpin());

    const id = location.hash.slice(1);
    if (byId(id)) go(id, { fromHash: true });
    else {
      // The opening: low over Midtown, slowly turning, with the live trains.
      map.jumpTo(heroCamera());
      map.once("load", () => { if (document.body.classList.contains("intro")) spinCity(); });
    }
    // On a phone the map credits fold into their (i) button, clear of the chapter buttons.
    map.once("load", () => {
      if (narrow()) document.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
    });
  }

  // Low over Midtown with the buildings up, the city to the right of the title.
  function heroCamera() {
    const left = narrow() ? 0 : Math.min(760, innerWidth * 0.45);
    const k = Math.log2(Math.max(Math.min((innerWidth - left) / 1150, innerHeight / 1080), 0.3));
    // Buildings only exist in the tiles from about zoom 13, so stay above that.
    return { center: [-73.986, 40.754], zoom: Math.max(14.1 + k, 13.6), pitch: 66, bearing: 29,
      padding: { top: narrow() ? 0 : 60, bottom: narrow() ? innerHeight * 0.6 : 0, left, right: 0 } };
  }

  function onReady() {
    ready = true;
    if (pending) {
      const id = pending;
      pending = null;
      go(id, { fromHash: true, tourStep: tour.want });
    } else {
      Views.setView("city");
    }
    if (tour.want) { tour.want = false; play(); }
  }

  return {
    bind, ready: onReady, go, pause, padding, set3D, refreshNotes, clearNotes,
    get chapter() { return chapter; },
  };
})();

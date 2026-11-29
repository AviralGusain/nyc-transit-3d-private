// Shared pieces for every chapter: the colour ramps, number formatting, the chapter card's blocks
// (question, headline number, controls, a horizontal legend that doubles as a histogram, takeaway,
// method), and one hover popup for the whole map, so two layers under the cursor never open two.
//
// Colour ramps are banded (each band is one colour) and were checked with the dataviz palette
// validator against the land colour: every step is at least 2:1 against it, lightness rises
// monotonically, and each ramp stays within one hue family.
//   amber - people (People, Transit need, Ridership by hour)
//   blue  - distance to the subway
//   teal  - new riders a station would add (Where to build)
//   blue <-> grey <-> red - model error (too low / about right / too high)

const UI = (() => {
  const RAMP = {
    amber: ["#7e4d2e", "#9f602a", "#bf751a", "#dc8e05", "#edad3e", "#fccd6c", "#ffedc0"],
    blue: ["#425c82", "#4a7fb4", "#46a6e6", "#7bcbf6", "#c0edff"],
    teal: ["#1f6763", "#268e7e", "#39b694", "#5fdea6", "#aaffc1"],
    // too low (strong, mild), about right, too high (mild, strong)
    error: ["#4c99f8", "#517dae", "#5b5b5b", "#b46957", "#f75e51"],
  };
  const NONE = "#252b3a";       // a hexagon with nobody in it
  const NOT_RANKED = "#2c3243"; // parks, airports, Staten Island

  // ---------- numbers ----------

  const n0 = (x) => (x == null || Number.isNaN(+x) ? "–" : Math.round(x).toLocaleString("en-US"));
  const big = (x) => (x >= 1e6 ? `${(x / 1e6).toFixed(1)} million` : n0(x));
  const ordinal = (n) => {
    const s = ["th", "st", "nd", "rd"], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  };
  const km = (m) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);
  // 1000 -> "1k", 1500 -> "1.5k", 400 -> "400"
  const short = (x) => (x >= 1000 ? `${+(x / 1000).toFixed(x % 1000 ? 1 : 0)}k` : `${Math.round(x)}`);
  // Round to a "nice" legend break: 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8 × 10^k.
  function nice(x) {
    if (x <= 0) return 0;
    const k = 10 ** Math.floor(Math.log10(x));
    const m = x / k;
    const steps = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10];
    return steps.reduce((best, s) => (Math.abs(s - m) < Math.abs(best - m) ? s : best)) * k;
  }
  // Bands from ascending upper limits (last = Infinity): long labels for popups, short for the legend.
  function bandsFrom(limits, colors, { unit = "", first = null } = {}) {
    return limits.map((max, i) => {
      const lo = i === 0 ? null : limits[i - 1];
      let label, s;
      if (i === 0) { label = first || `under ${n0(max)}`; s = `<${short(max)}`; }
      else if (max === Infinity) { label = `${n0(lo)}+`; s = `${short(lo)}+`; }
      else { label = `${n0(lo)}–${n0(max)}`; s = `${short(lo)}–${short(max)}`; }
      return { max, color: colors[i], label: label + unit, short: s };
    });
  }

  // Shares of values in each band (values above the previous limit, up to and including this one).
  function shares(values, bands) {
    const v = values.filter((x) => x != null && !Number.isNaN(x));
    let lo = -Infinity;
    return bands.map(({ max }) => {
      const s = v.filter((x) => x > lo && x <= max).length / Math.max(v.length, 1);
      lo = max;
      return s;
    });
  }

  // MapLibre step expression over a property, with a colour for missing values.
  function stepFill(prop, bands, missing = "rgba(0,0,0,0)", zero = null) {
    const expr = ["step", ["coalesce", ["get", prop], -1], missing, 0, zero || bands[0].color];
    if (zero) expr.push(0.0001, bands[0].color);
    bands.slice(0, -1).forEach((b, i) => expr.push(b.max + 0.001, bands[i + 1].color));
    return expr;
  }

  // ---------- chapter card blocks ----------

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // Segmented control: one row of mutually exclusive buttons.
  function seg(attr, options, active, label) {
    return `<div class="seg" role="group" aria-label="${esc(label)}">${options.map(([k, v]) =>
      `<button type="button" data-${attr}="${k}" aria-pressed="${k === active}">${v}</button>`).join("")}</div>`;
  }

  // Horizontal banded legend that doubles as a histogram: equal-width colour steps, each with a bar
  // above it showing the share of cells in that band.
  function bands(list, s, { caption = "", shareLabel = "of hexagons" } = {}) {
    const max = Math.max(...s, 0.0001);
    return `<figure class="legend">
      ${caption ? `<figcaption>${caption}</figcaption>` : ""}
      <div class="steps" style="--n:${list.length}">${list.map((b, i) => `<div class="step" title="${esc(b.label)}: ${Math.round(s[i] * 100)}% ${shareLabel}">
          <span class="share"><span style="height:${Math.max(1, (s[i] / max) * 100)}%"></span><em>${Math.round(s[i] * 100)}%</em></span>
          <i style="background:${b.color}"></i>
          <span class="step-label">${b.short || b.label}</span>
        </div>`).join("")}</div>
      <div class="legend-foot">Bars: share ${shareLabel}</div>
    </figure>`;
  }

  // Continuous ramp with tick labels.
  function ramp(colors, ticks, caption) {
    return `<figure class="legend">
      ${caption ? `<figcaption>${caption}</figcaption>` : ""}
      <div class="ramp" style="background:linear-gradient(to right, ${colors.join(", ")})"></div>
      <div class="ramp-ticks">${ticks.map((t) => `<span>${t}</span>`).join("")}</div>
    </figure>`;
  }

  // A toggle row (checkbox) with an optional symbol.
  function toggle(attr, key, on, label, symbol = "") {
    return `<label class="toggle-row"><input type="checkbox" data-${attr}="${key}" ${on ? "checked" : ""} />
      ${symbol}<span>${label}</span></label>`;
  }

  // The chapter card body. `stat` is the headline number: [value, sentence after it].
  function card({ title, stat = null, controls = "", body = "", takeaway = "", more = "" }) {
    return `<h2 class="question">${title}</h2>
      ${stat ? `<p class="stat"><b>${stat[0]}</b> <span>${stat[1]}</span></p>` : ""}
      ${takeaway ? `<p class="takeaway">${takeaway}</p>` : ""}
      ${controls ? `<div class="controls">${controls}</div>` : ""}
      ${body}
      ${more ? `<details class="more" ${moreOpen ? "open" : ""}><summary>How this is made</summary><div class="more-body">${more}</div></details>` : ""}`;
  }
  let moreOpen = false;   // remember whether the reader opened "How this is made"
  document.addEventListener("toggle", (e) => {
    if (e.target.matches && e.target.matches("details.more")) moreOpen = e.target.open;
  }, true);

  function message(text, detail = "") {
    return `<p class="key-message">${text}</p>${detail ? `<p class="key-detail">${detail}</p>` : ""}`;
  }

  // ---------- popup ----------
  // Layers register a priority and a render function; on each mouse move the highest-priority
  // feature under the cursor that renders something gets the one popup.

  let map, popup;
  const hovers = [];          // {layer, priority, render(feature, allFeatures, event)}
  let pending = null;

  function onHover(layer, priority, render) {
    hovers.push({ layer, priority, render });
    hovers.sort((a, b) => b.priority - a.priority);
  }

  // content: {title, sub, lead: [value, label], rows: [[k, v]], notes: [text], node, after}
  function content(c) {
    const wrap = document.createElement("div");
    wrap.className = "pop";
    const add = (tag, cls, text) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text != null) el.textContent = text;
      wrap.appendChild(el);
      return el;
    };
    add("div", "pop-title", c.title);
    if (c.sub) add("div", "pop-sub", c.sub);
    if (c.node) wrap.appendChild(c.node);
    if (c.lead) {
      const lead = add("div", "pop-lead");
      const b = document.createElement("b");
      b.textContent = c.lead[0];
      const s = document.createElement("span");
      s.textContent = c.lead[1];
      lead.append(b, s);
    }
    if (c.rows && c.rows.length) {
      const dl = add("dl", "pop-rows");
      for (const [k, v] of c.rows) {
        const dt = document.createElement("dt");
        dt.textContent = k;
        const dd = document.createElement("dd");
        dd.textContent = v;
        dl.append(dt, dd);
      }
    }
    if (c.after) wrap.appendChild(c.after);
    for (const n of c.notes || []) add("p", "pop-note", n);
    return wrap;
  }

  function visible(id) {
    return map.getLayer(id) && map.getLayoutProperty(id, "visibility") !== "none";
  }

  function update(e) {
    const active = hovers.filter((h) => visible(h.layer));
    if (!active.length) return hide();
    const feats = map.queryRenderedFeatures(e.point, { layers: [...new Set(active.map((h) => h.layer))] });
    for (const h of active) {
      const f = feats.find((x) => x.layer.id === h.layer);
      if (!f) continue;
      const c = h.render(f, feats, e);
      if (!c) continue;
      const at = c.at || (f.geometry.type === "Point" ? f.geometry.coordinates : e.lngLat);
      popup.setLngLat(at).setDOMContent(content(c)).addTo(map);
      map.getCanvas().style.cursor = "pointer";
      return;
    }
    hide();
  }

  function hide() {
    if (popup) popup.remove();
    if (map) map.getCanvas().style.cursor = "";
  }

  function initPopup(mapInstance) {
    map = mapInstance;
    popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 14, maxWidth: "320px" });
    map.on("mousemove", (e) => {
      pending = e;
      requestAnimationFrame(() => { if (pending) { update(pending); pending = null; } });
    });
    map.getCanvas().addEventListener("mouseleave", hide);
    // Touch screens have no hover: a tap shows the same popup.
    map.on("click", (e) => update(e));
    map.on("movestart", () => { if (!pending) hide(); });
  }

  return {
    RAMP, NONE, NOT_RANKED,
    n0, big, ordinal, km, short, nice, bandsFrom, shares, stepFill,
    seg, bands, ramp, toggle, card, message, esc,
    initPopup, onHover, hidePopup: hide,
  };
})();

// App: wires controls, the three design options, the summary blurb and the detail panel.
(function () {
  const { SKI_TYPES, score, confidence } = window.VSFScore;
  const BASEMAPS = window.VSF_BASEMAPS;
  const $ = (id) => document.getElementById(id);

  const state = {
    data: null,
    skiType: "allmtn",
    spine: "all",
    design: "pins",
    dayOffset: 0,        // 0 = today, 1 = tomorrow, ...
    selected: null,      // mountain id
  };

  // ---------- color scale (bad -> good) ----------
  const STOPS = [
    [0, [178, 34, 34]],    // red: bad
    [30, [240, 128, 60]],
    [50, [250, 212, 90]],  // yellow: meh
    [70, [140, 200, 100]],
    [100, [26, 140, 70]],  // green: great
  ];
  function color(s) {
    for (let i = 1; i < STOPS.length; i++) {
      if (s <= STOPS[i][0]) {
        const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i];
        const t = (s - a) / (b - a);
        const c = ca.map((v, k) => Math.round(v + (cb[k] - v) * t));
        return `rgb(${c.join(",")})`;
      }
    }
    return `rgb(${STOPS[STOPS.length - 1][1].join(",")})`;
  }
  const rgbArr = (s) => color(s).match(/\d+/g).map(Number);

  // ---------- helpers ----------
  const di = () => state.data.todayIndex + state.dayOffset;
  const visible = () => state.data.mountains.filter((m) => state.spine === "all" || m.spine === state.spine);
  const fmtIn = (x) => (x == null ? "–" : x < 0.05 ? "0\"" : x.toFixed(x < 1 ? 1 : 0) + "\"");
  const fmtT = (x) => (x == null ? "–" : Math.round(x) + "°");
  const typeLabel = () => SKI_TYPES.find((t) => t.id === state.skiType).label;
  function dayLabel(offset, long) {
    if (offset === 0) return "Today";
    if (offset === 1) return "Tomorrow";
    const d = new Date(state.data.dates[state.data.todayIndex + offset] + "T12:00:00");
    return d.toLocaleDateString(undefined, long ? { weekday: "long", month: "short", day: "numeric" } : { weekday: "short", month: "numeric", day: "numeric" });
  }
  function ranked() {
    return visible().map((m) => ({ m, r: score(m, di(), state.skiType) })).sort((a, b) => b.r.score - a.r.score);
  }

  // ---------- controls ----------
  function initControls() {
    $("skiType").innerHTML = SKI_TYPES.map((t) => `<option value="${t.id}">${t.label}</option>`).join("");
    $("skiType").onchange = (e) => { state.skiType = e.target.value; render(); };
    for (const groupId of ["spine", "design"]) {
      $(groupId).addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b) return;
        [...$(groupId).children].forEach((x) => x.classList.toggle("on", x === b));
        state[groupId] = b.dataset.v;
        if (groupId === "spine") fitMap();
        render();
      });
    }
    $("refresh").onclick = () => load(true);
    $("dismiss").onclick = () => { $("summary").hidden = true; sessionStorage.setItem("vsf-dismissed", "1"); };
    $("letsGo").onclick = () => {
      $("summary").hidden = true;
      sessionStorage.setItem("vsf-dismissed", "1");
      const best = ranked()[0];
      if (best) select(best.m.id);
    };
  }

  function renderDays() {
    const nDays = state.data.dates.length - state.data.todayIndex;
    $("days").innerHTML = Array.from({ length: nDays }, (_, o) => {
      const c = confidence(o, 0);
      return `<button data-o="${o}" class="${o === state.dayOffset ? "on" : ""}"><span class="d1">${dayLabel(o)}</span><span class="d2 conf-${c}">● ${c} confidence</span></button>`;
    }).join("");
    $("days").onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      state.dayOffset = +b.dataset.o;
      render();
    };
  }

  // ---------- summary blurb (template; Berton's AI agent replaces this) ----------
  function renderSummary() {
    if (sessionStorage.getItem("vsf-dismissed")) return;
    const r = ranked();
    if (!r.length) return;
    const [a, b] = r;
    const fa = a.r.facts;
    let txt = `Best bet for <b>${typeLabel().toLowerCase()}</b> ${state.dayOffset < 2 ? dayLabel(state.dayOffset).toLowerCase() : "on " + dayLabel(state.dayOffset, true)}: <b>${a.m.name}</b> (score ${a.r.score}) with ${fmtIn(fa.snow24)} new snow, ${fa.surface.toLowerCase()} surface and a high of ${fmtT(fa.tmax)}.`;
    if (b) txt += ` Runner-up: ${b.m.name} (${b.r.score}).`;
    const rainy = r.filter((x) => x.r.facts.rain24 > 0.1).map((x) => x.m.name);
    if (rainy.length) txt += ` Heads up: rain at ${rainy.slice(0, 3).join(", ")}${rainy.length > 3 ? " and more" : ""}.`;
    const icy = r.filter((x) => x.r.facts.ice >= 0.6).length;
    if (icy) txt += ` Ice risk at ${icy} mountain${icy > 1 ? "s" : ""}.`;
    $("summaryText").innerHTML = txt;
    $("summary").hidden = false;
  }

  // ---------- legend ----------
  function renderLegend() {
    const grad = STOPS.map(([s]) => `${color(s)} ${s}%`).join(",");
    $("legend").innerHTML = `${typeLabel()} score<div class="bar" style="background:linear-gradient(90deg,${grad})"></div><div class="ends"><span>0 · bad</span><span>100 · great</span></div>`;
  }

  // ---------- Leaflet map shared by designs A and C ----------
  let map, layer, heatOverlay, baseLayer;
  const VT_BOUNDS = L.latLngBounds([42.70, -73.45], [45.03, -71.45]);
  function initMap() {
    map = L.map("map", { zoomControl: true, attributionControl: true }).fitBounds(VT_BOUNDS);
    layer = L.layerGroup().addTo(map);
    $("basemap").innerHTML = BASEMAPS.map((b) => `<button data-v="${b.id}" title="${b.title}">${b.label}</button>`).join("");
    $("basemap").onclick = (e) => {
      const b = e.target.closest("button");
      if (b) setBasemap(b.dataset.v);
    };
    let saved = null;
    try { saved = localStorage.getItem("vsf-basemap"); } catch (_) { /* storage blocked */ }
    setBasemap(saved);
  }
  // Swaps only the background; pins, heat field, zoom and position stay put.
  function setBasemap(id) {
    const b = BASEMAPS.find((x) => x.id === id) || BASEMAPS[0];
    if (baseLayer) map.removeLayer(baseLayer);
    const tiles = [b.url, ...(b.overlays || [])].map((url, i) =>
      L.tileLayer(url, { maxZoom: 17, maxNativeZoom: b.nativeZoom, attribution: b.credit, zIndex: i + 1 }));
    baseLayer = L.layerGroup(tiles).addTo(map);
    for (const x of $("basemap").children) {
      x.classList.toggle("on", x.dataset.v === b.id);
      x.setAttribute("aria-pressed", x.dataset.v === b.id);
    }
    try { localStorage.setItem("vsf-basemap", b.id); } catch (_) { /* storage blocked */ }
  }
  function fitMap() {
    if (!map || !state.data) return;
    const pts = visible().map((m) => [m.lat, m.lon]);
    if (state.spine === "all") map.fitBounds(VT_BOUNDS);
    else map.fitBounds(L.latLngBounds(pts).pad(0.25));
  }

  // Design A: one colored pin per mountain, score inside.
  function renderPins() {
    layer.clearLayers();
    if (heatOverlay) { map.removeLayer(heatOverlay); heatOverlay = null; }
    for (const { m, r } of ranked()) {
      const sel = m.id === state.selected;
      const c = L.circleMarker([m.lat, m.lon], {
        radius: sel ? 17 : 14, color: sel ? "#111" : "#fff", weight: sel ? 3 : 2,
        fillColor: color(r.score), fillOpacity: 0.95,
      }).addTo(layer);
      c.bindTooltip(String(r.score), { permanent: true, direction: "center", className: "pin-label" });
      // Empty divIcon: the default pin icon would shift the name off its mountain.
      L.marker([m.lat, m.lon], { icon: L.divIcon({ className: "", iconSize: [0, 0] }), interactive: false, keyboard: false }).addTo(layer)
        .bindTooltip(m.name, { permanent: true, direction: m.labelLeft ? "left" : "right", offset: [m.labelLeft ? -16 : 16, 0], className: "name-label" });
      c.on("click", () => select(m.id));
    }
  }

  // Design C: smooth interpolated heat field (inverse-distance weighting) drawn
  // on a canvas, fading out away from ski areas, plus small dots.
  function renderHeat() {
    layer.clearLayers();
    if (heatOverlay) map.removeLayer(heatOverlay);
    const pts = ranked().map(({ m, r }) => ({ lat: m.lat, lon: m.lon, s: r.score, m }));
    const W = 160, H = 200;
    const cv = document.createElement("canvas");
    cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    const img = ctx.createImageData(W, H);
    const n = VT_BOUNDS.getNorth(), s = VT_BOUNDS.getSouth(), w = VT_BOUNDS.getWest(), e = VT_BOUNDS.getEast();
    for (let y = 0; y < H; y++) {
      const lat = n - (y / (H - 1)) * (n - s);
      for (let x = 0; x < W; x++) {
        const lon = w + (x / (W - 1)) * (e - w);
        let num = 0, den = 0, dmin = 1e9;
        for (const p of pts) {
          const dx = (lon - p.lon) * Math.cos((lat * Math.PI) / 180), dy = lat - p.lat;
          const d2 = dx * dx + dy * dy + 1e-6;
          dmin = Math.min(dmin, Math.sqrt(d2));
          const wgt = 1 / (d2 * d2);
          num += wgt * p.s; den += wgt;
        }
        const val = den ? num / den : 0;
        const [r, g, b] = rgbArr(val);
        const a = Math.exp(-((dmin / 0.16) ** 2)) * 200; // GUESS: ~11 mi fade radius
        const k = (y * W + x) * 4;
        img.data[k] = r; img.data[k + 1] = g; img.data[k + 2] = b; img.data[k + 3] = a;
      }
    }
    ctx.putImageData(img, 0, 0);
    heatOverlay = L.imageOverlay(cv.toDataURL(), VT_BOUNDS, { opacity: 0.85, interactive: false }).addTo(map);
    for (const p of pts) {
      const sel = p.m.id === state.selected;
      const c = L.circleMarker([p.lat, p.lon], { radius: sel ? 7 : 5, color: "#111", weight: sel ? 3 : 1.5, fillColor: "#fff", fillOpacity: 1 }).addTo(layer);
      c.bindTooltip(`${p.m.name} · ${p.s}`, { permanent: true, direction: p.m.labelLeft ? "left" : "right", offset: [p.m.labelLeft ? -8 : 8, 0], className: "name-label" });
      c.on("click", () => select(p.m.id));
    }
  }

  // Design B: mountains north->south down the spine, days across. A true heatmap grid.
  function renderGrid() {
    const nDays = state.data.dates.length - state.data.todayIndex;
    const groups = [["north", "Northern spine"], ["south", "Southern spine"]].filter(([g]) => state.spine === "all" || state.spine === g);
    let html = `<p class="grid-caption">${typeLabel()} score by day. Mountains run north to south. Faded, striped cells are low-confidence days. Small text: new snow / high temp.</p>`;
    html += `<table class="spine-grid"><thead><tr><th></th>`;
    for (let o = 0; o < nDays; o++) html += `<th>${dayLabel(o)}</th>`;
    html += `</tr><tr class="confrow"><th></th>`;
    for (let o = 0; o < nDays; o++) { const c = confidence(o, 0); html += `<th class="conf-${c}">${c}</th>`; }
    html += `</tr></thead><tbody>`;
    for (const [g, label] of groups) {
      html += `<tr><th class="sep" colspan="${nDays + 1}">${label}</th></tr>`;
      const ms = state.data.mountains.filter((m) => m.spine === g).sort((a, b) => b.lat - a.lat);
      for (const m of ms) {
        html += `<tr><th class="mtn" data-id="${m.id}">${m.name}</th>`;
        for (let o = 0; o < nDays; o++) {
          const r = score(m, state.data.todayIndex + o, state.skiType);
          const cls = [confidence(o, r.facts.spread) === "Low" ? "low" : "", m.id === state.selected && o === state.dayOffset ? "sel" : ""].join(" ");
          html += `<td class="${cls}" style="background:${color(r.score)}" data-id="${m.id}" data-o="${o}" title="${m.name}, ${dayLabel(o)}: ${r.facts.surface}"><span class="s">${r.score}</span><span class="x">${fmtIn(r.facts.snow24)} · ${fmtT(r.facts.tmax)}</span></td>`;
        }
        html += `</tr>`;
      }
    }
    html += `</tbody></table>`;
    $("grid").innerHTML = html;
    $("grid").onclick = (e) => {
      const t = e.target.closest("[data-id]");
      if (!t) return;
      if (t.dataset.o !== undefined) state.dayOffset = +t.dataset.o;
      select(t.dataset.id);
    };
  }

  // ---------- detail panel ----------
  function select(id) {
    state.selected = id;
    render();
    if (state.design !== "grid") {
      const m = state.data.mountains.find((x) => x.id === id);
      map.panTo([m.lat, m.lon]);
    }
  }

  function renderDetail() {
    const m = state.data.mountains.find((x) => x.id === state.selected);
    if (!m) return;
    const r = score(m, di(), state.skiType);
    const f = r.facts;
    const conf = confidence(state.dayOffset, f.spread);
    const nDays = state.data.dates.length - state.data.todayIndex;
    let h = `<h2>${m.name}</h2><div class="muted">${m.spine === "north" ? "Northern" : "Southern"} spine · summit ${m.summitFt.toLocaleString()} ft · base ${m.baseFt.toLocaleString()} ft</div>`;
    h += `<div class="bigscore"><div class="num" style="background:${color(r.score)}">${r.score}</div><div><b>${typeLabel()}</b>, ${dayLabel(state.dayOffset, true)}<br><span class="conf-${conf}">● ${conf} confidence</span>${f.spread > 0.5 ? ` · models differ by ${f.spread.toFixed(1)}"` : ""}</div></div>`;
    h += `<div style="margin-top:10px"><span class="chip">${f.surface}</span><span class="chip">${fmtIn(f.snow24)} new / ${fmtIn(f.snow72)} in 72h</span><span class="chip">${fmtT(f.tmin)} to ${fmtT(f.tmax)}</span>${f.rain24 > 0.01 ? `<span class="chip">${f.rain24.toFixed(2)}" rain</span>` : ""}${f.ice >= 0.3 ? `<span class="chip ice">Ice risk ${f.ice >= 0.6 ? "high" : "moderate"}</span>` : ""}<span class="chip">gusts ${Math.round(f.gust)} mph</span></div>`;
    if (r.why.length) h += `<div class="muted" style="margin-top:6px">Why: ${r.why.join(", ")}</div>`;

    h += `<h3>Week at the summit</h3><table><tr><th>Day</th><th>Snow</th><th>Rain</th><th>Lo/Hi</th><th>Gust</th><th>Score</th></tr>`;
    for (let o = 0; o < nDays; o++) {
      const rr = score(m, state.data.todayIndex + o, state.skiType), ff = rr.facts;
      h += `<tr class="${o === state.dayOffset ? "sel" : ""}"><td>${dayLabel(o)}</td><td>${fmtIn(ff.snow24)}</td><td>${ff.rain24 > 0.01 ? ff.rain24.toFixed(2) + '"' : "–"}</td><td>${fmtT(ff.tmin)}/${fmtT(ff.tmax)}</td><td>${Math.round(ff.gust)}</td><td><span style="display:inline-block;width:26px;border-radius:4px;text-align:center;background:${color(rr.score)}">${rr.score}</span></td></tr>`;
    }
    h += `</table>`;

    const day = m.days[di()];
    h += `<h3>What each model says (${dayLabel(state.dayOffset)})</h3><table><tr><th>Model</th><th>Snow</th><th>Rain</th><th>Hi</th></tr>`;
    for (const model of state.data.models) {
      const pm = day.perModel[model.id] || {};
      h += `<tr><td><a href="${model.url}" target="_blank" rel="noopener">${model.label}</a></td><td>${fmtIn(pm.snowfall_sum)}</td><td>${pm.rain_sum ? pm.rain_sum.toFixed(2) + '"' : "–"}</td><td>${fmtT(pm.temperature_2m_max)}</td></tr>`;
    }
    h += `<tr><td><b>Blend (average)</b></td><td><b>${fmtIn(day.snowfall_sum)}</b></td><td>${day.rain_sum ? day.rain_sum.toFixed(2) + '"' : "–"}</td><td>${fmtT(day.temperature_2m_max)}</td></tr></table>`;
    if (state.data.failedModels.length) h += `<div class="muted">Unavailable right now: ${state.data.failedModels.map((x) => x.model.label).join(", ")}</div>`;

    h += `<h3>National Weather Service</h3><div class="nws" id="nws">Loading NWS forecast…</div>`;
    h += `<div class="note"><b>Trail level (e.g. Chin Clip vs Nosedive):</b> not yet. Weather models are ~1.5 to 13 km grids, so two trails on one mountain get the same numbers. Getting there needs trail aspect, elevation and sun exposure plus the resort's daily grooming report. See README.</div>`;
    $("detail").innerHTML = h;

    const forId = m.id;
    window.VSFData.loadNwsForecast(m).then((nws) => {
      if (state.selected !== forId || !$("nws")) return;
      $("nws").innerHTML = nws.periods.map((p) => `<p><b>${p.name}:</b> ${p.detailedForecast}</p>`).join("") + `<a href="${nws.link}" target="_blank" rel="noopener">Full NWS point forecast ↗</a>`;
    }).catch((err) => {
      if ($("nws")) $("nws").innerHTML = `<span class="muted">Couldn't load NWS (${err.message}). <a href="https://forecast.weather.gov/MapClick.php?lat=${m.lat}&lon=${m.lon}" target="_blank" rel="noopener">Open on weather.gov ↗</a></span>`;
    });
  }

  // ---------- render ----------
  let lastDetailKey = "";
  function render() {
    if (!state.data) return;
    renderDays();
    renderLegend();
    const isGrid = state.design === "grid";
    $("map").hidden = isGrid;
    $("grid").hidden = !isGrid;
    $("basemap").hidden = isGrid;
    if (isGrid) renderGrid();
    else {
      map.invalidateSize();
      state.design === "heat" ? renderHeat() : renderPins();
    }
    // Only re-render the detail panel (and refetch NWS) when something it shows changed.
    const key = [state.selected, state.dayOffset, state.skiType, state.data.fetchedAt].join("|");
    if (state.selected && key !== lastDetailKey) { lastDetailKey = key; renderDetail(); }
    renderSummary();
  }

  async function load(force) {
    $("status").className = "status";
    $("status").textContent = "Loading forecasts…";
    try {
      state.data = await window.VSFData.loadForecast({ force });
      $("status").textContent = "";
      $("modelList").textContent = state.data.models.map((m) => m.label).join(", ");
      $("fetchedAt").textContent = ` Updated ${new Date(state.data.fetchedAt).toLocaleString()}.`;
      fitMap();
      lastDetailKey = "";
      render();
    } catch (err) {
      $("status").className = "status error";
      $("status").textContent = "Couldn't load forecasts: " + err.message;
      console.error(err);
    }
  }

  initControls();
  initMap();
  load(false);
})();

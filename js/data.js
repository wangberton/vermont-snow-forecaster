// Data layer: pulls free forecasts and blends them.
//
// Sources (all free, no API key, called straight from the browser):
//   - Open-Meteo (https://open-meteo.com) -- one request PER WEATHER MODEL,
//     each covering every mountain at its summit elevation. This is the spot
//     where Berton's future "one subagent per model" design plugs in: each
//     fetchModel() call below is what a model subagent would do.
//   - NWS / api.weather.gov -- the official US forecast text, fetched only
//     when you open a mountain's detail panel.

(function () {
  const FT_TO_M = 0.3048;

  // Weather models to blend. Add or remove models here.
  const MODELS = [
    { id: "gfs_seamless",  label: "NOAA GFS + HRRR", url: "https://open-meteo.com/en/docs/gfs-api" },
    { id: "ecmwf_ifs025",  label: "ECMWF IFS",       url: "https://open-meteo.com/en/docs/ecmwf-api" },
    { id: "gem_seamless",  label: "Canada GEM",      url: "https://open-meteo.com/en/docs/gem-api" },
    { id: "icon_seamless", label: "DWD ICON",        url: "https://open-meteo.com/en/docs/dwd-api" },
  ];

  const DAILY_VARS = [
    "snowfall_sum",          // inches (with precipitation_unit=inch)
    "rain_sum",              // inches
    "precipitation_sum",     // inches
    "temperature_2m_max",    // F
    "temperature_2m_min",    // F
    "wind_gusts_10m_max",    // mph
    "weather_code",
  ];

  const PAST_DAYS = 3;       // we need recent history for "new snow in 72h" and refreeze risk
  const FORECAST_DAYS = 7;
  const CACHE_KEY = "vsf-forecast-v1";
  const CACHE_MINUTES = 30;

  function buildUrl(model) {
    const m = window.MOUNTAINS;
    const p = new URLSearchParams({
      latitude: m.map((x) => x.lat).join(","),
      longitude: m.map((x) => x.lon).join(","),
      elevation: m.map((x) => Math.round(x.summitFt * FT_TO_M)).join(","),
      daily: DAILY_VARS.join(","),
      models: model.id,
      temperature_unit: "fahrenheit",
      wind_speed_unit: "mph",
      precipitation_unit: "inch",
      timezone: "America/New_York",
      past_days: String(PAST_DAYS),
      forecast_days: String(FORECAST_DAYS),
    });
    return "https://api.open-meteo.com/v1/forecast?" + p.toString();
  }

  // One "model subagent": fetch one model for every mountain.
  async function fetchModel(model) {
    const res = await fetch(buildUrl(model));
    if (!res.ok) throw new Error(model.id + " HTTP " + res.status);
    let json = await res.json();
    if (!Array.isArray(json)) json = [json]; // a single location comes back as an object
    return json.map((loc) => {
      const out = { time: loc.daily.time };
      for (const v of DAILY_VARS) {
        // Open-Meteo sometimes suffixes keys with the model name.
        out[v] = loc.daily[v] ?? loc.daily[v + "_" + model.id] ?? loc.daily.time.map(() => null);
      }
      return out;
    });
  }

  const mean = (xs) => {
    const ok = xs.filter((x) => x !== null && x !== undefined && !Number.isNaN(x));
    return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
  };

  // The "orchestrator": run every model, then blend with a simple average.
  // GUESS: equal weights. A smarter blend (e.g. weight HRRR more for day 1,
  // ECMWF more for days 3-7) is a great job for Berton's orchestrator agent.
  async function loadForecast({ force = false } = {}) {
    if (!force) {
      try {
        const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
        if (cached && Date.now() - cached.fetchedAt < CACHE_MINUTES * 60e3) return cached;
      } catch (_) { /* ignore bad cache */ }
    }

    // Retry each model once: a single model hiccuping is common.
    const withRetry = (model) => fetchModel(model).catch(() => fetchModel(model));
    const settled = await Promise.allSettled(MODELS.map(withRetry));
    const okModels = [];
    const failed = [];
    settled.forEach((r, i) => (r.status === "fulfilled" ? okModels.push({ model: MODELS[i], data: r.value }) : failed.push({ model: MODELS[i], error: String(r.reason) })));
    if (!okModels.length) throw new Error("No forecast model could be loaded. " + failed.map((f) => f.error).join("; "));

    const dates = okModels[0].data[0].time;
    const mountains = window.MOUNTAINS.map((mtn, mi) => {
      const days = dates.map((date, di) => {
        const perModel = {};
        const blended = {};
        for (const v of DAILY_VARS) {
          const vals = okModels.map(({ model, data }) => {
            const x = data[mi][v][di];
            perModel[model.id] = perModel[model.id] || {};
            perModel[model.id][v] = x;
            return x;
          });
          blended[v] = v === "weather_code" ? Math.max(...vals.filter((x) => x != null), 0) : mean(vals);
        }
        const snowVals = okModels.map(({ model }) => perModel[model.id].snowfall_sum).filter((x) => x != null);
        blended.snowSpread = snowVals.length > 1 ? Math.max(...snowVals) - Math.min(...snowVals) : 0;
        return { date, ...blended, perModel };
      });
      return { ...mtn, days };
    });

    const result = {
      fetchedAt: Date.now(),
      dates,
      todayIndex: PAST_DAYS,
      models: okModels.map((m) => m.model),
      failedModels: failed,
      mountains,
    };
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(result)); } catch (_) { /* storage full: fine */ }
    return result;
  }

  // NWS text forecast for one mountain (official, human-written-ish).
  async function loadNwsForecast(mtn) {
    const pt = await fetch(`https://api.weather.gov/points/${mtn.lat.toFixed(4)},${mtn.lon.toFixed(4)}`).then((r) => {
      if (!r.ok) throw new Error("NWS points HTTP " + r.status);
      return r.json();
    });
    const fc = await fetch(pt.properties.forecast).then((r) => {
      if (!r.ok) throw new Error("NWS forecast HTTP " + r.status);
      return r.json();
    });
    return {
      periods: fc.properties.periods.slice(0, 4),
      link: `https://forecast.weather.gov/MapClick.php?lat=${mtn.lat}&lon=${mtn.lon}`,
    };
  }

  window.VSFData = { MODELS, loadForecast, loadNwsForecast };
})();

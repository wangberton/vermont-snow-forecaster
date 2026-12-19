// =====================================================================
//  PLACEHOLDER SCORING  --  every number in this file is a GUESS.
// =====================================================================
// Turns blended weather into (a) a surface-condition label and (b) a
// 0-100 score per ski type. It knows nothing about grooming reports,
// base depth, snowmaking, or which trails are open, so treat scores as
// "how good does the weather look for this kind of skiing".
//
// This is a natural thing for Berton to replace with an "analyst" agent
// later. Keep the same output shape ({ score, why }) and the map won't care.

(function () {
  const clamp = (x, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, x));
  const n = (x) => (x == null || Number.isNaN(x) ? 0 : x);

  const SKI_TYPES = [
    { id: "allmtn",  label: "All-mountain" },
    { id: "carving", label: "Carving / groomers" },
    { id: "powder",  label: "Powder" },
    { id: "trees",   label: "Trees / glades" },
  ];

  // Facts about one mountain on one day (index di in mtn.days).
  function dayFacts(mtn, di) {
    const d = (i) => mtn.days[i] || {};
    const today = d(di);
    const snow24 = n(today.snowfall_sum);
    const snow48 = snow24 + n(d(di - 1).snowfall_sum);
    const snow72 = snow48 + n(d(di - 2).snowfall_sum);
    const rain24 = n(today.rain_sum);
    const rain48 = rain24 + n(d(di - 1).rain_sum);
    const tmax = today.temperature_2m_max;
    const tmin = today.temperature_2m_min;
    const gust = n(today.wind_gusts_10m_max);
    const prevMax = d(di - 1).temperature_2m_max;

    // Ice risk 0..1. GUESS thresholds:
    //  - rain in last 48h followed by a hard freeze -> refrozen crust
    //  - rain falling on a sub-freezing day -> freezing rain / glaze
    //  - yesterday above freezing, today's low well below -> refreeze
    let ice = 0;
    if (rain48 > 0.05 && n(tmin) < 30) ice = Math.max(ice, Math.min(1, 0.5 + rain48 * 2));
    if (rain24 > 0.02 && n(tmin) < 32 && n(tmax) < 36) ice = Math.max(ice, 0.8);
    if (n(prevMax) > 34 && n(tmin) < 26) ice = Math.max(ice, 0.5);
    if (snow24 >= 3) ice *= 0.4; // fresh snow covers a crust (somewhat)

    let surface;
    if (rain24 > 0.1 && n(tmax) > 33) surface = "Wet / rain-soaked";
    else if (ice >= 0.6) surface = "Refrozen / icy";
    else if (snow24 >= 4) surface = "Fresh powder";
    else if (snow72 >= 3) surface = "Packed powder";
    else if (n(tmax) > 38 && n(tmin) < 30) surface = "Spring corn";
    else if (ice >= 0.3) surface = "Firm / granular";
    else surface = "Groomed packed";

    return { snow24, snow48, snow72, rain24, rain48, tmax, tmin, gust, ice, surface, spread: n(today.snowSpread) };
  }

  function scoreFor(type, f) {
    const why = [];
    let s;
    const rainPenalty = 45 * Math.min(1, f.rain48 / 0.3);
    const icePenalty = 40 * f.ice;
    const windPenalty = f.gust > 45 ? 15 : f.gust > 35 ? 6 : 0; // lift holds at the summit
    const cold = n(f.tmax) < 5 ? 12 : 0;

    if (type === "powder") {
      s = Math.min(100, f.snow24 * 11 + (f.snow72 - f.snow24) * 4);
      if (f.snow24 >= 6) why.push(`${f.snow24.toFixed(1)}" new`);
      s -= rainPenalty + icePenalty * 0.5 + windPenalty * 1.3 + (n(f.tmax) > 34 ? 20 : 0);
    } else if (type === "trees") {
      // Trees need deep, recent snow but are sheltered from wind.
      s = Math.min(100, f.snow72 * 7 + f.snow24 * 3);
      s -= rainPenalty + icePenalty * 0.8 + (n(f.tmax) > 36 ? 15 : 0);
      if (f.snow72 >= 8) why.push(`${f.snow72.toFixed(0)}" in 3 days`);
    } else if (type === "carving") {
      s = 72;
      if (f.rain48 < 0.02 && n(f.tmax) < 32 && f.ice < 0.3) { s += 12; why.push("cold & dry"); }
      if (f.snow24 >= 0.5 && f.snow24 <= 4) { s += 8; why.push("fresh coat on groomers"); }
      if (n(f.tmax) > 40) s -= 10; // soft by afternoon
      s -= rainPenalty * 0.8 + icePenalty + windPenalty + cold;
    } else {
      // all-mountain: average of the other three
      const parts = ["carving", "powder", "trees"].map((t) => scoreFor(t, f).score);
      return { score: Math.round(parts.reduce((a, b) => a + b, 0) / 3), why: [] };
    }
    if (f.rain48 > 0.1) why.push(`${f.rain48.toFixed(2)}" rain`);
    if (f.ice >= 0.5) why.push("ice risk");
    if (windPenalty) why.push(`gusts ${Math.round(f.gust)} mph`);
    return { score: Math.round(clamp(s)), why };
  }

  function score(mtn, di, type) {
    const f = dayFacts(mtn, di);
    const r = scoreFor(type, f);
    return { ...r, facts: f };
  }

  // How much to trust a day. Forecast skill drops fast after ~48h.
  function confidence(daysAhead, spread) {
    let c = daysAhead <= 1 ? "High" : daysAhead <= 3 ? "Medium" : "Low";
    if (spread > 4 && c === "High") c = "Medium"; // models disagree a lot
    return c;
  }

  window.VSFScore = { SKI_TYPES, score, dayFacts, confidence };
})();

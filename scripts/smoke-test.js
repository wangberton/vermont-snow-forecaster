// Smoke test: opens the app in a headless browser with FAKE weather data
// (no network needed), clicks through all three designs, and saves screenshots.
//
// Run:  node scripts/smoke-test.js      (needs: npm i -D playwright)
const assert = require("assert");
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "docs", "screenshots");

function fakeOpenMeteo(url) {
  const u = new URL(url);
  const lats = u.searchParams.get("latitude").split(",").map(Number);
  const model = u.searchParams.get("models");
  const bias = { gfs_seamless: 1.1, ecmwf_ifs025: 1.0, gem_seamless: 0.8, icon_seamless: 1.2 }[model] || 1;
  const days = 10;
  const base = new Date("2026-12-16T12:00:00");
  const time = Array.from({ length: days }, (_, i) => new Date(base.getTime() + i * 864e5).toISOString().slice(0, 10));
  return lats.map((lat, li) => {
    const north = (lat - 42.9) / 2; // 0 south .. 1 north
    const snow = time.map((_, i) => +(Math.max(0, Math.sin(i * 1.3 + li * 0.4) * 6 * north * bias + (i === 4 ? 5 * north : 0))).toFixed(2));
    const rain = time.map((_, i) => (i === 7 && north < 0.5 ? 0.3 : 0));
    const tmax = time.map((_, i) => Math.round(18 + i * 2 - north * 10 + (i === 7 ? 15 : 0)));
    const tmin = tmax.map((t) => t - 14);
    return {
      daily: {
        time,
        snowfall_sum: snow,
        rain_sum: rain,
        precipitation_sum: snow.map((s, i) => s / 10 + rain[i]),
        temperature_2m_max: tmax,
        temperature_2m_min: tmin,
        wind_gusts_10m_max: time.map((_, i) => 20 + ((i * 7 + li * 3) % 35)),
        weather_code: time.map(() => 71),
      },
    };
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.route("https://api.open-meteo.com/**", (r) => r.fulfill({ json: fakeOpenMeteo(r.request().url()) }));
  await page.route("https://api.weather.gov/points/**", (r) => r.fulfill({ json: { properties: { forecast: "https://api.weather.gov/gridpoints/BTV/1,1/forecast" } } }));
  await page.route("https://api.weather.gov/gridpoints/**", (r) => r.fulfill({ json: { properties: { periods: [
    { name: "Today", detailedForecast: "Snow showers. High near 22. (fake test text)" },
    { name: "Tonight", detailedForecast: "Snow likely, 2 to 4 inches. (fake test text)" },
  ] } } }));
  // Map tiles: blank, but remember which URLs each view asked for.
  let tiles = [];
  for (const host of ["server.arcgisonline.com", "basemap.nationalmap.gov"]) {
    await page.route(`https://${host}/**`, (r) => { tiles.push(r.request().url()); return r.fulfill({ status: 204 }); });
  }

  await page.goto("file://" + path.join(ROOT, "index.html"));
  await page.waitForSelector(".pin-label");
  await page.screenshot({ path: path.join(OUT, "a-pin-map.png") });

  // Every map view loads its own tiles, keeps the pins, and is remembered.
  const views = await page.evaluate(() => window.VSF_BASEMAPS.map((b) => ({ id: b.id, prefixes: [b.url, ...(b.overlays || [])].map((u) => u.split("{")[0]) })));
  for (const v of [...views.slice(1), views[0]]) {
    tiles = [];
    await page.click(`#basemap button[data-v="${v.id}"]`);
    await page.waitForTimeout(200);
    assert(v.prefixes.every((p) => tiles.some((u) => u.startsWith(p))) && tiles.every((u) => v.prefixes.some((p) => u.startsWith(p))), `${v.id}: wrong or missing tiles`);
    assert.equal(await page.locator("#basemap button.on").getAttribute("data-v"), v.id);
    assert.equal(await page.locator(".pin-label").count(), 15, `${v.id}: pins missing`);
  }
  await page.click('#basemap button[data-v="topo"]');
  await page.reload();
  await page.waitForSelector(".pin-label");
  assert.equal(await page.locator("#basemap button.on").getAttribute("data-v"), "topo", "view not remembered");
  await page.click('#basemap button[data-v="driving"]');

  await page.click("#letsGo");
  assert(await page.locator("#summary").isHidden(), "summary did not close");
  await page.waitForSelector("#nws p");
  await page.selectOption("#skiType", "powder");
  await page.screenshot({ path: path.join(OUT, "a-pin-map-powder-detail.png") });

  await page.click('#design button[data-v="grid"]');
  await page.waitForSelector(".spine-grid td");
  assert(await page.locator("#basemap").isHidden(), "map view buttons showing on the grid");
  await page.screenshot({ path: path.join(OUT, "b-spine-grid.png") });

  await page.click('#design button[data-v="heat"]');
  await page.click('#spine button[data-v="north"]');
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, "c-heat-field-north.png") });

  const cells = await page.$$eval(".spine-grid td", (x) => x.length).catch(() => 0);
  await browser.close();
  if (errors.length) { console.error("Page errors:", errors); process.exit(1); }
  console.log("OK. Screenshots in", OUT, "grid cells:", cells);
})();

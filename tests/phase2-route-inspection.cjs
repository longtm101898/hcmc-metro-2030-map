/* Live interaction with route geometry, labels and inspection state. */
const { createServer } = require("node:http");
const { readFile } = require("node:fs/promises");
const { extname, resolve, sep } = require("node:path");
const { once } = require("node:events");
const assert = require("node:assert/strict");
const { before, after, test } = require("node:test");
const { chromium } = require("playwright");

const root = resolve(process.env.METRO_QA_ROOT || resolve(__dirname, ".."));
const mime = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".geojson": "application/geo+json", ".svg": "image/svg+xml",
};
const initialHash = "#z=15&lat=10.775&lng=106.703&stages=2030&fit=0&base=none";
const desktop = { width: 1440, height: 900 };
const phone = { width: 390, height: 844 };
let browser, server, base;

before(async () => {
  server = createServer(async (request, response) => {
    try {
      const { pathname } = new URL(request.url, "http://localhost");
      const file = resolve(root, pathname === "/" ? "index.html" : "." + pathname);
      assert(file.startsWith(root + sep));
      response.writeHead(200, { "Content-Type": mime[extname(file)] ?? "application/octet-stream" })
        .end(await readFile(file));
    } catch {
      response.writeHead(404).end();
    }
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {});
});

after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
});

async function open(t, { viewport = desktop, hash = initialHash } = {}) {
  const touch = viewport.width <= 760;
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch, reducedMotion: "reduce" });
  t.after(() => context.close());
  await context.route("https://**/*", route => route.fulfill({ status: 204 }));
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(base + "/" + hash);
  await page.locator("#loading").waitFor({ state: "hidden" });
  return { page, errors };
}


const styleFor = (page, code) => page.evaluate(code => {
  const entries = routeLayers.filter(({ props }) => props.project_code === code);
  if (!entries.length) throw new Error("route unavailable");
  return entries.map(({ layer, casing }) => ({
    opacity: layer.options.opacity,
    weight: layer.options.weight,
    dash: layer.options.dashArray,
    casing: casing.options.opacity,
  }));
}, code);
const badge = page => page.locator(".map-route-inspection");
const popup = page => page.locator(".leaflet-popup");
const clickedRouteCode = page => popup(page).locator(".popup-grid dd").first();
const snapshot = page => page.evaluate(() => ({
  hash: location.hash,
  zoom: map.getZoom(),
  center: map.getCenter(),
  focus: state.focusProject,
  projects: { ...state.projects },
  stages: { ...state.stages },
  historyLength: history.length,
}));
async function quiet(page, errors) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
}
async function inspected(page, code) {
  await page.waitForFunction(code => {
    const routes = routeLayers.filter(({ props }) => props.project_code === code);
    return routes.length && routes.every(({ layer }) => layer.options.opacity === 1);
  }, code);
}
async function cleared(page) {
  await page.waitForFunction(() => styledRoutePreview === null && routeBadge.hidden);
}
async function findRoutePoint(page, code = "H.1a", nearTop = false) {
  const point = await page.evaluate(({ code, nearTop }) => {
    const candidates = routeLayers.filter(({ props }) => props.project_code === code);
    const other = routeLayers.filter(({ props }) => props.project_code !== code).map(({ layer }) => layer);
    const stops = stationLayer.getLayers().map(l => map.latLngToContainerPoint(l.getLatLng()));
    const view = routeSafeBox();
    const samples = [];
    function sample(parts) {
      if (Array.isArray(parts[0])) {
        parts.forEach(sample);
        return;
      }
      for (let i = 1; i < parts.length; i++) {
        const start = map.latLngToContainerPoint(parts[i - 1]);
        const end = map.latLngToContainerPoint(parts[i]);
        const count = Math.max(1, Math.ceil(start.distanceTo(end) / 8));
        for (let j = 1; j <= count; j++) {
          const ratio = j / count;
          const x = Math.round(start.x + (end.x - start.x) * ratio);
          const y = Math.round(start.y + (end.y - start.y) * ratio);
          const p = L.point(x, y);
          const lp = map.containerPointToLayerPoint(p);
          if (x < view.left + 32 || x > view.right - 30 || y < view.top + 22 || y > view.bottom - 37 ||
             !document.elementFromPoint(x, y)?.closest("#map") ||
             stops.some(stop => stop.distanceTo(p) < 22) ||
             other.some(layer => (layer.closestLayerPoint(lp)?.distance ?? Infinity) < 10)) continue;
          samples.push(p);
        }
      }
    }
    candidates.forEach(({ layer }) => sample(layer.getLatLngs()));
    return nearTop ? samples.sort((a, b) => a.y - b.y)[0] : samples[Math.floor(samples.length / 2)];
  }, { code, nearTop });
  assert.ok(point, "real uncovered route segment in free viewport");
  return point;
}

test("desktop hover labels and previews a real track without changing camera or filter", async t => {
  const { page, errors } = await open(t);
  const first = await snapshot(page);
  const old1 = await styleFor(page, "H.1a");
  const old12 = await styleFor(page, "H.12");
  const point = await findRoutePoint(page);
  await page.mouse.move(point.x, point.y);
  await badge(page).waitFor();
  assert.match(await badge(page).innerText(), /H\.1a.*Tuyến Metro số 1[\s\S]*Đang vận hành/);
  await inspected(page, "H.1a");
  const selected = await styleFor(page, "H.1a");
  const dimmed = await styleFor(page, "H.12");
  assert.equal(selected[0].weight, old1[0].weight);
  assert.equal(dimmed[0].dash, old12[0].dash);
  assert.ok(dimmed[0].opacity > .25 && dimmed[0].opacity < old12[0].opacity);
  assert.deepEqual(await snapshot(page), first);
  await page.mouse.move(100, 140);
  await cleared(page);
  assert.deepEqual(await styleFor(page, "H.12"), old12);
  await quiet(page, errors);
});

for (const viewport of [desktop, phone]) {
  test(`tapping an uncovered route keeps inspection and popup in view at ${viewport.width}×${viewport.height}`, async t => {
    const { page, errors } = await open(t, { viewport });
    const first = await snapshot(page);
    const point = await findRoutePoint(page, "H.1a", true);
    if (viewport === phone) await page.touchscreen.tap(point.x, point.y);
    else await page.mouse.click(point.x, point.y);
    await popup(page).waitFor();
    assert.equal(await clickedRouteCode(page).innerText(), "H.1a");
    assert.match(await popup(page).innerText(), /Đang vận hành/);
    await inspected(page, "H.1a");
    assert.equal(await badge(page).isVisible(), false);
    const fits = await page.evaluate(() => {
      const rect = activePopup.getElement().getBoundingClientRect();
      const safe = routeSafeBox();
      return { inside: rect.left >= safe.left - 2 && rect.top >= safe.top - 2 &&
        rect.right <= safe.right + 2 && rect.bottom <= safe.bottom + 2, rect: rect.toJSON(), safe };
    });
    assert.equal(fits.inside, true, JSON.stringify(fits));
    await page.locator(".leaflet-popup-close-button").click();
    await cleared(page);
    assert.deepEqual(await snapshot(page), first);
    await quiet(page, errors);
  });
}

test("keyboard route disclosure previews the same track without a zoom action", async t => {
  const { page, errors } = await open(t);
  const first = await snapshot(page);
  const metro1 = page.locator('.project-item[data-project="H.1a"] .project-details > summary');
  await metro1.focus();
  await metro1.press("Enter");
  await inspected(page, "H.1a");
  assert.match(await metro1.locator("..").innerText(), /H\.1a.*Đang vận hành/s);
  await metro1.press("Enter");
  await cleared(page);
  assert.equal(await metro1.evaluate(el => document.activeElement === el), true);
  assert.deepEqual(await snapshot(page), first);
  await quiet(page, errors);
});

test("manual pin and station hits still take precedence over route inspection", async t => {
  const { page, errors } = await open(t);
  const first = await snapshot(page);
  const point = await findRoutePoint(page);
  await page.locator("#nearbyToggle").click();
  await page.locator("#nearbyArm").click();
  await page.mouse.move(point.x, point.y);
  assert.equal(await badge(page).isVisible(), false);
  await page.mouse.click(point.x, point.y);
  await page.locator("#nearbyResults").waitFor();
  assert.equal(await popup(page).count(), 0);
  assert.deepEqual(await snapshot(page), first);
  await page.locator("#nearbyClose").click();
  const station = await page.evaluate(() => map.latLngToContainerPoint([10.78203, 106.70841]));
  await page.mouse.click(station.x, station.y);
  await popup(page).waitFor();
  assert.match(await popup(page).locator(".popup-title").innerText(), /Ga Ba Son/);
  assert.equal(await popup(page).evaluate(e => e.classList.contains("map-route-popup")), false);
  await cleared(page);
  await quiet(page, errors);
});


test("upper-right desktop route details do not cover the basemap button or recenter", async t => {
  const { page, errors } = await open(t);
  await page.evaluate(() => {
    const actual = L.latLng(10.776, 106.7029);
    const size = map.getSize(), zoom = map.getZoom();
    const center = map.unproject(map.project(actual, zoom).add(size.divideBy(2)).subtract([1200, 145]), zoom).wrap();
    const params = new URLSearchParams(location.hash.slice(1));
    params.set("lat", center.lat.toFixed(5));
    params.set("lng", center.lng.toFixed(5));
    location.hash = params.toString();
  });
  await page.waitForFunction(() => !map.getCenter().equals([10.775, 106.703], .0001));
  const initial = await snapshot(page);
  const point = await findRoutePoint(page, "H.1a", true);
  await page.mouse.click(point.x, point.y);
  await popup(page).waitFor();
  assert.equal(await clickedRouteCode(page).innerText(), "H.1a");
  const fits = await page.evaluate(() => {
    const popupRect = activePopup.getElement().getBoundingClientRect();
    const basemap = document.getElementById("basemapToggle").getBoundingClientRect();
    return popupRect.top >= basemap.bottom + 3;
  });
  assert.equal(fits, true, "upper route popup stays below floating basemap control");
  assert.deepEqual(await snapshot(page), initial);
  await quiet(page, errors);
});

// The whole-network filter keeps dense crossings in the hit-test challenge.
const allStages = "stages=2030,2035,2045,reference";
const canGioView = "#z=14&lat=10.7470&lng=106.7090&" + allStages + "&fit=0&base=none";

test("desktop whole-network hover and exact click distinguish the Bến Thành–Cần Giờ railway", async t => {
  const { page, errors } = await open(t, { hash: canGioView });
  assert(await page.evaluate(() => new Set(routeLayers.map(({ props }) => props.project_code)).size >= 21));
  const point = await findRoutePoint(page, "H.12");
  const before = await snapshot(page);
  await page.mouse.move(point.x, point.y);
  await badge(page).waitFor();
  assert.match(await badge(page).innerText(), /H\.12.*Bến Thành–Cần Giờ/s);
  await page.mouse.click(point.x, point.y);
  await popup(page).waitFor();
  assert.equal(await clickedRouteCode(page).innerText(), "H.12");
  await inspected(page, "H.12");
  assert.deepEqual(await snapshot(page), before);
  await quiet(page, errors);
});

test("touching just off the nearest route opens it without changing hash or map state", async t => {
  const { page, errors } = await open(t, { viewport: phone, hash: canGioView });
  const findOffRoute = async () => page.evaluate(({ x, y }) => {
    const box = routeSafeBox();
    for (let dx = -14; dx <= 14; dx++) for (let dy = -14; dy <= 14; dy++) {
      const px = x + dx, py = y + dy;
      if (px < box.left || py < box.top || px > box.right || py > box.bottom ||
          document.elementFromPoint(px, py)?.tagName !== "CANVAS") continue;
      const p = map.containerPointToLayerPoint([px, py]);
      const options = routeLayers.map(({ layer, props }) => ({ props, data: layer.closestLayerPoint(p) }))
        .filter(({ data }) => data).sort((a, b) => a.data.distance - b.data.distance);
      if (options[0]?.props.project_code === "H.12" && options[0].data.distance > 9 && options[0].data.distance < 13) {
        return [px, py];
      }
    }
    return null;
  }, await findRoutePoint(page, "H.12", true));
  const offRoute = await findOffRoute();
  assert(offRoute, "Canvas point 9–13 px from the nearest line");
  const before = await snapshot(page);
  await page.touchscreen.tap(...offRoute);
  await popup(page).waitFor();
  assert.equal(await clickedRouteCode(page).innerText(), "H.12");
  await inspected(page, "H.12");
  await page.locator(".leaflet-popup-close-button").click();
  await cleared(page);
  assert.deepEqual(await snapshot(page), before);
  await quiet(page, errors);
});

test("route metadata is English in both disclosure and map popup, with original source value kept", async t => {
  const { page, errors } = await open(t, { hash: initialHash + "&lang=en" });
  const summary = page.locator('.project-item[data-project="H.1a"] .project-details > summary');
  assert.match(await summary.getAttribute("aria-label"), /^Route details: /);
  await summary.click();
  const info = summary.locator("..");
  for (const label of ["Route code", "Planning milestone", "Length", "Schedule in project records", "Route status", "Decision"]) {
    await info.getByText(label, { exact: true }).waitFor();
  }
  assert.match(await info.innerText(), /By 2030[\s\S]*Completed[\s\S]*Operating/i);
  await summary.click();
  const point = await findRoutePoint(page, "H.1a");
  await page.mouse.click(point.x, point.y);
  await popup(page).getByText("Schedule in project records", { exact: true }).waitFor();
  await quiet(page, errors);
});

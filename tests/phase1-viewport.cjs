/* Phase 1 camera behavior through the shipped static entry and real geometry. */
const {openDisclosure} = require('./control-ui-helpers.cjs');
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
const initialHash = "#z=16&lat=10.78031&lng=106.70640&stages=2030&base=none";
const firstCamera = { z: 16, lat: 10.78031, lng: 106.7064 };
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

const current = page => page.evaluate(() => {
  const { lat, lng } = map.getCenter();
  return { z: map.getZoom(), lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
});
const line = (page, code = "H.1a") => page.locator(`.project-item[data-project="${code}"]`);
const zoomLine = (page, code) => line(page, code).getByRole("button", { name: /ịnh vị/ });
const openDrawer = async page => {
  if ((await page.locator("#panelToggle").getAttribute("aria-expanded")) === "false") {
    await page.locator("#panelToggle").click();
  }
};
const currentParam = (page, name) => new URLSearchParams(new URL(page.url()).hash.slice(1)).get(name);
async function waitFocus(page, expected) {
  await page.waitForFunction(value => new URLSearchParams(location.hash.slice(1)).get("focus") === value, expected);
}
async function noPageErrors(page, errors) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
}

for (const viewport of [desktop, phone]) {
  test(`Bỏ zoom, focused checkbox and stage restore the exact camera at ${viewport.width}×${viewport.height}`, async t => {
    const { page, errors } = await open(t, { viewport });
    for (const exit of ["unzoom", "checkbox", "stage"]) {
      await openDrawer(page);
      await page.waitForFunction(() => map.getSize().x === innerWidth && map.getSize().y === innerHeight);
      // The shared center can differ by one Leaflet display pixel on mobile.
      // Compare restoration to the actual settled pre-action view, not rounding
      // of the decimal coordinates embedded in the URL.
      const beforeFocus = await current(page);
      assert.equal(beforeFocus.z, firstCamera.z);
      assert(Math.abs(beforeFocus.lat - firstCamera.lat) <= .000011 &&
        Math.abs(beforeFocus.lng - firstCamera.lng) <= .000011);
      await zoomLine(page).click();
      await waitFocus(page, "H.1a");
      assert.notDeepEqual(await current(page), beforeFocus, "route was actually framed");
      await openDrawer(page);
      if (exit === "unzoom") await zoomLine(page).click();
      else if (exit === "checkbox") await line(page).getByRole("checkbox").uncheck();
      else { await openDisclosure(page, '#advancedFilters'); await page.locator('.stage-button[data-stage="2030"]').click(); }
      await waitFocus(page, null);
      assert.deepEqual(await current(page), beforeFocus, exit);
      if (exit === "checkbox") await line(page).getByRole("checkbox").check();
      if (exit === "checkbox") {
        // Re-enabling an ordinary filter can auto-fit. Return to the exact
        // same shared view before exercising the stage-specific path.
        await page.goto(base + "/" + initialHash);
        await page.locator("#loading").waitFor({ state: "hidden" });
      }
      if (exit === "stage") assert.equal(await page.locator("#mapEmpty").isVisible(), true);
    }
    await noPageErrors(page, errors);
  });
}

test("a manual drag or disabling auto-fit wins over the pre-focus camera", async t => {
  const { page, errors } = await open(t);
  await zoomLine(page).click();
  await waitFocus(page, "H.1a");
  const focused = await current(page);
  await page.mouse.move(915, 470);
  await page.mouse.down();
  await page.mouse.move(990, 545, { steps: 10 });
  await page.mouse.up();
  await page.waitForFunction(({ lat, lng }) => {
    const camera = map.getCenter();
    return Math.abs(camera.lat - lat) + Math.abs(camera.lng - lng) > .001;
  }, focused);
  // Reduced-motion Leaflet may still run drag inertia; wait for its URL sync.
  await page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get("lat") === map.getCenter().lat.toFixed(5));
  const panned = await current(page);
  assert.notDeepEqual(panned, focused);
  await zoomLine(page).click();
  await waitFocus(page, null);
  assert.deepEqual(await current(page), panned);
  await openDisclosure(page, '#advancedFilters');
  await page.locator("#fitToggle").uncheck();
  await zoomLine(page).click();
  await waitFocus(page, "H.1a");
  const leftAlone = await current(page);
  await zoomLine(page).click();
  await waitFocus(page, null);
  assert.deepEqual(await current(page), leftAlone);
  await noPageErrors(page, errors);
});

test("a legacy focused URL falls back downtown instead of reusing an earlier unrelated camera", async t => {
  const { page, errors } = await open(t);
  await zoomLine(page).click();
  await waitFocus(page, "H.1a");
  const owned = await current(page);
  await page.evaluate(() => {
    location.hash = "#z=15&lat=10.82455&lng=106.75911&stages=2030&focus=H.1a&base=none";
  });
  await page.waitForFunction(() => map.getZoom() === 15);
  const legacy = await current(page);
  await page.goBack();
  await page.waitForFunction(expected => map.getZoom() === expected, owned.z);
  assert.deepEqual(await current(page), owned);
  await page.goForward();
  await page.waitForFunction(() => map.getZoom() === 15);
  assert.deepEqual(await current(page), legacy);
  await zoomLine(page).click();
  await waitFocus(page, null);
  const fallback = await page.evaluate(() => {
    const { lat, lng } = map.containerPointToLatLng(freeViewportCenter());
    return { z: map.getZoom(), lat, lng };
  });
  assert.ok(fallback.z >= 12 && fallback.lat > 10.75 && fallback.lat < 10.82 && fallback.lng > 106.68 && fallback.lng < 106.73,
    JSON.stringify(fallback));
  await noPageErrors(page, errors);
});

test("desktop Landmark selection puts the actual 500 m radius inside the unobscured map", async t => {
  const { page, errors } = await open(t, {
    hash: "#z=17&lat=10.795&lng=106.716&stages=2030&base=none",
  });
  for (const fromMain of [true, false]) {
    if (fromMain) {
      await page.locator("#projectSearch").fill("Landmark 81");
      await page.locator("#searchResults").getByRole("option", { name: /Landmark 81/ }).click();
    } else {
      await page.locator("#addressToggle").click();
      await page.locator("#addressLandmark").click();
    }
    assert.match(await page.locator("#nearbyClosestOperating").innerText(), /Tân Cảng.*420 m/);
    const rendered = await page.evaluate(() => {
      let circle;
      map.eachLayer(layer => { if (layer.options?.className === "nearby-radius") circle = layer; });
      const { x: width, y: height } = map.getSize();
      const northWest = map.latLngToContainerPoint(circle.getBounds().getNorthWest());
      const southEast = map.latLngToContainerPoint(circle.getBounds().getSouthEast());
      const left = document.getElementById("sidebar").getBoundingClientRect().right;
      const top = document.querySelector(".map-control-row").getBoundingClientRect().bottom;
      return { left, top, width, height, northWest, southEast, radius: circle.getRadius() };
    });
    assert.equal(rendered.radius, 500);
    assert.ok(rendered.northWest.x > rendered.left + 12 && rendered.northWest.y > rendered.top + 8 &&
      rendered.southEast.x < rendered.width - 12 && rendered.southEast.y < rendered.height - 60, JSON.stringify(rendered));
    assert.equal(currentParam(page, "detail"), null);
    await page.locator("#nearbyClose").click();
  }
  await noPageErrors(page, errors);
});

test("mobile Landmark selection keeps the camera and offers the Nearby result", async t => {
  const { page, errors } = await open(t, { viewport: phone });
  await openDrawer(page);
  await page.waitForFunction(() => map.getSize().x === innerWidth && map.getSize().y === innerHeight);
  const before = await current(page);
  await page.locator("#projectSearch").fill("Landmark 81");
  await page.locator("#searchResults").getByRole("option", { name: /Landmark 81/ }).tap();
  assert.match(await page.locator("#nearbyClosestOperating").innerText(), /Tân Cảng.*420 m/);
  assert.deepEqual(await current(page), before);
  await noPageErrors(page, errors);
});


test("desktop curated lookup respects the auto-fit opt-out in a legacy link", async t => {
  const { page, errors } = await open(t, { hash: initialHash + "&fit=0" });
  const initial = page.url();
  await page.locator("#addressToggle").click();
  await page.locator("#addressLandmark").click();
  assert.match(await page.locator("#nearbyClosestOperating").innerText(), /Tân Cảng.*420 m/);
  assert.deepEqual(await current(page), firstCamera);
  assert.equal(page.url(), initial);
  await noPageErrors(page, errors);
});

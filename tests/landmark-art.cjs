const { createServer } = require("node:http");
const { readFile } = require("node:fs/promises");
const { extname, resolve, sep } = require("node:path");
const { once } = require("node:events");
const assert = require("node:assert/strict");
const { before, after, test } = require("node:test");
const { chromium } = require("playwright");
const { segmentIntersects } = require("../assets/metro-landmark-art.js");

const root = resolve(__dirname, "..");
const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".geojson": "application/geo+json", ".svg": "image/svg+xml" };
const landmarkView = "#z=17&lat=10.79498&lng=106.72205&stages=2030&fit=0&base=none";
const palaceView = "#z=17&lat=10.777&lng=106.695389&stages=2030&fit=0&base=none";
let server, browser, base;

before(async () => {
  server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost");
      const file = resolve(root, url.pathname === "/" ? "index.html" : "." + url.pathname);
      assert(file.startsWith(root + sep));
      const contents = await readFile(file);
      response.writeHead(200, { "Content-Type": mime[extname(file)] ?? "application/octet-stream" });
      response.end(contents);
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

async function open(t, hash, { touch = false, width = 1366, height = 900, forcedColors = "none", failArt = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: "reduce", forcedColors });
  t.after(() => context.close());
  const art = [];
  const external = [];
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) { external.push(url.href); return route.fulfill({ status: 204 }); }
    if (url.pathname.includes("/landmark-art/")) {
      art.push(url.pathname);
      if (failArt) return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(base + "/" + hash);
  await page.locator("#loading").waitFor({ state: "hidden" });
  return { page, art, errors, external };
}

async function selectArt(page) {
  await page.locator("#basemapToggle").click();
  await page.locator("#landmarkArtToggle").check();
  await page.locator("#basemapToggle").click();
}
const landmark = (page) => page.locator('[data-landmark-art="landmark-81"]');
const palace = (page) => page.locator('[data-landmark-art="independence-palace"]');

test("route clip detects visible segment crossing even with both endpoints outside", () => {
  const box = { left: 2, top: 2, right: 4, bottom: 4 };
  assert(segmentIntersects(box, { x: 0, y: 3 }, { x: 8, y: 3 }));
  assert(segmentIntersects(box, { x: 3, y: 8 }, { x: 3, y: -8 }));
  assert(!segmentIntersects(box, { x: 0, y: 4.1 }, { x: 8, y: 4.1 }));
  assert(!segmentIntersects(box, { x: 0, y: 4 }, { x: 1, y: 4 }));
});

test("the layer is opt-in, requests local art only after selection and keeps map share unchanged", async t => {
  const { page, art, errors, external } = await open(t, landmarkView);
  const before = page.url();
  assert.equal(await landmark(page).count(), 0);
  assert.deepEqual(art, []);
  await selectArt(page);
  await landmark(page).waitFor();
  await page.waitForFunction(() => document.querySelector('[data-landmark-art="landmark-81"]')?.naturalWidth > 0);
  assert.equal(page.url(), before);
  await landmark(page).focus();
  await landmark(page).press("Space");
  await page.locator("#nearbyHeading").waitFor();
  assert.match(await page.locator("#nearbyPlaceName").innerText(), /Landmark 81/);
  assert.match(await page.locator("#nearbyOperating").innerText(), /Tân Cảng/);
  assert.equal(page.url(), before);
  await page.locator("#nearbyClose").click();
  assert.equal(await page.evaluate(() => ["landmark-81", "basemapToggle"].includes(document.activeElement.dataset.landmarkArt || document.activeElement.id)), true);
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  await page.reload();
  await page.locator("#loading").waitFor({ state: "hidden" });
  assert.equal(await landmark(page).count(), 0);
});

test("Dinh art uses its existing catalog identity, not the station or market point", async t => {
  const { page, art, errors } = await open(t, palaceView);
  await selectArt(page);
  await palace(page).waitFor();
  await palace(page).focus();
  await palace(page).press("Enter");
  await page.locator("#nearbyHeading").waitFor();
  assert.match(await page.locator("#nearbyPlaceName").innerText(), /Dinh Độc Lập/);
  assert.equal(art.includes("/assets/landmark-art/dinh-doc-lap.svg"), true);
  assert.equal(art.includes("/assets/landmark-art/ben-thanh-market.svg"), false);
  assert.deepEqual(errors, []);
});

test("overview and forced-color views do not fetch decorative assets", async t => {
  const low = await open(t, landmarkView.replace("z=17", "z=14"));
  await selectArt(low.page);
  assert.deepEqual(low.art, []);
  assert.equal(await landmark(low.page).count(), 0);
  const forced = await open(t, landmarkView, { forcedColors: "active" });
  await selectArt(forced.page);
  assert.deepEqual(forced.art, []);
  assert.equal(await landmark(forced.page).count(), 0);
});

test("failed local art disappears without breaking exact search", async t => {
  const { page, art, errors } = await open(t, landmarkView, { failArt: true });
  await page.locator("#basemapToggle").click();
  const bad = page.waitForEvent("requestfailed", req => req.url().includes("landmark-81.svg"));
  await page.locator("#landmarkArtToggle").check();
  await bad;
  await page.locator("#basemapToggle").click();
  await landmark(page).waitFor({ state: "detached" });
  await page.locator("#projectSearch").fill("Landmark 81");
  await page.locator("#projectSearch").press("Enter");
  await page.locator("#nearbyPlaceName").waitFor();
  assert.match(await page.locator("#nearbyPlaceName").innerText(), /Landmark 81/);
  assert.equal(art.includes("/assets/landmark-art/landmark-81.svg"), true);
  assert.deepEqual(errors, []);
});

test("manual pin takes precedence over artwork in the mobile map", async t => {
  const { page, errors } = await open(t, landmarkView, { touch: true, width: 320, height: 568 });
  await selectArt(page);
  await landmark(page).waitFor();
  const icon = await landmark(page).boundingBox();
  await page.locator("#panelToggle").tap();
  await page.locator("#nearbyToggle").tap();
  await page.locator("#nearbyArm").tap();
  await page.locator("#nearbyPlacement").waitFor();
  await landmark(page).waitFor({ state: "hidden" });
  await page.touchscreen.tap(icon.x + icon.width / 2, icon.y + icon.height / 2);
  await page.locator("#nearbyResults").waitFor();
  assert.equal(await page.locator("#nearbyAddressContext").isVisible(), false);
  assert.equal(await page.locator("#nearbyPlacement").isVisible(), false);
  assert.deepEqual(errors, []);
});

test("short landscape can open a decorative marker and the market art stays on its card", async t => {
  const { page, art, errors } = await open(t, landmarkView, { touch: true, width: 568, height: 320 });
  await selectArt(page);
  await landmark(page).tap();
  await page.locator("#nearbyPlaceName").waitFor();
  assert.match(await page.locator("#nearbyPlaceName").innerText(), /Landmark 81/);
  await page.locator("#nearbyClose").tap();
  await page.locator("#projectSearch").fill("Chợ Bến Thành");
  await page.locator("#projectSearch").press("Enter");
  await page.locator("#destinationArtwork").waitFor();
  await page.waitForFunction(() => document.getElementById("destinationArtwork").naturalWidth > 0);
  assert.equal(await page.locator("#destinationArtwork").getAttribute("alt"), "");
  assert.equal(await page.locator('[data-landmark-art="ben-thanh-market"]').count(), 0);
  assert(art.includes("/assets/landmark-art/ben-thanh-market.svg"));
  assert.deepEqual(errors, []);
});

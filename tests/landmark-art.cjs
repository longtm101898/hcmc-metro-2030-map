const {openRiderSheet} = require('./control-ui-helpers.cjs');
const { createServer } = require("node:http");
const { readFile } = require("node:fs/promises");
const { extname, resolve, sep } = require("node:path");
const { once } = require("node:events");
const assert = require("node:assert/strict");
const { before, after, test } = require("node:test");
const { chromium } = require("playwright");
const { segmentIntersects, preferredSizes, artBounds, layoutArt } = require("../assets/metro-landmark-art.js");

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
      let contents = await readFile(file);
      if (url.pathname === "/" && url.searchParams.has("satellite-fixture")) {
        const source = contents.toString();
        contents = source.replace(
          'type="application/json" id="metro-basemap-config">{}',
          'type="application/json" id="metro-basemap-config">{"mapTilerPublicKey":"fixture-public-key-Only9"}',
        );
        assert.notEqual(contents, source);
      }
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

async function open(t, hash, { touch = false, width = 1366, height = 900, forcedColors = "none", failArt = false, satellite = false, reducedMotion = "reduce" } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion, forcedColors });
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
  await page.goto(base + "/" + (satellite ? "?satellite-fixture" : "") + hash);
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

test("new downtown SVGs use separately sourced place pins, not rail stations", async t => {
  for (const [id, point, title, svg] of [
    ["opera-house", "lat=10.77671&lng=106.70322", /Nhà hát Lớn Sài Gòn/, "opera-house"],
    ["central-post-office", "lat=10.77998&lng=106.70002", /Bưu điện Trung tâm/, "central-post-office"],
  ]) {
    const { page, art, errors, external } = await open(t, "#z=19&" + point + "&stages=2030&fit=0&base=none");
    const before = page.url();
    await selectArt(page);
    const marker = page.locator('[data-landmark-art="' + id + '"]');
    await marker.click();
    assert.match(await page.locator("#nearbyPlaceName").innerText(), title);
    assert.equal(page.url(), before);
    assert(art.includes("/assets/landmark-art/" + svg + ".svg"));
    assert.deepEqual(external, []);
    assert.deepEqual(errors, []);
  }
});

test("Suối Tiên's artwork is decorative on the park card and preserves the different Metro stop", async t => {
  const { page, art, errors } = await open(t, landmarkView);
  await page.locator("#projectSearch").fill("Khu du lịch Suối Tiên");
  await page.locator("#projectSearch").press("Enter");
  await page.locator("#destinationArtwork").waitFor();
  await page.waitForFunction(() => document.getElementById("destinationArtwork").naturalWidth > 0);
  assert.match(await page.locator("#destinationHeadline").innerText(), /Đại học Quốc gia/i);
  assert.equal(await page.locator('[data-landmark-art="suoi-tien-park"]').count(), 0);
  assert(art.includes("/assets/landmark-art/suoi-tien-gate.svg"));
  assert.deepEqual(errors, []);
});

const disjoint = (a, b) => a.x + a.width <= b.x || b.x + b.width <= a.x ||
  a.y + a.height <= b.y || b.y + b.height <= a.y;

async function verifyControls(page) {
  const [fit, guide, base] = await Promise.all(
    ["#fitAllNetwork", "#line1GuideOpen", "#basemapToggle"].map(id => page.locator(id).boundingBox()),
  );
  assert.ok(fit && guide && base, "the network, guide and basemap controls are all rendered");
  assert.ok(disjoint(fit, guide) && disjoint(fit, base) && disjoint(guide, base), JSON.stringify({fit, guide, base}));
  for (const id of ["fitAllNetwork", "line1GuideOpen", "basemapToggle"]) {
    assert(await page.locator("#" + id).evaluate(node => {
      const r = node.getBoundingClientRect();
      return node.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    }), "control is the hit target: " + id);
  }
}

test("full-network, basemap and rider guide controls do not overlap across the desktop breakpoints", async t => {
  for (const width of [1366, 1024, 761]) {
    const { page, errors } = await open(t, landmarkView.replace("&base=none", ""), { width, satellite: true });
    await verifyControls(page);
    await page.locator("#basemapToggle").click();
    await page.locator('input[name="basemap"][value="streets"]').click();
    assert.match(await page.locator("#basemapToggleLabel").innerText(), /Đường phố/);
    await verifyControls(page);
    await page.locator("#basemapToggle").click();
    await page.locator('input[name="basemap"][value="satellite"]').click();
    assert.match(await page.locator("#basemapToggleLabel").innerText(), /Vệ tinh/);
    await verifyControls(page);
    await openRiderSheet(page);
    await page.locator("#line1GuideOpen").click();
    await page.locator("#line1Guide").waitFor();
    assert.deepEqual(errors, []);
  }
});

test("mobile portrait and short landscape keep guide accessible with the basemap menu open", async t => {
  for (const [width, height] of [[320, 568], [568, 320], [760, 640]]) {
    const { page, errors } = await open(t, landmarkView.replace("&base=none", ""), { width, height, touch: true });
    await openRiderSheet(page);
    await verifyControls(page);
    await page.locator("#basemapToggle").tap();
    const menu = await page.locator(".basemap-options").boundingBox();
    const guide = await page.locator("#line1GuideOpen").boundingBox();
    const address = await page.locator("#addressToggle").boundingBox();
    assert(disjoint(menu, guide) && disjoint(menu, address), JSON.stringify({width, height, menu, guide, address}));
    await page.locator("#basemapToggle").press("Escape");
    await openRiderSheet(page);
    await page.locator("#line1GuideOpen").tap();
    await page.locator("#line1Guide").waitFor();
    assert.deepEqual(errors, []);
  }
});

test("the new theatre illustration does not displace an exact railway station search", async t => {
  const { page, errors } = await open(t, landmarkView);
  const search = page.locator("#projectSearch");
  for (const term of ["Nhà hát Thành phố", "Ga Nhà hát Thành phố", "L102"]) {
    await search.fill(term);
    assert.match(await page.locator("#searchResults [role=option]").first().innerText(), /Nhà Hát Thành Phố.*L102|L102.*Nhà Hát Thành Phố/is);
    await search.press("Escape");
  }
  await search.fill("Nhà hát Lớn Sài Gòn");
  assert.match(await page.locator("#searchResults [role=option]").first().innerText(), /Điểm đến.*Xem ga gần/is);
  assert.deepEqual(errors, []);
});


test("landmark sizing tiers keep the 44-pixel minimum and preserve the geographic anchor", () => {
  assert.deepEqual(preferredSizes(15, 1366), [56, 52, 48, 44]);
  assert.deepEqual(preferredSizes(17, 1366), [72, 68, 64, 60, 56, 52, 48, 44]);
  assert.deepEqual(preferredSizes(16, 390), [58, 54, 50, 46, 44]);
  assert.deepEqual(preferredSizes(17, 390), [64, 60, 56, 52, 48, 44]);
  assert.deepEqual(preferredSizes(20, 390), preferredSizes(17, 390));
  for (const size of [44, 52, 72]) {
    const box = artBounds({x: 300, y: 380}, size);
    assert.equal((box.left + box.right) / 2, 300);
    assert.equal(box.top + 3 + Math.round(size * .875), 380);
    assert.equal(box.right - box.left, size + 6);
  }
});

test("desktop artwork shrinks without losing focus and hides behind the phone layout", async t => {
  const {page, errors} = await open(t, landmarkView);
  await selectArt(page);
  const icon = landmark(page);
  await icon.focus();
  assert.equal((await icon.boundingBox()).width, 72);
  assert.equal(await icon.evaluate(n => getComputedStyle(n).transitionDuration), "0s");
  assert.equal(await icon.evaluate(n => n === document.activeElement && n.getAttribute("role") === "button"), true);
  await page.setViewportSize({width: 920, height: 800});
  await page.waitForFunction(() => {
    const width = document.querySelector('[data-landmark-art="landmark-81"]')?.offsetWidth;
    return width >= 44 && width < 72;
  });
  assert.equal(await icon.evaluate(n => n === document.activeElement && n.getAttribute("role") === "button"), true);
  await page.setViewportSize({width: 700, height: 800});
  await icon.waitFor({state: "detached"});
  assert.equal(await page.evaluate(() => document.activeElement.id), "basemapToggle");
  await page.setViewportSize({width: 1366, height: 900});
  await icon.waitFor();
  await icon.focus();
  await icon.press("Space");
  await page.locator("#nearbyPlaceName").waitFor();
  assert.match(await page.locator("#nearbyPlaceName").innerText(), /Landmark 81/);
  assert.deepEqual(errors, []);
});

test("artwork uses change-only color feedback while a crowded theater falls back safely", async t => {
  const {page, errors} = await open(t, "#z=18&lat=10.77671&lng=106.70322&stages=2030&fit=0&base=none",
      {reducedMotion: "no-preference"});
  await selectArt(page);
  const theater = page.locator('[data-landmark-art="opera-house"]');
  await theater.waitFor();
  const bounds = await theater.boundingBox();
  assert(bounds.width >= 44 && bounds.width < 72, "The downtown art is small enough not to obscure the Metro tracks");
  await theater.hover();
  assert.deepEqual(await theater.boundingBox(), bounds);
  assert.equal(await theater.evaluate(n => getComputedStyle(n).transitionProperty), "filter");
  assert.equal(await theater.evaluate(n => getComputedStyle(n).animationName), "none");
  await page.locator("#basemapToggle").click();
  await page.waitForFunction(() => /kéo bản đồ hoặc phóng gần thêm/.test(document.getElementById("landmarkArtStatus").textContent));
  assert.match(await page.locator("#landmarkArtStatus").innerText(), /không che ga và tuyến/i);
  assert.deepEqual(errors, []);
});


test("larger art does not displace a neighbor that fits at the original floor", () => {
  const items = [
    {id: "near-left", point: {x: 300, y: 380}},
    {id: "near-right", point: {x: 350, y: 380}},
    {id: "room", point: {x: 490, y: 380}},
  ];
  let arranged = layoutArt(items, preferredSizes(17, 1366), () => true);
  assert.deepEqual(arranged.map(({id, size}) => [id, size]), [
    ["near-left", 44], ["near-right", 44], ["room", 72],
  ]);
  arranged = layoutArt(items, preferredSizes(17, 1366), box => box.right < 380);
  assert.deepEqual(arranged.map(({id, size}) => [id, size]), [
    ["near-left", 44], ["near-right", 44],
  ]);
});

test("mobile returning from landmark details restores art after the drawer settles without moving the map", async t => {
  for (const reducedMotion of ["no-preference", "reduce"]) {
    const { page, errors } = await open(t, landmarkView, {
      touch: true, width: 390, height: 844, reducedMotion,
    });
    await selectArt(page);
    const icon = landmark(page);
    await icon.tap();
    assert.match(await page.locator("#nearbyClosestOperating").innerText(), /Tân Cảng.*420 m đường chim bay/);
    const camera = page.url();
    await page.locator("#nearbyClose").tap();
    assert.equal(await page.locator("#sidebar").evaluate(n => n.classList.contains("is-collapsed")), false);
    await icon.waitFor({ state: "detached" });
    await page.locator("#panelClose").tap();
    await icon.waitFor();
    assert.equal(await page.locator("#landmarkArtToggle").isChecked(), true);
    assert.equal(page.url(), camera);
    assert.deepEqual(errors, []);
  }
});

test("the enabled menu can show a real sample on demand without zooming when enabled", async t => {
  for (const viewport of [{width:390,height:844,touch:true}, {width:568,height:320,touch:true}, {width:1280,height:800}]) {
    const { page, errors } = await open(t, "#z=13&lat=10.77682&lng=106.70282&stages=2030&fit=0&base=none", viewport);
    if (viewport.width === 390) await page.locator("#panelToggle").tap();
    const example = page.getByRole("button", { name: "Xem thử tại Landmark 81" });
    const before = page.url();
    await page.locator("#basemapToggle").click();
    assert.equal(await example.isVisible(), false);
    await page.locator("#landmarkArtToggle").check();
    assert.equal(await example.isVisible(), true);
    assert.equal(page.url(), before);
    assert.equal(await landmark(page).count(), 0);
    assert((await example.boundingBox()).height >= 44);
    await example[viewport.touch ? "tap" : "press"](viewport.touch ? {} : "Enter");
    await landmark(page).waitFor();
    assert.equal(await example.isVisible(), false);
    assert.equal(await page.locator("#basemapSwitcher").evaluate(n => n.open), false);
    assert.equal(await page.locator("#nearbyPanel").isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement.id), "basemapToggle");
    await page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get("z") === "18");
    assert.deepEqual(errors, []);
  }
});

test("the illustrated sample stays unavailable in forced colors", async t => {
  const { page, art, errors } = await open(t, landmarkView, { forcedColors: "active" });
  await page.locator("#basemapToggle").click();
  await page.locator("#landmarkArtToggle").check();
  assert.equal(await page.locator("#landmarkArtExample").isVisible(), false);
  assert.deepEqual(art, []);
  assert.deepEqual(errors, []);
});

test("interrupted drawer movement does not strand art or paint through the reopened sheet", async t => {
  const { page, errors } = await open(t, landmarkView, {
    touch: true, width: 390, height: 844, reducedMotion: "no-preference",
  });
  await selectArt(page);
  const icon = landmark(page);
  await icon.tap();
  await page.locator("#nearbyClose").tap();
  await page.waitForFunction(() => {
    const sheet = document.querySelector("#sidebar");
    return !sheet.getAnimations().some(a => a.playState === "running");
  });
  const camera = page.url();
  await page.evaluate(() => {
    document.getElementById("panelClose").click();
    return new Promise((resolve, reject) => {
      const sheet = document.getElementById("sidebar");
      const expiry = setTimeout(() => reject(new Error("Drawer did not start transitioning")), 1500);
      const interrupt = event => {
        if (event.target !== sheet || event.propertyName !== "transform") return;
        clearTimeout(expiry);
        sheet.removeEventListener("transitionstart", interrupt);
        document.getElementById("panelToggle").click();
        resolve();
      };
      sheet.addEventListener("transitionstart", interrupt);
    });
  });
  await page.waitForFunction(() => {
    const sheet = document.querySelector("#sidebar");
    return !sheet.classList.contains("is-collapsed") && !sheet.getAnimations().some(a => a.playState === "running");
  });
  await icon.waitFor({state:"detached"});
  await page.locator("#panelClose").tap();
  await icon.waitFor();
  assert.equal(page.url(), camera);
  assert.deepEqual(errors, []);
});

test("landmark zoom guidance is explicit and station structure stays readable without a popup link", async t => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844, touch: true }]) {
    const { page, errors } = await open(t, landmarkView.replace("z=17", "z=14"), viewport);
    await page.locator("#basemapToggle").click();
    assert.match(await page.locator("#landmarkArtStatus").innerText(), /zoom 15.*Xem thử/);
    await page.locator("#landmarkArtToggle").check();
    assert.match(await page.locator("#landmarkArtStatus").innerText(), /zoom 15.*Xem thử/);
    await page.locator("#basemapToggle").click();
    const panelToggle = page.locator("#panelToggle");
    if (await panelToggle.isVisible()) await panelToggle.click();
    const search = page.locator("#projectSearch");
    await search.fill("L101");
    await page.getByRole("option").filter({ hasText: /L101/ }).first().waitFor();
    await search.press("Enter");
    const popup = page.locator(".leaflet-popup");
    await popup.getByText("Kết cấu", { exact: true }).waitFor();
    assert.equal(await popup.locator("dt").filter({ hasText: /^Kết cấu$/ }).evaluate(node =>
      node.nextElementSibling.textContent.trim()), "Ngầm");
    assert.equal(await popup.getByRole("link", { name: "Ngầm", exact: true }).count(), 0);
    const notes = page.locator(".data-notes");
    assert.match(await notes.textContent(), /\(HCM\/GTCC\)\./);
    assert.equal(await notes.locator("a").filter({ hasText: "Thông tin 3 ga ngầm và 11 ga trên cao" }).count(), 1);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    assert.deepEqual(errors, []);
  }
});

test("explicit Landmark 81 sample rechecks a transient tooltip without moving its camera", async t => {
  const { page, errors } = await open(t, "#z=13&lat=10.77682&lng=106.70282&stages=2030&fit=0&base=none", { width: 1280, height: 800 });
  await page.locator("#basemapToggle").click();
  await page.locator("#landmarkArtToggle").check();
  await page.evaluate(() => {
    document.getElementById("landmarkArtExample").addEventListener("click", () => {
      const staleLabel = document.createElement("div");
      staleLabel.className = "leaflet-tooltip";
      staleLabel.textContent = "Old label during map settlement";
      staleLabel.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none";
      document.body.append(staleLabel);
      setTimeout(() => staleLabel.remove(), 130);
    }, { capture: true, once: true });
  });
  await page.locator("#landmarkArtExample").press("Enter");
  await page.waitForFunction(() => map.getZoom() === 18);
  const center = await page.evaluate(() => map.getCenter());
  await landmark(page).waitFor();
  assert.deepEqual(await page.evaluate(() => map.getCenter()), center);
  assert.equal(await page.locator("#basemapToggle").evaluate(el => el === document.activeElement), true);
  assert.deepEqual(errors, []);
});

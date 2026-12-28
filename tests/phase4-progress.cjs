/* Phase 4 live route status facets: geometry, sharing and travel-tool consistency. */
const {openDisclosure, openRiderSheet} = require('./control-ui-helpers.cjs');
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




const chip = (page, key) => page.locator(`#progressOptions [data-progress="${key}"]`);
const currentHash = page => Object.fromEntries(new URLSearchParams(new URL(page.url()).hash.slice(1)));
const scope = page => page.evaluate(() => ({
  lines: [...new Set(routeLayers.map(x => x.props.project_code))].sort(),
  stages: { ...state.stages }, chosen: [...state.progress], mode: state.mode,
  camera: [map.getZoom(), map.getCenter().lat, map.getCenter().lng],
  focus: state.focusProject,
  draws: [...new Set(routeLayers.map(x => x.props.stage))].sort(),
  hidden: projects.filter(p => !state.projects[p.code]).map(p => p.code),
}));
const openPanel = async page => {
  const toggle = page.locator("#panelToggle");
  if ((await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
};
const revealChips = async page => {
  await openPanel(page);
  const closed = await page.locator("#progressFilters").evaluate(node => !node.open);
  await openDisclosure(page, '#advancedFilters');
  if (closed) await page.locator("#progressSummary").click();
};
const waitChip = async (page, key, active) => {
  await page.waitForFunction(({ key, active }) =>
    document.querySelector(`[data-progress="${key}"]`)?.getAttribute("aria-pressed") === String(active), { key, active });
};
async function quiet(page, errors) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
}

for (const viewport of [desktop, phone]) {
  test(`progress chips use audited statuses without changing stages or camera at ${viewport.width}×${viewport.height}`, async t => {
    const { page, errors } = await open(t, {
      viewport,
      hash: initialHash.replace("stages=2030", "stages=2030,2035,2045,reference") + "&hide=B.1&focus=H.1a",
    });
    const touch = viewport === phone;
    await revealChips(page);
    const before = await scope(page);
    assert.ok(before.lines.length > 10 && before.draws.includes("reference"));
    assert.equal(before.focus, "H.1a");
    const choose = async key => {
      const button = chip(page, key);
      if (touch) await button.tap();
      else await button.press("Space");
      await waitChip(page, key, true);
    };
    await choose("construction");
    let after = await scope(page);
    assert.deepEqual(after.lines, ["H.12", "H.2a1"]);
    assert.equal(after.mode, before.mode);
    assert.deepEqual(after.stages, before.stages);
    assert.deepEqual(after.camera, before.camera);
    assert.deepEqual(after.hidden, ["B.1"]);
    assert.equal(after.focus, null);
    assert.equal(currentHash(page).progress, "construction");
    await choose("started");
    after = await scope(page);
    assert.deepEqual(after.lines, ["H.12", "H.2a1", "H.2a2"]);
    assert.equal(currentHash(page).progress, "construction,started");
    assert.equal(await page.locator("#progressCount").innerText(), "2/4");
    await page.locator("#progressClear").click();
    assert.equal(currentHash(page).progress, undefined);
    after = await scope(page);
    assert.deepEqual(after.lines, before.lines);
    assert.deepEqual(after.stages, before.stages);
    assert.deepEqual(after.camera, before.camera);
    assert.equal(await page.locator("#progressCount").isVisible(), false);
    assert.equal(await chip(page, "operating").evaluate(el => document.activeElement === el), true);
    const sizes = await page.locator("#progressOptions button").evaluateAll(buttons =>
      buttons.map(button => button.getBoundingClientRect().height));
    assert.ok(sizes.every(height => height >= 44));
    await quiet(page, errors);
  });
}

test("operating scope and nonmatching statuses show an explicit clear, without editing layers", async t => {
  const { page, errors } = await open(t, { hash: initialHash + "&mode=service&focus=H.1a" });
  await revealChips(page);
  assert.deepEqual((await scope(page)).lines, ["H.1a"]);
  await chip(page, "operating").click();
  assert.equal((await scope(page)).focus, "H.1a");
  await chip(page, "preparation").click();
  await chip(page, "operating").click();
  await page.locator("#clearMapProgress").waitFor({ state: "visible" });
  assert.deepEqual((await scope(page)).lines, []);
  assert.match(await page.locator("#mapEmptyMessage").innerText(), /khớp tiến độ.*chế độ.*lớp/);
  assert.equal(await page.locator("#restoreLayers").isVisible(), false);
  await page.locator("#clearMapProgress").click();
  assert.deepEqual((await scope(page)).lines, ["H.1a"]);
  assert.equal(currentHash(page).progress, undefined);
  assert.equal(currentHash(page).mode, "service");
  assert.equal(currentHash(page).stages, "2030");
  assert.equal(await page.locator("#metroTitle").evaluate(el => document.activeElement === el), true);
  await quiet(page, errors);
});

test("progress sharing is allowlisted; Back and Forward restore chips and leave legacy links unchanged", async t => {
  const { page, errors } = await open(t, {
    hash: initialHash + "&progress=preparation,unsupported,started&hide=B.1&focus=H.1a",
  });
  assert.equal(currentHash(page).progress, "started,preparation");
  assert.equal(currentHash(page).focus, undefined);
  await revealChips(page);
  await waitChip(page, "started", true);
  await chip(page, "construction").click();
  assert.equal(currentHash(page).progress, "construction,started,preparation");
  await page.goBack();
  await waitChip(page, "construction", false);
  assert.equal(currentHash(page).progress, "started,preparation");
  await page.goForward();
  await waitChip(page, "construction", true);
  assert.equal(currentHash(page).hide, "B.1");
  await page.evaluate(() => { location.hash = "#z=15&lat=10.775&lng=106.703&stages=2030&fit=0&base=none&progress=operating&progress=started"; });
  await page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get("progress") === null);
  assert.equal((await scope(page)).chosen.length, 0);
  assert.equal(currentHash(page).base, "none");
  await quiet(page, errors);
});

test("status filtering keeps Suối Tiên identities separate, and guide navigation explains a blocked station", async t => {
  const { page, errors } = await open(t, { hash: initialHash + "&progress=construction" });
  const input = page.locator("#projectSearch");
  await input.fill("L114");
  assert.match(await page.locator("#searchResults").innerText(), /bộ lọc tiến độ/);
  await input.fill("Suoi Tien");
  const suggestions = page.locator("#searchResults").getByRole("option");
  assert.match(await suggestions.first().innerText(), /Khu du lịch Suối Tiên.*L113/s);
  assert.doesNotMatch(await suggestions.allTextContents().then(x => x.join(" | ")), /L114/);
  await input.press("Enter");
  assert.equal(await page.locator("#destinationCard").isVisible(), false, "bare ambiguous name still needs explicit selection");
  await suggestions.first().click();
  assert.match(await page.locator("#destinationHeadline").innerText(), /Đại học Quốc gia/);
  assert.equal(await page.locator("#destinationShowStation").isDisabled(), true);
  assert.match(await page.locator("#destinationProgressNotice").innerText(), /bộ lọc tiến độ/);
  await page.locator("#destinationClose").click();
  await openRiderSheet(page);
  await page.locator("#line1GuideOpen").click();
  await page.locator("#line1GuideStops button[data-stop='L114']").click();
  assert.match(await page.locator("#line1GuideStationTitle").innerText(), /Ga Suối Tiên/);
  assert.equal(await page.locator("#line1GuideShowStop").isDisabled(), true);
  assert.match(await page.locator("#line1GuideProgressNotice").innerText(), /bộ lọc tiến độ/);
  await page.locator("#line1GuideClose").click();
  await revealChips(page);
  await page.locator("#progressClear").click();
  await input.fill("Ga Suối Tiên");
  await input.press("Enter");
  await page.locator(".leaflet-popup").waitFor();
  assert.match(await page.locator(".leaflet-popup").innerText(), /L114/);
  await quiet(page, errors);
});

test("changing statuses invalidates the affected route-plan overlay", async t => {
  const { page, errors } = await open(t);
  const overlays = page => page.evaluate(() => {
    let count = 0;
    map.eachLayer(layer => { if (layer.options?.journeyOverlay) count++; });
    return count;
  });
  const options = page => page.locator("#JourneyFrom option").evaluateAll(items =>
    items.map(option => option.value).filter(Boolean));
  await page.locator("#JourneyLaunch").click();
  await page.locator("#JourneyExample").click();
  assert.match(await page.locator("#JourneyResult").innerText(), /7 chặng/);
  await page.locator("#JourneyMap").click();
  await page.waitForFunction(() => document.getElementById("JourneyClear").hidden === false);
  assert.equal(await overlays(page), 4);
  await revealChips(page);
  await chip(page, "construction").click();
  assert.equal(await overlays(page), 0);
  assert.equal(await page.locator("#JourneyClear").isVisible(), false);
  await page.locator("#JourneyLaunch").click();
  const available = await options(page);
  assert.equal(available.length, 11);
  assert.ok(available.every(id => id.startsWith("H.2a1:")));
  await page.locator("#JourneyClose").click();
  await quiet(page, errors);
});

test("bilingual status controls preserve filtering and Nearby qualifies its empty operating result", async t => {
  const { page, errors } = await open(t, { hash: initialHash + "&progress=construction&lang=en" });
  await revealChips(page);
  assert.match(await page.locator("#progressSummary").innerText(), /Filter by project progress/);
  assert.match(await chip(page, "construction").innerText(), /Under construction/);
  const input = page.locator("#projectSearch");
  await input.fill("Landmark 81");
  await input.press("Enter");
  await page.locator("#nearbyResults").waitFor();
  assert.match(await page.locator("#nearbyClosestOperating").innerText(), /No operating station.*visible routes/);
  assert.equal(await page.locator("#nearbyOperating li").count(), 0);
  assert.equal(currentHash(page).progress, "construction");
  await page.locator("#nearbyClose").click();
  await openDisclosure(page, '#sidebarUtilities');
  await page.locator("[data-metro-lang=vi]").click();
  assert.match(await page.locator("#progressSummary").innerText(), /Lọc tiến độ/);
  assert.match(await chip(page, "construction").innerText(), /Đang thi công/);
  assert.equal(await chip(page, "construction").getAttribute("aria-pressed"), "true");
  assert.equal(currentHash(page).progress, "construction");
  await quiet(page, errors);
});

test("reviewed milestones and geometry notes follow the language and retain the preparation URL", async t => {
  const { page, errors } = await open(t, { hash: initialHash + "&progress=preparation&lang=en" });
  const details = async code => {
    const row = page.locator(`.project-item[data-project="${code}"] .project-details`);
    await row.locator("summary").press("Enter");
    return row.locator(".project-update");
  };
  for (const code of ["B.1", "B.2"]) {
    assert.match(await (await details(code)).innerText(), /4 January 2027.*Q3 2027/);
  }
  const airport = await details("H.6a");
  assert.match(await airport.innerText(), /4 January 2027.*Q3 2027.*Q2 2027/);
  assert.match(await airport.innerText(), /17 stations.*19 GIS points are hidden.*Figure 1\.1.*10\.07 km.*447 m/);
  assert.match(await (await details("TT.LT")).innerText(), /Q1 2027/);
  assert.match(await (await details("H.2b")).innerText(), /approval in Q1 2027.*no groundbreaking date/);
  await openDisclosure(page, "#sidebarUtilities");
  await page.locator("[data-metro-lang=vi]").click();
  assert.match(await airport.innerText(), /17 ga.*Tạm ẩn 19 điểm GIS.*Hình 1\.1.*10,07 km.*447 m/);
  await page.locator("#projectSearch").fill("khu do thi tay bac");
  assert.match(await page.locator("#searchResults").innerText(), /Đang chuẩn bị.*H\.2b/);
  assert.equal(currentHash(page).progress, "preparation");
  await quiet(page, errors);
});

/* Phase 3 real geometry, legacy sharing and interaction for the network timeline. */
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



const timeline = page => page.locator("#networkTimeline");
const step = (page, preset) => timeline(page).locator(`[data-network-year="${preset}"]`);
const status = page => page.locator("#networkTimelineStatus");
const stage = (page, id) => page.locator(`#stageControls [data-stage="${id}"]`);
const snapshot = page => page.evaluate(() => ({
  mode: state.mode, projects: { ...state.projects }, stages: { ...state.stages },
  camera: [map.getZoom(), map.getCenter().lat, map.getCenter().lng],
  focus: state.focusProject, historyLength: history.length,
  lines: routeLayers.map(({ props }) => ({ route: props.project_code, stage: props.stage })),
  hash: Object.fromEntries(new URLSearchParams(location.hash.slice(1))),
}));
async function waitPreset(page, preset) {
  await page.waitForFunction(preset => {
    const current = document.querySelector('#networkTimeline [aria-pressed="true"]');
    return (current?.dataset.networkYear ?? "custom") === preset;
  }, preset);
}
async function quiet(page, errors) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
}
async function scope(page, expected) {
  const actual = await snapshot(page);
  assert.deepEqual([...new Set(actual.lines.map(x => x.stage))].sort(), expected);
  assert.equal(Object.hasOwn(actual.hash, "timeline"), false);
  return actual;
}

for (const viewport of [desktop, phone]) {
  test(`timeline presets control actual routes and give truthful captions at ${viewport.width}×${viewport.height}`, async t => {
    const { page, errors } = await open(t, { viewport, hash: initialHash + "&hide=H.2a1&stations=0&focus=H.1a" });
    const touch = viewport === phone;
    if (touch) await page.locator("#panelToggle").tap();
    await waitPreset(page, "2030");
    const original = await scope(page, ["2030"]);
    assert.equal(original.focus, "H.1a");

    // Use native touch and keyboard, not injected click or map API.
    const choose = async name => {
      if (touch) await step(page, name).tap();
      else await step(page, name).press("Space");
      await waitPreset(page, name);
    };
    await choose("2035");
    for (const id of ["2030", "2035", "2045", "reference"]) {
      assert.equal(await stage(page, id).getAttribute("aria-pressed"), String(["2030", "2035"].includes(id)));
    }
    const planned35 = await scope(page, ["2030", "2035"]);
    assert.match(await status(page).innerText(), /cộng dồn.*2030.*2035/);
    assert.equal(planned35.historyLength, original.historyLength + 1);
    assert.equal(planned35.lines.some(x => x.route === "H.2a1"), false);
    assert.equal(planned35.hash.hide, "H.2a1");
    assert.equal(planned35.hash.stations, "0");
    assert.equal(planned35.hash.base, "none");
    assert.equal(planned35.focus, "H.1a");
    assert.deepEqual(planned35.camera, original.camera);

    await choose("2045");
    const planned45 = await scope(page, ["2030", "2035", "2045"]);
    assert.match(await status(page).innerText(), /2030.*2035.*2045/);
    assert.match(await page.locator("#networkTimelineNotice").innerText(), /không phải ngày mở cửa/);
    assert.equal(planned45.hash.stages, "2030,2035,2045");
    assert.equal(planned45.historyLength, original.historyLength + 2);

    await choose("current");
    const now = await scope(page, ["2030"]);
    assert.equal(now.mode, "service");
    assert.equal(now.hash.mode, "service");
    assert.equal(now.focus, "H.1a");
    assert.equal(now.hash.stages, "2030,2035,2045", "preserve manual planning scope behind operating mode");
    assert.deepEqual([...new Set(now.lines.map(x => x.route))], ["H.1a"]);
    assert.match(await status(page).innerText(), /Hiện tại: chỉ tuyến đang vận hành/);
    assert.equal(await page.locator("#planningLayers").isVisible(), false);
    const boxes = await timeline(page).locator("button").evaluateAll(buttons => {
      const parent = document.getElementById("networkTimeline").getBoundingClientRect();
      return buttons.map(button => {
        const box = button.getBoundingClientRect();
        return box.left >= parent.left - 1 && box.right <= parent.right + 1 && box.height >= 44;
      });
    });
    assert.deepEqual(boxes, [true, true, true, true]);
    if (!touch) assert.equal(await step(page, "current").evaluate(el => document.activeElement === el), true);
    await quiet(page, errors);
  });
}

test("legacy mixed, empty and reference selections show custom and Back/Forward restore actual presets", async t => {
  const { page, errors } = await open(t, {
    hash: initialHash.replace("stages=2030", "stages=2035,reference"),
  });
  await waitPreset(page, "custom");
  assert.match(await status(page).innerText(), /Tùy chọn/);
  const original = await scope(page, ["2035", "reference"]);
  await step(page, "2030").click();
  await waitPreset(page, "2030");
  await openDisclosure(page, "#advancedFilters");
  await stage(page, "reference").click();
  await waitPreset(page, "custom");
  await step(page, "2035").click();
  await waitPreset(page, "2035");
  const middle = await scope(page, ["2030", "2035"]);
  assert.equal(middle.hash.stages, "2030,2035");
  await page.goBack();
  await waitPreset(page, "custom");
  const intermediate = await scope(page, ["2030", "reference"]);
  assert.equal(intermediate.hash.stages, "2030,reference", "outgoing manual toggle survived the preset's history push");
  await page.goBack();
  await waitPreset(page, "custom");
  const parsedOriginal = await scope(page, ["2035", "reference"]);
  assert.equal(parsedOriginal.hash.stages, original.hash.stages);
  await page.goForward();
  await page.goForward();
  await waitPreset(page, "2035");
  assert.equal((await snapshot(page)).hash.stages, middle.hash.stages);
  await page.evaluate(() => { location.hash = "#z=15&lat=10.775&lng=106.703&stages=&base=none&fit=0"; });
  await waitPreset(page, "custom");
  const empty = await scope(page, []);
  assert.equal(empty.hash.stages, "");
  assert.equal(await page.locator("#mapEmpty").isVisible(), true);
  await quiet(page, errors);
});

test("current preset clears only incompatible focus and retains hidden-route choices", async t => {
  const { page, errors } = await open(t, {
    hash: initialHash + "&hide=H.1a&focus=H.2a1",
  });
  const starting = await snapshot(page);
  assert.equal(starting.focus, "H.2a1");
  await step(page, "current").click();
  await waitPreset(page, "current");
  const now = await scope(page, []);
  assert.equal(now.focus, null);
  assert.equal(now.hash.hide, "H.1a");
  assert.deepEqual(now.camera, starting.camera);
  assert.equal(await page.locator("#mapEmpty").isVisible(), true);
  await step(page, "2045").click();
  await waitPreset(page, "2045");
  const planned = await scope(page, ["2030", "2035", "2045"]);
  assert.equal(planned.projects["H.1a"], false);
  assert.equal(planned.lines.some(x => x.route === "H.1a"), false);
  assert.equal(planned.focus, null);
  await quiet(page, errors);
});

test("Metro 6 shows only reviewed station estimates in Reference and keeps the southwest section behind Reference", async t => {
  const { page, errors } = await open(t);
  const metro6 = () => page.evaluate(() => ({
    lines: routeLayers.filter(({ props }) => props.project_code.startsWith("H.6"))
      .map(({ props, layer }) => [props.project_code, props.stage, props.geometry_length_km, layer.getLatLngs().length]),
    points: stationsData.features.filter(({ properties }) =>
      ["H.6a", "H.6-REF"].includes(properties.project_code) && featureVisible(properties))
      .map(({ properties, geometry }) => [properties.station_code, properties.stage, geometry.coordinates]),
  }));
  const estimates = [
    ["ST01", "reference", [106.63545, 10.80443]],
    ["ST02", "reference", [106.64966, 10.81111]],
    ["ST03", "reference", [106.66430, 10.81473]],
    ["ST04", "reference", [106.67652, 10.81382]],
    ["ST05", "reference", [106.68434, 10.81672]],
    ["ST06", "reference", [106.69281, 10.82037]],
    ["ST07", "reference", [106.70309, 10.82308]],
    ["ST08", "reference", [106.71525, 10.82657]],
    ["ST09", "reference", [106.72876, 10.83408]],
    ["ST10", "reference", [106.73745, 10.83896]],
    ["ST11", "reference", [106.75272, 10.83475]],
    ["ST12", "reference", [106.76465, 10.83192]],
    ["ST13", "reference", [106.77896, 10.82943]],
    ["ST14", "reference", [106.78991, 10.82135]],
    ["ST15", "reference", [106.79242, 10.81279]],
    ["ST16", "reference", [106.79230, 10.80367]],
    ["ST17", "reference", [106.79250, 10.79485]],
  ];
  assert.deepEqual(await page.evaluate(() => stationsData.features
    .filter(f => f.properties.project_code === "H.6a")
    .map(f => [f.properties.station_code, f.properties.stage, f.geometry.coordinates])), estimates);
  assert.deepEqual(await page.evaluate(() => stationsData.features
    .filter(f => f.properties.project_code === "H.6a")
    .map(f => f.properties.station_structure)), estimates.map(([code]) => ["ST14", "ST15", "ST16", "ST17"].includes(code) ? "Trên cao" : "Ngầm"));
  const phaseOne = ["H.6a", "2030", 22.2, 632];
  const turn = ["H.6-TURN", "reference", 0.45, 17];
  const route = await page.evaluate(() => routeLayers.find(r => r.props.project_code === "H.6a")
    .layer.getLatLngs().map(p => [p.lng, p.lat]));
  const anchors = estimates.map(([, , point]) => point);
  assert.deepEqual(route[0], anchors[0]);
  assert.deepEqual(route.at(-1), anchors.at(-1));
  assert.deepEqual(route.filter(([x,y]) => anchors.some(([u,v]) => x === u && y === v)), anchors);
  const endOf = code => page.evaluate(code => {
    const point = routeLayers.find(r => r.props.project_code === code).layer.getLatLngs().at(-1);
    return [point.lng, point.lat];
  }, code);
  const reference = ["H.6-REF", "reference", 10.07, 59];
  assert.deepEqual(await metro6(), { lines: [phaseOne], points: [] });
  await openDisclosure(page, "#advancedFilters");
  await stage(page, "reference").click();
  assert.deepEqual(await metro6(), { lines: [phaseOne, reference, turn], points: estimates });
  assert.deepEqual(await endOf("H.6-REF"), anchors.at(-1));
  assert.deepEqual(await endOf("H.6-TURN"), [106.79253, 10.79768]);
  const turnCard = page.locator('.project-item[data-project="H.6-TURN"]');
  await turnCard.locator("summary").press("Enter");
  assert.match(await turnCard.innerText(), /447 m/);
  assert.match(await turnCard.innerText(), /Chưa xác minh đây là nhánh nối/);
  await stage(page, "2030").click();
  assert.deepEqual(await metro6(), { lines: [reference, turn], points: estimates });
  assert.deepEqual(await endOf("H.6-REF"), [106.79253, 10.79768]);
  const card = page.locator('.project-item[data-project="H.6-REF"]');
  await card.locator("summary").press("Enter");
  assert.match(await card.innerText(), /10,07 km/);
  assert.match(await card.innerText(), /Chưa xác minh phân kỳ/);
  await page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get("stages") === "reference");
  await page.reload();
  await page.locator("#loading").waitFor({ state: "hidden" });
  assert.deepEqual(await metro6(), { lines: [reference, turn], points: estimates });
  await step(page, "2030").press("Enter");
  assert.deepEqual(await metro6(), { lines: [phaseOne], points: [] });
  await quiet(page, errors);
});

test("Metro 6 station search exposes Reference with a caveat, separate from Metro 1", async t => {
  const { page, errors } = await open(t);
  await page.locator("#projectSearch").fill("Bình Thái");
  await page.locator("#searchResults [role=option]").filter({ hasText: "ST12" }).click();
  const popup = page.locator(".leaflet-popup-content");
  await popup.waitFor();
  assert.match(await popup.innerText(), /Vị trí ước tính, chỉ dùng để tham khảo/);
  assert.match(await popup.innerText(), /ST12/);
  assert.equal(await page.evaluate(() => state.stages.reference), true);
  assert.equal(await page.evaluate(() => stationsData.features.some(f =>
    f.properties.project_code === "H.1a" && f.properties.station_name === "Ga Bình Thái")), true);
  await quiet(page, errors);
});

for (const [name, code, source] of [
  ["Gò Vấp", "ST05", "Hình 1.16 · PDF 112"],
  ["Nguyễn Xí", "ST07", "Hình 1.22 · PDF 115"],
  ["Bình Triệu", "ST09", "Hình 1.28 · PDF 118"],
  ["Cầu Gò Dưa", "ST10", "Hình 1.31 · PDF 120"],
  ["Cầu Phú Hữu", "ST15", "Hình 1.46 · PDF 127"],
  ["Công viên Gia Định", "ST04", "Hình 1.13 · PDF 111"],
  ["Cầu Bình Lợi", "ST08", "Hình 1.25 · PDF 117"],
  ["Liên Phường", "ST16", "Hình 1.50 · PDF 129"],
  ["Phú Hữu", "ST17", "Hình 1.53 · PDF 131"],
  ["Tân Sơn Nhất", "ST03", "Hình 1.10 · PDF 109"],
  ["T3", "ST02", "Hình 1.7 · PDF 108"],
  ["Bà Quẹo", "ST01", "Hình 1.4 · PDF 106"],
  ["Linh Đông", "ST11", "Hình 1.34 · PDF 121"],
  ["Tăng Nhơn Phú", "ST13", "Hình 1.40 · PDF 124"],
  ["Khu Công nghệ cao", "ST14", "Hình 1.43 · PDF 125"],
]) {
  test(`${name} reveals the Metro 6 estimate and links to the drawing source`, async t => {
    const { page, errors } = await open(t);
    await page.locator("#projectSearch").fill(name);
    await page.locator("#searchResults [role=option]").filter({ hasText: code }).click();
    const popup = page.locator(".leaflet-popup-content");
    await popup.waitFor();
    assert.match(await popup.innerText(), /Vị trí ước tính/);
    assert.ok((await popup.innerText()).includes(source));
    assert.equal(await page.evaluate(() => state.stages.reference), true);
    await quiet(page, errors);
  });
}

test("TT.LT S04 and S05 are unique reference stations distinct from Metro 6 ST17", async t => {
  const { page, errors } = await open(t);
  const stations = () => page.evaluate(() => stationsData.features
    .filter(({ properties: p }) => p.project_code === "TT.LT" && ["S04", "S05"].includes(p.station_code))
    .map(({ properties: p, geometry }) => [p.station_code, p.station_name, p.stage, geometry.coordinates, featureVisible(p)]));
  const s04 = ["S04", "Ga Vành đai 2", "reference", [106.79043, 10.79568]];
  const s05 = ["S05", "Ga Phú Hữu", "reference", [106.80531, 10.79325]];
  assert.deepEqual(await stations(), [[...s04, false], [...s05, false]]);
  const search = page.locator("#projectSearch");
  const result = page.locator("#searchResults [role=option]").filter({ hasText: "S04" });
  await search.fill("Ba Hien");
  await result.waitFor();
  assert.match(await result.innerText(), /Vành đai 2/);
  await search.fill("Vanh dai 2");
  await result.click();
  const popup = page.locator(".leaflet-popup-content");
  await popup.waitFor();
  assert.match(await popup.innerText(), /Chỉ dùng để tham khảo/);
  assert.match(await popup.innerText(), /Tâm quy ước của ga tại Km4\+719,99/);
  assert.match(await popup.innerText(), /FEED v3 · Tờ 2027 · Trang 44/);
  assert.deepEqual(await stations(), [[...s04, true], [...s05, true]]);
  await page.locator(".leaflet-popup-close-button").click();
  await popup.waitFor({ state: "detached" });
  await search.fill("Phu Huu");
  await page.locator("#searchResults [role=option]").filter({ hasText: "S05" }).click();
  await popup.getByText(/FEED v3 · Tờ 2036 · Trang 53/).waitFor();
  assert.match(await popup.innerText(), /Nguyễn Duy Trinh/);
  assert.match(await popup.innerText(), /Chỉ dùng để tham khảo/);
  assert.match(await popup.innerText(), /Tâm quy ước của ga tại Km6\+370,00/);
  assert.doesNotMatch(await popup.innerText(), /ST17|Vị trí ước tính/);
  await quiet(page, errors);
});

const {openRiderSheet} = require('./control-ui-helpers.cjs');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { chromium } = require('playwright');
const { orderedStops } = require('../assets/metro-line1-guide.js');
const { describeTrip, estimatedTrainMinutes } = require('../assets/metro-line1-trip.js');

const root = resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.geojson': 'application/geo+json' };
let browser;
let server;
let baseUrl;
let bundle;

before(async () => {
  bundle = JSON.parse(await readFile(resolve(root, 'data/metro-network-bundle.geojson')));
  server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      const file = resolve(root, url.pathname === '/' ? 'index.html' : '.' + url.pathname);
      assert(file.startsWith(root + sep));
      response.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' });
      response.end(await readFile(file));
    } catch {
      response.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {});
});

after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
});

async function setup(t, viewport = { width: 1280, height: 900 }, { touch = false, missing = false, hash = '' } = {}) {
  const context = await browser.newContext({ viewport, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
  t.after(() => context.close());
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseUrl) return route.fulfill({ status: 204 });
    if (missing && url.pathname.endsWith('metro-network-bundle.geojson')) {
      const features = bundle.features.filter(f => f.properties?.station_code !== 'L102');
      return route.fulfill({ json: { ...bundle, features } });
    }
    return route.continue();
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(baseUrl + '/' + hash);
  await page.locator('#loading').waitFor({ state: 'hidden' });
  return { page, errors };
}

test('all Metro 1 pairs preserve ordered stops, opposite endpoint and exact hop counts; same and unknown do not price a trip', () => {
  const stops = orderedStops(bundle.features);
  assert.equal(stops.length, 14);
  for (const [i, from] of stops.entries()) {
    for (const [j, to] of stops.entries()) {
      const out = describeTrip(stops, from.code, to.code);
      if (i === j) {
        assert.deepEqual(out, { state: "same" });
        continue;
      }
      const step = i < j ? 1 : -1;
      const expected = [];
      for (let k = i + step; k !== j; k += step) expected.push(stops[k]);
      assert.deepEqual(out, { state: "ready", terminal: step > 0 ? stops[13] : stops[0],
        stationCount: Math.abs(j - i), intermediate: expected, estimatedMinutes: estimatedTrainMinutes(i, j) });
    }
  }
  assert.deepEqual(describeTrip(stops, "", "L101"), { state: "empty" });
  assert.deepEqual(describeTrip(stops, "ST07", "L101"), { state: "unavailable" });
  assert.deepEqual(describeTrip(stops.slice(0, -1), "L101", "L105"), { state: "unavailable" });
  const duplicate = [...stops];
  duplicate[4] = duplicate[3];
  assert.deepEqual(describeTrip(duplicate, "L101", "L105"), { state: "unavailable" });
  const sparse = [...stops];
  delete sparse[0];
  assert.deepEqual(describeTrip(sparse, "L103", "L105"), { state: "unavailable" });
});

test('onboard estimate uses the actual MAUR track distances and historical dwell allowance', () => {
  // 620 m, 2,380 m, 4,009 m with two intermediate dwells, and the entire 18,817 m.
  assert.equal(estimatedTrainMinutes(0, 1), 1);
  assert.equal(estimatedTrainMinutes(10, 11), 3);
  assert.equal(estimatedTrainMinutes(2, 5), 6);
  assert.equal(estimatedTrainMinutes(0, 13), 30);
  assert.equal(estimatedTrainMinutes(2, 2), null);
  assert.equal(estimatedTrainMinutes(0, 14), null);
  assert.equal(estimatedTrainMinutes(-1, 0), null);
  assert.equal(estimatedTrainMinutes(1, 0.5), null);
  for (let i = 0; i < 14; i++) {
    let previous = 0;
    for (let j = i + 1; j < 14; j++) {
      const minutes = estimatedTrainMinutes(i, j);
      assert.equal(minutes, estimatedTrainMinutes(j, i));
      assert(minutes >= previous && minutes <= 30);
      previous = minutes;
    }
  }
});

const active = page => page.evaluate(() => document.activeElement.id);
const currentHash = page => page.evaluate(() => location.hash);

test('keyboard-only trip planning exposes both directions and does not change schematic or shared map state', async t => {
  const { page, errors } = await setup(t, { width: 1440, height: 900 }, {
    hash: '#z=13&lat=10.78&lng=106.7&stages=2035&mode=planning&base=none&fit=0',
  });
  const requestUrls = [];
  page.on('request', r => requestUrls.push(r.url()));
  const before = await currentHash(page);
  const launcher = page.locator('#line1GuideOpen');
  await launcher.press('Enter');
  const toggle = page.locator('#line1TripToggle');
  await toggle.press('Enter');
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  await page.keyboard.press('Tab');
  assert.equal(await active(page), 'line1TripFrom');
  const from = page.locator('#line1TripFrom');
  const to = page.locator('#line1TripTo');
  const swap = page.locator('#line1TripSwap');
  const status = page.locator('#line1TripStatus');
  const answer = page.locator('#line1TripAnswer');
  assert.equal(await from.locator('option').count(), 15);
  assert.equal(await to.locator('option').count(), 15);
  assert.equal(await answer.isVisible(), false);
  assert.equal(await swap.isEnabled(), false);
  await from.selectOption('L106');
  await to.selectOption('L103');
  assert.match(await status.innerText(), /Đi hướng Ga Bến Thành.*3 ga.*Không đổi tàu/);
  assert.deepEqual(await page.locator('#line1TripStops li').allTextContents(), ['Ga Tân Cảng', 'Ga Văn Thánh']);
  assert.match(await page.locator('#line1TripFareNote').innerText(), /không phải giá của cặp ga/);
  assert.deepEqual(await page.locator('#line1TripFares dd').allTextContents(), ['7.000–20.000 ₫','6.000–19.000 ₫']);
  assert.match(await page.locator('#line1TripTiming').innerText(), /Ước tính trên tàu: khoảng 6 phút\./);
  assert.match(await page.locator('#line1TripTiming').innerText(), /Không phải giờ đến theo thời gian thực, không gồm chờ tàu hoặc đi bộ/);
  const timingSources = await page.locator('#line1TripTiming a').evaluateAll(links => links.map(a => new URL(a.href).host));
  assert.deepEqual(timingSources, ['thamvan.mae.gov.vn', 'www.qdnd.vn']);
  const fareLinks = await page.locator('#line1TripLinks a').evaluateAll(links => links.map(a => new URL(a.href).host));
  assert.deepEqual(fareLinks, ['apps.apple.com', 'play.google.com', 'tphcm.chinhphu.vn']);
  assert.match(await page.getByRole('link', { name: /Cách mua vé qua VNeID/ }).getAttribute('href'),
    /^https:\/\/tphcm\.chinhphu\.vn\//);
  await swap.press('Enter');
  assert.equal(await active(page), 'line1TripSwap');
  assert.equal(await from.inputValue(), 'L103');
  assert.equal(await to.inputValue(), 'L106');
  assert.deepEqual(await page.locator('#line1TripStops li').allTextContents(), ['Ga Văn Thánh','Ga Tân Cảng']);
  assert.match(await status.innerText(), /Đi hướng Ga Suối Tiên/);
  assert.equal(await page.locator('#line1GuideDirections [data-toward="east"]').getAttribute('aria-pressed'), 'true');
  await to.selectOption('L103');
  assert.match(await status.innerText(), /đang trùng nhau/);
  assert.equal(await swap.isEnabled(), false);
  assert.equal(await answer.isVisible(), false);
  await page.keyboard.press('Escape');
  await page.locator('#line1Guide').waitFor({ state: 'hidden' });
  assert.equal(await active(page), 'line1GuideOpen');
  assert.equal(await currentHash(page), before);
  assert.deepEqual(requestUrls, []);
  await launcher.press('Enter');
  await toggle.press('Enter');
  assert.equal(await from.inputValue(), '');
  assert.equal(await to.inputValue(), '');
  assert.deepEqual(errors, []);
});

test('touch trip planner adjacent and full line remain usable and truthful on mobile portrait and landscape', async t => {
  for (const [width, height] of [[390, 844], [568, 320]]) {
    const { page, errors } = await setup(t, { width, height }, { touch: true, hash: '#base=none' });
    const hash = await currentHash(page);
    await openRiderSheet(page);
    await page.locator('#line1GuideOpen').tap();
    await page.locator('#line1TripToggle').tap();
    const from = page.locator('#line1TripFrom');
    const to = page.locator('#line1TripTo');
    const status = page.locator('#line1TripStatus');
    await from.selectOption('L101');
    await to.selectOption('L102');
    assert.match(await status.innerText(), /dừng ở 1 ga/);
    assert.match(await page.locator('#line1TripTiming').innerText(), /khoảng 1 phút/);
    assert.equal(await page.locator('.line1-trip__stops').isVisible(), false);
    await to.selectOption('L114');
    assert.match(await status.innerText(), /dừng ở 13 ga/);
    assert.match(await page.locator('#line1TripTiming').innerText(),
      /Ước tính trên tàu: khoảng 30 phút.*12\/2024.*không gồm chờ tàu hoặc đi bộ/s);
    const disclosure = page.locator('.line1-trip__stops summary');
    await disclosure.tap();
    assert.equal(await page.locator('#line1TripStops li').count(), 12);
    const swap = page.locator('#line1TripSwap');
    await swap.tap();
    assert.match(await status.innerText(), /Đi hướng Ga Bến Thành/);
    await page.locator('#line1TripLinks').scrollIntoViewIfNeeded();
    const canRead = await page.getByRole('link', { name: /HCMC Metro HURC trên iPhone/ }).evaluate(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    });
    assert.equal(canRead, true);
    assert(await page.evaluate(() => [document.documentElement, document.getElementById('line1GuideBody')]
      .every(el => el.scrollWidth <= el.clientWidth + 1)));
    await page.locator('#line1GuideClose').tap();
    await page.locator('#line1Guide').waitFor({ state: 'hidden' });
    assert.equal(await currentHash(page), hash);
    assert.deepEqual(errors, []);
  }
});

test('a missing operating station does not expose a partial trip planner', async t => {
  const { page, errors } = await setup(t, { width: 390, height: 844 }, { touch: true, missing: true });
  await openRiderSheet(page);
  await page.locator('#line1GuideOpen').tap();
  assert.equal(await page.locator('#line1Trip').isVisible(), false);
  assert.match(await page.locator('#line1GuideUnavailable').innerText(), /Không có đủ dữ liệu/);
  assert.deepEqual(errors, []);
});

test('English trip guidance translates modeled timing and names the official fare handoffs', async t => {
  const { page, errors } = await setup(t, { width: 390, height: 844 }, { touch: true, hash: '#base=none&lang=en' });
  await openRiderSheet(page);
  await page.locator('#line1GuideOpen').tap();
  await page.locator('#line1TripToggle').tap();
  await page.locator('#line1TripFrom').selectOption('L101');
  await page.locator('#line1TripTo').selectOption('L102');
  await page.getByText('Estimated time on the train: about 1 minute.', { exact: true }).waitFor();
  assert.match(await page.locator('#line1TripTiming').innerText(), /Based on track distance and HURC’s December 2024 trial reference.*not a live arrival estimate/s);
  assert.match(await page.locator('#line1TripFareNote').innerText(), /not the fare for the selected stations/);
  assert.equal(await page.getByRole('link', { name: /^HCMC Metro HURC for iPhone/ }).count(), 1);
  assert.deepEqual(errors, []);
});

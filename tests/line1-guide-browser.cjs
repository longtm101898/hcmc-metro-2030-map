const {openRiderSheet} = require('./control-ui-helpers.cjs');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { chromium } = require('playwright');
const { orderedStops } = require('../assets/metro-line1-guide.js');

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

const active = page => page.evaluate(() => document.activeElement.id);
const currentHash = page => page.evaluate(() => location.hash);

test('the exact 14 operating station identities determine order, never geometry or a co-located platform', () => {
  const reversedInput = [...bundle.features].reverse();
  const stops = orderedStops(reversedInput);
  assert.deepEqual(stops.map(x => x.code), Array.from({ length: 14 }, (_, i) => `L${101 + i}`));
  assert.match(stops[3].name, /^Ga Văn Thánh$/);
  assert.match(stops[12].name, /Đại học Quốc gia/);
  assert.match(stops[13].name, /^Ga Suối Tiên$/);
  assert.deepEqual(orderedStops(reversedInput.filter(x => x.properties?.station_code !== 'L102')), []);
  const duplicate = reversedInput.find(x => x.properties?.station_code === 'L102');
  assert.deepEqual(orderedStops([...reversedInput, duplicate]), []);
  const malformed = { ...duplicate, geometry: { type: 'Point', coordinates: { length: 2 } } };
  assert.deepEqual(orderedStops(reversedInput.map(x => x === duplicate ? malformed : x)), []);
});

test('keyboard direction, rider references, and Escape leave the map state unchanged', async t => {
  const { page, errors } = await setup(t, undefined, { hash: '#stages=2035&mode=planning&z=13&lat=10.78&lng=106.7' });
  const before = await currentHash(page);
  const launcher = page.locator('#line1GuideOpen');
  await launcher.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Đi Metro 1' });
  assert.equal(await dialog.isVisible(), true);
  assert.equal(await active(page), 'line1GuideTitle');
  const list = dialog.locator('#line1GuideStops button');
  assert.equal(await list.count(), 14);
  assert.equal(await list.first().textContent(), 'Ga Bến Thành');
  assert.equal(await list.last().textContent(), 'Ga Suối Tiên');
  await dialog.getByRole('button', { name: 'Ga Ba Son', exact: true }).press('Enter');
  assert.equal(await active(page), 'line1GuideStationTitle');
  assert.match(await dialog.locator('#line1GuideNext').textContent(), /Ga Văn Thánh/);
  await dialog.getByRole('button', { name: 'Về Bến Thành', exact: true }).press('Enter');
  assert.equal(await list.first().textContent(), 'Ga Suối Tiên');
  assert.equal(await list.last().textContent(), 'Ga Bến Thành');
  assert.match(await dialog.locator('#line1GuideNext').textContent(), /Ga Nhà Hát Thành Phố/);
  assert.match(await dialog.locator('#line1GuideAccess').textContent(), /Chưa xác minh/);
  await page.keyboard.press('/');
  assert.equal(await dialog.isVisible(), true);
  assert.notEqual(await active(page), 'projectSearch');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(await active(page), 'line1GuideOpen');
  assert.equal(await currentHash(page), before);
  assert.equal(await page.locator('#sidebar').getAttribute('aria-hidden'), 'false');
  assert.deepEqual(errors, []);
});

test('landscape and portrait touch have a clear map launcher and reachable Tân Cảng reference', async t => {
  for (const viewport of [{ width: 320, height: 568 }, { width: 568, height: 320 }]) {
    const { page, errors } = await setup(t, viewport, { touch: true });
    const before = await currentHash(page);
    await openRiderSheet(page);
    for (const id of ['#addressToggle', '#line1GuideOpen']) {
      const button = page.locator(id);
      assert.equal(await button.isVisible(), true);
      const rect = await button.boundingBox();
      assert(rect.height >= 44 && rect.y + rect.height <= viewport.height - 6);
      assert(await button.evaluate(el => {
        const r = el.getBoundingClientRect();
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
      }));
    }
    await openRiderSheet(page);
    await page.locator('#line1GuideOpen').tap();
    await page.getByRole('button', { name: 'Ga Tân Cảng', exact: true }).tap();
    assert.match(await page.locator('#line1GuideStationTitle').textContent(), /Tân Cảng/);
    const title = await page.locator('#line1GuideStationTitle').boundingBox();
    assert(title.y >= 0 && title.y + title.height < viewport.height);
    assert.match(await page.locator('#line1GuideAccess').innerText(), /Nguyễn Hữu Cảnh/);
    assert.match(await page.locator('#line1GuideAccess').innerText(), /158/);
    await page.locator('#line1GuideClose').tap();
    assert.equal(await currentHash(page), before);
    assert.equal(await page.locator('#sidebar').getAttribute('aria-hidden'), 'false');
    assert.deepEqual(errors, []);
  }
});

test('schedule disclosure and documented access are present; only explicit map action opens a station', async t => {
  const { page, errors } = await setup(t);
  const before = await currentHash(page);
  await openRiderSheet(page);
  await page.locator('#line1GuideOpen').click();
  const dialog = page.locator('#line1Guide');
  await dialog.locator('#line1GuideService > details > summary').click();
  assert.match(await dialog.locator('#line1GuideService').innerText(), /40[.\s]?000/);
  await dialog.getByRole('button', { name: 'Ga Bến Thành', exact: true }).click();
  assert.match(await dialog.locator('#line1GuideAccess').innerText(), /Lối 3.*Phan Chu Trinh/s);
  assert.equal(await currentHash(page), before);
  await dialog.getByRole('button', { name: 'Xem trên bản đồ', exact: true }).click();
  await page.locator('.leaflet-popup .popup-title').getByText('Ga Bến Thành', { exact: true }).waitFor();
  assert.equal(await dialog.isVisible(), false);
  assert.deepEqual(errors, []);
});

test('opening and closing a guide during armed manual pinning leaves the map interaction alone', async t => {
  const { page, errors } = await setup(t);
  await page.locator('#nearbyToggle').click();
  await page.locator('#nearbyArm').click();
  await page.locator('#nearbyPlacement').waitFor({ state: 'visible' });
  await openRiderSheet(page);
  await page.locator('#line1GuideOpen').click();
  await page.keyboard.press('Escape');
  await page.locator('#line1Guide').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#nearbyPlacement').isVisible(), true);
  await page.locator('#nearbyCancel').click();
  assert.equal(await page.locator('#nearbyPlacement').isVisible(), false);
  assert.deepEqual(errors, []);
});

test('missing data do not render a partial fictional line', async t => {
  const { page, errors } = await setup(t, undefined, { missing: true });
  await openRiderSheet(page);
  await page.locator('#line1GuideOpen').click();
  assert.equal(await page.locator('#line1GuideStops button').count(), 0);
  assert.match(await page.locator('#line1GuideUnavailable').innerText(), /Không có đủ dữ liệu/);
  assert.match(await page.locator('#line1GuideUnavailable a').getAttribute('href'), /^https:\/\/hurc\.metrohcm\.ttgt\.vn\//);
  assert.deepEqual(errors, []);
});

async function noOverflow(page) {
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

async function hitAtCenter(control) {
  assert(await control.evaluate((el) => {
    const rect = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
  }));
}

test('both guide directions remain actionable during station detail and list scrolling', async t => {
  for (const [width, height] of [[1440, 900], [390, 844], [568, 320]]) {
    const touch = width <= 760;
    const { page, errors } = await setup(t, { width, height }, { touch });
    const before = await currentHash(page);
    const act = (control) => touch ? control.tap() : control.click();
    if (touch) await openRiderSheet(page);
    await act(page.locator('#line1GuideOpen'));
    await act(page.locator('#line1GuideStops button[data-stop="L114"]'));
    await page.locator('#line1GuideBody').evaluate(el => { el.scrollTop = 54; });
    const directions = page.locator('#line1GuideDirections button');
    const header = await page.locator('#line1Guide .line1-guide__header').boundingBox();
    const body = await page.locator('#line1GuideBody').boundingBox();
    for (const direction of await directions.all()) {
      const box = await direction.boundingBox();
      assert(box.y >= header.y + header.height && box.y + box.height <= body.y && box.height >= 44,
        JSON.stringify({ width, height, box, header, body }));
      await hitAtCenter(direction);
    }
    await act(directions.nth(1));
    assert.equal(await directions.nth(1).getAttribute('aria-pressed'), 'true');
    assert.match(await page.locator('#line1GuideNext').textContent(), /Ga Đại học Quốc gia/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#line1Guide').isVisible(), false);
    assert.equal(await currentHash(page), before);
    await noOverflow(page);
    assert.deepEqual(errors, []);
  }
});

async function popupSafeAndScrollable(page, width, height) {
  const popup = page.locator('.leaflet-popup');
  await popup.waitFor();
  const content = popup.locator('.leaflet-popup-content');
  await page.waitForFunction(({ width, height }) => {
    const target = document.querySelector('.leaflet-popup');
    const base = document.getElementById('basemapToggle').getBoundingClientRect();
    // setViewportSize updates the window before Leaflet's RAF invalidates its
    // cached map size and emits resize. Wait for that viewport, not an already
    // visible portrait popup that happens to clear the top control.
    const size = map.getSize();
    return size.x === width && size.y === height &&
      target && target.getBoundingClientRect().top >= base.bottom - 1;
  }, { width, height });
  const r = await popup.boundingBox();
  assert(r.x >= 0 && r.x + r.width <= width && r.y + r.height <= height - 50,
    JSON.stringify({ width, height, r }));
  await hitAtCenter(popup.locator('.leaflet-popup-close-button'));
  return content;
}

test('mobile Bến Thành popup stays below chrome after direct map selection and route expansion', async t => {
  for (const [width, height] of [[390, 844], [568, 320]]) {
    const hash = '#z=15&lat=10.77071&lng=106.69682&stages=2030&base=none&fit=0';
    const { page, errors } = await setup(t, { width, height }, { touch: true, hash });
    const point = await page.evaluate(() => {
      const station = stationsData.features.find(f => f.properties.project_code === 'H.1a' && f.properties.station_code === 'L101');
      const [lon, lat] = station.geometry.coordinates;
      const { x, y } = map.latLngToContainerPoint([lat, lon]);
      return { x, y };
    });
    await page.touchscreen.tap(point.x, point.y);
    const content = await popupSafeAndScrollable(page, width, height);
    const details = content.locator('.station-choices details');
    assert.equal(await details.count(), 3);
    await details.first().locator('summary').tap();
    await details.first().locator('.popup-note').last().waitFor();
    await popupSafeAndScrollable(page, width, height);
    assert(await content.evaluate(el => el.scrollHeight > el.clientHeight));
    const before = await page.evaluate(() => ({ center: map.getCenter(), zoom: map.getZoom() }));
    const previousTop = await content.evaluate(el => el.scrollTop);
    const box = await content.boundingBox();
    const session = await page.context().newCDPSession(page);
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height * .85);
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let step = 1; step <= 6; step++) {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y: Math.round(y - step * box.height * .1) }],
      });
    }
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await session.detach();
    await page.waitForFunction(initial => document.querySelector('.leaflet-popup-content')?.scrollTop > initial, previousTop);
    assert.deepEqual(await page.evaluate(() => ({ center: map.getCenter(), zoom: map.getZoom() })), before,
      'scrolling reads the popup, not the map');
    const finalLine = details.last().locator('summary');
    await finalLine.tap(); // Playwright scrolls the target into the inner viewport, as with a user swipe.
    await popupSafeAndScrollable(page, width, height);
    const last = details.last().locator('.popup-note').last();
    await last.scrollIntoViewIfNeeded();
    const lastBox = await last.boundingBox(), scrollBox = await content.boundingBox();
    assert(lastBox.y >= scrollBox.y - 1 && lastBox.y + lastBox.height <= scrollBox.y + scrollBox.height + 1);
    await hitAtCenter(page.locator('#basemapToggle'));
    await noOverflow(page);
    assert.deepEqual(errors, []);
  }
});

test('14 line-detail buttons select the exact operating station and preserve its incoming deep link', async t => {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const touch = width <= 760;
    const { page, errors } = await setup(t, { width, height }, { touch, hash: '#stages=2030&mode=service&base=none&fit=0' });
    const act = el => touch ? el.tap() : el.press('Enter');
    if (touch) await page.locator('#panelToggle').tap();
    const details = page.locator('.project-item[data-project="H.1a"] .project-details');
    await act(details.locator(':scope > summary'));
    await act(details.locator('.metro-1-stops > summary'));
    const stops = details.locator('[data-metro1-stop]');
    assert.deepEqual(await stops.evaluateAll(els => els.map(el => el.dataset.metro1Stop)),
      Array.from({ length: 14 }, (_, i) => 'station:H.1a:L' + (101 + i)));
    const planButton = stops.first();
    await act(planButton);
    const popup = page.locator('.leaflet-popup');
    await popup.waitFor();
    assert.equal(await popup.locator('.popup-title').innerText(), 'Ga Bến Thành');
    assert.equal(await popup.locator('.station-choices').count(), 0, 'do not select a planned record at the same coordinates');
    assert.match(await popup.locator('.popup-grid').innerText(), /Đang vận hành/);
    if (!touch) await page.waitForFunction(() => document.activeElement?.matches('.leaflet-popup .popup-title'));
    else assert.equal(await page.locator('#sidebar').getAttribute('aria-hidden'), 'true');
    await page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get('detail') === 'station:H.1a:L101');
    const shared = await currentHash(page);
    assert.equal(new URLSearchParams(shared.slice(1)).get('mode'), 'service');
    await page.reload();
    await popup.waitFor();
    assert.equal(await popup.locator('.popup-title').innerText(), 'Ga Bến Thành');
    await noOverflow(page);
    assert.deepEqual(errors, []);
  }
});

test('search opening a grouped station keeps keyboard focus and height safe after expansion on mobile', async t => {
  const { page, errors } = await setup(t, { width: 390, height: 844 }, {
    touch: true, hash: '#z=15&lat=10.77071&lng=106.69682&stages=2030&base=none&fit=0',
  });
  await page.locator('#panelToggle').tap();
  const search = page.locator('#projectSearch');
  await search.fill('Ga Bến Thành');
  await search.press('Enter');
  const content = await popupSafeAndScrollable(page, 390, 844);
  await page.waitForFunction(() => document.activeElement?.matches('.leaflet-popup .popup-title'));
  const disclosure = content.locator('.station-choices summary').first();
  await disclosure.press('Enter');
  await page.waitForFunction(() => document.querySelector('.station-choices details')?.open === true);
  await popupSafeAndScrollable(page, 390, 844);
  assert(await disclosure.evaluate(el => document.activeElement === el));
  await page.locator('.leaflet-popup-close-button').click();
  await page.locator('.leaflet-popup').waitFor({ state: 'hidden' });
  assert.equal(await active(page), 'panelToggle');
  assert.deepEqual(errors, []);
});

test('Metro 1 station buttons also work in the line popup without changing enabled layers', async t => {
  const { page, errors } = await setup(t, { width: 1440, height: 900 }, {
    hash: '#z=15&lat=10.775&lng=106.703&stages=2030,2035&fit=0&base=none',
  });
  const point = await page.evaluate(() => {
    const layer = lineLayer.getLayers().find(line =>
      line.getPopup()?.getContent()().querySelector('.popup-title')?.textContent.includes('Metro số 1: Bến Thành'));
    let pts = layer.getLatLngs();
    while (Array.isArray(pts[0])) pts = pts[0];
    const stations = stationLayer.getLayers().map(layer => map.latLngToContainerPoint(layer.getLatLng()));
    for (let i = 1; i < pts.length; i++) {
      const p = map.latLngToContainerPoint(pts[i - 1]).add(map.latLngToContainerPoint(pts[i])).divideBy(2);
      if (p.x > 470 && p.x < 1300 && p.y > 120 && p.y < 750 && stations.every(s => s.distanceTo(p) > 16)) return p;
    }
    return null;
  });
  assert.ok(point);
  await page.mouse.click(point.x, point.y);
  const popup = page.locator('.leaflet-popup');
  await popup.locator('.metro-1-stops > summary').click();
  await popup.locator('[data-metro1-stop="station:H.1a:L114"]').press('Enter');
  await page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get('detail') === 'station:H.1a:L114');
  // Leaflet retains the closing route popup for its fade-out while the new station opens.
  await page.waitForFunction(() => document.querySelectorAll('.leaflet-popup .popup-title').length === 1);
  assert.match(await popup.locator('.popup-title').innerText(), /Suối Tiên/);
  assert.equal(new URLSearchParams((await currentHash(page)).slice(1)).get('stages'), '2030,2035');
  assert.deepEqual(errors, []);
});

test('a rotated phone recalculates the already expanded station popup using the new map size', async t => {
  const { page, errors } = await setup(t, { width: 390, height: 844 }, {
    touch: true, hash: '#z=15&lat=10.77071&lng=106.69682&stages=2030&base=none&fit=0',
  });
  const point = await page.evaluate(() => {
    const station = stationsData.features.find(f => f.properties.station_code === 'L101');
    const [lon, lat] = station.geometry.coordinates;
    return map.latLngToContainerPoint([lat, lon]);
  });
  await page.touchscreen.tap(point.x, point.y);
  await popupSafeAndScrollable(page, 390, 844);
  const details = page.locator('.leaflet-popup .station-choices details').first();
  await details.locator('summary').tap();
  await popupSafeAndScrollable(page, 390, 844);
  await page.setViewportSize({ width: 568, height: 320 });
  const content = await popupSafeAndScrollable(page, 568, 320);
  assert(await content.evaluate(el => el.scrollHeight > el.clientHeight));
  assert(await details.evaluate(el => el.open), 'rotation leaves the disclosure expanded');
  await page.setViewportSize({ width: 390, height: 844 });
  await popupSafeAndScrollable(page, 390, 844);
  await noOverflow(page);
  assert.deepEqual(errors, []);
});

test('last-mile cards keep both Suối Tiên endpoints distinct and do not contact route providers automatically', async t => {
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const { page, errors } = await setup(t, { width, height }, { touch: width === 390, hash: '#base=none&fit=0&stages=2030' });
    const calls = [];
    page.context().on('request', req => {
      if (/google\.com|maps\.apple\.com/.test(req.url())) calls.push(req.url());
    });
    const before = await currentHash(page);
    await openRiderSheet(page);
    await page.locator('#line1GuideOpen').click();
    const access = page.locator('#line1GuideAccess');
    for (const [code, description] of [
      ['L102', /Lối 4.*Union Square/], ['L103', /Chưa xác minh vị trí lối ra/],
      ['L113', /cầu bộ hành.*cổng Khu du lịch Suối Tiên/],
      ['L114', /hành lang bộ hành.*Bến xe Miền Đông mới/],
    ]) {
      await page.locator(`#line1GuideStops button[data-stop="${code}"]`).click();
      assert.match(await access.innerText(), description);
      assert.match(await access.innerText(), /Lối ra:.*Gửi xe:.*Đi buýt:/s);
      const source = bundle.features.find(f => f.properties.project_code === 'H.1a' && f.properties.station_code === code);
      const [lon, lat] = source.geometry.coordinates;
      for (const provider of ['Google Maps', 'Apple Maps']) {
        const link = access.getByRole('link', { name: provider + ' (mở tab mới)', exact: true });
        const url = new URL(await link.getAttribute('href'));
        assert.equal(url.searchParams.get('destination'), lat + ',' + lon);
        assert.equal((await link.boundingBox()).height >= 44, true);
        assert.ok(!(url.searchParams.has('source') || url.searchParams.has('origin') || url.searchParams.has('saddr')));
      }
    }
    await page.keyboard.press('Escape');
    assert.deepEqual(calls, []);
    assert.equal(await currentHash(page), before);
    assert.deepEqual(errors, []);
    await noOverflow(page);
  }
});

test('English guide refreshes Vietnam holiday service and eligibility when reopened across midnight', async t => {
  const { page } = await setup(t, undefined, { hash: '#lang=en&base=none' });
  for (const [date, oldPass, holiday] of [
    ['2026-12-31T16:59:59Z', true, true],
    ['2026-12-31T17:00:00Z', false, true],
    ['2027-01-01T17:00:00Z', false, false],
  ]) {
    await page.clock.setFixedTime(new Date(date));
    await page.locator('#line1GuideOpen').click();
    await page.locator('#line1GuideService summary').click();
    const text = await page.locator('#line1GuideService').innerText();
    assert.equal(text.includes('150.000'), oldPass);
    assert.equal(text.includes('276 train trips'), holiday);
    assert.match(text, /Full fare support.*school pupils/s);
    assert.match(text, /50% off monthly passes/);
    await page.locator('#line1GuideClose').click();
  }
});

test('an open guide rolls over at midnight in Vietnam without closing the disclosure', async t => {
  const { page } = await setup(t);
  await page.clock.install({ time: new Date('2026-12-31T16:59:50Z') });
  await page.locator('#line1GuideOpen').click();
  await page.locator('#line1GuideService summary').click();
  const info = page.locator('#line1GuideService');
  assert.match(await info.innerText(), /150.000/);
  await page.clock.fastForward(11000);
  assert.doesNotMatch(await info.innerText(), /150.000|05:00/);
  assert.match(await info.innerText(), /276 lượt/);
  await page.clock.fastForward(86400000);
  assert.doesNotMatch(await info.innerText(), /276 lượt/);
  assert.match(await info.innerText(), /Hỗ trợ 50%/);
});

/*
 * Browser acceptance with a loopback site and a fully intercepted address
 * provider. No real MapTiler request or location permissions are used.
 */
const {openDisclosure} = require('./control-ui-helpers.cjs');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { chromium } = require('playwright');

const root = resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.geojson': 'application/geo+json' };
const streetQuery = '720A Điện Biên Phủ, phường Thạnh Mỹ Tây';
const label = 'Đường Điện Biên Phủ 720a, Phường Thạnh Mỹ Tây, Thành phố Hồ Chí Minh';
const fixture = { type: 'FeatureCollection', features: [
  { type: 'Feature', place_name: label, properties: { country_code: 'VN' },
    geometry: { type: 'Point', coordinates: [106.7218, 10.7949] } },
] };
let browser;
let server;
let baseUrl;

before(async () => {
  server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      const file = resolve(root, url.pathname === '/' ? 'index.html' : '.' + url.pathname);
      assert(file.startsWith(root + sep));
      const ext = extname(file);
      let contents = await readFile(file);
      if (ext === '.html' && url.searchParams.has('address-fixture')) {
        contents = contents.toString().replace(
          'name="metro-address-maptiler-key" content=""',
          'name="metro-address-maptiler-key" content="fixture-key-public"',
        );
      }
      response.writeHead(200, { 'Content-Type': mime[ext] ?? 'application/octet-stream' });
      response.end(contents);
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

async function setup(t, { configured = true, viewport = { width: 1280, height: 900 }, touch = false, openDrawer = true, reply } = {}) {
  const context = await browser.newContext({
    viewport, reducedMotion: 'reduce', isMobile: touch, hasTouch: touch,
  });
  t.after(() => context.close());
  const requests = [];
  const outgoing = [];
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === baseUrl) return route.continue();
    outgoing.push(url.href);
    if (url.hostname === 'api.maptiler.com') {
      requests.push(url);
      if (reply) return reply(route, url);
      return route.fulfill({ json: fixture });
    }
    return route.fulfill({ status: 204 });
  });
  await context.addInitScript(() => {
    window.fixtureClipboard = '';
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async value => { window.fixtureClipboard = value; } } });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(baseUrl + (configured ? '/?address-fixture' : '/'));
  await page.locator('#loading').waitFor({ state: 'hidden' });
  if (touch && openDrawer) await page.locator('#panelToggle').tap();
  return { context, page, requests, outgoing, errors };
}

test('stock deployment remains local-only with the curated Bến Thành answer', async t => {
  const { page, requests, errors } = await setup(t, { configured: false });
  await page.locator('#addressToggle').click();
  assert.match(await page.locator('#addressInputHint').innerText(), /Chưa hỗ trợ tìm địa chỉ bất kỳ/);
  assert.equal(await page.locator('#addressDisclosure').isVisible(), false);
  assert.equal(await page.locator('#addressQuery').getAttribute('aria-describedby'), 'addressInputHint');
  await page.locator('#addressQuery').fill('Landmark81');
  await page.locator('#addressSubmit').click();
  assert.match(await page.locator('#addressResults').innerText(), /Địa điểm xác minh/);
  await page.getByRole('button', { name: 'Landmark 81', exact: true }).click();
  await page.locator('#nearbyResults').waitFor({ state: 'visible' });
  assert.match(await page.locator('#nearbyOperating').innerText(), /Tân Cảng/);
  assert.equal(await page.locator('.leaflet-control-attribution').getByRole('link', { name: '© MapTiler' }).count(), 0);
  await page.locator('#nearbyClose').click();
  assert.match(await page.locator('#projectSearch').getAttribute('placeholder'), /có sẵn/);
  await page.locator('#projectSearch').fill('Chợ Bến Thành');
  await page.locator('#projectSearch').press('Enter');
  await page.locator('#destinationExit').waitFor({ state: 'visible' });
  assert.match(await page.locator('#destinationExit').innerText(), /Lối 3/);
  assert.equal(requests.length, 0);
  assert.deepEqual(errors, []);
});

test('only explicit submission contacts provider; keyboard arrival at Nearby never changes the shared camera or query', async t => {
  const { page, requests, outgoing, errors } = await setup(t);
  const initial = new URL(page.url()).hash;
  const baselineStorage = await page.evaluate(() => [Object.keys(localStorage), Object.keys(sessionStorage)]);
  await page.locator('#addressToggle').press('Enter');
  assert.match(await page.locator('#addressDisclosure').innerText(), /bấm Tìm địa điểm.*MapTiler/);
  assert.equal(await page.locator('.address-credits a').count(), 2);
  await page.locator('#addressQuery').fill(streetQuery);
  assert.equal(requests.length, 0);
  assert.equal(new URL(page.url()).hash, initial);
  await page.locator('#addressQuery').press('Enter');
  const result = page.getByRole('button', { name: label });
  await result.waitFor({ state: 'visible' });
  assert.equal(requests.length, 1);
  assert.match(decodeURIComponent(requests[0].pathname), /720A Điện Biên Phủ/);
  const networkBeforePick = outgoing.length;
  await page.locator('#addressQuery').press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'addressSubmit');
  await page.locator('#addressSubmit').press('Tab');
  assert.equal(await result.evaluate(element => element === document.activeElement), true);
  await result.press('Enter');
  await page.locator('#nearbyResults').waitFor({ state: 'visible' });
  assert.equal(await page.evaluate(() => document.activeElement.id), 'nearbyHeading');
  assert.match(await page.locator('#nearbyOperating').innerText(), /Tân Cảng/);
  const mapCredit = page.locator('.leaflet-control-attribution').getByRole('link', { name: '© MapTiler' });
  assert.equal(await mapCredit.count(), 1);
  assert.doesNotMatch(await page.locator('#nearbyOperating').innerText(), /Văn Thánh/);
  await page.locator('#nearbyRadius [value="1000"]').check();
  assert.match(await page.locator('#nearbyOperating').innerText(), /Văn Thánh/);
  assert.equal(await page.locator('#addressQuery').inputValue(), '');
  assert.equal(await page.locator('#projectSearch').inputValue(), '');
  assert.equal(await page.locator('#addressResults').textContent(), '');
  assert.equal(new URL(page.url()).hash, initial);
  assert.equal(outgoing.length, networkBeforePick, 'selecting a pin or radius must not request address tiles');
  await openDisclosure(page, '#sidebarUtilities');
  await page.locator('#shareMap').click();
  const copied = await page.evaluate(() => window.fixtureClipboard);
  assert.equal(new URL(copied).hash, initial);
  assert.doesNotMatch(copied, /720A|106\.7218|10\.7949|fixture-key-public/);
  assert.deepEqual(await page.evaluate(() => [Object.keys(localStorage), Object.keys(sessionStorage)]), baselineStorage);
  await page.locator('#nearbyClose').click();
  assert.equal(await mapCredit.count(), 0);
  assert.equal(await page.locator('#nearbyResults').isVisible(), false);
  await page.locator('#nearbyToggle').click();
  assert.equal(await page.locator('#nearbyResults').isVisible(), false);
  assert.deepEqual(errors, []);
});

test('Small-screen touch chooser returns to reachable Nearby controls and cancel drops stale async results', async t => {
  let finish;
  const delayed = new Promise(resolve => { finish = resolve; });
  t.after(finish);
  const { page, requests, errors } = await setup(t, {
    touch: true, viewport: { width: 390, height: 844 },
    reply: async (route, url) => {
      if (/Delayed/.test(url.pathname)) {
        await delayed;
        return route.fulfill({ json: fixture }).catch(() => {});
      }
      return route.fulfill({ json: fixture });
    },
  });
  await page.locator('#addressToggle').tap();
  await page.locator('#addressQuery').fill('Delayed Address');
  await page.locator('#addressSubmit').tap();
  await page.getByText("Đang tìm địa chỉ…", { exact: true }).waitFor();
  assert.equal(requests.length, 1);
  await page.locator('#addressClose').tap();
  assert.equal(await page.locator('#addressQuery').inputValue(), '');
  finish();
  await page.locator('#addressToggle').tap();
  assert.equal(await page.locator('#addressResults').isVisible(), false);
  await page.locator('#addressQuery').fill('720A dien bien phu phuong thanh my tay');
  await page.locator('#addressSubmit').tap();
  await page.getByRole('button', { name: label }).tap();
  await page.locator('#nearbyResults').waitFor();
  assert.equal(await page.locator('#nearbyHeading').isVisible(), true);
  assert.equal(await page.locator('#addressPanel').isVisible(), false);
  assert.equal(await page.locator('#sidebar').getAttribute('aria-hidden'), 'false');
  await page.locator('#nearbyRadius [value="1000"]').tap();
  assert.match(await page.locator('#nearbyOperating').innerText(), /Văn Thánh/);
  assert.deepEqual(errors, []);
});

test('429, offline and URL navigation stay clear; local Metro search still works', async t => {
  const { context, page, requests, errors } = await setup(t, {
    reply: route => route.fulfill({ status: 429 }),
  });
  await page.locator('#addressToggle').click();
  await page.locator('#addressQuery').fill(streetQuery);
  await page.locator('#addressSubmit').click();
  await page.getByText(/đang giới hạn lượt tìm/).waitFor();
  assert.equal(requests.length, 1);
  await context.setOffline(true);
  await page.locator('#addressQuery').fill('Bến Nhà Rồng');
  await page.locator('#addressSubmit').click();
  await page.getByText(/đang ngoại tuyến/).waitFor();
  assert.equal(requests.length, 1);
  await context.setOffline(false);
  await page.evaluate(() => { window.location.hash = '#q=L101'; });
  await page.locator('#addressPanel').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#addressQuery').inputValue(), '');
  await page.locator('#projectSearch').fill('Chợ Bến Thành');
  await page.locator('#projectSearch').press('Enter');
  await page.locator('#destinationExit').waitFor();
  assert.match(await page.locator('#destinationExit').innerText(), /Lối 3/);
  assert.deepEqual(errors, []);
});

test('known landmark does not query the provider, wrong named results are not actionable, and map pin is reachable', async t => {
  const { page, requests, errors } = await setup(t, {
    reply: route => route.fulfill({ json: {
      type: 'FeatureCollection', features: [
        { ...fixture.features[0], place_name: 'Đường Nhà Rồng, Phường Phú Mỹ' },
        { ...fixture.features[0], place_name: '81, Khu phố 24, Phường Tăng Nhơn Phú' },
      ],
    } }),
  });
  await page.locator('#addressToggle').click();
  await page.locator('#addressQuery').fill('Vinpearl Landmark 81');
  await page.locator('#addressSubmit').click();
  assert.match(await page.locator('#addressResults').innerText(), /Landmark 81[\s\S]*Địa điểm xác minh/);
  assert.equal(requests.length, 0);
  await page.locator('#addressQuery').fill('Bến Nhà Rồng');
  await page.locator('#addressSubmit').click();
  await page.getByText(/Không thấy kết quả đủ khớp/).waitFor();
  assert.equal(await page.locator('#addressResults button').count(), 0);
  assert.equal(requests.length, 1);
  await page.locator('#addressManual').click();
  await page.locator('#nearbyPlacement').waitFor();
  assert.equal(await page.locator('#addressPanel').isVisible(), false);
  assert.deepEqual(errors, []);
});

test('320 × 568 touch handoff shows Landmark, nearest metro and its radius before scrolling', async t => {
  const { page, requests, errors } = await setup(t, {
    configured: false, touch: true, viewport: { width: 320, height: 568 },
  });
  await page.locator('#addressToggle').tap();
  await page.locator('#addressLandmark').tap();
  await page.locator('#nearbyResults').waitFor({ state: 'visible' });
  const bounds = await page.evaluate(() => ({
    panelBottom: document.querySelector('.sidebar-scroll').getBoundingClientRect().bottom,
    elements: Object.fromEntries(['nearbyPlaceName','nearbyClosestOperating','nearbyRadius'].map(id => {
      const box = document.getElementById(id).getBoundingClientRect();
      return [id, [box.top, box.bottom]];
    })),
  }));
  for (const [name, [top,bottom]] of Object.entries(bounds.elements)) {
    assert(top >= 0 && bottom <= bounds.panelBottom, `${name} is below fold: ${JSON.stringify(bounds)}`);
  }
  assert.equal(await page.locator('#nearbyPlaceName').innerText(), 'Landmark 81');
  assert.match(await page.locator('#nearbyClosestOperating').innerText(), /Tân Cảng.*đường chim bay/);
  assert.equal(await page.locator('#nearbyActions').isVisible(), false);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'nearbyHeading');
  await page.locator('#nearbyRadius [value="1000"]').tap();
  assert.match(await page.locator('#nearbyOperating').innerText(), /Công viên Văn Thánh/);
  await page.locator('#nearbyChangeAddress').tap();
  await page.locator('#addressQuery').waitFor();
  assert.equal(await page.locator('#addressQuery').inputValue(), '');
  assert.equal(await page.locator('#nearbyPlaceName').textContent(), '');
  assert.equal(await page.locator('#nearbyResults').isVisible(), false);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'addressQuery');
  assert.equal(requests.length, 0);
  assert.deepEqual(errors, []);
  t.diagnostic(JSON.stringify(bounds.elements));
});

test('a long real-shaped provider address preserves full text without pushing phone radius below the fold', async t => {
  const realLabel = 'Đường Điện Biên Phủ 720a, 72331, 39, Khu phố 28, Phường Thạnh Mỹ Tây, Thành phố Hồ Chí Minh, Việt Nam';
  const exceptionalLabel = 'Đường Điện Biên Phủ 720a khu phố 28 Phường Thạnh Mỹ Tây Thành phố Hồ Chí Minh Việt Nam';
  let responseLabel = realLabel;
  const { page, requests, errors } = await setup(t, {
    touch: true, viewport: { width: 320, height: 568 },
    reply: route => route.fulfill({ json: {
      type: 'FeatureCollection', features: [{ ...fixture.features[0], place_name: responseLabel }],
    } }),
  });
  await page.locator('#addressToggle').tap();
  const initial = new URL(page.url()).hash;
  for (const [providerLabel, caption] of [[realLabel, 'Đường Điện Biên Phủ 720a'], [exceptionalLabel, 'Địa chỉ đã chọn']]) {
    responseLabel = providerLabel;
    await page.locator('#addressQuery').fill(streetQuery);
    await page.locator('#addressSubmit').tap();
    await page.getByRole('button', { name: providerLabel, exact: true }).tap();
    await page.locator('#nearbyClosestOperating').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#nearbyPlaceName').innerText(), caption);
    assert.equal(await page.locator('#nearbyFullPlaceName').textContent(), providerLabel);
    assert.equal(await page.locator('#nearbyHeading').getAttribute('aria-describedby'), 'nearbyFullPlaceName');
    assert.equal(await page.evaluate(() => {
      const bottom = document.querySelector('.sidebar-scroll').getBoundingClientRect().bottom;
      return ['nearbyPlaceName','nearbyClosestOperating','nearbyRadius'].every(id =>
        document.getElementById(id).getBoundingClientRect().bottom <= bottom);
    }), true);
    assert.equal(new URL(page.url()).hash, initial);
    await page.locator('#nearbyChangeAddress').tap();
    assert.equal(await page.locator('#nearbyFullPlaceName').textContent(), '');
  }
  assert.equal(requests.length, 2);
  assert.deepEqual(errors, []);
});


for (const [width, height] of [[320, 568], [568, 320]]) {
  test(`mobile rider sheet offers a no-key Landmark journey at ${width} × ${height}`, async t => {
    const { page, requests, errors } = await setup(t, {
      configured: false, touch: true, openDrawer: false, viewport: { width, height },
    });
    const start = new URL(page.url()).hash;
    const entry = page.locator('#panelToggle');
    assert.equal(await page.locator('#sidebar').getAttribute('aria-hidden'), 'true');
    const entryBox = await entry.boundingBox();
    assert.ok(entryBox && entryBox.height >= 44 && entryBox.y + entryBox.height <= height);
    await entry.tap();
    await page.locator('#addressToggle').tap();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'addressHeading');
    assert.equal(await entry.isVisible(), false);
    assert.equal(await page.locator('#addressToggle').innerText(), 'Điểm đến');
    const landmark = page.locator('#addressLandmark');
    const shortCut = await landmark.boundingBox();
    const drawer = await page.locator('.sidebar-scroll').boundingBox();
    assert.ok(shortCut && drawer && shortCut.y >= drawer.y && shortCut.y + shortCut.height <= drawer.y + drawer.height);
    await landmark.tap();
    assert.match(await page.locator('#nearbyClosestOperating').innerText(), /Tân Cảng/);
    assert.equal(new URL(page.url()).hash, start);
    assert.equal(requests.length, 0);
    assert.deepEqual(errors, []);
  });
}

test('a failed address offers an in-view pin, and cancel returns to the unsent edit without a second lookup', async t => {
  const { page, requests, errors } = await setup(t, {
    touch: true, viewport: { width: 320, height: 568 }, reply: route => route.fulfill({
      json: { type: 'FeatureCollection', features: [
        { ...fixture.features[0], place_name: 'Đường Nhà Rồng, Phường Phú Mỹ' },
      ] },
    }),
  });
  const start = new URL(page.url()).hash;
  await page.locator('#addressToggle').tap();
  await page.locator('#addressQuery').fill('Bến Nhà Rồng');
  await page.locator('#addressSubmit').tap();
  await page.getByText(/Không thấy kết quả đủ khớp/).waitFor();
  const status = await page.locator('#addressStatus').boundingBox();
  const manual = page.locator('#addressManual');
  const button = await manual.boundingBox();
  const drawer = await page.locator('.sidebar-scroll').boundingBox();
  assert.ok(status && button && drawer && status.y >= drawer.y && button.y + button.height <= drawer.y + drawer.height);
  assert.equal(await page.locator('#addressLandmark').isVisible(), false);
  for (const escape of [false, true]) {
    await manual.tap();
    await page.locator('#nearbyPlacement').waitFor();
    assert.equal(await page.locator('#addressQuery').inputValue(), '');
    if (escape) await page.keyboard.press('Escape');
    else await page.locator('#nearbyCancel').tap();
    await page.locator('#addressPanel').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#nearbyPlacement').isVisible(), false);
    assert.equal(await page.locator('#addressQuery').inputValue(), 'Bến Nhà Rồng');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'addressManual');
    assert.match(await page.locator('#addressStatus').innerText(), /Đã hủy đặt ghim/);
    assert.equal(requests.length, 1);
    assert.equal(new URL(page.url()).hash, start);
  }
  await manual.tap();
  await page.locator('#nearbyPlacement').waitFor();
  await page.locator('#map').tap({ position: { x: 140, y: 250 } });
  await page.locator('#nearbyResults').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#addressPanel').isVisible(), false);
  assert.equal(await page.locator('#addressQuery').inputValue(), '');
  assert.equal(requests.length, 1);
  assert.equal(new URL(page.url()).hash, start);
  await page.locator('#nearbyClose').tap();
  await page.locator('#addressToggle').tap();
  assert.equal(await page.locator('#addressQuery').inputValue(), '');
  assert.deepEqual(errors, []);
});

test('both search surfaces open the same verified point or transit card without geocoding', async t => {
  const { page, requests, errors } = await setup(t);
  const input = page.locator('#projectSearch');
  const rows = [
    { query: 'landmark81', label: 'Landmark 81', point: true },
    { query: 'dinh doc lap', label: 'Dinh Độc Lập', point: true },
    { query: 'Chợ Bến Thành', label: 'Chợ Bến Thành', details: /Lối 3/ },
    { query: 'Tân Sơn Nhất', label: 'Sân bay Tân Sơn Nhất', details: /Chưa có ga metro đang vận hành/ },
    { query: 'Union Square', label: 'Union Square', details: /Lối 4/ },
  ];
  for (const [fromMain, row] of [true, false].flatMap(fromMain => rows.map(row => [fromMain, row]))) {
    if (fromMain) {
      await input.fill(row.query);
      const first = page.locator('#searchResults [role="option"]').first();
      await first.waitFor();
      assert.ok((await first.innerText()).includes(row.label), row.query);
      await input.press('Enter');
    } else {
      await page.locator('#addressToggle').click();
      await page.locator('#addressQuery').fill(row.query);
      await page.locator('#addressSubmit').click();
      await page.locator('#addressResults').getByRole('button', { name: row.label, exact: true }).click();
    }
    await page.locator('#addressPanel').waitFor({ state: 'hidden' });
    if (row.point) {
      await page.locator('#nearbyResults').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#nearbyPlaceName').innerText(), row.label);
      if (row.label === 'Landmark 81') {
        assert.match(await page.locator('#nearbyClosestOperating').innerText(), /Tân Cảng/);
      }
      assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).has('detail'), false);
      await page.locator('#nearbyClose').click();
    } else {
      await page.locator('#destinationCard').waitFor();
      assert.equal(await page.locator('#destinationTitle').innerText(), row.label);
      assert.match(await page.locator('#destinationCard').innerText(), row.details);
      assert.equal(await page.locator('#nearbyPanel').isVisible(), false);
      await page.locator('#destinationClose').click();
    }
    await input.fill('');
  }
  assert.equal(requests.length, 0);
  assert.deepEqual(errors, []);
});

for (const touch of [false, true]) {
  test('curated destination suggestions are local, opaque and explicit at ' + (touch ? '390×844' : '1440×900'), async t => {
    const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 };
    const { page, requests, errors } = await setup(t, { touch, viewport });
    const input = page.locator('#addressQuery');
    const options = page.locator('#addressLocalOptions');
    if (touch) {
      await page.locator('#addressToggle').tap();
      assert.equal(await input.evaluate(element => element === document.activeElement), false);
      await input.tap();
    } else await page.locator('#addressToggle').click();
    assert.equal(await input.getAttribute('aria-expanded'), 'true');
    assert.equal(await options.getByRole('option').count(), 3);
    const initial = new URL(page.url()).hash;
    for (const [text, expected] of [
      ['Ben Thanh', /Chợ Bến Thành/], ['Suoi Tie', /Khu du lịch Suối Tiên/],
      ['San bay', /Sân bay Tân Sơn Nhất/], ['Dinh Doc', /Dinh Độc Lập/],
    ]) {
      await input.fill(text);
      assert.match(await options.innerText(), expected);
      assert.equal(await input.getAttribute('aria-activedescendant'), null);
    }
    assert.equal(await options.evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(255, 255, 255)');
    assert.equal(new URL(page.url()).hash, initial);
    assert.equal(requests.length, 0);
    assert.equal(await page.locator('#nearbyPanel').isVisible(), false);
    await input.fill('Landm');
    const landmark = options.getByRole('option', { name: /Landmark 81/ });
    if (touch) await landmark.tap();
    else {
      await input.press('Escape');
      assert.equal(await input.getAttribute('aria-expanded'), 'false');
      assert.equal(await page.locator('#addressPanel').isVisible(), true);
      await input.press('ArrowDown');
      assert.equal(await landmark.getAttribute('aria-selected'), 'true');
      await input.press('Enter');
    }
    await page.locator('#nearbyResults').waitFor({ state: 'visible' });
    assert.match(await page.locator('#nearbyOperating').innerText(), /Tân Cảng/);
    if (touch) {
      assert.equal(new URL(page.url()).hash, initial);
    } else {
      // Explicit opt-in to frame a public landmark can update the camera only.
      // Wait for the hash debounce rather than measuring an unchanged stale URL.
      await page.waitForFunction(() => {
        const params = new URLSearchParams(location.hash.slice(1)), center = map.getCenter();
        return params.get('z') === String(Math.round(map.getZoom())) &&
          params.get('lat') === center.lat.toFixed(5) && params.get('lng') === center.lng.toFixed(5);
      });
      const nonCamera = hash => {
        const params = new URLSearchParams(hash.slice(1));
        ['z', 'lat', 'lng'].forEach(key => params.delete(key));
        return [...params.entries()].sort();
      };
      assert.deepEqual(nonCamera(new URL(page.url()).hash), nonCamera(initial));
    }
    assert.equal(requests.length, 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
    assert.deepEqual(errors, []);
  });
}

test('main result panel uses the same partial curated names without defaulting a place and is opaque', async t => {
  const { page, requests, errors } = await setup(t, { configured: false, viewport: { width: 1440, height: 900 } });
  const input = page.locator('#projectSearch');
  await input.fill('Dinh Doc');
  const results = page.locator('#searchResults');
  assert.match(await results.innerText(), /Dinh Độc Lập/);
  assert.equal(await results.evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(255, 255, 255)');
  await input.press('Enter');
  assert.equal(await page.locator('#nearbyPanel').isVisible(), false);
  await input.press('ArrowDown');
  await input.press('Enter');
  await page.locator('#nearbyResults').waitFor({ state: 'visible' });
  assert.match(await page.locator('#nearbyPlaceName').innerText(), /Dinh Độc Lập/);
  assert.equal(requests.length, 0);
  assert.deepEqual(errors, []);
});

test('ambiguous destination terminals and campuses require explicit choice; reference provenance is visible on mobile', async t => {
  const viewport = { width: 390, height: 844 };
  const { page, requests, errors } = await setup(t, { touch: true, viewport, configured: true });
  const main = page.locator('#projectSearch');
  const mainRows = page.locator('#searchResults');
  await main.fill('Ben xe mien dong');
  const names = await mainRows.getByRole('option').allTextContents();
  assert(names.some(name => name.includes('Bến xe Miền Đông cũ') && name.includes('292 Đinh Bộ Lĩnh')));
  assert(names.some(name => name.includes('Bến xe Miền Đông mới') && name.includes('501 Hoàng Hữu Nam')));
  await main.press('Enter');
  assert.equal(await page.locator('#nearbyPanel').isVisible(), false);
  await main.press('Escape');
  await page.locator('#addressToggle').tap();
  const query = page.locator('#addressQuery');
  const addressRows = page.locator('#addressLocalOptions');
  await query.fill('Dai hoc bach khoa');
  assert.match(await addressRows.innerText(), /Lý Thường Kiệt[\s\S]*Dĩ An/);
  await query.fill('Ben xe mien do');
  const old = addressRows.getByRole('option', { name: /Bến xe Miền Đông cũ/ });
  const modern = addressRows.getByRole('option', { name: /Bến xe Miền Đông mới/ });
  await old.waitFor({ state: 'visible' });
  await modern.tap();
  await page.locator('#nearbyPlaceName').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#nearbyPlaceName').innerText(), 'Bến xe Miền Đông mới');
  assert.equal(await page.locator('#nearbyPlaceSource').innerText(), 'Tham chiếu');
  assert.match(await page.locator('#nearbyReference').textContent(), /không phải lối vào hay đường đi bộ/);
  assert.equal(await page.locator('#nearbyReferencePosition').getAttribute('href'), 'https://www.openstreetmap.org/way/1178249798');
  assert.match(await page.locator('#nearbyReferenceVenue').getAttribute('href'), /^https:\/\/samco\.com\.vn\//);
  await page.locator('#nearbyClose').tap();
  assert.equal(await page.locator('#nearbyReferencePosition').getAttribute('href'), null);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
  assert.equal(requests.length, 0);
  assert.deepEqual(errors, []);
});

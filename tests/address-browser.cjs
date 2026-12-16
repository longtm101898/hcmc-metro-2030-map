/*
 * Browser acceptance with a loopback site and a fully intercepted address
 * provider. No real MapTiler request or location permissions are used.
 */
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { chromium } = require('playwright');

const root = resolve(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.geojson': 'application/geo+json' };
const label = 'Landmark 81, Thành phố Hồ Chí Minh';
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

async function setup(t, { configured = true, viewport = { width: 1280, height: 900 }, touch = false, reply, hash = "" } = {}) {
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
  await page.goto(baseUrl + (configured ? '/?address-fixture' : '/') + hash);
  await page.locator('#loading').waitFor({ state: 'hidden' });
  if (touch) await page.locator('#panelToggle').tap();
  return { context, page, requests, outgoing, errors };
}

test('stock deployment remains local-only with the curated Bến Thành answer', async t => {
  const { page, requests, errors } = await setup(t, { configured: false });
  assert.equal(await page.locator('#addressToggle').isVisible(), false);
  assert.match(await page.locator('#addressUnavailable').innerText(), /Chưa hỗ trợ tìm địa chỉ/);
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
  assert.match(await page.locator('#addressDisclosure').innerText(), /Chỉ khi bạn bấm Tìm địa chỉ.*MapTiler/);
  assert.equal(await page.locator('.address-credits a').count(), 2);
  await page.locator('#addressQuery').fill('Landmark 81');
  assert.equal(requests.length, 0);
  assert.equal(new URL(page.url()).hash, initial);
  await page.locator('#addressQuery').press('Enter');
  const result = page.getByRole('button', { name: label });
  await result.waitFor({ state: 'visible' });
  assert.equal(requests.length, 1);
  assert.match(decodeURIComponent(requests[0].pathname), /Landmark 81/);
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
  await page.locator('#shareMap').click();
  const copied = await page.evaluate(() => window.fixtureClipboard);
  assert.equal(new URL(copied).hash, initial);
  assert.doesNotMatch(copied, /Landmark|106\.7218|10\.7949|fixture-key-public/);
  assert.deepEqual(await page.evaluate(() => [Object.keys(localStorage), Object.keys(sessionStorage)]), baselineStorage);
  await page.locator('#nearbyClose').click();
  assert.equal(await mapCredit.count(), 0);
  assert.equal(await page.locator('#nearbyResults').isVisible(), false);
  await page.locator('#nearbyToggle').click();
  assert.equal(await page.locator('#nearbyResults').isVisible(), false);
  assert.deepEqual(errors, []);
});

test('configured address pin displays both provider credits on Gray and No basemap', async t => {
  for (const [expectedBasemap, hash] of [
    ['Xám', '#z=12&lat=10.82&lng=106.68'],
    ['Không nền', '#z=12&lat=10.82&lng=106.68&base=none'],
  ]) {
    const { page, requests, errors } = await setup(t, { hash });
    assert.match(await page.locator('#basemapToggle').innerText(), new RegExp(expectedBasemap));
    const attribution = page.locator('.leaflet-control-attribution');
    const osm = attribution.getByRole('link', { name: 'OpenStreetMap', exact: true });
    const maptiler = attribution.getByRole('link', { name: '© MapTiler', exact: true });
    assert.equal(await osm.getAttribute('href'), 'https://www.openstreetmap.org/copyright');
    assert.equal(await maptiler.count(), 0);

    await page.locator('#addressToggle').click();
    await page.locator('#addressQuery').fill('Landmark 81');
    await page.locator('#addressSubmit').click();
    await page.getByRole('button', { name: label }).click();
    await page.locator('#nearbyResults').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#addressPanel').isVisible(), false);
    assert.equal(requests.length, 1);
    assert.equal(await osm.count(), 1);
    assert.match(await attribution.innerText(), /© OpenStreetMap contributors/);
    assert.equal(await maptiler.getAttribute('href'), 'https://www.maptiler.com/copyright/');
    await page.locator('#nearbyClose').click();
    assert.equal(await osm.count(), 1);
    assert.equal(await maptiler.count(), 0);
    assert.deepEqual(errors, []);
  }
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
  await page.locator('#addressQuery').fill('Landmark 81');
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
  await page.locator('#addressQuery').fill('Landmark 81');
  await page.locator('#addressSubmit').click();
  await page.getByText(/đang giới hạn lượt tìm/).waitFor();
  assert.equal(requests.length, 1);
  await context.setOffline(true);
  await page.locator('#addressQuery').fill('Dinh Độc Lập');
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

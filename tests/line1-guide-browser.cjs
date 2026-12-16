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
    for (const id of ['#addressEntry', '#line1GuideOpen']) {
      const button = page.locator(id);
      assert.equal(await button.isVisible(), true);
      const rect = await button.boundingBox();
      assert(rect.height >= 44 && rect.y + rect.height <= viewport.height - 6);
      assert(await button.evaluate(el => {
        const r = el.getBoundingClientRect();
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
      }));
    }
    await page.locator('#line1GuideOpen').tap();
    await page.getByRole('button', { name: 'Ga Tân Cảng', exact: true }).tap();
    assert.match(await page.locator('#line1GuideStationTitle').textContent(), /Tân Cảng/);
    const title = await page.locator('#line1GuideStationTitle').boundingBox();
    assert(title.y >= 0 && title.y + title.height < viewport.height);
    assert.match(await page.locator('#line1GuideAccess').innerText(), /Nguyễn Hữu Cảnh/);
    assert.match(await page.locator('#line1GuideAccess').innerText(), /158/);
    await page.locator('#line1GuideClose').tap();
    assert.equal(await currentHash(page), before);
    assert.equal(await page.locator('#sidebar').getAttribute('aria-hidden'), 'true');
    assert.deepEqual(errors, []);
  }
});

test('schedule disclosure and documented access are present; only explicit map action opens a station', async t => {
  const { page, errors } = await setup(t);
  const before = await currentHash(page);
  await page.locator('#line1GuideOpen').click();
  const dialog = page.locator('#line1Guide');
  await dialog.locator('summary').click();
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
  await page.locator('#line1GuideOpen').click();
  assert.equal(await page.locator('#line1GuideStops button').count(), 0);
  assert.match(await page.locator('#line1GuideUnavailable').innerText(), /Không có đủ dữ liệu/);
  assert.match(await page.locator('#line1GuideUnavailable a').getAttribute('href'), /^https:\/\/hurc\.metrohcm\.ttgt\.vn\//);
  assert.deepEqual(errors, []);
});

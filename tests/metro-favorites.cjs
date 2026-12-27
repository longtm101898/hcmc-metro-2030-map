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
const view = '#z=17&lat=10.79498&lng=106.72205&stages=2030&base=none&fit=0';
let server, browser, origin;

before(async () => {
  server = createServer(async (req, response) => {
    try {
      const pathname = new URL(req.url, 'http://localhost').pathname;
      const path = resolve(root, pathname === '/' ? 'index.html' : '.' + pathname);
      assert(path.startsWith(root + sep));
      response.setHeader('Content-Type', mime[extname(path)] || 'application/octet-stream');
      response.end(await readFile(path));
    } catch { response.writeHead(404).end(); }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {});
});
after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
});
async function pageFor(t, { width = 1440, height = 900, touch = false, preference, hash = view } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(5400);
  const external = [], errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await context.route('**/*', route => {
    if (route.request().url().startsWith(origin)) return route.continue();
    external.push(route.request().url());
    return route.fulfill({ status: 204 });
  });
  if (preference) await context.addInitScript(value => {
    if (!localStorage.getItem('metro-language')) localStorage.setItem('metro-language', value);
  }, preference);
  await page.goto(origin + '/' + hash);
  await page.locator('#loading').waitFor({ state: 'hidden' });
  return { page, external, errors };
}
const values = page => new URLSearchParams(new URL(page.url()).hash.slice(1));
const camera = page => ['z', 'lat', 'lng', 'stages', 'fit', 'base'].map(key => values(page).get(key));


const { readIds, storageKey, maxEntries } = require('../assets/metro-favorites.js');
const saved = page => page.evaluate(() => JSON.parse(localStorage.getItem('metro-favorites') || '[]'));
const resultHash = page => new URLSearchParams(new URL(page.url()).hash.slice(1));

test('storage accepts only bounded distinct stable favorite keys', () => {
  assert.equal(storageKey, 'metro-favorites');
  assert.deepEqual(readIds(JSON.stringify(['route:H.1a', 'route:H.1a', { address: 'private' }, 'station:H.1a:L101', '<svg>'])),
    ['route:H.1a', 'station:H.1a:L101']);
  assert.deepEqual(readIds('{"key":"route:H.1a"}'), []);
  assert.deepEqual(readIds('not json'), []);
  assert.deepEqual(readIds('x'.repeat(13000)), []);
  assert.equal(readIds(JSON.stringify(Array.from({ length: 90 }, (_, i) => 'route:X' + i))).length, maxEntries);
});

test('desktop saves a planned route, reloads, hides revisit under service filters, and removes locally', async t => {
  const { page, external, errors } = await pageFor(t);
  const route = page.locator('.project-item[data-project="B.2"]');
  await route.locator('summary').click();
  const toggle = route.locator('[data-favorite-toggle="route:B.2"]');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await saved(page), ['route:B.2']);
  assert.equal(resultHash(page).get('favorite'), null);
  await page.reload();
  await page.locator('#loading').waitFor({state:'hidden'});
  await openDisclosure(page, '#sidebarUtilities');
  await page.locator('#metroFavorites > summary').click();
  const item = page.locator('[data-favorite-row="route:B.2"]');
  assert.match(await item.innerText(), /B\.2/);
  assert.match(await page.locator('#metroFavorites h3').innerText(), /Quy hoạch/);
  assert.equal(await item.locator('[data-favorite-open]').count(), 1);
  await page.locator('#serviceMode').click();
  assert.equal(await page.locator('#serviceMode').getAttribute('aria-pressed'), 'true');
  assert.equal(await item.locator('[data-favorite-open]').count(), 0);
  assert.match(await item.innerText(), /Không hiện với bộ lọc hiện tại/);
  const phase = resultHash(page).get('stages');
  await item.locator('[data-favorite-remove]').press('Enter');
  assert.equal(await page.locator('#metroFavorites > summary').evaluate(el => el === document.activeElement), true);
  assert.deepEqual(await saved(page), []);
  assert.equal(resultHash(page).get('stages'), phase);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 1440);
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
});

test('mobile saves an exact shared station, revisits it and preserves its code and scope', async t => {
  const hash = '#z=15&lat=10.77035&lng=106.69808&stages=2030&fit=0&base=none&detail=station%3AH.1a%3AL101';
  const { page, external, errors } = await pageFor(t, { width: 390, height: 844, touch: true, hash });
  const popup = page.locator('.leaflet-popup');
  const toggle = popup.locator('[data-favorite-toggle="station:H.1a:L101"]');
  await toggle.tap();
  assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await saved(page), ['station:H.1a:L101']);
  assert.match(resultHash(page).get('detail'), /H\.1a:L101/);
  await popup.locator('.leaflet-popup-close-button').tap();
  // Leaflet keeps the closing popup in the DOM until its fade-out completes.
  await popup.waitFor({ state: 'detached' });
  if (await page.locator('#panelToggle').isVisible()) await page.locator('#panelToggle').tap();
  await openDisclosure(page, '#sidebarUtilities');
  await page.locator('#metroFavorites > summary').tap();
  const item = page.locator('[data-favorite-row="station:H.1a:L101"]');
  assert.match(await item.innerText(), /Ga Bến Thành.*L101/s);
  await item.locator('[data-favorite-open]').tap();
  await popup.waitFor({ state: 'visible' });
  assert.match(await popup.innerText(), /Ga Bến Thành.*L101/s);
  assert.equal(await popup.locator('[data-favorite-toggle="station:H.1a:L101"]').getAttribute('aria-pressed'), 'true');
  assert.equal(resultHash(page).get('stages'), '2030');
  assert.equal(resultHash(page).get('favorites'), null);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
});

test('unavailable old items are remove-only, not restored as a route or location', async t => {
  const { page, errors } = await pageFor(t);
  await page.evaluate(() => localStorage.setItem('metro-favorites', JSON.stringify(['route:OLD', 'route:OLD', { lat: 1 }, 'not html <b>'])));
  await page.reload();
  await page.locator('#loading').waitFor({state:'hidden'});
  await openDisclosure(page, '#sidebarUtilities');
  await page.locator('#metroFavorites > summary').click();
  const item = page.locator('[data-favorite-row="route:OLD"]');
  assert.equal(await page.locator('[data-favorite-row]').count(), 1);
  assert.match(await page.locator('#metroFavorites h3').innerText(), /Không còn trong dữ liệu/);
  assert.equal(await item.locator('[data-favorite-open]').count(), 0);
  await item.locator('[data-favorite-remove]').click();
  assert.deepEqual(await saved(page), []);
  assert.deepEqual(errors, []);
});

test('blocked favorites storage falls back to visible session-only messaging with EN UI', async t => {
  const { page, errors } = await pageFor(t, { hash: view + '&lang=en' });
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'metro-favorites') throw new DOMException('Denied', 'SecurityError');
      return set.call(this, key, value);
    };
  });
  await page.reload();
  await page.locator('#loading').waitFor({state:'hidden'});
  const route = page.locator('.project-item[data-project="H.1a"]');
  await route.locator('summary').click();
  await route.locator('[data-favorite-toggle]').click();
  await openDisclosure(page, '#sidebarUtilities');
  await page.locator('#metroFavorites > summary').click();
  assert.equal(await page.locator('#metroFavoritesTitle').innerText(), 'Saved stations & routes');
  assert.match(await page.locator('#metroFavoritesInfo').innerText(), /reset when the page is reloaded/);
  assert.equal(await page.locator('[data-favorite-row="route:H.1a"]').count(), 1);
  assert.deepEqual(await saved(page), []);
  assert.deepEqual(errors, []);
});

/*
 * Run with Node 20+ and Playwright available to Node:
 *   node --test tests/runtime-regressions.cjs
 * Set CHROMIUM_BIN to use an existing Chromium rather than Playwright's download.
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
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.geojson': 'application/geo+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
let browser;
let server;
let baseUrl;

before(async () => {
  server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, 'http://localhost').pathname;
      const file = resolve(root, pathname === '/' ? 'index.html' : '.' + pathname);
      assert(file.startsWith(root + sep));
      const contents = await readFile(file);
      response.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' });
      response.end(contents);
    } catch {
      response.writeHead(404).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch(process.env.CHROMIUM_BIN
    ? { executablePath: process.env.CHROMIUM_BIN }
    : {});
});

after(async () => {
  await browser?.close();
  if (server?.listening) {
    await new Promise(resolve => server.close(resolve));
  }
});

async function setup(t, { mobile = false, reducedMotion = 'reduce', clipboard = false } = {}) {
  const context = await browser.newContext({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 },
    reducedMotion,
    permissions: clipboard ? ['clipboard-read', 'clipboard-write'] : [],
  });
  t.after(() => context.close());

  // Esri tiles are not needed to test routes, labels, or interaction.
  await context.route('https://server.arcgisonline.com/**', route => route.fulfill({ status: 204 }));
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  return { context, page };
}

async function open(page, hash = '') {
  // A pasted link opens a fresh document, rather than changing just the hash.
  if (page.url().startsWith(baseUrl)) await page.goto('about:blank');
  await page.goto(baseUrl + '/' + hash);
  await page.locator('#loading').waitFor({ state: 'hidden' });
}

function camera(page) {
  return page.evaluate(() => {
    const { lat, lng } = map.getCenter();
    return { zoom: map.getZoom(), lat, lng };
  });
}

async function shareUrl(page) {
  await openDisclosure(page, '#sidebarUtilities');
  await page.locator('#shareMap').click();
  await page.getByRole('button', { name: 'Đã chép', exact: true }).waitFor();
  return page.evaluate(() => navigator.clipboard.readText());
}

test('Share copies a view that reopens at either actual map zoom bound', async t => {
  const { context, page } = await setup(t, { clipboard: true });
  const reopened = await context.newPage();
  await open(page);
  const bounds = await page.evaluate(() => ({ min: map.getMinZoom(), max: map.getMaxZoom() }));

  // Exercise the actual zoom controls, not hand-written hash state.
  for (const [direction, bound] of [['in', bounds.max], ['out', bounds.min]]) {
    const control = page.locator('.leaflet-control-zoom-' + direction);
    let last = await camera(page);
    for (let step = 0; last.zoom !== bound && step < 30; step++) {
      await control.click();
      await page.waitForFunction(zoom => map.getZoom() !== zoom, last.zoom);
      last = await camera(page);
    }
    assert.equal(last.zoom, bound);
    const url = await shareUrl(page);
    const hash = new URL(url).hash;
    assert.equal(new URLSearchParams(hash.slice(1)).get('z'), String(bound));
    await open(reopened, hash);
    const restored = await camera(reopened);
    assert.equal(restored.zoom, last.zoom, `Share must restore zoom ${bound}`);
    assert(Math.abs(restored.lat - last.lat) <= 0.00001);
    assert(Math.abs(restored.lng - last.lng) <= 0.00001);
  }
});

test('out-of-range and fractional zoom parameters fall back to a valid fit', async t => {
  const { page } = await setup(t);
  await open(page);
  const defaultCamera = await camera(page);
  const bounds = await page.evaluate(() => ({ min: map.getMinZoom(), max: map.getMaxZoom() }));
  for (const z of [bounds.min - 1, bounds.max + 1, 15.5]) {
    await open(page, `#z=${z}&lat=10.77689&lng=106.69782&stages=2030`);
    assert.deepEqual(await camera(page), defaultCamera, `Reject zoom ${z}`);
  }
});

test('a direct focus link without a camera still frames the route with autoFit off', async t => {
  const { page } = await setup(t);
  await open(page);
  await openDisclosure(page, '#advancedFilters');
  await page.locator('#fitToggle').uncheck();
  await page.locator('.project-item[data-project="H.1a"] .project-focus').click();
  const expected = await camera(page);
  await open(page, '#stages=2030&focus=H.1a&fit=0');
  assert.equal((await camera(page)).zoom, expected.zoom);
  // Fitting from an already initialized view can round the pan to a CSS pixel.
  // This link supplies no coordinates; exact explicit cameras are tested separately.
  const distance = await page.evaluate(({ lat, lng, zoom }) =>
    map.project(map.getCenter(), zoom).distanceTo(map.project([lat, lng], zoom)), expected);
  assert(distance <= 1, `Focused bounds differ by ${distance} CSS px`);
});

for (const mobile of [false, true]) {
  test(`autoFit off preserves the user's camera after station visibility changes (${mobile ? 'mobile' : 'desktop'})`, async t => {
    const { page } = await setup(t, { mobile });
    await open(page);
    if (mobile) await page.locator('#panelToggle').click();
    await openDisclosure(page, '#advancedFilters');
    await page.locator('#fitToggle').uncheck();
    const initial = await camera(page);
    await page.locator('.project-item[data-project="H.1a"] .project-focus').click();
    const framed = await camera(page);
    assert.notDeepEqual(framed, initial, 'Explicit Zoom still frames the chosen route');
    await page.locator('#map').press('ArrowRight');
    await page.waitForFunction(lng => {
      const actual = map.getCenter().lng.toFixed(5);
      // A prior URL sync can briefly match an intermediate animated pan position.
      // Compare the camera only once Leaflet finishes this user-initiated move.
      return !map._panAnim?._inProgress && actual !== lng &&
        new URLSearchParams(location.hash.slice(1)).get('lng') === actual;
    }, framed.lng.toFixed(5));
    const panned = await camera(page);
    if (mobile) await page.locator('#panelToggle').click();
    await openDisclosure(page, '#advancedFilters');
    await page.locator('#stationToggle').uncheck();
    assert.deepEqual(await camera(page), panned);
    await openDisclosure(page, '#advancedFilters');
    await page.locator('#stationToggle').check();
    assert.deepEqual(await camera(page), panned);
    await openDisclosure(page, '#advancedFilters');
    await page.locator('#fitToggle').check();
    assert.notDeepEqual(await camera(page), panned, 'Turning autoFit on still fits');
  });

  test(`keyboard station search focuses popup and returns focus on close (${mobile ? 'mobile' : 'desktop'})`, async t => {
    const { page } = await setup(t, { mobile, reducedMotion: mobile ? 'reduce' : 'no-preference' });
    await open(page);
    if (mobile) await page.locator('#panelToggle').press('Enter');
    const input = page.locator('#projectSearch');
    await input.fill('ba son');
    await input.press('Enter');
    const heading = page.locator('.leaflet-popup .popup-title');
    await heading.waitFor();
    assert.equal(await heading.textContent(), 'Ga Ba Son');
    await page.waitForFunction(() => document.activeElement.matches('.leaflet-popup .popup-title'), undefined, { timeout: 2000 });
    await page.keyboard.press('Escape');
    await heading.waitFor({ state: 'hidden' });
    const origin = mobile ? page.locator('#panelToggle') : input;
    assert(await origin.evaluate(el => el === document.activeElement), 'Closing must return to a visible origin');
  });
}

test('pointer station search does not move focus into the popup', async t => {
  const { page } = await setup(t);
  await open(page);
  await page.locator('#projectSearch').fill('ba son');
  await page.getByRole('option').filter({ hasText: 'Ga Ba Son' }).click();
  await page.locator('.leaflet-popup .popup-title').waitFor();
  assert(await page.evaluate(() => !document.activeElement.closest('.leaflet-popup')));
});

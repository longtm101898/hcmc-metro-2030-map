const {openDisclosure, openRiderSheet} = require('./control-ui-helpers.cjs');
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

test('legacy URLs remain Vietnamese and do not acquire a language key', async t => {
  const { page, errors } = await pageFor(t);
  assert.equal(await page.locator('html').getAttribute('lang'), 'vi');
  assert.equal(await page.locator('#metroTitle').innerText(), 'Metro đến 2030');
  assert.equal(values(page).get('lang'), null);
  assert.deepEqual(errors, []);
});

for (const touch of [false, true]) test('language controls retain camera and translate live traveler UI at ' + (touch ? '390×844' : '1440×900'), async t => {
  const width = touch ? 390 : 1440;
  const { page, external, errors } = await pageFor(t, { width, height: touch ? 844 : 900, touch });
  const original = camera(page);
  if (touch) await page.locator('#panelToggle').tap();
  await openDisclosure(page, '#sidebarUtilities');
  const en = page.locator('[data-metro-lang=en]');
  if (touch) await en.tap(); else await en.press('Enter');
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.equal(await en.getAttribute('aria-pressed'), 'true');
  if (!touch) assert.equal(await en.evaluate(el => el === document.activeElement), true);
  assert.equal(values(page).get('lang'), 'en');
  assert.deepEqual(camera(page), original);
  assert.equal(await page.locator('#metroTitle').innerText(), 'Metro to 2030');
  assert.match(await page.locator('.notice').innerText(), /not an opening date/);
  const input = page.locator('#projectSearch');
  await input.fill('Landmark 81');
  assert.match(await page.locator('#searchResults').innerText(), /Place.*Find nearby stations/);
  await input.press('Enter');
  await page.locator('#nearbyResults').waitFor({ state: 'visible' });
  assert.match(await page.locator('#nearbyClosestOperating').innerText(), /Tân Cảng.*straight-line distance/);
  assert.equal(await page.locator('#nearbyHeading').innerText(), 'Nearby stations');
  await page.locator('#nearbyClose').click();
  const guide = page.locator('#line1Guide');
  if (touch && await page.locator('#panelClose').isVisible()) await page.locator('#panelClose').tap();
  await openRiderSheet(page);
  await page.locator('#line1GuideOpen').click();
  assert.equal(await guide.locator('h2').innerText(), 'Ride Metro 1');
  assert.equal(await guide.locator('[data-toward=east]').innerText(), 'Toward Suối Tiên');
  await guide.locator('#line1TripToggle').click();
  await guide.locator('#line1TripFrom').selectOption('L101');
  await guide.locator('#line1TripTo').selectOption('L103');
  assert.match(await guide.locator('#line1TripStatus').innerText(), /including your destination.*No transfers/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  await guide.locator('#line1GuideClose').click();
  if (touch && await page.locator('#panelToggle').isVisible()) await page.locator('#panelToggle').tap();
  await openDisclosure(page, '#sidebarUtilities');
  await page.locator('[data-metro-lang=vi]').click();
  assert.equal(await page.locator('html').getAttribute('lang'), 'vi');
  assert.equal(await page.locator('#metroTitle').innerText(), 'Metro đến 2030');
  assert.equal(values(page).get('lang'), 'vi');
  assert.equal(await page.evaluate(() => localStorage.getItem('metro-language')), 'vi');
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
});

test('URL wins over stored preference; unqualified links use it without rewriting the URL on load', async t => {
  const { page, errors } = await pageFor(t, { preference: 'en', hash: view + '&lang=vi' });
  assert.equal(await page.locator('html').getAttribute('lang'), 'vi');
  assert.equal(await page.evaluate(() => localStorage.getItem('metro-language')), 'en');
  await page.goto(origin + '/' + view);
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  assert.equal(await page.locator('#metroTitle').innerText(), 'Metro to 2030');
  assert.equal(values(page).get('lang'), null);
  await page.evaluate(() => { location.hash += '&lang=vi'; });
  await page.waitForFunction(() => document.documentElement.lang === 'vi');
  await page.goBack();
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  await page.goForward();
  await page.waitForFunction(() => document.documentElement.lang === 'vi');
  assert.deepEqual(errors, []);
});

test('copying an English legacy view adds its language only to the copied link', async t => {
  const { page } = await pageFor(t, { preference: 'en' });
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async text => { window.testShareText = text; } },
  }));
  const original = camera(page);
  await openDisclosure(page, '#sidebarUtilities');
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  await page.waitForFunction(() => Boolean(window.testShareText));
  const copied = new URL(await page.evaluate(() => window.testShareText));
  assert.equal(new URLSearchParams(copied.hash.slice(1)).get('lang'), 'en');
  assert.equal(values(page).get('lang'), null);
  assert.deepEqual(camera(page), original);
});

for (const touch of [false, true]) test("all planning year chips translate and round-trip at " + (touch ? "390×844" : "1440×900"), async t => {
  const { page, errors } = await pageFor(t, {
    width: touch ? 390 : 1440, height: touch ? 844 : 900, touch,
    hash: view.replace("stages=2030", "stages=2030,2035,2045"),
  });
  await openRiderSheet(page);
  await openDisclosure(page, "#sidebarUtilities");
  const chips = page.locator(".project-item .pill--muted");
  const years = [2030, 2035, 2045];
  for (const year of years) assert(await chips.getByText(`lớp ${year}`, { exact: true }).count());
  await page.locator("[data-metro-lang=en]").click();
  for (const year of years) {
    assert(await chips.getByText(`${year} layer`, { exact: true }).count());
    assert.equal(await chips.getByText(`lớp ${year}`, { exact: true }).count(), 0);
  }
  await page.locator("[data-metro-lang=vi]").click();
  for (const year of years) assert(await chips.getByText(`lớp ${year}`, { exact: true }).count());
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), touch ? 390 : 1440);
  assert.deepEqual(errors, []);
});

/*
 * Run with Node 20+ and Playwright available to Node:
 *   node --test tests/enduser-discovery.cjs
 * Set CHROMIUM_BIN to use an existing Chromium rather than Playwright's download.
 */
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { chromium, webkit } = require('playwright');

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
  const engine = process.env.BROWSER_ENGINE === 'webkit' ? webkit : chromium;
  browser = await engine.launch(engine === chromium && process.env.CHROMIUM_BIN
    ? { executablePath: process.env.CHROMIUM_BIN }
    : {});
});

after(async () => {
  await browser?.close();
  if (server?.listening) {
    await new Promise(resolve => server.close(resolve));
  }
});

async function setup(t, { mobile = false, reducedMotion = process.env.BROWSER_ENGINE === 'webkit' ? 'no-preference' : 'reduce', viewport } = {}) {
  const context = await browser.newContext({
    viewport: viewport || (mobile ? { width: 390, height: 844 } : { width: 1280, height: 900 }),
    reducedMotion,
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

async function search(page, text) {
  const input = page.locator('#projectSearch');
  await input.fill(text);
  return page.getByRole('option').allTextContents();
}

test('common route queries prioritize Metro 1, never conflate 1, 10, 12 or 2S', async t => {
  const { page } = await setup(t);
  await open(page);
  for (const query of ['Metro 1', 'Tuyến số 1', 'metro số 1', 'Line 1', 'Metro Line 1']) {
    const choices = await search(page, query);
    assert.match(choices[0], /Đang vận hành · H\.1a/, query);
    assert(choices.some(choice => /B\.1 · mục tiêu/.test(choice)), query);
    assert(!choices.some(choice => /H\.(10|12) ·/.test(choice)), query);
  }
  assert.match((await search(page, 'Metro 1 Bình Dương'))[0], /B\.1 · mục tiêu/);
  assert.match((await search(page, 'Metro 1 Bến Thành'))[0], /L101/);
  assert.match((await search(page, 'Metro số 10'))[0], /H\.10 ·/);
  assert.match((await search(page, 'metro số 12'))[0], /H\.12 ·/);
  assert((await search(page, 'Tuyến 2')).some(choice => /H\.2a1 ·/.test(choice)));
  assert.match((await search(page, 'ben thanh'))[0], /Đang vận hành · L101/);
});

test('sourced search aliases find existing records and do not invent a Cần Giờ pin', async t => {
  const { page } = await setup(t);
  await open(page);
  const queries = [
    ['Ga Suối Tiên', 'L114'], ['Ga Văn Thánh', 'L104'], ['Ga Bến xe Suối Tiên', 'L114'],
    ['Opera House', 'L102'], ['Ben Thanh Market', 'L101'], ['Suoi Tien Theme Park', 'L113'],
    ['Sân bay Tân Sơn Nhất', 'H.6a'], ['Sân bay Long Thành', 'TT.LT'],
    ['Bến Thành – Cần Giờ', 'H.12'], ['Bến Thành Cần Giờ', 'H.12'], ['H12', 'H.12'],
    ['Thủ Thiêm – Long Thành', 'TT.LT'], ['cần giờ', 'H.12'],
    ['ST01', null], ['st 08', 'ST08'], ['ST09', 'ST09'],
    ['ST02', 'ST02'], ['st 06', 'ST06'], ['ST07', 'ST07'], ['ST10', 'ST10'],
  ];
  for (const [query, expected] of queries) {
    const result = await search(page, query);
    if (expected) {
      assert(result[0]?.includes(expected), JSON.stringify({ query, expected, result }));
    } else {
      assert(!result.some(item => item.includes('Bến Thành - Tham Lương')), query);
    }
  }
  for (let code = 101; code <= 114; code += 1) {
    assert.match((await search(page, 'L' + code))[0], new RegExp('Đang vận hành · L' + code));
  }
  assert.match((await search(page, 'ga can gio'))[0], /Ga Cần Giờ \(dự kiến\).*Chưa hiển thị vị trí ga/s);
  await page.locator('#projectSearch').press('Enter');
  assert.equal(await page.locator('.leaflet-popup .popup-title').count(), 0);
  assert.equal(await page.locator('.project-item.is-focused').getAttribute('data-project'), 'H.12');
});

test('Bến Thành map hit offers all visible records with operating Metro 1 first, at real coordinates', async t => {
  const { page } = await setup(t);
  const hcmc = '#z=16&lat=10.77071&lng=106.69682&stages=2030&fit=0';
  await open(page, hcmc);
  async function clickStation(lat, lon) {
    const point = await page.evaluate(([lat, lon]) => map.latLngToContainerPoint([lat, lon]), [lat, lon]);
    assert.ok(point.x > 435 && point.y > 30, JSON.stringify(point));
    await page.mouse.click(point.x, point.y);
  }
  await clickStation(10.77071, 106.69682);
  const popup = page.locator('.leaflet-popup');
  await popup.waitFor();
  const rows = popup.locator('.station-choices summary');
  assert.equal(await rows.count(), 3);
  assert.match(await rows.nth(0).textContent(), /Đang vận hành · L101/);
  assert.match(await rows.nth(1).textContent(), /Đang thi công · H\.2a1/);
  assert.match(await rows.nth(2).textContent(), /Đã khởi công · H\.2a2/);
  await rows.first().waitFor({ state: 'visible' });
  await rows.first().focus();
  await page.keyboard.press('Enter');
  await popup.getByText('Dự kiến kết nối tuyến Bến Thành–Cần Giờ tại Bến Thành.', { exact: false }).waitFor();
  assert.equal(await popup.locator('.station-choices details[open]').count(), 1);
  assert(await rows.first().evaluate(row => row === document.activeElement), 'Updating popup bounds must preserve the active disclosure');

  await page.keyboard.press('Escape');
  for (const code of ['H.2a1', 'H.2a2']) {
    await page.locator(`.project-item[data-project="${code}"] .project-checkbox`).uncheck();
  }
  await clickStation(10.77071, 106.69682);
  await popup.waitFor();
  assert.equal(await popup.locator('.station-choices').count(), 0);
  assert.match(await popup.textContent(), /H\.1a.*Đang vận hành/s);
});

test('Bà Quẹo and four additional project aliases show careful source attribution', async t => {
  const { page } = await setup(t);
  await open(page);
  for (const [code, station] of [['ST02', 'Tao Đàn'], ['ST06', 'Phạm Văn Hai'], ['ST07', 'Bảy Hiền'], ['ST10', 'Phạm Văn Bạch'], ['ST09', 'Bà Quẹo']]) {
    await search(page, code);
    await page.locator('#projectSearch').press('Enter');
    const popup = page.locator('.leaflet-popup').filter({ has: page.locator('.popup-title', { hasText: station }) });
    await popup.waitFor();
    assert((await popup.locator('.popup-title').textContent()).includes(station));
    assert.match(await popup.textContent(), new RegExp('Mã trong hồ sơ dự án' + code));
    await popup.getByRole('link', { name: 'Nguồn mã dự án' }).waitFor();
    if (code === 'ST09') assert.match(await popup.textContent(), /Dự kiến kết nối Metro số 6 tại Bà Quẹo/);
    await page.waitForFunction(() => document.activeElement.matches('.leaflet-popup .popup-title'));
    await page.keyboard.press('Escape');
    await popup.waitFor({ state: 'detached' });
  }
});

for (const mobile of [false, true]) {
  test(`route selection preserves meaningful keyboard focus on ${mobile ? 'mobile' : 'desktop'}`, async t => {
    const { page } = await setup(t, { mobile });
    await open(page);
    await page.keyboard.press('/');
    await search(page, 'Metro số 12');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.project-item.is-focused').getAttribute('data-project'), 'H.12');
    assert.equal(await page.evaluate(() => document.activeElement.id), mobile ? 'panelToggle' : 'projectSearch');
  });
}

test('combobox keeps focus and only scrolls the result list; Tab exits its options', async t => {
  const { page } = await setup(t, { mobile: true, viewport: { width: 320, height: 568 } });
  await open(page);
  await page.keyboard.press('/');
  const input = page.locator('#projectSearch');
  await search(page, 'ben thanh');
  // Measure movement from arrow navigation, not the drawer's opening transition.
  await input.evaluate(async (field) => {
    const drawer = field.closest('.sidebar');
    drawer.getBoundingClientRect();
    await Promise.allSettled(drawer.getAnimations().map(animation => animation.finished));
  });
  const y = (await input.boundingBox()).y;
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowDown');
  assert.equal(await input.getAttribute('aria-activedescendant'), 'search-result-5');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'projectSearch');
  assert.equal((await input.boundingBox()).y, y);
  assert.equal(await page.getByRole('option').count(), 8);
  assert(await page.getByRole('option').evaluateAll(options => options.every(option => option.tabIndex === -1)));
  await page.keyboard.press('Tab');
  assert(await page.evaluate(() => document.activeElement.getAttribute('role') !== 'option'));
  assert.equal(await input.getAttribute('aria-expanded'), 'false');
});

test('keyboard disclosure reads Metro 1 stops and distinguishes progress links from geometry sources', async t => {
  const { page } = await setup(t);
  await open(page);
  for (const [code, progressLabel, domain] of [
    ['H.6a', 'HTV', 'htv.vn'], ['H.12', 'Tuổi Trẻ', 'tuoitre.vn'], ['TT.LT', 'Thanh Niên', 'thanhnien.vn'],
  ]) {
    const route = page.locator(`.project-item[data-project="${code}"]`);
    await route.locator('.project-details > summary').press('Enter');
    const details = route.locator('.project-details[open] .project-details__body');
    assert.match(await details.textContent(), /Nguồn hình học/);
    assert(await details.getByRole('link', { name: progressLabel }).isVisible());
    assert.equal(new URL(await details.getByRole('link', { name: progressLabel }).getAttribute('href')).hostname, domain);
  }
  const route = page.locator('.project-item[data-project="H.1a"]');
  await route.locator('.project-details > summary').press('Enter');
  await route.locator('.metro-1-stops > summary').press('Enter');
  const stops = route.locator('.metro-1-stops ol li');
  assert.equal(await stops.count(), 14);
  assert.match(await stops.first().textContent(), /Bến Thành L101/);
  assert.match(await stops.last().textContent(), /Bến xe Suối Tiên L114/);
  assert.equal(await route.getByRole('link', { name: /thông tin ga tại HURC/ }).getAttribute('href'), 'https://hurc.metrohcm.ttgt.vn/');
});

test('hiding stations during a moving search result cancels its pending popup', async t => {
  const { page } = await setup(t, { reducedMotion: 'no-preference' });
  await open(page, '#z=15&lat=10.78001&lng=106.70200&stages=2030&fit=0');
  await search(page, 'ba son');
  // Reproduce rapid pan + change in the same turn; verify the actual animation
  // was active, so the no-popup check cannot pass on an idle map.
  const panning = await page.evaluate(() => {
    const field = document.getElementById('projectSearch');
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    const moving = Boolean(map._panAnim?._inProgress);
    document.getElementById('stationToggle').click();
    return moving;
  });
  assert(panning, 'Fixture must exercise a live Leaflet pan');
  await page.waitForFunction(() => !map._panAnim?._inProgress);
  assert.equal(await page.locator('.leaflet-popup').count(), 0);
  assert.equal(await page.locator('#stationToggle').isChecked(), false);
});

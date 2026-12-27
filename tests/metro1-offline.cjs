const {openRiderSheet} = require('./control-ui-helpers.cjs');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { chromium } = require('playwright');

const root = resolve(__dirname, '..');
const path = '/metro1-offline/';
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.geojson': 'application/geo+json' };
let server;
let browser;
let origin;
let requests = [];
let version = 3;
let guideStatus = 200;
let broken;
let plain = false;
let changed = false;

before(async () => {
  server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    requests.push({ path: url.pathname, search: url.search, cookie: req.headers.cookie, referrer: req.headers.referer });
    try {
      if (url.pathname === broken) return res.writeHead(503).end();
      if ([path + 'guide', path + 'guide.html'].includes(url.pathname)) {
        if (guideStatus !== 200) return res.writeHead(guideStatus).end('Origin response ' + guideStatus);
        if (!plain && url.pathname === path + 'guide.html') return res.writeHead(308, { Location: path + 'guide' }).end();
      }
      const filename = url.pathname === '/' ? 'index.html' : !plain && url.pathname === path + 'guide' ? '.' + path + 'guide.html' : '.' + url.pathname;
      const file = resolve(root, filename);
      assert(file.startsWith(root + sep));
      let body = await readFile(file);
      if (version === 1) {
        if (url.pathname === path + 'sw.js') body = body.toString()
          .replace('CACHE_PREFIX + "3"', 'CACHE_PREFIX + "1"').replace('guide.js?v=3', 'guide.js?v=1');
        if (url.pathname === path + 'guide') body = body.toString()
          .replace('guide.js?v=3', 'guide.js?v=1').replace('/tin-tuc?', '/lich-chay-tau?')
          .replace('Xem thông báo Metro 1 tại HURC', 'Tra giờ và vé tại HURC');
        if (url.pathname === path + 'guide.js') body = body.toString()
          .replace('See Metro Line 1 updates from HURC', 'Check hours and fares with HURC');
      }
      if (!plain && url.pathname === path + 'guide' && changed) body = body.toString().replace('Sơ đồ không theo tỷ lệ.', 'Sơ đồ bản máy chủ mới.');
      res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' }).end(body);
    } catch { res.writeHead(404).end(); }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {});
});

after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
});

async function session(t, options = {}) {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  const appConsole = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') appConsole.push(message.text()); });
  t.after(() => context.close());
  return { context, page, errors, appConsole };
}

async function startGuide(page, url = 'guide') {
  const response = await page.goto(origin + path + url);
  assert.equal(response.status(), 200);
  await page.locator('h1').waitFor();
}

async function save(page, touch = false) {
  if (touch) await page.locator('#save').tap();
  else {
    await page.locator('#save').focus();
    await page.keyboard.press('Enter');
  }
  await page.waitForFunction(() => /Đã lưu|Saved in this browser/.test(document.getElementById('saveStatus').textContent));
  assert.equal(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL), origin + path + 'sw.js');
}

async function packageKeys(page, name = 'hcmc-metro1-offline-v3') {
  return page.evaluate(async n => (await (await caches.open(n)).keys()).map(r => r.url), name);
}

test('guide stop list and installed file dimensions match source data and manifest', async () => {
  const html = await readFile(resolve(root, 'metro1-offline/guide.html'), 'utf8');
  const bundle = JSON.parse(await readFile(resolve(root, 'data/metro-network-bundle.geojson'), 'utf8'));
  const expected = bundle.features.map(f => f.properties)
    .filter(p => p.feature_type === 'station' && p.project_code === 'H.1a')
    .sort((a, b) => a.station_code.localeCompare(b.station_code)).map(p => [p.station_code, p.station_name]);
  const found = [...html.matchAll(/<li data-station="(L\d+)">([^<]+)<\/li>/g)].map(match => match.slice(1));
  assert.equal(found.length, 14);
  assert.deepEqual(found, expected);
  const manifestLinks = [...html.matchAll(/<link rel="manifest" href="([^"]+)"\s*\/>/g)].map(match => match[1]);
  assert.deepEqual(manifestLinks, ['./manifest.webmanifest']);
  const mapHtml = await readFile(resolve(root, 'index.html'), 'utf8');
  assert.doesNotMatch(mapHtml, /<link\s+rel=["']manifest["']/i, 'The main map is outside the offline guide scope');
  const manifest = JSON.parse(await readFile(resolve(root, 'metro1-offline/manifest.webmanifest'), 'utf8'));
  assert.deepEqual([manifest.id, manifest.start_url, manifest.scope, manifest.display], ['./guide', './guide', './', 'standalone']);
  for (const { src, sizes } of manifest.icons) {
    const image = await readFile(resolve(root, 'metro1-offline', src));
    assert.equal(image.readUInt32BE(16) + 'x' + image.readUInt32BE(20), sizes);
  }
});

test('cold offline receives no guide or cache; an online read alone does not consent to save', async t => {
  const { context, page } = await session(t, { viewport: { width: 1440, height: 900 } });
  await context.setOffline(true);
  await assert.rejects(() => page.goto(origin + path + 'guide'), /ERR_INTERNET_DISCONNECTED/);
  await context.setOffline(false);
  await startGuide(page);
  assert.deepEqual(await page.evaluate(async () => [await caches.keys(), (await navigator.serviceWorker.getRegistrations()).length]), [[], 0]);
  assert.match(await page.locator('#saveStatus').textContent(), /Chưa lưu/);
});

test('desktop keyboard saves from the actual map guide link and isolation preserves root device state', async t => {
  const { context, page, errors, appConsole } = await session(t, { viewport: { width: 1440, height: 900 } });
  await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.fulfill({ status: 204 }));
  const rootHash = '/#lang=en&z=13';
  await page.goto(origin + rootHash);
  await page.locator('#loading').waitFor({ state: 'hidden' });
  await openRiderSheet(page);
  await page.locator('#line1GuideOpen').click();
  const launch = page.locator('#line1OfflineGuide');
  assert.equal(await launch.textContent(), 'Offline Metro 1 guide');
  assert(await launch.evaluate(el => el.getBoundingClientRect().height >= 44));
  await launch.focus();
  await page.keyboard.press('Enter');
  await page.waitForURL(origin + path + 'guide#en');
  assert.equal(await page.locator('h1').textContent(), 'Offline Metro 1 guide');
  await save(page);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'saveStatus');
  const keys = await packageKeys(page);
  assert.deepEqual(keys.map(k => k.slice(origin.length + path.length)).sort(), [
    'guide', 'guide.css?v=1', 'guide.js?v=3', 'icon-192.png', 'icon-512.png', 'icon.svg', 'manifest.webmanifest',
  ]);
  await context.addCookies([{ name: 'test_auth', value: 'do-not-package', url: origin }]);
  const from = requests.length;
  await page.evaluate(async () => {
    await fetch('./guide?private=ref');
    await fetch('/data/metro-network-bundle.geojson?private=ref');
  });
  assert.deepEqual(await packageKeys(page), keys);
  assert(requests.slice(from).some(r => r.search === '?private=ref'));
  await page.goBack();
  assert.equal(new URL(page.url()).pathname, '/');
  assert.match(new URL(page.url()).hash, /lang=en/);
  assert.equal(await page.evaluate(() => navigator.serviceWorker.controller), null);
  assert.deepEqual(errors, []);
  assert.deepEqual(appConsole, []);
});

test('warmed standalone opens at 390×844 without network and keeps sources inert', async t => {
  const { context, page, errors, appConsole } = await session(t, {
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  });
  await page.clock.setFixedTime(new Date('2026-12-31T16:59:59Z'));
  await startGuide(page, 'guide#vi');
  await save(page, true);
  assert.equal(await page.locator('#onlineSources').isVisible(), true);
  await context.setOffline(true);
  const saved = await page.reload();
  assert.equal(saved.status(), 200);
  assert.equal(saved.fromServiceWorker(), true);
  assert.match(await page.locator('#saveStatus').textContent(), /Đang xem bản lưu ngày/);
  assert.equal(await page.locator('#onlineSources').isVisible(), false);
  assert.equal(await page.locator('#offlineSources').isVisible(), true);
  const stations = page.locator('#stops li');
  assert.equal(await stations.count(), 14);
  assert.equal(await stations.first().getAttribute('data-station'), 'L101');
  await page.locator('#west').tap();
  assert.equal(await stations.first().getAttribute('data-station'), 'L114');
  assert.equal(await stations.last().getAttribute('data-station'), 'L101');
  await page.locator('summary').tap();
  assert.match(await page.locator('details').innerText(), /02–31\/12\/2026/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  const newPage = await context.newPage();
  await startGuide(newPage, 'guide#en');
  assert.match(await newPage.locator('#saveStatus').textContent(), /Viewing the copy saved on/);
  assert.equal(await newPage.locator('#onlineSources').isVisible(), false);
  await page.clock.setFixedTime(new Date('2026-12-31T17:00:00Z'));
  await page.reload();
  assert.match(await page.locator('#saveStatus').textContent(), /Đang xem bản lưu ngày/);
  assert.equal(await page.locator('#decemberHours').isVisible(), false);
  assert.match(await page.locator('#newYear').innerText(), /276 lượt.*00:30.*02:00/);
  assert.match(await page.locator('[data-copy=half]').innerText(), /50% vé tháng/);
  await page.clock.setFixedTime(new Date('2027-01-01T17:00:00Z'));
  await page.reload();
  assert.equal(await page.locator('#newYear').isVisible(), false);
  await context.setOffline(false);
  await page.locator('#save').tap();
  await page.waitForFunction(() => !document.getElementById('onlineSources').hidden);
  assert.deepEqual(errors, []);
  assert.deepEqual(appConsole, []);
});

test('plain static alias works; fetching package omits existing cookies and referrers', async t => {
  plain = true;
  t.after(() => { plain = false; });
  const { context, page } = await session(t);
  await context.addCookies([{ name: 'test_auth', value: 'do-not-package', url: origin }]);
  await startGuide(page, 'guide.html');
  const cursor = requests.length;
  await save(page);
  const fetches = requests.slice(cursor).filter(r => r.path.startsWith(path) && r.path !== path + 'sw.js');
  assert.equal(fetches.length, 8); // clean path 404, plain alias, six supporting assets
  assert(fetches.every(r => r.cookie === undefined && r.referrer === undefined));
  await context.setOffline(true);
  await startGuide(page, 'guide.html');
  assert.match(await page.locator('#saveStatus').textContent(), /Đang xem bản lưu/);
});

test('network-first serves fresh pages and auth/removal statuses, with an explicit dated fallback for 5xx', async t => {
  const { page } = await session(t);
  t.after(() => { changed = false; guideStatus = 200; });
  await startGuide(page);
  await save(page);
  changed = true;
  await startGuide(page);
  assert.equal(await page.locator('[data-copy=notScale]').textContent(), 'Sơ đồ bản máy chủ mới.');
  assert.equal(await page.locator('#onlineSources').isVisible(), true);
  for (const unavailable of [401, 403, 404]) {
    guideStatus = unavailable;
    assert.equal((await page.reload()).status(), unavailable);
    assert.match(await page.locator('body').textContent(), /Origin response/);
  }
  guideStatus = 503;
  assert.equal((await page.reload()).status(), 200);
  assert.match(await page.locator('#saveStatus').textContent(), /Đang xem bản lưu ngày/);
  assert.equal(await page.locator('#onlineSources').isVisible(), false);
});

test('incomplete first install fails softly and retries; new worker waits then only prunes its older package', async t => {
  const { context, page } = await session(t);
  version = 1;
  t.after(() => { broken = undefined; version = 3; changed = false; });
  await startGuide(page);
  await page.evaluate(async () => { await caches.open('neighbor-v1'); });
  broken = path + 'icon-512.png';
  await page.locator('#save').click();
  await page.waitForFunction(() => document.getElementById('saveStatus').textContent.includes('Chưa lưu được'));
  assert.deepEqual(await page.evaluate(() => caches.keys()), ['neighbor-v1']);
  assert.equal(await page.locator('#stops li').count(), 14);
  broken = undefined;
  await save(page);
  assert.equal((await packageKeys(page, 'hcmc-metro1-offline-v1')).length, 7);
  assert.match(await page.locator('[data-copy=operator]').getAttribute('href'), /\/lich-chay-tau\?/);
  version = 3;
  changed = true;
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration()).waiting);
  assert.deepEqual((await page.evaluate(() => caches.keys())).sort(), ['hcmc-metro1-offline-v1', 'hcmc-metro1-offline-v3', 'neighbor-v1']);
  const control = await context.newPage();
  await control.goto(origin + '/assets/icon.svg');
  await page.close();
  await control.waitForFunction(async () => (await caches.keys()).sort().join(',') === 'hcmc-metro1-offline-v3,neighbor-v1');
  const latest = await context.newPage();
  await context.setOffline(true);
  await startGuide(latest);
  assert.equal(await latest.locator('[data-copy=notScale]').textContent(), 'Sơ đồ bản máy chủ mới.');
  assert.equal(await latest.locator('[data-copy=operator]').textContent(), 'Xem thông báo Metro 1 tại HURC');
  const english = await context.newPage();
  await startGuide(english, 'guide#en');
  assert.equal(await english.locator('h1').textContent(), 'Offline Metro 1 guide');
  assert.match(await english.locator('[data-copy=operator]').getAttribute('href'), /\/tin-tuc\?/);
  assert.equal(await english.locator('[data-copy=operator]').textContent(), 'See Metro Line 1 updates from HURC');
});

test('short landscape has no horizontal scroll and an explicit save can restore independently evicted files', async t => {
  const { context, page, appConsole, errors } = await session(t, {
    viewport: { width: 568, height: 320 }, isMobile: true, hasTouch: true,
  });
  await startGuide(page);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 568);
  await save(page, true);
  await page.evaluate(() => caches.delete('hcmc-metro1-offline-v3'));
  await startGuide(page);
  assert.equal(await page.locator('#save').isVisible(), true);
  await save(page, true);
  assert.equal((await packageKeys(page)).length, 7);
  await context.setOffline(true);
  await startGuide(page);
  await page.locator('#west').tap();
  assert.equal(await page.locator('#stops li').first().getAttribute('data-station'), 'L114');
  assert.deepEqual(errors, []);
  assert.deepEqual(appConsole, []);
});

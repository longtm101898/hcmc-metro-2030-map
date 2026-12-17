const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { chromium } = require('playwright');
const { openDisclosure, openRiderSheet } = require('./control-ui-helpers.cjs');

const root = resolve(__dirname, '..');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.geojson': 'application/geo+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844 };
const mapView = '#z=14&lat=10.7792&lng=106.7008&stages=2030&base=none&fit=0';

let origin, server, browser;
before(async () => {
  server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      if (path === '/favicon.ico') return res.writeHead(204).end();
      // Exercise the same clean route that Vercel uses, in addition to raw static hosting.
      if (path === '/game/play.html') return res.writeHead(308, { Location: '/game/play' }).end();
      const filename = path === '/' ? 'index.html' : path === '/game/play' ? 'game/play.html' : '.' + path;
      const file = resolve(root, filename);
      assert(file.startsWith(root + sep));
      const bytes = await readFile(file);
      res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' }).end(bytes);
    } catch { res.writeHead(404).end(); }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch(process.env.CHROMIUM_BIN ? { executablePath: process.env.CHROMIUM_BIN } : {});
});
after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
});

async function setup(t, touch, { clock = false } = {}) {
  const viewport = touch ? mobile : desktop;
  const context = await browser.newContext({ viewport, isMobile: touch, hasTouch: touch, deviceScaleFactor: touch ? 2 : 1 });
  t.after(() => context.close());
  const requests = [], external = [], failures = [], errors = [];
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    external.push(url.href);
    return route.fulfill({ status: 204 });
  });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const page = await context.newPage();
  page.setDefaultTimeout(6500);
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  page.on('response', response => {
    if (response.status() >= 400) failures.push([response.status(), response.url()]);
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  if (clock) await page.clock.install({ time: new Date('2026-12-17T00:00:00Z') });
  return { page, context, viewport, touch, requests, external, failures, errors };
}
const act = async (locator, touch) => touch ? locator.tap() : locator.click();
const assertHealthy = async ({ page, viewport, failures, errors }) => {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width, 'no horizontal document overflow');
  assert.deepEqual(failures, [], 'no failing HTTP resources');
  assert.deepEqual(errors, [], 'no browser console or uncaught runtime errors');
};
const gameRequests = requests => requests.filter(path => /^\/game(?:\/|$)/.test(path));

for (const touch of [false, true]) test(`map game entry is isolated and bilingual at ${touch ? '390×844 touch' : '1440×900 desktop'}`, async t => {
  const env = await setup(t, touch);
  const { page, requests, external } = env;
  // Explicit URL language must win without relying on an existing user preference.
  await page.addInitScript(() => {
    if (location.pathname === '/') localStorage.setItem('metro-language', 'vi');
  });
  assert.equal((await page.goto(origin + '/' + mapView + '&lang=en')).status(), 200);
  await page.locator('#loading').waitFor({ state: 'hidden' });
  const entry = page.locator('#metroGameLaunch');
  assert.equal(await entry.count(), 1);
  assert.equal(await page.locator('#sidebarUtilities #metroGameLaunch').count(), 1);
  assert.equal(await page.locator('a[href]').evaluateAll(links => links.filter(link => /^\/game(?:\/|$)/.test(new URL(link.href).pathname)).length), 1);
  assert.equal(await page.locator('link[href*="/game/"], script[src*="/game/"]').count(), 0);
  assert.deepEqual(gameRequests(requests), []);
  await openRiderSheet(page);
  await openDisclosure(page, '#sidebarUtilities');
  assert.equal(await entry.innerText(), 'Play the metro game');
  assert.equal(await entry.evaluate(link => link.pathname + link.hash), '/game/play.html#lang=en');
  const target = await entry.boundingBox();
  assert(target.width >= 44 && target.height >= 44, 'game link is a 44px touch target');
  assert.deepEqual(gameRequests(requests), [], 'merely revealing the menu does not load game files');
  await assertHealthy(env);

  await Promise.all([page.waitForURL('**/game/play#lang=en'), touch ? entry.tap() : entry.press('Enter')]);
  await page.locator('#start-game').waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.equal((await page.reload()).status(), 200, 'direct canonical game reload works');
  await page.locator('#start-game').waitFor();
  assert(gameRequests(requests).some(path => path.endsWith('.mjs') || path.endsWith('.js')), 'runtime only requested after opening');
  await assertHealthy(env);
  assert.deepEqual(external, [], 'no game-origin third-party network traffic');

  const back = page.locator('#start-back');
  await Promise.all([page.waitForURL(url => url.pathname === '/'), act(back, touch)]);
  await page.waitForFunction(() => document.documentElement.lang === 'en');
});

const line = (page, id) => page.locator('#line-dock [data-line="' + id + '"]');
const station = (page, id) => page.locator('#station-overlay [data-station="' + id + '"]');
const numberText = async locator => Number((await locator.innerText()).match(/\d+/)?.[0]);
const value = async (locator, field) => {
  const attribute = await locator.getAttribute('data-' + field);
  assert.match(attribute ?? '', /^\d+$/);
  return Number(attribute);
};
const stops = async (page, id) => value(line(page, id), 'stop-count');
const trains = async (page, id) => value(line(page, id), 'train-count');
const tunnels = async page => numberText(page.locator('#available-tunnels'));
const reserve = async page => numberText(page.locator('#reserve-trains'));
const delivered = async page => numberText(page.locator('#game-delivered'));

async function drag({ page, context, touch }, from, to, { inspect, cancel = false } = {}) {
  const box = async id => {
    await station(page, id).waitFor();
    const box = await station(page, id).boundingBox();
    assert(box && box.width >= 28 && box.height >= 28, id + ' station hit area');
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const start = await box(from), end = await box(to);
  if (!touch) {
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 8 });
    if (inspect) await inspect();
    await page.mouse.up();
    return;
  }
  const cdp = await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  for (let step = 1; step <= 8; step++) {
    const x = start.x + (end.x - start.x) * step / 8;
    const y = start.y + (end.y - start.y) * step / 8;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
  }
  if (inspect) await inspect();
  await cdp.send('Input.dispatchTouchEvent', { type: cancel ? 'touchCancel' : 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

async function start(env, mode = 'classic', lang = 'vi') {
  const { page, touch } = env;
  if (new URL(page.url()).pathname === '/game/play') await page.goto('about:blank');
  assert.equal((await page.goto(origin + '/game/play#lang=' + lang)).status(), 200);
  await act(page.locator(`[data-mode="${mode}"]`), touch);
  assert.equal(await page.locator(`[data-mode="${mode}"]`).getAttribute('aria-pressed'), 'true');
  await act(page.locator('#start-game'), touch);
  await page.locator('#start-dialog').waitFor({ state: 'hidden' });
  for (const id of ['ben-thanh', 'thao-dien', 'ben-xe-suoi-tien']) await station(page, id).waitFor();
}

async function checkBoard(env) {
  const { page, viewport } = env;
  const box = await page.locator('#game-map').boundingBox();
  const metrics = await page.locator('#game-map').evaluate(canvas => ({ w: canvas.width, h: canvas.height, ratio: devicePixelRatio }));
  assert(box && box.width > 230 && box.height > 220, 'roomy map viewport');
  assert(metrics.w >= Math.floor(box.width * metrics.ratio - 1));
  assert(metrics.h >= Math.floor(box.height * metrics.ratio - 1));
  assert(box.x >= 0 && box.x + box.width <= viewport.width);
  const hud = await page.locator('.hud').boundingBox();
  const dock = await page.locator('.console').boundingBox();
  assert(hud.y + hud.height <= box.y + 1);
  assert(dock.y + 1 >= box.y + box.height);
  const boxes = await page.locator('#station-overlay [data-station]').evaluateAll(nodes => nodes.map(node => {
    const r = node.getBoundingClientRect();
    return { id: node.dataset.station, x: r.x, y: r.y, w: r.width, h: r.height };
  }));
  assert(boxes.length >= 3);
  for (let i = 0; i < boxes.length; i++) {
    const s = boxes[i];
    assert(s.x >= box.x && s.y >= box.y && s.x+s.w <= box.x+box.width+1 && s.y+s.h <= box.y+box.height+1, s.id + ' avoids HUD and dock');
    for (const other of boxes.slice(i+1)) {
      assert(Math.hypot(s.x+s.w/2-other.x-other.w/2, s.y+s.h/2-other.y-other.h/2) >= 28, 'station snap targets stay distinct');
    }
  }
  for (const id of ['add-train','remove-train','delete-line','speed-game','pause-game']) {
    const target = await page.locator('#'+id).boundingBox();
    assert(target.width >= 44 && target.height >= 44, id + ' meets the 44px target');
  }
  await assertHealthy(env);
}

for (const touch of [false, true]) test(`playable river, interchange, controls and weekly choice at ${touch ? '390×844 touch' : '1440×900 desktop'}`, { timeout:45_000 }, async t => {
  const env = await setup(t, touch, { clock: true });
  const { page } = env;
  await start(env, 'classic');
  assert.equal(await page.locator('#station-overlay [data-station]').count(), 3);
  assert.equal(await page.locator('#line-dock [data-line]').count(), 3);
  assert.equal(await reserve(page), 3);
  assert.equal(await tunnels(page), 2);
  assert.equal(await page.locator('#sound-game').getAttribute('aria-pressed'), 'false');
  await checkBoard(env);

  await act(line(page,'m1'), touch);
  if (touch) {
    await drag(env, 'ben-thanh', 'thao-dien', { cancel:true });
    assert.equal(await stops(page,'m1'), 0, 'cancelled gesture does not add stations');
    assert.equal(await tunnels(page), 2, 'cancelled gesture does not consume a tunnel');
    assert.equal(await reserve(page), 3);
  }
  await drag(env, 'ben-thanh', 'thao-dien');
  assert.equal(await stops(page,'m1'), 2);
  assert.equal(await trains(page,'m1'), 1, 'first line dispatches its available train');
  assert.equal(await tunnels(page), 1, 'Saigon River crossing consumes one tunnel');
  assert.equal((await page.locator('#game-hint').innerText()).trim(), '', 'tutorial ends after first segment');
  await act(line(page,'m2'), touch);
  await page.locator('#line-dock [data-line=m2][aria-pressed=true]').waitFor();
  await drag(env, 'thao-dien', 'ben-xe-suoi-tien');
  assert.equal(await stops(page,'m2'), 2);
  assert.equal(await tunnels(page), 1, 'same-bank segment is free');
  assert.equal(await trains(page,'m2'), 1);
  await page.locator('#station-overlay [data-station=thao-dien][aria-label*=M1][aria-label*=M2]').waitFor();

  await act(page.locator('#add-train'), touch);
  assert.equal(await trains(page,'m2'), 2);
  await act(page.locator('#remove-train'), touch);
  assert.equal(await trains(page,'m2'), 1);
  await act(page.locator('#speed-game'), touch);
  assert.match(await page.locator('#speed-game').innerText(), /2\s*[×x]/i);
  await act(page.locator('#pause-game'), touch);
  assert.equal(await page.locator('#pause-game').getAttribute('aria-pressed'), 'true');
  const before = [await page.locator('#game-day').innerText(), await delivered(page)];
  await page.clock.runFor(3000);
  await page.clock.fastForward(60_000);
  assert.deepEqual([await page.locator('#game-day').innerText(), await delivered(page)], before, 'pause freezes simulation');
  assert.equal(await page.locator('#pause-game').getAttribute('aria-pressed'), 'true', 'pause persists after a suspended clock');
  await act(page.locator('#pause-game'), touch);
  await page.clock.fastForward(60_000);
  assert.equal(await page.locator('#game-day').innerText(), before[0], 'a long tab lapse does not catch simulation up');
  assert.equal(await page.locator('#result-dialog').isVisible(), false);

  // Browser virtual wall clock drives the real requestAnimationFrame loop, not engine internals.
  for (let i = 0; i < 15 && !await page.locator('#upgrade-dialog').isVisible(); i++) await page.clock.runFor(1800);
  await page.locator('#upgrade-dialog').waitFor();
  const choice = page.locator('#upgrade-options [data-upgrade]');
  assert.equal(await choice.count(), 2);
  await act(choice.first(), touch);
  await page.locator('#upgrade-dialog').waitFor({ state: 'hidden' });
  assert(await delivered(page) > 0, 'passengers completed trips');
  await checkBoard(env);

  await act(page.locator('#game-language'), touch);
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.equal(await page.evaluate(() => localStorage.getItem('metro-language')), 'en');
  assert.match(await page.locator('#game-day').innerText(), /Week/);
  await act(line(page,'m1'), touch);
  const reserveBeforeClear = await reserve(page);
  const trainsBeforeClear = await trains(page,'m1');
  await act(page.locator('#delete-line'), touch);
  await act(page.locator('#confirm-delete'), touch);
  assert.equal(await stops(page,'m1'), 0);
  assert.equal(await trains(page,'m1'), 0);
  assert.equal(await reserve(page), reserveBeforeClear + trainsBeforeClear, 'all running trains return to reserve');
  assert(await tunnels(page) >= 2, 'cleared route returns its tunnel');
  await assertHealthy(env);
  assert.deepEqual(env.external, []);
});

test('Classic overload saves a record, copies a summary and restarts; Zen tolerates idle queues', { timeout:50_000 }, async t => {
  const env = await setup(t, false, { clock:true });
  const { page } = env;
  await start(env,'classic','en');
  await drag(env,'ben-thanh','thao-dien');
  await act(page.locator('#speed-game'),false);
  await page.clock.runFor(6000);
  assert(await delivered(page) > 0, 'earn a record before withdrawing service');
  await page.locator('#delete-line').click();
  await page.locator('#confirm-delete').click();
  for (let i = 0; i < 24 && !await page.locator('#result-dialog').isVisible(); i++) {
    await page.clock.runFor(1800);
    if (await page.locator('#upgrade-dialog').isVisible()) await page.locator('#upgrade-options [data-upgrade]').first().click();
  }
  await page.locator('#result-dialog').waitFor();
  assert.match(await page.locator('#result-stats').innerText(), /2026|2030|2035|2045/);
  assert.equal(await page.evaluate(() => Number(localStorage.getItem('metro-game-best-classic-v1'))), await delivered(page), 'Classic record is persisted');
  await page.locator('#share-result').click();
  await page.waitForFunction(() => document.getElementById('share-status').textContent.length > 0);
  const fallback = page.locator('#share-copy');
  const share = await fallback.isVisible() ? await fallback.inputValue() : await page.evaluate(() => navigator.clipboard.readText());
  assert.match(share, /Metro/i);
  assert.match(share, /2026|2030|2035|2045/);
  await page.locator('#restart-game').click();
  await page.locator('#result-dialog').waitFor({state:'hidden'});
  if (await page.locator('#start-dialog').isVisible()) await page.locator('#start-game').click();
  assert.equal(await delivered(page), 0);
  assert.equal(await tunnels(page), 2);
  assert.equal(await reserve(page), 3);

  await start(env,'zen','en');
  await page.locator('#speed-game').click();
  let upgrades = 0;
  for (let i = 0; i < 28; i++) {
    await page.clock.runFor(1800);
    if (await page.locator('#upgrade-dialog').isVisible()) {
      await page.locator('#upgrade-options [data-upgrade]').first().click();
      upgrades++;
    }
  }
  assert(upgrades >= 2, 'Zen passes multiple weeks with the same idle strategy');
  assert.equal(await page.locator('#result-dialog').isVisible(), false);
  await assertHealthy(env);
});

test('shared river links draw both lines and an unaffordable drag leaves route, trains and tunnels unchanged', async t => {
  const env = await setup(t, false, { clock:true });
  const { page } = env;
  await start(env);
  await page.locator('#pause-game').click();
  for (const id of ['m1','m2']) {
    await line(page,id).click();
    await drag(env,'ben-thanh','thao-dien');
    assert.equal(await stops(page,id),2);
  }
  assert.equal(await tunnels(page),0);
  assert.equal(await reserve(page),1);
  await page.clock.runFor(250);
  const routeColors = await page.locator('#line-dock [data-line=m1], #line-dock [data-line=m2]').evaluateAll(buttons => buttons.map(button => getComputedStyle(button).getPropertyValue('--route').trim()));
  assert.equal(new Set(routeColors).size, 2);
  const midLineColors = await page.locator('#game-map').evaluate((canvas, palette) => {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    // Find opaque authored canvas strokes; DOM line buttons are outside this pixel buffer.
    const colors = palette.map(color => [1,3,5].map(i => parseInt(color.slice(i,i+2),16)));
    return colors.map(([r,g,b]) => {
      let n=0;
      for (let i=0;i<pixels.length;i+=4) if (Math.abs(pixels[i]-r)<=2&&Math.abs(pixels[i+1]-g)<=2&&Math.abs(pixels[i+2]-b)<=2) n++;
      return n;
    });
  }, routeColors);
  assert(midLineColors.every(count => count >= 60), 'both overlapping M1 and M2 strokes remain visible: ' + midLineColors);
  await line(page,'m3').click();
  await drag(env,'ben-thanh','thao-dien');
  assert.match(await page.locator('#game-feedback').innerText(), /Hết hầm vượt sông/);
  assert.equal(await stops(page,'m3'),0);
  assert.equal(await trains(page,'m3'),0);
  assert.equal(await tunnels(page),0);
  assert.equal(await reserve(page),1);
  await assertHealthy(env);
});

test('Zen expands the portrait board through 2045 without hiding any station beneath HUD or dock', {timeout:70_000}, async t => {
  const env = await setup(t, true, {clock:true});
  const {page} = env;
  await start(env,'zen');
  await page.locator('#speed-game').tap();
  const milestoneYears = new Set([await page.locator('#game-year').innerText()]);
  for (let week = 1; week <= 5; week++) {
    // A week is 42 game seconds. At 2× a 24-second browser-clock window always reaches its modal.
    await page.clock.runFor(24_000);
    await page.locator('#upgrade-dialog').waitFor();
    await page.locator('#upgrade-options [data-upgrade]').first().tap();
    await page.locator('#upgrade-dialog').waitFor({state:'hidden'});
    await page.clock.runFor(1200);
    milestoneYears.add(await page.locator('#game-year').innerText());
    await checkBoard(env);
  }
  assert.deepEqual([...milestoneYears], ['2026','2030','2035','2045']);
  assert.equal(await page.locator('#station-overlay [data-station]').count(),13);
  assert.equal(await page.locator('#result-dialog').isVisible(),false);
  const hitStations = await page.locator('#station-overlay [data-station]').evaluateAll(nodes => nodes.map(node => {
    const r = node.getBoundingClientRect();
    return [node.dataset.station, document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('[data-station]')?.dataset.station];
  }));
  for (const [id, hit] of hitStations) assert.equal(hit,id,id+' remains immediately hittable in the expanded board');
  await assertHealthy(env);
});

for (const touch of [false,true]) test(`station linking does not require dragging at ${touch ? '390×844 touch' : '1440×900 keyboard'}`, async t => {
  const env = await setup(t,touch);
  const {page} = env;
  await start(env);
  const first=station(page,'ben-thanh'), second=station(page,'thao-dien');
  if (touch) await first.tap();
  else await first.press('Enter');
  await page.locator('#station-overlay [data-station=ben-thanh][data-selected=true]').waitFor();
  if (touch) await second.tap();
  else await second.press('Enter');
  assert.equal(await stops(page,'m1'),2);
  assert.equal(await tunnels(page),1);
  await page.locator('#station-overlay [data-station=ben-thanh][data-selected=false]').waitFor();
  await assertHealthy(env);
});

test('desktop can extend and close a loop, then reverse and retract to recall the train', async t => {
  const env = await setup(t,false,{clock:true});
  const {page} = env;
  await start(env);
  await page.locator('#pause-game').click();
  await drag(env,'ben-thanh','thao-dien');
  await drag(env,'thao-dien','ben-xe-suoi-tien');
  assert.equal(await stops(page,'m1'),3);
  assert.equal(await tunnels(page),1);
  await drag(env,'ben-xe-suoi-tien','ben-thanh');
  assert.equal(await stops(page,'m1'),3);
  assert.equal(await tunnels(page),0,'closing the loop adds the second river crossing');
  await drag(env,'ben-xe-suoi-tien','ben-thanh');
  assert.equal(await tunnels(page),1,'reversing the closure returns its tunnel');
  assert.equal(await reserve(page),3,'truncate/open recalls the running train');
  await page.locator('#add-train').click();
  await drag(env,'ben-xe-suoi-tien','thao-dien');
  assert.equal(await stops(page,'m1'),2);
  assert.equal(await tunnels(page),1);
  assert.equal(await reserve(page),3,'retracting with a train recalls it safely');
  await assertHealthy(env);
});

const { createServer } = require('node:http');
const { mkdir, readFile } = require('node:fs/promises');
const { extname, join, resolve, sep } = require('node:path');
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

const visibleHud = '#back-to-map, .top-actions, .hud, .console, #rush-toast:not([hidden]), #map-toast:not([hidden])';

async function checkBoard(env) {
  const { page, viewport } = env;
  const box = await page.locator('#game-map').boundingBox();
  const metrics = await page.locator('#game-map').evaluate(canvas => ({
    w: canvas.width, h: canvas.height, dpr: devicePixelRatio,
    viewportHeight: document.documentElement.clientHeight,
    scrollHeight: document.documentElement.scrollHeight,
  }));
  assert(box, 'Canvas must be visible');
  assert(Math.abs(box.x) < 1 && Math.abs(box.y) < 1, 'Canvas reaches the top and left viewport edges');
  assert(Math.abs(box.width-viewport.width) < 1 && Math.abs(box.height-viewport.height) < 1, 'Canvas fills the viewport');
  assert(metrics.w >= Math.floor(box.width * metrics.dpr - 1) && metrics.h >= Math.floor(box.height * metrics.dpr - 1), 'Canvas is sharp at device pixel ratio');
  assert.equal(metrics.viewportHeight, viewport.height);
  assert.equal(metrics.scrollHeight, viewport.height, 'full-bleed page has no document scroll');

  const blockers = await page.locator(visibleHud).evaluateAll(nodes => nodes.flatMap(node => {
    const r = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    if (!r.width || !r.height || style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return [];
    return [{ name: node.id || node.className, x:r.x,y:r.y,w:r.width,h:r.height }];
  }));
  assert(blockers.some(r => r.name === 'back-to-map') && blockers.some(r => r.name.includes('console')), 'visible back button and dock are represented in safe-area checks');
  const boxes = await page.locator('#station-overlay [data-station]').evaluateAll(nodes => nodes.map(node => {
    const r = node.getBoundingClientRect();
    const center = document.elementFromPoint(r.x+r.width/2, r.y+r.height/2);
    return { id: node.dataset.station, hit: center?.closest('[data-station]')?.dataset.station, x:r.x,y:r.y,w:r.width,h:r.height };
  }));
  assert(boxes.length >= 3);
  const overlaps = (a,b) => a.x+1 < b.x+b.w && a.x+a.w-1 > b.x && a.y+1 < b.y+b.h && a.y+a.h-1 > b.y;
  for (let i = 0; i < boxes.length; i++) {
    const station = boxes[i];
    assert(station.x >= box.x && station.y >= box.y && station.x+station.w <= box.x+box.width+1 && station.y+station.h <= box.y+box.height+1, station.id+' remains wholly inside the full-bleed board');
    assert(station.w >= 43.9 && station.h >= 43.9, station.id+' uses an actual 44 CSS px touch target');
    assert.equal(station.hit,station.id,station.id+' center accepts a real tap rather than hitting HUD or another station');
    for (const hud of blockers) assert(!overlaps(station,hud), station.id+' must not sit under '+hud.name);
    for (const other of boxes.slice(i+1)) {
      assert(Math.hypot(station.x+station.w/2-other.x-other.w/2, station.y+station.h/2-other.y-other.h/2) >= 28, 'station snap targets stay distinct');
    }
  }
  const always = ['back-to-map','game-language','sound-game','theme-game','speed-game','pause-game'];
  const whenVisible = ['add-train','remove-train','delete-line','game-help'];
  for (const id of [...always,...whenVisible]) {
    const target = await page.locator('#'+id).boundingBox();
    if (!target && whenVisible.includes(id)) continue;
    assert(target?.width >= 43.9 && target?.height >= 43.9, id+' meets the 44 CSS px touch target');
  }
  const routeCards = await page.locator('#line-dock [data-line]').evaluateAll(buttons => buttons.map(el => {
    const r = el.getBoundingClientRect();
    return [el.dataset.line,r.width,r.height];
  }));
  assert(routeCards.length >= 3);
  for (const [line,width,height] of routeCards) assert(width >=43.9 && height >=43.9,line+' meets 44 CSS px');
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
  const tutorial = page.locator('#game-hint');
  if (await tutorial.count()) assert.equal((await tutorial.textContent()).trim(), '', 'tutorial ends after first segment');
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
  await theme(env,'night');
  await drag(env,'ben-thanh','thao-dien');
  assert.match(await page.locator('#game-feedback').innerText(), /Hết hầm vượt sông/);
  await assertFeedbackContrast(page);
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

async function capture(env, scene, theme) {
  const dir = process.env.METRO_GAME_SCREENSHOTS;
  if (!dir) return;
  await mkdir(dir, { recursive:true });
  // Do not capture a new theme's HUD over the old Canvas before the next redraw.
  const shade=await paper(env);
  assert(theme==='night'?shade<=100:shade>=210, scene+' screenshot renders the requested theme on Canvas');
  // Use CSS pixels for predictable side-by-side reviewing; deviceScaleFactor is still 2 on mobile.
  await env.page.screenshot({ path:join(dir, `${env.viewport.width}x${env.viewport.height}-${scene}-${theme}.png`), scale:'css' });
}

async function assertFeedbackContrast(page) {
  const toast = page.locator('#map-toast');
  await toast.waitFor();
  const ratio = await toast.evaluate(node => {
    const style = getComputedStyle(node);
    const rgb = value => value.match(/[\d.]+/g).map(Number);
    const foreground = rgb(style.color);
    let background = rgb(style.backgroundColor);
    if (background[3] < 1) {
      const canvas = document.getElementById('game-map');
      const r = canvas.getBoundingClientRect(), t = node.getBoundingClientRect(), dpr = canvas.width/r.width;
      const x = Math.round((t.x+t.width/2-r.x)*dpr), y = Math.round((t.y+t.height/2-r.y)*dpr);
      const underlay = canvas.getContext('2d').getImageData(x,y,1,1).data;
      background = [...underlay].slice(0,3).map((value,i)=>value*(1-background[3])+background[i]*background[3]);
    }
    const luminance = color => color.slice(0,3).map(value => value/255).map(v => v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
      .reduce((sum,value,i)=>sum+value*[.2126,.7152,.0722][i],0);
    const f=luminance(foreground), b=luminance(background);
    return (Math.max(f,b)+.05)/(Math.min(f,b)+.05);
  });
  assert(ratio >= 4.5, `visible route feedback has readable text contrast: ${ratio.toFixed(2)}:1`);
}

async function theme(env, next) {
  const {page,touch} = env;
  const themeButton = page.locator('#theme-game');
  if (await page.locator('html').getAttribute('data-theme') !== next) await act(themeButton,touch);
  await page.locator('html[data-theme='+next+']').waitFor({state:'attached'});
  assert.equal(await themeButton.getAttribute('aria-pressed'), String(next === 'night'));
}

async function paper(env) {
  return env.page.locator('#game-map').evaluate(canvas => {
    const pixels = canvas.getContext('2d').getImageData(0,0,1,1).data;
    return pixels[0]*.2126 + pixels[1]*.7152 + pixels[2]*.0722;
  });
}

async function connect(env, id, from, to) {
  const {page,touch} = env;
  await act(line(page,id),touch);
  await page.locator(`#line-dock [data-line=${id}][aria-pressed=true]`).waitFor();
  await drag(env, from, to);
  assert.equal(await stops(page,id),2);
  assert.equal(await trains(page,id),1);
}

async function offerChoice(env, id) {
  const {page,touch} = env;
  for (let i=0; i<12 && !await page.locator('#upgrade-dialog').isVisible(); i++) await page.clock.runFor(2400);
  await page.locator('#upgrade-dialog').waitFor();
  const upgrade = page.locator(`#upgrade-options [data-upgrade=${id}]`);
  await act(upgrade,touch);
  await page.locator('#upgrade-dialog').waitFor({state:'hidden'});
}

for (const touch of [false,true]) test(`day/night and active full-bleed scenes through a four-line rush at ${touch ? '390×844' : '1440×900'}`, {timeout:80_000}, async t => {
  const env = await setup(t,touch,{clock:true});
  const {page} = env;
  await start(env,'zen');
  await theme(env,'day');
  await page.clock.runFor(700);
  await checkBoard(env);
  const light = await paper(env);
  assert(light >= 210, 'day palette uses a light paper canvas');
  await capture(env,'opening','day');

  await theme(env,'night');
  await page.clock.runFor(200);
  await checkBoard(env);
  const dark = await paper(env);
  assert(dark <= 100 && light-dark >= 100, 'night palette measurably changes the actual canvas');
  await capture(env,'opening','night');
  await theme(env,'day');

  const clock = page.locator('#game-clock[role=progressbar]');
  const before = Number(await clock.getAttribute('aria-valuenow'));
  assert(Number.isFinite(before));
  await connect(env,'m1','ben-thanh','thao-dien');
  await connect(env,'m2','thao-dien','ben-xe-suoi-tien');
  await act(page.locator('#speed-game'),touch);
  const rush = page.locator('#rush-toast[data-rush=commute]');
  for (let i=0; i<10 && !await rush.isVisible(); i++) await page.clock.runFor(950);
  await rush.waitFor();
  assert.match(await rush.innerText(),/17h30|tan tầm|commute|rush hour/i);
  assert(Number(await clock.getAttribute('aria-valuenow')) > before, 'accessible weekly clock progresses');
  await checkBoard(env);
  await act(page.locator('#pause-game'),touch);
  const stopped = await clock.getAttribute('aria-valuenow');
  await page.clock.runFor(3800);
  assert.equal(await clock.getAttribute('aria-valuenow'),stopped);
  assert.equal(await rush.isVisible(),true,'active rush pauses with the game clock');
  await act(page.locator('#pause-game'),touch);

  for (let i=0; i<9 && !await station(page,'ba-son').isVisible(); i++) await page.clock.runFor(850);
  await connect(env,'m3','ben-thanh','ba-son');
  await page.clock.runFor(1200);
  assert(await delivered(page) > 0, 'running trains actually deliver passengers');
  await capture(env,'three-lines','day');
  await theme(env,'night');
  await page.clock.runFor(160);
  await capture(env,'three-lines','night');
  await theme(env,'day');

  for (let i=0;i<10 && await rush.isVisible();i++) await page.clock.runFor(1300);
  assert.equal(await rush.isVisible(),false,'rush closes before the next week');
  await offerChoice(env,'train');
  await offerChoice(env,'line');
  await theme(env,'night');
  await connect(env,'m4','ben-thanh','thao-dien');
  await assertFeedbackContrast(page);
  await page.clock.runFor(1400);
  for (const id of ['m1','m2','m3','m4']) assert.equal(await trains(page,id),1,id+' is served by an active train');
  assert.equal(await tunnels(page),0);
  const palette = await page.locator('#line-dock [data-line]').evaluateAll(buttons => buttons.map(btn => getComputedStyle(btn).getPropertyValue('--route').trim().toLowerCase()));
  assert.deepEqual(palette.slice(0,4),['#007aff','#ff3b30','#ff9500','#af52de']);
  await checkBoard(env);
  await capture(env,'four-lines','night');
  await theme(env,'day');
  await page.clock.runFor(270);
  await checkBoard(env);
  await capture(env,'four-lines','day');
  assert.deepEqual(env.external,[]);
});

async function realFrameCadence(page) {
  return page.evaluate(() => new Promise(resolve => {
    const stamps = [];
    let start;
    function sample(now) {
      start ??= now;
      stamps.push(now);
      if (now-start < 3100) return requestAnimationFrame(sample);
      const deltas = stamps.slice(1).map((time,i)=>time-stamps[i]).sort((a,b)=>a-b);
      const q = p => deltas[Math.min(deltas.length-1,Math.floor(p*deltas.length))];
      resolve({
        sampleMs:now-start, frames:deltas.length, fps:deltas.length * 1000 / (now-start),
        median:q(.5), p95:q(.95), worst:deltas.at(-1)
      });
    }
    requestAnimationFrame(sample);
  }));
}

for (const touch of [false,true]) test(`native real-time frame cadence with three running lines in both themes at ${touch ? '390×844' : '1440×900'}`, {timeout:28_000}, async t => {
  const env = await setup(t,touch); // Never install Playwright Clock in a native cadence sample.
  const {page,viewport} = env;
  await start(env,'zen');
  await connect(env,'m1','ben-thanh','thao-dien');
  await connect(env,'m2','thao-dien','ben-xe-suoi-tien');
  await connect(env,'m3','ben-thanh','thao-dien');
  for (const mode of ['day','night']) {
    await theme(env,mode);
    const before = await page.locator('#game-map').evaluate(canvas=>canvas.toDataURL());
    const cadence = await realFrameCadence(page);
    const after = await page.locator('#game-map').evaluate(canvas=>canvas.toDataURL());
    assert.notEqual(after,before,'the Canvas actually advances while RAF is sampled');
    assert(cadence.sampleMs >= 3000);
    t.diagnostic(`${viewport.width}x${viewport.height} ${mode} native RAF ${JSON.stringify(cadence)}`);
    // Generous CI floor; the measured fps/median/p95 are reported, not implied by the budget.
    assert(cadence.fps >= 40 && cadence.median <= 26 && cadence.p95 <= 50,'usable cloud Chromium cadence ('+JSON.stringify(cadence)+')');
  }
  await checkBoard(env);
  assert.deepEqual(env.external,[]);
});

test('octilinear route family stays parallel and keeps the same modeled river crossing', async () => {
  const {layoutTracks,pointAt} = await import('../game/track.mjs');
  const {RIVER,pointInPolygon,riverCrossings} = await import('../game/world.mjs');
  const toWorld = p=>({x:p.x/1000,y:p.y/1000});
  const a={x:320,y:610}, b={x:680,y:300};
  assert.equal(riverCrossings(toWorld(a),toWorld(b)),1);
  const offsets=[-6,0,6];
  const tracks=layoutTracks(a,b,offsets,toWorld,1,[{x:430,y:520}],16);
  assert.equal(tracks.length,3);
  const [left,center,right]=tracks;
  assert(left.points.length>=center.points.length && center.points.length===right.points.length);
  for (let i=0;i<center.points.length;i++) {
    assert(Math.abs((left.points[i].x+right.points[i].x)/2-center.points[i].x)<1e-7);
    assert(Math.abs((left.points[i].y+right.points[i].y)/2-center.points[i].y)<1e-7);
  }
  assert(Math.hypot(left.points[0].x-right.points[0].x,left.points[0].y-right.points[0].y)>0.5,'parallel tracks do not fully coincide');
  for(const track of tracks){
    const route=track.points.map(toWorld);
    let wet=0;
    for(let i=1;i<route.length;i++){
      wet+=riverCrossings(route[i-1],route[i]);
      if(i>1&&pointInPolygon(route[i-1],RIVER)) wet--;
    }
    assert.equal(wet,1);
    assert.deepEqual(pointAt(track,0),track.points[0]);
    const last=track.points.at(-1), at=pointAt(track,1);
    assert(Math.hypot(last.x-at.x,last.y-at.y)<1e-7);
  }
});

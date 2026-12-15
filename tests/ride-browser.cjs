/*
 * Independent browser verification of the optional four-stop prototype.
 * Run with the repo root in METRO_QA_ROOT, Playwright available to Node:
 *   node --test ride-browser.cjs
 * Environment: CHROMIUM_BIN, METRO_ENGINE=webkit|firefox.
 */
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { chromium, webkit, firefox } = require('playwright');
const engineName = process.env.METRO_ENGINE || process.env.BROWSER_ENGINE || 'chromium';

const root = resolve(process.env.METRO_QA_ROOT || resolve(__dirname, '..'));
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.geojson': 'application/geo+json',
  '.svg': 'image/svg+xml', '.png': 'image/png',
};
const metro1Selector = '.project-item[data-project="H.1a"]';
let browser, server, origin;
let responseCacheFixture = null;
const localTile = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

before(async () => {
  server = createServer(async (req, res) => {
    try {
      const address = new URL(req.url, 'http://127.0.0.1');
      const pathname = address.pathname;
      if (responseCacheFixture && pathname.startsWith('/qa-tile/')) {
        res.writeHead(200, { 'Content-Type': 'image/gif' }).end(localTile);
        return;
      }
      const file = resolve(root, pathname === '/' ? 'index.html' : '.' + pathname);
      assert(file.startsWith(root + sep));
      let contents = await readFile(file);
      const headers = { 'Content-Type': types[extname(file)] || 'application/octet-stream' };
      if (responseCacheFixture && pathname === '/assets/app.js') {
        // Keep normal browser caching enabled: no Playwright request routing in these cases.
        contents = Buffer.from(contents.toString().replaceAll('https://server.arcgisonline.com', origin + '/qa-tile'));
      }
      if (responseCacheFixture && pathname === '/assets/' + responseCacheFixture.asset) {
        responseCacheFixture.hits.push(address.searchParams);
        if (!address.searchParams.has('retry')) {
          res.writeHead(200, { ...headers, 'Cache-Control': 'public, max-age=3600' }).end();
          return;
        }
      }
      res.writeHead(200, headers).end(contents);
    } catch { res.writeHead(404).end(); }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
  const engine = { chromium, webkit, firefox }[engineName];
  assert(engine, 'supported METRO_ENGINE selector');
  browser = await engine.launch(engine === chromium && process.env.CHROMIUM_BIN
    ? { executablePath: process.env.CHROMIUM_BIN }
    : {});
});

after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
});

async function fixture(t, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'no-preference',
    ...options,
  });
  t.after(() => context.close());
  await context.route('https://server.arcgisonline.com/**', route => route.fulfill({ status: 204 }));
  const page = await context.newPage();
  const errors = [], requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => requests.push(request.url()));
  page.setDefaultTimeout(5000);
  await page.goto(origin);
  await page.locator('#loading').waitFor({ state: 'hidden' });
  return { page, errors, requests };
}

const rideBy = page => page.getByRole('region', { name: 'Mô phỏng Metro 1', exact: true });
const button = (where, name) => where.getByRole('button', { name, exact: true });
const next = ride => button(ride, 'Ga sau');
const previous = ride => button(ride, 'Ga trước');
const play = ride => button(ride, 'Chạy mô phỏng');
const pause = ride => button(ride, 'Tạm dừng');
const close = ride => button(ride, 'Đóng mô phỏng');
const scene = ride => ride.locator('#metro-ride-scene');
const tourProfile = async page => page.evaluate(() => {
  const { lat, lng } = map.getCenter();
  return [document.location.hash, map.getZoom(), lat, lng];
});

async function entry(page) {
  const toggle = page.locator('#panelToggle');
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
  const route = page.locator(metro1Selector);
  const launch = button(route, 'Đi thử Metro 1');
  if (!(await launch.isVisible())) await route.locator('summary').first().click();
  await launch.waitFor();
  return launch;
}

async function openRide(page, activation = 'click') {
  const launch = await entry(page);
  await (activation === 'keyboard' ? launch.press('Enter') : launch.click());
  const ride = rideBy(page);
  await ride.waitFor();
  return { ride, launch };
}

async function assertCurrent(ride, code, label) {
  const current = ride.locator('[aria-current="step"]');
  assert.equal(await current.count(), 1, 'one active station');
  assert.match(await current.innerText(), label, code);
}

test('candidate leaves the map alone until users explicitly start the optional tour', async t => {
  const { page, errors, requests } = await fixture(t);
  assert.equal(await rideBy(page).count(), 0, 'non-open tour must be absent from accessibility tree');
  assert(!requests.some(url => /(?:metro-ride|\/ride\/)(?:[^/]*\.(?:js|css|svg)|)/i.test(url)), 'initial map has no ride requests');
  const cam = await tourProfile(page);
  const { ride, launch } = await openRide(page, 'keyboard');
  assert.match(await ride.innerText(), /không phải (?:vị trí tàu|dữ liệu) (?:trực tiếp|thật)|không theo dõi tàu trực tiếp/i);
  assert(await ride.evaluate(el => el.contains(document.activeElement)), 'click entry transfers focus to meaningful ride control');
  assert.equal(await play(ride).isVisible(), true);
  assert.equal(await pause(ride).count(), 0, 'no first-run autoplay');
  await assertCurrent(ride, 'L101', /Bến Thành/);
  assert.equal(await previous(ride).isDisabled(), true);
  await next(ride).press('Enter');
  await assertCurrent(ride, 'L102', /Nhà hát Thành phố/i);
  await next(ride).press('Enter');
  await assertCurrent(ride, 'L103', /Ba Son/i);
  assert.match(await ride.innerText(), /Ga tiếp theo: Văn Thánh/i);
  assert.deepEqual(await tourProfile(page), cam, 'keyboarding through the tour does not change the map camera or shared URL');
  await close(ride).press('Enter');
  assert.equal(await rideBy(page).count(), 0);
  assert.equal(await launch.evaluate(el => el === document.activeElement), true, 'desktop close returns to exact launch button');
  assert.deepEqual(await tourProfile(page), cam);
  assert.deepEqual(errors, []);
});

test('normal motion play/pause and forward stops stay within the four-station preview', async t => {
  const { page, errors } = await fixture(t);
  const { ride } = await openRide(page);
  await play(ride).click();
  await pause(ride).waitFor();
  await pause(ride).click();
  await ride.getByRole("button", { name: /^(Tiếp tục|Chạy mô phỏng)$/ }).waitFor();
  const status = await ride.getByRole('status').allTextContents();
  await page.waitForTimeout(250); // Retired frame must never update discrete announcements.
  assert.deepEqual(await ride.getByRole('status').allTextContents(), status);
  const lastStation = ride.getByRole('button', { name: /Văn Thánh/i });
  await lastStation.click();
  await assertCurrent(ride, 'L104', /Văn Thánh/i);
  assert(await next(ride).isDisabled());
  assert.match(await ride.innerText(), /(?:kết thúc|cuối) (?:đoạn|bản) mô phỏng/i);
  assert(!/\b(?:ETA|lịch chạy thật|vị trí hiện tại của tàu)\b/.test(await ride.innerText()), 'no operational prediction');
  await previous(ride).click();
  await assertCurrent(ride, 'L103', /Ba Son/i);
  assert.deepEqual(errors, []);
});

for (const [width, height] of [[320,568], [390,844], [568,320], [768,640]]) {
  test('reduced motion and responsive geometry at ' + width + 'x' + height, async t => {
    const { page, errors } = await fixture(t, {
      viewport: { width, height }, reducedMotion: 'reduce',
      hasTouch: true,
    });
    const cam = await tourProfile(page);
    const { ride } = await openRide(page);
    assert.equal(await play(ride).count(), 0, 'reduce setting uses station steps');
    const cutaway = await scene(ride).boundingBox();
    assert((cutaway?.height ?? 0) >= 60, 'short and narrow screens keep an actual scene to scroll to');
    const geometry = await ride.evaluate(el => {
      const r = el.getBoundingClientRect();
      return { x:r.x, y:r.y, end:r.right, bottom:r.bottom,
        width:innerWidth, height:innerHeight,
        viewportScroll:document.documentElement.scrollWidth,
        controls:[...el.querySelectorAll('button:not([hidden])')].map(b => {
          const r = b.getBoundingClientRect(); return [b.textContent.trim(),r.width,r.height];
        }) };
    });
    assert(geometry.x >= -1 && geometry.end <= width + 1, JSON.stringify(geometry));
    assert(geometry.viewportScroll <= width + 1, 'avoid page-wide horizontal overflow');
    for (const [label,w,h] of geometry.controls) {
      if (w && h) assert(w >= 44 && h >= 44, JSON.stringify({label,w,h}));
    }
    await next(ride).click();
    await assertCurrent(ride, 'L102', /Nhà hát Thành phố/i);
    await next(ride).click();
    await assertCurrent(ride, 'L103', /Ba Son/i);
    await next(ride).click();
    await assertCurrent(ride, 'L104', /Văn Thánh/i);
    await close(ride).click();
    assert.equal(await rideBy(page).count(), 0);
    assert.deepEqual(await tourProfile(page), cam);
    assert.deepEqual(errors, []);
  });
}

test('non-operating peers cannot launch an implied real ride', async t => {
  const { page, errors } = await fixture(t);
  const plannedRoute = page.locator('.project-item[data-project="H.2a1"]');
  await plannedRoute.locator('summary').first().click();
  assert.equal(await button(plannedRoute, 'Đi thử Metro 1').count(), 0);
  assert(!/Chạy mô phỏng/.test(await plannedRoute.innerText()));
  assert.deepEqual(errors, []);
});

for (const [asset, status, contentType] of [
  ['metro-ride.css', 404, 'text/css'],
  ['metro-ride.css', 200, 'text/css'],
  ['metro-ride-ui.js', 200, 'text/javascript'],
]) {
  test(asset + ' ' + status + ' empty fails softly and retries once without map reload', async t => {
    const { page, errors, requests } = await fixture(t, { reducedMotion: 'reduce' });
    const launch = await entry(page);
    let calls = 0;
    await page.route('**/' + asset + '*', async route => {
      calls += 1;
      if (calls === 1) await route.fulfill({ status, contentType, body:'' });
      else await route.continue();
    });
    const cam = await tourProfile(page);
    await launch.press('Enter');
    await page.getByText('Chưa mở được mô phỏng. Bấm lại để thử.', { exact: true }).waitFor();
    assert.equal(await launch.getAttribute('aria-disabled'), null);
    assert.equal(await rideBy(page).count(), 0);
    assert.equal(await page.locator('#projectSearch').isEnabled(), true);
    assert.deepEqual(await tourProfile(page), cam);
    await launch.press('Enter');
    await rideBy(page).waitFor();
    assert.equal(await rideBy(page).count(), 1);
    assert.equal(calls, 2);
    assert.equal(requests.filter(url => /\/data\/metro-network-bundle/.test(url)).length, 1);
    assert.deepEqual(await tourProfile(page),cam);
    assert.deepEqual(errors, []);
  });
}

test('late optional load does not steal focus after user moves to search', async t => {
  const { page, errors } = await fixture(t, { reducedMotion: 'reduce' });
  const launch = await entry(page);
  let release, noticed;
  const pending = new Promise(resolve => { release = resolve; });
  const seen = new Promise(resolve => { noticed = resolve; });
  t.after(release);
  await page.route('**/metro-ride-ui.js*', async route => {
    noticed();
    await pending;
    await route.continue();
  });
  await launch.press('Enter');
  await seen;
  assert.equal(await launch.getAttribute('aria-disabled'), 'true');
  await page.getByText('Đang tải mô phỏng…', { exact: true }).waitFor();
  const search = page.locator('#projectSearch');
  await search.focus();
  await search.fill('Ba Son');
  await page.getByRole('option').first().waitFor();
  release();
  await page.waitForFunction(() => !document.querySelector('[data-metro-ride-trigger]')?.hasAttribute('aria-disabled'));
  assert(await search.evaluate(el => el === document.activeElement));
  assert(await page.getByRole('option').first().isVisible());
  assert.equal(await rideBy(page).count(), 0);
  // New explicit attempt should still open using the cached successful assets.
  await search.press('Escape');
  await launch.press('Enter');
  await rideBy(page).waitFor();
  assert.deepEqual(errors, []);
});

test('mobile drawer and ride are mutually exclusive; focus does not fall to body', async t => {
  const { page, errors } = await fixture(t, {
    viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce',
  });
  const { launch, ride } = await openRide(page);
  const sidebar = page.locator('#sidebar');
  assert.equal(await sidebar.getAttribute('inert'), '', 'hidden drawer not keyboard reachable');
  await close(ride).press('Enter');
  assert.equal(await sidebar.getAttribute('inert'), null);
  assert(await launch.evaluate(el => el === document.activeElement), 'mobile intentional close restores exact launcher');
  await launch.press('Enter');
  await ride.waitFor();
  const drawer = page.locator('#panelToggle');
  await drawer.click();
  assert.equal(await sidebar.getAttribute('inert'), null);
  assert.equal(await rideBy(page).count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'projectSearch');
  assert.deepEqual(errors, []);
});

test('resize and wide phone rotation keep the focused ride control visible; close restores opener', async t => {
  const { page, errors } = await fixture(t, { reducedMotion: 'reduce' });
  const { ride, launch } = await openRide(page);
  assert.equal(await page.locator('#sidebar').getAttribute('inert'), null);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.getElementById('sidebar').hasAttribute('inert'));
  assert(await ride.isVisible());
  const overlap = await page.evaluate(() => {
    const a = document.querySelector('#metro-ride').getBoundingClientRect();
    const b = document.querySelector('#sidebar').getBoundingClientRect();
    return Math.min(a.right,b.right)-Math.max(a.left,b.left) > 0 &&
      Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top) > 0 &&
      !document.querySelector('#sidebar').hasAttribute('inert');
  });
  assert.equal(overlap, false);

  // Some short landscape phone viewports cross the app's desktop breakpoint.
  // Use actual hit-testing, not CSS visibility alone, to catch a clipped focus.
  await next(ride).press('Enter');
  await assertCurrent(ride,'L102',/Nhà hát Thành phố/i);
  for (const [width,height] of [[844,390],[932,430]]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(({width,height}) =>
      innerWidth===width && innerHeight===height, {width,height});
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const focused = await page.evaluate(() => {
      const control=document.activeElement;
      const r=control.getBoundingClientRect();
      return {
        action:control.dataset.rideAction,
        at:[Math.round(r.x),Math.round(r.y)],
        hit:control.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
      };
    });
    assert.equal(focused.action,'next',JSON.stringify({width,height,focused}));
    assert(focused.hit,JSON.stringify({width,height,focused}));
    await assertCurrent(ride,'L102',/Nhà hát Thành phố/i);
  }
  await close(ride).press('Enter');
  const sidebar = page.locator('#sidebar');
  assert.equal(await sidebar.getAttribute('inert'), null);
  assert(await launch.evaluate(el => el === document.activeElement));
  assert.deepEqual(errors, []);
});

test('runtime reduce-motion switch snaps to a station, hands off focus, and does not resume', async t => {
  const { page, errors } = await fixture(t);
  const { ride } = await openRide(page, 'keyboard');
  await play(ride).press('Enter');
  const clocked = ride.locator('[data-ride-action=play]');
  await pause(ride).waitFor();
  assert(await clocked.evaluate(el => el === document.activeElement));
  await page.evaluate(() => {
    const watch = window.matchMedia('(prefers-reduced-motion: reduce)');
    window.__qaMotion = {start:watch.matches, events:[],watch};
    watch.addEventListener('change', e => window.__qaMotion.events.push(e.matches));
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  try { await clocked.waitFor({ state: 'hidden', timeout: 2500 }); }
  catch (error) {
    const diag = await page.evaluate(() => ({
      start: window.__qaMotion.start, events:window.__qaMotion.events,
      watched: window.__qaMotion.watch.matches,
      fresh: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      play:document.querySelector('[data-ride-action=play]').outerHTML,
      grid:getComputedStyle(document.querySelector('.metro-ride__controls')).gridTemplateColumns,
    }));
    throw new Error(JSON.stringify(diag), {cause:error});
  }
  assert.equal(await ride.locator('[aria-current="step"]').count(), 1);
  assert(await next(ride).evaluate(el => el === document.activeElement));
  const idle = await ride.locator('[aria-current="step"]').getAttribute('data-ride-station');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await clocked.waitFor();
  await page.waitForTimeout(250);
  assert.equal(await pause(ride).count(), 0);
  assert.equal(await ride.locator('[aria-current="step"]').getAttribute('data-ride-station'), idle);
  assert.deepEqual(errors, []);
});

test('controlled document visibility loss preserves mid-leg position and does not autoplay on return', async t => {
  const { page, errors } = await fixture(t);
  const { ride } = await openRide(page);
  const svgTrain = ride.locator('[data-metro-ride-scene-train]');
  const initial = await svgTrain.getAttribute('transform');
  await play(ride).click();
  await page.waitForFunction(value => document.querySelector('[data-metro-ride-scene-train]').getAttribute('transform') !== value, initial);
  await page.evaluate(() => {
    // Controlled event covers app logic; not a physical OS/tab suspension assertion.
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => window.__metroQaHidden });
    window.__metroQaHidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await ride.getByRole('button', { name: 'Tiếp tục', exact: true }).waitFor();
  const held = await svgTrain.getAttribute('transform');
  await page.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(350);
  assert.equal(await svgTrain.getAttribute('transform'), held);
  await ride.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  await page.waitForFunction(value => document.querySelector('[data-metro-ride-scene-train]').getAttribute('transform') !== value, held);
  assert.deepEqual(errors, []);
});

test('light and dark forced colors retain focused, selected and hovered controls', {
  skip: engineName !== 'chromium' ? 'forced-colors tested in Chromium' : false,
}, async t => {
  function contrast(foreground, background, canvas) {
    const rgba = color => color.match(/\d+(?:\.\d+)?/g).map(Number);
    const over = ([r,g,b,alpha=1], under) => [r,g,b].map((c,i)=>c*alpha+under[i]*(1-alpha));
    const luma = rgb => rgb.map(c=>c/255).map(c=>c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4)
      .reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);
    const bg=over(rgba(background),rgba(canvas));
    const fg=over(rgba(foreground),bg);
    const values=[luma(fg),luma(bg)].sort((a,b)=>b-a);
    return (values[0]+.05)/(values[1]+.05);
  }

  const problems=[];
  for (const colorScheme of ['light','dark']) {
    const { page, errors } = await fixture(t, {
      viewport: { width: 390, height: 844 },
      reducedMotion: 'no-preference', forcedColors: 'active', colorScheme,
    });
    const { ride } = await openRide(page, 'keyboard');
    await next(ride).press('Enter');
    await assertCurrent(ride, 'L102', /Nhà hát Thành phố/i);
    const focus = await next(ride).evaluate(el => {
      const style=getComputedStyle(el);
      return { width:parseFloat(style.outlineWidth), type:style.outlineStyle };
    });
    const playButton=button(ride,'Tiếp tục');
    await playButton.hover();
    const observed = await ride.evaluate(el => {
      const current=el.querySelector('[aria-current="step"]');
      const selected = getComputedStyle(current);
      const secondary = getComputedStyle(current.querySelector('small'));
      const other = getComputedStyle(el.querySelector('[data-ride-station=L103]'));
      const play = getComputedStyle(el.querySelector('[data-ride-action=play]'));
      return { selected: selected.backgroundColor, idle:other.backgroundColor,
        selectedText:selected.color, secondary:secondary.color,
        hover:[play.color,play.backgroundColor,getComputedStyle(el).backgroundColor] };
    });
    assert.notEqual(observed.selected, observed.idle, colorScheme);
    assert(focus.width >=2 && focus.type !== 'none', colorScheme);
    const hoverContrast=contrast(...observed.hover);
    if(observed.selectedText!==observed.secondary || observed.hover[0]!==observed.selectedText ||
      observed.hover[1]!==observed.selected || hoverContrast<4.5) {
      problems.push({ colorScheme, observed, hoverContrast:Number(hoverContrast.toFixed(2)) });
    }
    assert.deepEqual(errors, []);
  }
  assert.deepEqual(problems, [], 'selected secondary text and hovered primary use readable system colors');
});

for (const [width,height] of [[320,568],[390,844],[568,320],[768,640],[1024,768]]) {
  test('fold exposes cursor without resetting camera or station at ' + width + 'x' + height, async t => {
    const { page, errors } = await fixture(t, { viewport:{width,height}, hasTouch:width<=760, reducedMotion:'reduce' });
    const { ride } = await openRide(page);
    const cam = await tourProfile(page);
    for (let i=0;i<2;i++) await next(ride).click();
    await assertCurrent(ride, 'L103', /Ba Son/i);
    const fold = button(ride,'Thu gọn mô phỏng');
    await fold.press('Enter');
    const expand = button(ride,'Mở rộng mô phỏng');
    assert.equal(await expand.getAttribute('aria-expanded'),'false');
    assert(await expand.evaluate(el => el === document.activeElement));
    assert.equal(await next(ride).count(),0, 'hidden details removed from accessibility tree');
    assert.match(await ride.locator('[data-ride-compact]').innerText(), /3\/4.*Ba Son/i);
    const measured = await page.evaluate(() => {
      const dock = document.querySelector('#metro-ride').getBoundingClientRect();
      const attribution = document.querySelector('.leaflet-control-attribution').getBoundingClientRect();
      const marker = document.querySelector('[data-metro-ride-map-train]')?.getBoundingClientRect();
      const b = marker ? document.elementFromPoint(marker.x+marker.width/2,marker.y+marker.height/2) : null;
      return {
        behindDock: Boolean(b?.closest('#metro-ride,#sidebar')),
        mapHit: Boolean(b?.closest('#map')),
        overlap: Math.min(dock.bottom,attribution.bottom)-Math.max(dock.top,attribution.top),
      };
    });
    assert(!measured.behindDock && measured.mapHit, JSON.stringify(measured));
    assert(measured.overlap <= 1, JSON.stringify(measured));
    assert.deepEqual(await tourProfile(page),cam);
    await expand.press('Enter');
    assert(await fold.evaluate(el => el === document.activeElement));
    await assertCurrent(ride, 'L103', /Ba Son/i);
    assert.deepEqual(await tourProfile(page),cam);
    assert.deepEqual(errors,[]);
  });
}

test('hiding H.1a from the map suppresses only its decorative cursor; showing restores current station', async t => {
  const { page, errors } = await fixture(t, { reducedMotion:'reduce' });
  const { ride } = await openRide(page);
  await next(ride).click();
  await next(ride).click();
  await assertCurrent(ride, 'L103', /Ba Son/i);
  const toggle = page.locator(metro1Selector).getByRole('checkbox');
  const mapTrain=page.locator('[data-metro-ride-map-train]');
  await mapTrain.waitFor();
  await toggle.click();
  await mapTrain.waitFor({state:'detached'});
  assert.match(await ride.innerText(),/Tuyến đang ẩn trên bản đồ/);
  assert.equal(await showFour(ride).count(),0);
  await assertCurrent(ride, 'L103', /Ba Son/i);
  await toggle.click();
  await mapTrain.waitFor();
  await assertCurrent(ride, 'L103', /Ba Son/i);
  assert.equal(await ride.getByText('Tuyến đang ẩn trên bản đồ.',{exact:true}).count(),0);
  assert.deepEqual(errors,[]);
});

test('invalid simulated path data is fail-soft; scene and manual stops still work', async t => {
  const context=await browser.newContext({reducedMotion:'reduce'});
  t.after(()=>context.close());
  await context.route('https://server.arcgisonline.com/**',r=>r.fulfill({status:204}));
  let bundled=0;
  await context.route('**/data/metro-network-bundle.geojson*',async route=>{
    const response=await route.fetch();
    const data=await response.json();
    const feature=data.features.find(f=>f.properties.project_code==='H.1a' && ['LineString','MultiLineString'].includes(f.geometry.type));
    assert(feature, 'baseline contains H.1a line');
    // Good GeoJSON, deliberately unsnappable: tests only the optional mode's fallback.
    feature.geometry={type:'LineString',coordinates:[[105.2,10.0],[105.19,10.01]]};
    bundled+=1;
    await route.fulfill({response,json:data});
  });
  const page=await context.newPage();const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin);
  await page.locator('#loading').waitFor({state:'hidden'});
  const { ride }=await openRide(page);
  assert.match(await ride.innerText(),/Không có đường chạy trên bản đồ/);
  assert.equal(await showFour(ride).count(),0);
  assert.equal(await page.locator('[data-metro-ride-map-train]').count(),0);
  assert.equal(await ride.locator('[data-metro-ride-scene-train]').count(),1);
  await next(ride).click();
  await assertCurrent(ride,'L102',/Nhà hát Thành phố/i);
  assert.equal(bundled,1);
  assert.deepEqual(errors,[]);
});

test('same-document hash Back hides map fit without dropping or stealing focus', async t => {
  const { page, errors }=await fixture(t,{reducedMotion:'reduce'});
  const { ride }=await openRide(page);
  await next(ride).click();
  const original=page.url();
  await page.evaluate(url=>{
    const hidden=new URL(url),params=new URLSearchParams(hidden.hash.slice(1));
    params.set('hide','H.1a');
    hidden.hash=params.toString();
    history.replaceState(history.state,'',hidden);
    history.pushState(history.state,'',url);
  },original);
  const fit=ride.getByRole('button',{name:'Xem 4 ga trên bản đồ',exact:true});
  await fit.focus();
  await page.evaluate(()=>history.back());
  await ride.getByText('Tuyến đang ẩn trên bản đồ.', { exact:true }).waitFor();
  assert.equal(await page.locator('[data-metro-ride-map-train]').count(),0);
  assert( !(await fit.count()),'unavailable fit leaves accessibility tree');
  assert(await ride.locator('[data-ride-action=fold]').evaluate(el=>el===document.activeElement),
    'focus stays in ride if Back hides its focused map tool');
  assert(!/(?:ride|metro-ride|L102)/.test(new URL(page.url()).hash));
  await page.evaluate(()=>history.forward());
  await page.waitForURL(original);
  await page.locator('[data-metro-ride-map-train]').waitFor();
  await assertCurrent(ride,'L102',/Nhà hát Thành phố/i);
  const search=page.locator('#projectSearch');
  await search.focus();
  await page.evaluate(()=>history.back());
  await ride.getByText('Tuyến đang ẩn trên bản đồ.', { exact:true }).waitFor();
  assert(await search.evaluate(el=>el===document.activeElement),
    'same transition must not steal unrelated focus from outside ride');
  assert.deepEqual(errors,[]);
});

test('full simulated run announces only station arrivals and transitions above ground without fake scale', { timeout:26000 }, async t => {
  const { page, errors }=await fixture(t);
  const { ride }=await openRide(page);
  const playControl=ride.locator('[data-ride-action=play]');
  await ride.evaluate(el=>{
    const status=el.querySelector('[data-ride-status]');
    const scene=el.querySelector('#metro-ride-scene');
    const train=scene.querySelector('[data-metro-ride-scene-train]');
    const play=el.querySelector('[data-ride-action=play]');
    window.__metroQaTimeline={status:[status.textContent], play:[play.textContent], levels:[scene.dataset.level], minAlpha:1, transforms:0};
    const remember = arr => value => { if(arr.at(-1)!==value) arr.push(value); };
    const addStatus=remember(window.__metroQaTimeline.status),addPlay=remember(window.__metroQaTimeline.play),addLevel=remember(window.__metroQaTimeline.levels);
    new MutationObserver(()=>addStatus(status.textContent)).observe(status,{childList:true,characterData:true,subtree:true});
    new MutationObserver(()=>addPlay(play.textContent)).observe(play,{childList:true,characterData:true,subtree:true});
    new MutationObserver(()=>addLevel(scene.dataset.level)).observe(scene,{attributes:true,attributeFilter:['data-level']});
    new MutationObserver(entries=>{
      for(const e of entries) {
        if(e.attributeName==='opacity') window.__metroQaTimeline.minAlpha=Math.min(window.__metroQaTimeline.minAlpha,Number(train.getAttribute('opacity')));
        else window.__metroQaTimeline.transforms+=1;
      }
    }).observe(train,{attributes:true,attributeFilter:['opacity','transform']});
  });
  const cam=await tourProfile(page);
  await playControl.press('Enter');
  const replay=button(ride,'Chạy lại');
  const illustration=ride.locator('[data-metro-ride-scene-train]');
  await page.waitForFunction(() =>
    Number(document.querySelector('[data-metro-ride-scene-train]').getAttribute('opacity')) < 0.18,
    null,{timeout:19000});
  await playControl.press('Enter');
  assert.equal(await playControl.innerText(),'Tiếp tục');
  assert(Number(await illustration.getAttribute('opacity')) >= .65,'paused cutaway keeps the train visible');
  await playControl.press('Enter');
  await replay.waitFor({timeout:12000});
  await assertCurrent(ride,'L104',/Văn Thánh/i);
  const timeline=await page.evaluate(()=>window.__metroQaTimeline);
  assert.deepEqual(timeline.status.filter(Boolean).map(s=>s.match(/Ga ([1-4])\/4/)?.[1]),['1','2','3','4']);
  assert.deepEqual(timeline.levels,['underground','elevated']);
  assert.match(timeline.status.at(-1),/Kết thúc đoạn mô phỏng/);
  assert.deepEqual(timeline.play,['Chạy mô phỏng','Tạm dừng','Tiếp tục','Tạm dừng','Chạy lại']);
  assert(timeline.transforms>25,'continuous movement while opted in');
  assert(timeline.minAlpha<.15,'transition fades between schematic levels');
  assert.deepEqual(await tourProfile(page),cam);
  await replay.press('Enter');
  await pause(ride).waitFor();
  const reset=await ride.locator('[data-ride-position]').textContent();
  assert.match(reset,/Ga 1\/4|Bến Thành → Nhà hát Thành phố/i);
  await close(ride).press('Enter');
  assert.equal(await page.locator('[data-metro-ride-map-train]').count(),0);
  assert.deepEqual(errors,[]);
});

test('Escape cancels pending mobile open even when the same launcher is later refocused', async t => {
  const { page, errors }=await fixture(t,{viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
  const launch=await entry(page);
  let release, incoming;
  const pending=new Promise(resolve=>{release=resolve});
  const seen=new Promise(resolve=>{incoming=resolve});
  t.after(release);
  const match='**/metro-ride.css*';
  await page.route(match,async route=>{incoming();await pending;await route.continue()});
  await launch.press('Enter');
  await seen;
  assert.equal(await launch.getAttribute('aria-disabled'),'true');
  await page.getByText('Đang tải mô phỏng…',{exact:true}).waitFor();
  await launch.press('Escape');
  const sidebar=page.locator('#sidebar');
  assert.equal(await sidebar.getAttribute('inert'),'');
  assert.equal(await page.locator('[data-metro-ride-trigger]').getAttribute('aria-disabled'),null,'can consciously retry');
  await page.locator('#panelToggle').press('Enter');
  await launch.focus();
  assert(await launch.evaluate(el=>el===document.activeElement));
  const settled = page.waitForResponse(r=>/\/metro-ride\.css(?:\?|$)/.test(r.url()));
  release();
  const response=await settled;
  await response.finished();
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.equal(await rideBy(page).count(),0,'explicit second launch still required');
  assert(await launch.evaluate(el=>el===document.activeElement));
  await launch.press('Enter');
  await rideBy(page).waitFor();
  assert.deepEqual(errors,[]);
});

const showFour = ride => button(ride,'Xem 4 ga trên bản đồ');

for (const [width,height,touch] of [[390,844,true],[568,320,true],[768,640,false],[1440,900,false]]) {
  test('only explicit four-stop fit changes camera; pins remain exposed at ' + width + 'x' + height, async t => {
    const { page, errors }=await fixture(t,{viewport:{width,height},hasTouch:touch,reducedMotion:'reduce'});
    const cam=await tourProfile(page);
    const { ride }=await openRide(page);
    await next(ride).click();
    await next(ride).click();
    await assertCurrent(ride,'L103',/Ba Son/i);
    assert.deepEqual(await tourProfile(page),cam);
    if(touch) await showFour(ride).tap();
    else await showFour(ride).press('Enter');
    const expand=button(ride,'Mở rộng mô phỏng');
    assert(await expand.evaluate(el=>el===document.activeElement));
    await page.waitForFunction((hash)=>location.hash!==hash,cam[0]);
    const result=await page.evaluate(()=>{
      const codes=['L101','L102','L103','L104'];
      const hits=codes.map(code=>{
        const point=stationsData.features.find(f=>f.properties.project_code==='H.1a' && f.properties.station_code===code);
        const [lng,lat]=point.geometry.coordinates;
        const {x,y}=map.latLngToContainerPoint([lat,lng]);
        const hit=document.elementFromPoint(x,y);
        return {code,x,y,map:Boolean(hit?.closest('#map')),covered:Boolean(hit?.closest('#metro-ride,#sidebar,#basemapNotice,.leaflet-control'))};
      });
      return {zoom:map.getZoom(),hits};
    });
    assert(result.zoom<=14);
    assert(result.hits.every(h=>h.map&&!h.covered),JSON.stringify(result));
    const after=await tourProfile(page);
    function withoutCamera(hash) {
      const params=new URLSearchParams(hash.slice(1));
      for(const k of ['z','lat','lng']) params.delete(k);
      return params.toString();
    }
    assert.equal(withoutCamera(after[0]),withoutCamera(cam[0]));
    await expand.press('Enter');
    await assertCurrent(ride,'L103',/Ba Son/i);
    await close(ride).press('Enter');
    assert.deepEqual(await tourProfile(page),after,'explicit user viewport fits retain after intentional close');
    assert.deepEqual(errors,[]);
  });
}

test('four-stop fit yields to an open station popup and retries after the popup closes', async t => {
  const { page, errors }=await fixture(t,{reducedMotion:'reduce'});
  const { ride }=await openRide(page);
  const search=page.locator('#projectSearch');
  await search.fill('Ga Ba Son');
  await page.getByRole('option').first().waitFor();
  await search.press('Enter');
  await page.locator('.leaflet-popup').waitFor();
  await page.waitForTimeout(250); // Wait for the normal map URL debounce, not the ride.
  const cam=await tourProfile(page);
  await showFour(ride).press('Enter');
  await ride.getByText(/Bấm vào vùng trống trên bản đồ.*rồi thử lại/i).first().waitFor();
  assert.equal(await ride.locator('[data-ride-action=fold]').getAttribute('aria-expanded'),'true');
  assert(await page.locator('.leaflet-popup').isVisible());
  assert.deepEqual(await tourProfile(page),cam);
  const mapPoint = { x: 930, y: 720 };
  assert(await page.evaluate(({x,y}) => {
    const hit = document.elementFromPoint(x,y);
    return hit?.closest('#map') && !hit.closest('.leaflet-control,.leaflet-popup,#metro-ride');
  }, mapPoint), 'retry instructions name a physically reachable empty area');
  await page.mouse.click(mapPoint.x,mapPoint.y);
  await page.locator('.leaflet-popup').waitFor({state:'hidden'});
  await showFour(ride).press('Enter');
  await button(ride,'Mở rộng mô phỏng').waitFor();
  assert.deepEqual(errors,[]);
});

test('too-short viewport explains failed optional fit without moving the camera or hiding controls', async t => {
  const { page, errors }=await fixture(t,{
    viewport:{width:568,height:230},reducedMotion:'reduce',hasTouch:true,
  });
  const { ride }=await openRide(page);
  const cam=await tourProfile(page);
  const fit=showFour(ride);
  await fit.press('Enter');
  await ride.getByText('Không đủ chỗ để định vị bốn ga. Bạn vẫn có thể di chuyển bản đồ bằng tay.',{exact:true}).first().waitFor();
  assert(await fit.evaluate(el=>el===document.activeElement));
  assert.equal(await ride.locator('[data-ride-action=fold]').getAttribute('aria-expanded'),'true');
  assert.deepEqual(await tourProfile(page),cam);
  assert.deepEqual(errors,[]);
});

for (const asset of ['metro-ride.css','metro-ride-ui.js']) {
  test('cacheable 200-empty ' + asset + ' recovers using same release and a fresh retry query', async t => {
    assert.equal(responseCacheFixture,null);
    const cacheCase={asset,hits:[]};
    responseCacheFixture=cacheCase;
    const context=await browser.newContext({reducedMotion:'reduce'});
    t.after(async()=>{responseCacheFixture=null;await context.close()});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin);
    await page.locator('#loading').waitFor({state:'hidden'});
    const launch=await entry(page);
    const cam=await tourProfile(page);
    await launch.press('Enter');
    await page.getByText('Chưa mở được mô phỏng. Bấm lại để thử.',{exact:true}).waitFor();
    assert.equal(await rideBy(page).count(),0);
    assert.equal(cacheCase.hits.length,1);
    await launch.press('Enter');
    await rideBy(page).waitFor();
    const [first,retry]=cacheCase.hits;
    assert.equal(cacheCase.hits.length,2);
    assert(first.has('v') && first.get('v') === retry.get('v'));
    assert.equal(first.has('retry'),false);
    assert(retry.has('retry'),'fresh URL avoids a browser-cached empty 200');
    assert.equal(await page.locator('#metro-ride').evaluate(el=>getComputedStyle(el).position),'fixed');
    assert.deepEqual(await tourProfile(page),cam);
    assert.deepEqual(errors,[]);
  });
}

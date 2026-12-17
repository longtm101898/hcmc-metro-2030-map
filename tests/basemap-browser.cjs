/*
 * Basemap entry-point regressions. Run: node --test tests/basemap-browser.cjs
 * METRO_ENGINE=webkit also supported. Public basemap responses are intercepted.
 */
const {openDisclosure} = require('./control-ui-helpers.cjs');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { chromium, webkit } = require('playwright');

const root = resolve(__dirname, '..');
const engine = process.env.METRO_ENGINE === 'webkit' ? webkit : chromium;
const tile = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const contentTypes = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.geojson': 'application/geo+json', '.svg': 'image/svg+xml' };
const fixtureKey = 'fixture-public-key-Only9';
const coords = 'z=20&lat=10.78415&lng=106.70840';
let browser, server, origin;

before(async () => {
  server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const file = resolve(root, url.pathname === '/' ? 'index.html' : '.' + url.pathname);
      assert(file.startsWith(root + sep));
      let contents = await readFile(file);
      if (url.pathname === '/' && url.searchParams.has('fixture')) {
        const kind = url.searchParams.get('fixture');
        const value = kind === 'invalid' ? '  test&injected=1  ' : fixtureKey;
        const config = JSON.stringify({
          mapTilerPublicKey: value,
          ...(kind === 'maptiler-gray' && {grayProvider:'maptiler'}),
        });
        const source = contents.toString();
        const replaced = source.replace(/(<script\b[^>]*\bid=["']metro-basemap-config["'][^>]*>)[\s\S]*?(<\/script>)/i,
          (_span, start, end) => start + config + end);
        assert.notEqual(replaced, source, 'public fixture must fill the actual shipped config element');
        contents = replaced;
      }
      res.writeHead(200, { 'Content-Type': contentTypes[extname(file)] || 'application/octet-stream' }).end(contents);
    } catch {
      res.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
  browser = await engine.launch(engine === chromium && process.env.CHROMIUM_BIN
    ? { executablePath: process.env.CHROMIUM_BIN } : {});
});

after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise(done => server.close(done));
});

function provider(url) {
  if (url.hostname === 'server.arcgisonline.com') return 'gray';
  if (url.hostname === 'tile.openstreetmap.org') return 'streets';
  if (url.hostname === 'api.maptiler.com') {
    if (url.pathname === '/resources/logo.svg') return 'maptiler-credit';
    if (url.pathname.startsWith('/maps/dataviz-v4-light/')) return 'maptiler-gray';
    return 'satellite';
  }
  return 'unexpected';
}

async function setup(t, { viewport = { width: 1440, height: 900 }, touch = false, fixture = '', hash = '', status = () => 200, registry = true } = {}) {
  const context = await browser.newContext({ viewport, hasTouch: touch, reducedMotion: 'reduce' });
  t.after(() => context.close());
  const seen = [], errors = [];
  await context.route(/^https:\/\//, async route => {
    const url = new URL(route.request().url());
    const kind = provider(url);
    seen.push({ kind, url });
    if (kind === 'unexpected') return route.abort();
    if (kind === 'maptiler-credit') return route.fulfill({status:200,contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"/>'});
    const code = await status(kind, url);
    return code === 200 ? route.fulfill({ status: code, contentType: 'image/gif', body: tile })
      : route.fulfill({ status: code, contentType: 'text/plain', body: 'fixture failure' });
  });
  if (!registry) {
    await context.route(/\/assets\/basemap-presets\.js(?:\?|$)/, route => route.fulfill({status:503, body:'fixture outage'}));
  }
  const page = await context.newPage();
  page.setDefaultTimeout(4500);
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    window.locationReads = 0;
    for (const name of ['getCurrentPosition', 'watchPosition']) {
      if (!navigator.geolocation) continue;
      Object.defineProperty(navigator.geolocation, name, {value:() => { window.locationReads++; }});
    }
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async text => { window.lastShare = text; } },
    });
  });
  await page.goto(origin + '/' + (fixture ? '?fixture=' + fixture : '') + hash, {waitUntil: 'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden'});
  return { page, seen, errors };
}

const option = (page, value) => page.locator('[name="basemap"][value="' + value + '"]');
const summary = page => page.locator('#basemapToggle');
const attr = page => page.locator('.leaflet-control-attribution');
const params = url => new URLSearchParams(new URL(url).hash.slice(1));
const mapCenter = page => page.evaluate(() => {
  const {lat, lng} = map.getCenter();
  return [map.getZoom(), Number(lat.toFixed(5)), Number(lng.toFixed(5))];
});

async function selected(page, value) {
  await page.waitForFunction(value =>
    document.querySelector('[name="basemap"][value="' + value + '"]')?.checked, value);
}
async function rendered(page, value) {
  await selected(page, value);
  await page.waitForFunction(({ expected }) => {
    const imgs = [...document.querySelectorAll('.leaflet-tile-pane img.leaflet-tile')];
    if (expected === 'none') return !imgs.length;
    return imgs.some(img => img.complete && img.naturalWidth > 0);
  }, { expected: value });
}
async function open(page, method = 'click') {
  if (await page.locator('#basemapSwitcher').getAttribute('open') !== null) return;
  if (method === 'keyboard') await summary(page).press('Enter');
  else await summary(page)[method]();
  await page.waitForFunction(() => document.querySelector('#basemapSwitcher')?.open);
}
async function choose(page, value, method = 'click') {
  await open(page, method);
  const radio = option(page, value);
  if (method === 'keyboard') await radio.press('Space');
  else if (method === 'tap') await radio.tap();
  else await radio.check();
  await selected(page, value);
}
async function share(page) {
  await openDisclosure(page, '#sidebarUtilities');
  await page.locator('#shareMap').press('Enter');
  await page.waitForFunction(() => document.querySelector('#shareMap').textContent === 'Đã chép');
  return page.evaluate(() => window.lastShare);
}
function only(seen, ...kinds) {
  assert.deepEqual([...new Set(seen.map(entry => entry.kind))].sort(), kinds.sort());
}
async function noUnexpected(page, seen, errors) {
  assert(!seen.some(entry => entry.kind === 'unexpected'), seen.map(entry => entry.url.host + entry.url.pathname).join(', '));
  assert.equal(await page.evaluate(() => window.locationReads), 0);
  assert.deepEqual(errors, []);
}

test('switch Gray → Streets → configured Satellite preserves live camera, filters, route/station data and popup', async t => {
  const {page, seen, errors} = await setup(t, {fixture:'public', hash:'#' + coords + '&stages=2030&fit=0&hide=H.2a1'});
  await rendered(page, 'gray');
  only(seen, 'gray');
  assert(seen.some(entry => entry.url.pathname.includes('World_Light_Gray_Base') && entry.url.pathname.includes('/tile/16/')));
  assert(seen.some(entry => entry.url.pathname.includes('World_Light_Gray_Reference') && entry.url.pathname.includes('/tile/16/')));
  assert(!seen.some(entry => /\/tile\/(?:17|18|19|20)\//.test(entry.url.pathname)));
  assert.match(await attr(page).innerText(), /Esri/);

  const search = page.getByRole('combobox');
  await search.fill('Ba Son');
  await page.getByRole('option').filter({hasText:'Ga Ba Son'}).first().waitFor();
  await search.press('Enter');
  const title = page.locator('.leaflet-popup .popup-title').filter({hasText:'Ga Ba Son'});
  await title.waitFor();
  await page.waitForFunction(() => {
    const {lat,lng} = map.getCenter();
    const hash = new URLSearchParams(location.hash.slice(1));
    return !map._panAnim?._inProgress && hash.get('lat') === lat.toFixed(5) && hash.get('lng') === lng.toFixed(5);
  });
  const capture = await mapCenter(page);
  const legacy = [...params(page.url())];
  await page.evaluate(() => {
    window.snapshot = {
      moves:0, closes:0, popup:activePopup, node:activePopup.getElement(),
      lines:lineLayer.getLayers(), stations:stationLayer.getLayers(),
      lineData:linesData, stationData:stationsData,
      settings:JSON.stringify([state.stages,state.projects,state.showStations,state.autoFit,state.searchQuery,state.focusProject,state.mode]),
    };
    map.on('movestart', () => { snapshot.moves++; });
    map.on('popupclose', () => { snapshot.closes++; });
  });
  for (const [value, credit, urlCheck] of [
    ['streets', /OpenStreetMap/, ({pathname}) => /^\/19\/\d+\/\d+\.png$/.test(pathname)],
    ['satellite', /MapTiler/, ({pathname, searchParams}) =>
      /^\/maps\/satellite-v4\/256\/19\/\d+\/\d+\.jpg$/.test(pathname) &&
      searchParams.get('key') === fixtureKey],
  ]) {
    const former = seen.length;
    await choose(page, value, 'keyboard');
    await rendered(page, value);
    const newTiles = seen.slice(former).filter(({kind}) => kind !== 'maptiler-credit');
    only(newTiles, value);
    assert(newTiles.every(({url}) => urlCheck(url)), newTiles.map(({url})=>url.pathname).join(', '));
    const attribution = await attr(page).innerText();
    assert.match(attribution, credit);
    assert.doesNotMatch(attribution, /Esri/);
    assert.match(attribution, /OpenStreetMap/, 'geometry credit should not disappear with the tile provider');
    if (value === 'satellite') assert(await attr(page).getByRole('img', {name:'MapTiler'}).isVisible());
    await title.waitFor();
    assert.deepEqual(await mapCenter(page), capture);
    assert.deepEqual(await page.evaluate(() => ({
      moves:snapshot.moves, closes:snapshot.closes,
      samePopup:snapshot.popup === activePopup && snapshot.node === activePopup.getElement(),
      sameData:snapshot.lineData === linesData && snapshot.stationData === stationsData,
      sameLines:snapshot.lines.length === lineLayer.getLayers().length &&
        snapshot.lines.every((layer,i) => lineLayer.getLayers()[i] === layer),
      sameStations:snapshot.stations.length === stationLayer.getLayers().length &&
        snapshot.stations.every((layer,i) => stationLayer.getLayers()[i] === layer),
      sameSettings:snapshot.settings === JSON.stringify([state.stages,state.projects,state.showStations,state.autoFit,state.searchQuery,state.focusProject,state.mode]),
    })), { moves:0, closes:0, samePopup:true, sameData:true, sameLines:true, sameStations:true, sameSettings:true });
    assert.deepEqual([...params(await share(page))].filter(([k]) => k !== 'base'), legacy);
    assert.equal(params(page.url()).get('base'), value);
    assert(!page.url().includes(fixtureKey));
  }

  await page.evaluate(() => history.back());
  await rendered(page, 'streets');
  assert.equal(params(page.url()).get('base'), 'streets');
  await page.evaluate(() => history.forward());
  await rendered(page, 'satellite');
  assert.equal(params(page.url()).get('base'), 'satellite');
  assert.deepEqual(await page.evaluate(() => [
    snapshot.popup === activePopup, snapshot.node === activePopup.getElement(), snapshot.moves, snapshot.closes,
  ]), [true,true,0,0], 'base-only browser traversal must retain the active popup node and exact camera');
  assert.deepEqual(await mapCenter(page), capture);
  await noUnexpected(page, seen, errors);
});

test('old hashtag with intentionally empty stages; Back, Forward and Share preserve basemap and explicit camera', async t => {
  const {page, seen, errors} = await setup(t, {
    hash:'#z=15&lat=10.78415&lng=106.70840&stages=&stations=0&fit=0&hide=H.2a1&q=Ba+Son',
  });
  const a = [15, 10.78415, 106.70840];
  const b = [12, 10.82351, 106.62123];
  await rendered(page, 'gray');
  assert.deepEqual(await mapCenter(page), a);
  assert.equal(await page.locator('#mapEmpty').isVisible(), true);
  const old = await share(page);
  assert.equal(params(old).has('base'), false);
  assert.equal(params(old).get('stages'), '');
  assert.equal(params(old).get('stations'), '0');
  assert.equal(params(old).get('fit'), '0');
  assert.equal(params(old).get('hide'), 'H.2a1');
  assert.equal(params(old).get('q'), 'Ba Son');
  await page.evaluate(() => { location.hash = 'z=12&lat=10.82351&lng=106.62123&stages=2030&fit=0&base=streets'; });
  await rendered(page, 'streets');
  assert.deepEqual(await mapCenter(page), b);
  assert.equal(await page.locator('#mapEmpty').isVisible(), false);
  const next = await share(page);
  assert.equal(params(next).get('base'), 'streets');
  await page.evaluate(() => history.back());
  await rendered(page, 'gray');
  assert.deepEqual(await mapCenter(page), a);
  assert.equal(await share(page), old);
  await page.evaluate(() => history.forward());
  await rendered(page, 'streets');
  assert.deepEqual(await mapCenter(page), b);
  assert.equal(await share(page), next);
  await page.evaluate(() => { location.hash = 'z=12&lat=10.82351&lng=106.62123&stages=&fit=0&base=none'; });
  await rendered(page, 'none');
  assert.deepEqual(await mapCenter(page), b);
  assert.equal(params(await share(page)).get('base'), 'none');
  assert.doesNotMatch(await attr(page).innerText(), /Esri|MapTiler/);
  await noUnexpected(page, seen, errors);
});

for (const [fixture, raw] of [['', 'satellite'], ['invalid', 'satellite'], ['', 'not-a-preset']]) {
  test('unsupported shared base ' + raw + ' / config ' + (fixture || 'absent') + ' falls back without requests', async t => {
    const {page, seen, errors} = await setup(t, {
      fixture, hash:'#z=15&lat=10.78415&lng=106.70840&stages=&base=' + raw,
    });
    await rendered(page, 'gray');
    only(seen, 'gray');
    await open(page);
    assert.equal(await option(page, 'satellite').isDisabled(), true);
    assert.equal(await page.locator('#basemapSatelliteOption').isVisible(), false);
    assert.equal(await page.getByText('Chưa có cấu hình MapTiler').count(), 0);
    assert.equal(params(await share(page)).has('base'), false);
    assert.equal(params(page.url()).get('stages'), '');
    assert.deepEqual(await mapCenter(page), [15,10.78415,106.70840]);
    await noUnexpected(page, seen, errors);
  });
}

test('failed Streets keep selection and data, no polling, retry only Streets', async t => {
  let fail = true;
  const {page, seen, errors} = await setup(t, {
    fixture: 'public',
    hash:'#z=14&lat=10.78415&lng=106.70840&stages=2030&fit=0&base=streets',
    status: kind => kind === 'streets' && fail ? 503 : 200,
  });
  const notice = page.locator('#basemapNotice'), retry = page.locator('#retryBasemap');
  const loaded = await mapCenter(page);
  await notice.waitFor();
  await selected(page, 'streets');
  assert.equal(params(page.url()).get('base'), 'streets');
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.leaflet-tile-pane img')].every(img => img.complete));
  only(seen, 'streets');
  const counts = await page.evaluate(() => [lineLayer.getLayers().length, stationLayer.getLayers().length]);
  assert(counts.every(number => number > 0));
  const first = seen.length;
  // The short quiet window covers normal local cycles; it is not proof over long intervals.
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.waitForTimeout(400);
  assert.equal(seen.length, first);
  fail = false;
  await retry.press('Enter');
  await notice.waitFor({state:'hidden'});
  only(seen.slice(first), 'streets');
  assert.equal(await page.locator('#map').evaluate(el => el === document.activeElement), true);
  assert.deepEqual(await mapCenter(page), loaded);

  await noUnexpected(page, seen, errors);
});

test('explicit None and Gray recover a failed Streets background without changing camera or overlays', async t => {
  const {page,seen,errors} = await setup(t, {
    hash:'#z=14&lat=10.78415&lng=106.70840&stages=2030&fit=0&base=streets',
    status:kind => kind === 'streets' ? 503 : 200,
  });
  const notice = page.locator('#basemapNotice');
  await notice.waitFor();
  const loaded = await mapCenter(page);
  const counts = await page.evaluate(() => [lineLayer.getLayers().length, stationLayer.getLayers().length]);
  await page.locator('#hideBasemap').click();
  await rendered(page, 'none');
  await notice.waitFor({state:'hidden'});
  assert.deepEqual(await mapCenter(page), loaded);
  assert.deepEqual(await page.evaluate(() => [lineLayer.getLayers().length, stationLayer.getLayers().length]), counts);

  await choose(page, 'streets');
  await notice.waitFor();
  await page.locator('#useGrayBasemap').click();
  await rendered(page, 'gray');
  await notice.waitFor({state:'hidden'});
  assert.deepEqual(await mapCenter(page), loaded);
  await noUnexpected(page, seen, errors);
});

test('current option click and Enter confirm the basemap without requiring a radio change', async t => {
  const {page,seen,errors}=await setup(t);
  await rendered(page,'gray');
  await open(page);
  await option(page,'gray').click();
  assert.equal(await page.locator('#basemapSwitcher').getAttribute('open'),null);
  assert(await summary(page).evaluate(el=>el===document.activeElement));
  await open(page,'keyboard');
  await option(page,'gray').focus();
  await page.keyboard.press('ArrowRight');
  await selected(page,'streets');
  assert.notEqual(await page.locator('#basemapSwitcher').getAttribute('open'),null);
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#basemapSwitcher').getAttribute('open'),null);
  assert(await summary(page).evaluate(el=>el===document.activeElement));
  await rendered(page,'streets');
  assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('base'),'streets');
  await noUnexpected(page,seen,errors);
});

for (const [width, height] of [[320,568], [568,320]]) {
  test('mobile ' + width + '×' + height + ' touch selection, attribution and keyboard Escape restore focus', async t => {
    const {page, seen, errors} = await setup(t, {viewport:{width,height}, touch:true});
    await rendered(page, 'gray');
    const camera = await mapCenter(page);
    await choose(page, 'streets', 'tap');
    await rendered(page, 'streets');
    await page.waitForFunction(() => !document.querySelector('#basemapSwitcher').open &&
      document.activeElement === document.querySelector('#basemapToggle'));
    await open(page, 'keyboard');
    await option(page, 'streets').press('Escape');
    await page.waitForFunction(() => !document.querySelector('#basemapSwitcher').open &&
      document.activeElement === document.querySelector('#basemapToggle'));
    assert(await attr(page).getByRole('link', {name:/OpenStreetMap/}).isVisible());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
    await open(page, 'keyboard');
    await option(page, 'none').press('Space');
    await rendered(page, 'none');
    assert.deepEqual(await mapCenter(page), camera);
    assert.match(await attr(page).innerText(), /OpenStreetMap/);

    await page.locator('#panelToggle').tap();
    await choose(page, 'gray', 'tap');
    await rendered(page, 'gray');
    assert.equal(await page.locator('#panelToggle').getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await mapCenter(page), camera);
    const search = page.getByRole('combobox');
    await search.fill('Ba Son');
    await page.getByRole('option').filter({hasText:'Ga Ba Son'}).first().tap();
    await page.locator('.leaflet-popup .popup-title').filter({hasText:'Ga Ba Son'}).waitFor();
    await page.waitForFunction(() => !map._panAnim?._inProgress);
    const withPopup = await mapCenter(page);
    await choose(page, 'streets', 'tap');
    await rendered(page, 'streets');
    assert.equal(await page.locator('.leaflet-popup .popup-title').textContent(), 'Ga Ba Son');
    assert.deepEqual(await mapCenter(page), withPopup);
    await noUnexpected(page, seen, errors);
  });
}

test('explicit maintainer opt-in switches gray source without changing URL, preview-only key, or active credit', async t => {
  const {page, seen, errors} = await setup(t, {fixture:'maptiler-gray', hash:'#' + coords + '&stages=2030'});
  await rendered(page, 'gray');
  const newTiles = seen.filter(entry => entry.kind !== 'maptiler-credit');
  only(newTiles, 'maptiler-gray');
  assert(newTiles.every(({url}) =>
    /^\/maps\/dataviz-v4-light\/256\/19\/\d+\/\d+\.png$/.test(url.pathname) &&
    url.searchParams.get('key') === fixtureKey));
  assert(await attr(page).getByRole('img',{name:'MapTiler'}).isVisible());
  assert.match(await attr(page).innerText(), /OpenStreetMap/);
  assert.doesNotMatch(await attr(page).innerText(), /Esri/);
  const copied = await share(page);
  assert(!copied.includes(fixtureKey));
  assert.equal(params(copied).has('base'), false);
  assert.deepEqual(await mapCenter(page), [20,10.78415,106.70840]);
  await noUnexpected(page, seen, errors);
});

test('ignored in-flight errors from the detached Streets layer cannot re-open the notice after changing base', async t => {
  let release;
  const held = new Promise(done => { release = done; });
  t.after(() => release(503));
  const {page,seen,errors} = await setup(t, {
    hash:'#z=14&lat=10.78415&lng=106.70840&stages=2030&fit=0&base=streets',
    status:kind => kind === 'streets' ? held : 200,
  });
  await page.waitForFunction(() => document.querySelector('.leaflet-tile-pane img[src*="openstreetmap"]'));
  await choose(page, 'gray');
  await rendered(page, 'gray');
  const before = await mapCenter(page);
  release(503);
  await page.waitForTimeout(200);
  assert.equal(await page.locator('#basemapNotice').isVisible(), false);
  assert.deepEqual(await mapCenter(page), before);
  only(seen, 'streets', 'gray');
  assert.equal(params(await share(page)).has('base'), false);
  await noUnexpected(page, seen, errors);
});

for (const [width,height] of [[390,844],[320,568],[568,320]]) {
  test('collapsed mobile ' + width + '×' + height + ' keeps task shortcuts and Gray tile recovery independently tappable', async t => {
    let grayFails = true;
    const {page,seen,errors} = await setup(t, {
      viewport:{width,height}, touch:true,
      status:kind => kind === 'gray' && grayFails ? 503 : 200,
    });
    const notice = page.locator('#basemapNotice');
    const retry = page.locator('#retryBasemap');
    const noMap = page.locator('#hideBasemap');
    const address = page.locator('#addressToggle');
    const sheet = page.locator('#panelToggle');
    await notice.waitFor();
    assert(await sheet.isVisible());
    for (const control of [retry, noMap, sheet]) {
      const box = await control.boundingBox();
      assert(box && box.width >= 44 && box.height >= 44);
      const hit = await control.evaluate(el => {
        const b = el.getBoundingClientRect();
        return [b.top + 3, b.bottom - 3].every(y =>
          el.contains(document.elementFromPoint(b.x + b.width / 2, y)));
      });
      assert(hit, `Both ends of ${await control.getAttribute('id')} must reach the button: ${JSON.stringify(box)}`);
    }
    const camera = await mapCenter(page);
    grayFails = false;
    await retry.tap();
    await rendered(page, 'gray');
    await notice.waitFor({state:'hidden'});
    await sheet.tap();
    await address.tap();
    await page.locator('#addressPanel').waitFor();
    await page.locator('#panelClose').tap();
    await page.locator('#addressPanel').waitFor({state:'hidden'});
    assert.deepEqual(await mapCenter(page), camera);
    only(seen, 'gray');
    await noUnexpected(page, seen, errors);

    // Use a cold browser context so the preceding successful tiles cannot
    // mask a new simulated outage when testing the other recovery action.
    const fresh = await setup(t, {
      viewport:{width,height}, touch:true, status:() => 503,
    });
    await fresh.page.locator('#basemapNotice').waitFor();
    const freshCamera = await mapCenter(fresh.page);
    await fresh.page.locator('#hideBasemap').tap();
    await rendered(fresh.page, 'none');
    await fresh.page.locator('#basemapNotice').waitFor({state:'hidden'});
    assert.deepEqual(await mapCenter(fresh.page), freshCamera);
    assert.equal(await fresh.page.locator('#panelToggle').getAttribute('aria-expanded'), 'false');
    only(fresh.seen, 'gray');
    await noUnexpected(fresh.page, fresh.seen, fresh.errors);
  });
}

for (const [width,height] of [[320,568],[568,320]]) {
  test('mobile ' + width + '×' + height + ' recover tile failure with a real touch while drawer is open', async t => {
    const {page,seen,errors} = await setup(t, {
      viewport:{width,height}, touch:true,
      hash:'#z=14&lat=10.78415&lng=106.70840&stages=2030&fit=0&base=streets',
      status:kind => kind === 'streets' ? 503 : 200,
    });
    const notice = page.locator('#basemapNotice');
    await notice.waitFor();
    const camera = await mapCenter(page);
    await page.locator('#panelToggle').tap();
    assert.equal(await page.locator('#panelToggle').getAttribute('aria-expanded'), 'true');
    await page.locator('#hideBasemap').tap();
    await rendered(page, 'none');
    assert.equal(await notice.isVisible(), false);
    assert.equal(await page.locator('#panelToggle').getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await mapCenter(page), camera);
    only(seen, 'streets');
    await noUnexpected(page, seen, errors);
  });
}

test('Back during a pending camera URL write restores the previous Gray camera and does not rewrite its entry', async t => {
  const {page,seen,errors} = await setup(t, {
    hash:'#z=14&lat=10.78415&lng=106.70840&stages=2030&fit=0',
  });
  await rendered(page, 'gray');
  const before = await share(page);
  const camera = await mapCenter(page);
  await choose(page,'streets','keyboard');
  await rendered(page, 'streets');
  const moved = await page.evaluate(() => {
    // Real Leaflet camera move and Back in the same event turn to put
    // traversal inside the otherwise timing-dependent 140ms write window.
    const before = map.getCenter();
    map.panBy([170,0],{animate:false});
    const didMove = !map.getCenter().equals(before);
    history.back();
    return didMove;
  });
  assert.equal(moved, true);
  await rendered(page, 'gray');
  assert.deepEqual(await mapCenter(page), camera);
  await page.waitForTimeout(200);
  assert.equal(page.url(), before);
  await noUnexpected(page, seen, errors);
});

for (const [width,height] of [[320,568],[568,320]]) {
  test('configured mobile ' + width + '×' + height + ' keeps Satellite logo, link and provider label available', async t => {
    const {page,seen,errors} = await setup(t, {fixture:'public', viewport:{width,height}, touch:true});
    await rendered(page, 'gray');
    await choose(page, 'satellite', 'tap');
    await rendered(page, 'satellite');
    const label = summary(page);
    assert.match(await label.innerText(), /Vệ tinh/);
    const bounds = await page.evaluate(() => {
      const text = document.querySelector('#basemapToggleLabel');
      const credit = document.querySelector('.leaflet-control-attribution');
      const rect = credit.getBoundingClientRect();
      const logo = credit.querySelector('img[alt="MapTiler"]');
      return {
        label:[text.clientWidth, text.scrollWidth],
        credit:[rect.left, rect.right, rect.top, rect.bottom, innerWidth, innerHeight],
        logo:Boolean(logo?.complete && logo.naturalWidth),
      };
    });
    const [left,right,top,bottom,viewWidth,viewHeight] = bounds.credit;
    assert(left >= -1 && right <= viewWidth+1 && top >= -1 && bottom <= viewHeight+1, JSON.stringify(bounds));
    assert(bounds.label[1] <= bounds.label[0]+1, JSON.stringify(bounds));
    assert(bounds.logo, JSON.stringify(bounds));
    assert(await attr(page).getByRole('link',{name:/OpenStreetMap/}).isVisible());
    assert(await attr(page).getByRole('link',{name:/MapTiler/}).first().isVisible());
    await noUnexpected(page, seen, errors);
  });
}



test('a missing preset registry does not block the metro map or misattribute its line data', async t => {
  const {page,seen,errors} = await setup(t, {
    registry:false, hash:'#z=14&lat=10.78415&lng=106.70840&stages=2030&fit=0&base=satellite',
  });
  await rendered(page, 'none');
  assert.equal(await page.locator('#basemapSwitcher').isVisible(), false);
  assert.match(await page.locator('#basemapMessage').innerText(), /Vẫn có thể xem các tuyến metro/);
  assert(await page.evaluate(() => lineLayer.getLayers().length > 0 && stationLayer.getLayers().length > 0));
  assert(await attr(page).getByRole('link', {name:/OpenStreetMap/}).isVisible());
  assert.equal(params(page.url()).has('base'), false);
  assert.deepEqual(await mapCenter(page), [14,10.78415,106.7084]);
  only(seen);
  await noUnexpected(page, seen, errors);
});

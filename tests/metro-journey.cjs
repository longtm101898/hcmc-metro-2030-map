const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { chromium } = require('playwright');
const { makeRoutes, makeGraph, planJourney, clipLeg } = require('../assets/metro-journey.js');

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
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(baseUrl + '/' + hash);
  await page.locator('#loading').waitFor({ state: 'hidden' });
  return { page, errors };
}

function model(features = bundle.features) {
  const stations = features.filter(f => f.properties.feature_type === 'station');
  const lines = features.filter(f => f.properties.feature_type === 'line');
  return makeRoutes(stations, lines);
}

test('only the sourced two corridors enter the graph, with 7 rail hops and an explicit Bến Thành transfer', () => {
  const routes = model();
  assert.deepEqual(routes.map(route => [route.code, route.nodes.length]), [['H.1a', 14], ['H.2a1', 11]]);
  const planning = makeGraph(routes, { planning: true });
  assert.equal(planning.nodes.size, 25);
  assert.equal([...planning.edges.values()].flat().filter(edge => edge.transfer).length, 2, 'one bidirectional explicit transfer');
  const itinerary = planJourney(planning, 'H.1a:L106', 'H.2a1:ST03');
  assert.equal(itinerary.state, 'ready');
  assert.equal(itinerary.planned, true);
  assert.equal(itinerary.stopCount, 7);
  assert.deepEqual(itinerary.transfers.map(({ from, to }) => [from.id, to.id]), [['H.1a:L101', 'H.2a1:ST01']]);
  assert.deepEqual(itinerary.legs.map(leg => [leg.route.code, leg.direction.code, leg.stations.map(node => node.code)]), [
    ['H.1a', 'L101', ['L106', 'L105', 'L104', 'L103', 'L102', 'L101']],
    ['H.2a1', 'ST11', ['ST01', 'ST02', 'ST03']],
  ]);
  const reverse = planJourney(planning, 'H.2a1:ST03', 'H.1a:L106');
  assert.equal(reverse.stopCount, 7);
  assert.deepEqual(reverse.legs.map(leg => leg.direction.code), ['ST01', 'L114']);
  assert.deepEqual(itinerary.legs.map(clipLeg), reverse.legs.map(clipLeg).reverse().map(l => l.reverse()));
  assert.equal(planJourney(planning, 'H.1a:L101', 'H.2a2:ST01').state, 'unsupported');
  assert.equal(planJourney(planning, 'H.1a:L101', 'H.12:ST01').state, 'unsupported');
  assert.deepEqual(planJourney(planning, 'H.1a:L104', 'H.1a:L104'), { state: 'same' });
});

test('late-stage-only, disabled projects, missing and duplicate station evidence fail closed without implying no service', () => {
  const base = model();
  assert.equal(makeGraph(base, { planning: true, visible: p => p.stage === '2035' }).nodes.size, 0);
  assert.equal(makeGraph(base, { planning: true, visible: p => p.stage === '2045' }).nodes.size, 0);
  for (const scope of [makeGraph(base, { planning: false }), makeGraph(base, {
    planning: true, visible: p => p.project_code !== 'H.2a1',
  })]) {
    assert.equal(scope.nodes.size, 14);
    assert.equal(planJourney(scope, 'H.1a:L106', 'H.2a1:ST03').state, 'unsupported');
    assert.equal(planJourney(scope, 'H.1a:L101', 'H.1a:L102').planned, false);
  }
  const removed = bundle.features.filter(f => !(f.properties.project_code === 'H.2a1' && f.properties.station_order === 3));
  assert.deepEqual(model(removed).map(route => route.code), ['H.1a']);
  const duplicate = bundle.features.find(f => f.properties.project_code === 'H.2a1' && f.properties.station_order === 3);
  assert.deepEqual(model([...bundle.features, duplicate]).map(route => route.code), ['H.1a']);
  const swapped = structuredClone(bundle.features);
  swapped.find(f => f.properties.project_code === 'H.2a1' && f.properties.station_order === 3).properties.station_name = 'Ga Cung Thiếu Nhi';
  assert.deepEqual(model(swapped).map(route => route.code), ['H.1a']);
});

test('all current mapped journeys clip their known route and a divergent point does not alter connectivity', () => {
  const graph = makeGraph(model(), { planning: true });
  let mapped = 0, transferOnly = 0;
  for (const from of graph.nodes.keys()) {
    for (const to of graph.nodes.keys()) {
      if (from === to) continue;
      const plan = planJourney(graph, from, to);
      assert.equal(plan.state, 'ready');
      if (!plan.legs.length) {
        assert.equal(plan.transfers.length, 1);
        transferOnly++;
      } else {
        assert(plan.legs.every(leg => clipLeg(leg)?.length > 1));
        mapped++;
      }
    }
  }
  assert.deepEqual([mapped, transferOnly], [598, 2]);
  const moved = structuredClone(bundle.features);
  const station = moved.find(f => f.properties.project_code === 'H.2a1' && f.properties.station_order === 3);
  station.geometry.coordinates = [107.1, 10.779];
  const altered = makeGraph(model(moved), { planning: true });
  const trip = planJourney(altered, 'H.1a:L106', 'H.2a1:ST03');
  assert.equal(trip.state, 'ready');
  assert.equal(trip.stopCount, 7);
  assert.equal(clipLeg(trip.legs[1]), null, 'geometry failure suppresses the map path, not the evidenced station order');
});

async function overlay(page) {
  return page.evaluate(() => {
    let count = 0;
    map.eachLayer(layer => { if (layer instanceof L.Polyline && layer.options?.journeyOverlay === true) count += 1; });
    return count;
  });
}

test('desktop keyboard planner: preview, sources, highlight, compatible hash and invalidation by service mode', async t => {
  const { page, errors } = await setup(t, { width: 1440, height: 900 }, {
    hash: '#z=13&lat=10.78&lng=106.7&stages=2030,2035&base=none&fit=0',
  });
  const hash = await page.evaluate(() => location.hash);
  await page.locator('#JourneyLaunch').press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'JourneyTitle');
  await page.locator('#JourneyExample').press('Enter');
  assert.match(await page.locator('#JourneyResult').innerText(), /không đi được như vậy hôm nay.*7 chặng.*1 lần đổi tuyến dự kiến/);
  const rows = await page.locator('#JourneyLegs li').allTextContents();
  assert.equal(rows.length, 3);
  assert.match(rows[0], /Metro 1.*Thảo Điền.*Bến Thành/);
  assert.match(rows[1], /Trung chuyển dự kiến tại Bến Thành/);
  assert.match(rows[2], /Metro 2.*Bến Thành.*Tao Đàn.*Dân Chủ/);
  assert.equal(await page.evaluate(() => location.hash), hash);
  assert.equal(await overlay(page), 0);
  await page.locator('#JourneySources').press('Enter');
  assert.match(await page.locator('#JourneySourceLinks a').nth(1).getAttribute('href'), /^https:\/\/lethycorp\.com\/.*#page=7$/);
  assert.match(await page.locator('#JourneyTiming').innerText(), /Không tính thời gian/);
  await page.keyboard.press('Escape');
  await page.locator('#JourneyDialog').waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => document.activeElement.id), 'JourneyLaunch');
  await page.locator('#JourneyLaunch').press('Enter');
  await page.locator('#JourneyMap').press('Enter');
  await page.locator('#JourneyDialog').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement.id === 'map');
  assert.equal(await overlay(page), 4);
  assert(await page.evaluate(() => {
    const layers = [];
    map.eachLayer(layer => { if (layer.options?.journeyOverlay) layers.push(layer); });
    return layers.every(layer => layer.options.interactive === false) &&
      layers.some(layer => layer.options.dashArray) && layers.some(layer => !layer.options.dashArray);
  }));
  const params = new URLSearchParams((await page.evaluate(() => location.hash)).slice(1));
  assert.equal(params.get('stages'), '2030,2035');
  assert.equal(params.get('base'), 'none');
  assert.equal(params.get('detail'), null);
  assert(![...params.values()].some(value => /ST03|L106|Dân Chủ/.test(value)));
  const station = await page.evaluate(() => {
    const point = stationsData.features.find(f => f.properties.station_code === 'L106');
    const [lng, lat] = point.geometry.coordinates;
    return map.latLngToContainerPoint([lat, lng]);
  });
  await page.mouse.click(station.x, station.y);
  assert.match(await page.locator('.leaflet-popup .popup-title').innerText(), /Thảo Điền/);
  await page.locator('.leaflet-popup-close-button').click();
  assert.equal(await page.locator('#JourneyClear').isVisible(), true);
  await page.locator('#serviceMode').click();
  assert.equal(await overlay(page), 0);
  assert.equal(await page.locator('#JourneyClear').isVisible(), false);
  await page.locator('#JourneyLaunch').press('Enter');
  assert.equal(await page.locator('#JourneyExample').isVisible(), false);
  await page.locator('#JourneyFrom').selectOption('H.1a:L101');
  await page.locator('#JourneyTo').selectOption('H.1a:L102');
  assert.match(await page.locator('#JourneyResult').innerText(), /tuyến đang chạy.*1 chặng.*0 lần/);
  assert.deepEqual(errors, []);
});

test('mobile touch planner and browser Back respect the live layer scope with no clipping or hidden projection', async t => {
  const { page, errors } = await setup(t, { width: 390, height: 844 }, {
    touch: true, hash: '#z=13&lat=10.78&lng=106.7&stages=2030&base=none&fit=0',
  });
  await page.locator('#panelToggle').tap();
  await page.locator('#JourneyLaunch').tap();
  await page.locator('#JourneyExample').tap();
  await page.locator('#JourneyMap').tap();
  await page.locator('#JourneyDialog').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#sidebar').getAttribute('aria-hidden'), 'true');
  assert.equal(await overlay(page), 4);
  // A Back/Forward-compatible legacy link updates the existing stage filter.
  await page.evaluate(() => { location.hash = '#z=13&lat=10.78&lng=106.7&stages=2045&base=none&fit=0'; });
  await page.waitForFunction(() => location.hash.includes('stages=2045') &&
    document.getElementById('JourneyClear').hidden);
  assert.equal(await overlay(page), 0);
  await page.locator('#panelToggle').tap();
  await page.locator('#JourneyLaunch').tap();
  assert.match(await page.locator('#JourneyResult').innerText(), /Chưa đủ dữ liệu/);
  assert.equal(await page.locator('#JourneyExample').isVisible(), false);
  assert.equal(await page.locator('#JourneyFrom').isEnabled(), false);
  assert(await page.evaluate(() => [document.documentElement, document.querySelector('.journey-dialog__body')]
    .every(el => el.scrollWidth <= el.clientWidth + 1)));
  await page.locator('#JourneyClose').tap();
  await page.goBack();
  await page.waitForFunction(() => location.hash.includes('stages=2030'));
  const control = page.locator('#JourneyLaunch');
  if (!await control.isVisible() || await page.locator('#sidebar').getAttribute('aria-hidden') === 'true') await page.locator('#panelToggle').tap();
  await control.tap();
  assert.equal(await page.locator('#JourneyExample').isVisible(), true);
  assert.deepEqual(errors, []);
});

test('journey copy switches in place without changing private selections or the URL', async t => {
  const { page, errors } = await setup(t, { width: 1440, height: 900 }, { hash: '#base=none' });
  await page.locator('#JourneyLaunch').press('Enter');
  await page.locator('#JourneyExample').press('Enter');
  const hash = await page.evaluate(() => location.hash);
  await page.evaluate(() => {
    window.MetroI18n = { language: () => 'en' };
    document.dispatchEvent(new CustomEvent('metro-language-change', { detail: { language: 'en' } }));
  });
  assert.equal(await page.locator('#JourneyTitle').innerText(), 'Journey simulator');
  assert.match(await page.locator('#JourneyResult').innerText(), /Planning scenario.*7 rail stops.*1 planned transfer/);
  assert.equal(await page.locator('#JourneyFrom').inputValue(), 'H.1a:L106');
  assert.equal(await page.evaluate(() => location.hash), hash);
  assert.deepEqual(errors, []);
});

/* Public entry-point tests. Run with Node 20+, Playwright, and its Chromium or
 * CHROMIUM_BIN=/path/to/chromium. METRO_ENGINE=webkit also works if installed. */
const {openDisclosure} = require('./control-ui-helpers.cjs');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { chromium, webkit } = require('playwright');

const root = resolve(__dirname, '..');
const engine = process.env.METRO_ENGINE || 'chromium';
const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==', 'base64');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.geojson': 'application/geo+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
const counts = new Map();
let browser, server, base;

before(async () => {
  server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const file = resolve(root, url.pathname === '/' ? 'index.html' : '.' + url.pathname);
    try {
      assert(file.startsWith(root + sep));
      const contents = await readFile(file);
      const headers = { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' };
      if (url.pathname.endsWith('/metro-network-bundle.geojson')) {
        headers['Cache-Control'] = 'public, max-age=2592000, immutable'; // Matches vercel.json.
        counts.set(url.pathname, (counts.get(url.pathname) ?? 0) + 1);
      }
      response.writeHead(200, headers).end(contents);
    } catch {
      response.writeHead(404).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await (engine === 'webkit' ? webkit : chromium).launch(engine === 'chromium' && process.env.CHROMIUM_BIN
    ? { executablePath: process.env.CHROMIUM_BIN }
    : {});
});

after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
});

async function setup(t, { width = 1280, height = 800, touch = false, forcedColors, tile } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, reducedMotion: 'reduce', forcedColors });
  t.after(() => context.close());
  // Route only the external provider. GEOJSON failure cases use separately controlled responses.
  // Cache test gets a fresh un-routed first-party context below to ensure browser caching is enabled.
  await context.route('https://server.arcgisonline.com/**', route => tile
    ? tile(route)
    : route.fulfill({ status: 200, contentType: 'image/png', body: image }));
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  return { page, context };
}

async function ready(page, hash = '') {
  await page.goto(`${base}/${hash}`, { waitUntil: 'domcontentloaded' });
  await page.locator('#loading').waitFor({ state: 'hidden' });
}

async function clipboard(page, legacy = false) {
  await page.addInitScript(({ legacy }) => {
    if (legacy) {
      Object.defineProperty(navigator, 'clipboard', { value: undefined });
      document.execCommand = () => {
        window.copiedForTest = document.activeElement.value;
        return true;
      };
    } else {
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async value => { window.copiedForTest = value; } },
      });
    }
  }, { legacy });
}
async function share(page) {
  await openDisclosure(page, '#sidebarUtilities');
  await page.locator('#shareMap').press('Enter');
  await page.getByRole('button', {name: 'Đã chép', exact: true}).waitFor();
  return page.evaluate(() => window.copiedForTest);
}
const camera = page => page.evaluate(() => {
  const { lat, lng } = map.getCenter();
  return [map.getZoom(), Number(lat.toFixed(5)), Number(lng.toFixed(5))];
});

test('same-tab URL, actual Share, and Back/Forward restore complete view and defaults', async t => {
  const { page } = await setup(t);
  await clipboard(page);
  await ready(page, '#z=15&lat=10.78415&lng=106.7084&stages=2030&q=ba+son');
  const first = await share(page);
  await openDisclosure(page, '#advancedFilters');
  await page.locator('[data-stage="2030"]').click();
  await openDisclosure(page, '#advancedFilters');
  await page.locator('[data-stage="2035"]').click();
  await page.locator('#projectSearch').fill('H.3');
  await openDisclosure(page, '#advancedFilters');
  await page.locator('#stationToggle').uncheck();
  await openDisclosure(page, '#advancedFilters');
  await page.locator('#fitToggle').uncheck();
  const second = await share(page);
  assert.notEqual(first, second);
  assert.equal(new URL(second).hash.includes('stages=2035'), true);
  await page.goto(first);
  await page.waitForFunction(() => document.getElementById('projectSearch').value === 'ba son');
  assert.equal(await page.locator('#stationToggle').isChecked(), true);
  assert.equal(await page.locator('#fitToggle').isChecked(), true);
  assert.equal(await page.locator('[data-stage="2035"]').getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await camera(page), [15, 10.78415, 106.7084]);
  assert.equal(await share(page), first);
  await page.goBack();
  await page.waitForFunction(() => document.getElementById('projectSearch').value === 'H.3');
  assert.equal(await page.locator('#stationToggle').isChecked(), false);
  assert.equal(await page.locator('#fitToggle').isChecked(), false);
  await page.goForward();
  await page.waitForFunction(() => document.getElementById('projectSearch').value === 'ba son');
  assert.equal(await share(page), first);
  await page.goto(base + '/#stages=undefined&z=20.5&lat=0&lng=0&hide=unknown');
  await page.waitForFunction(() => document.getElementById('projectSearch').value === '');
  assert.notEqual((await camera(page))[0], 20.5);
  assert.equal(await page.locator('[data-stage="2030"]').getAttribute('aria-pressed'), 'true');
});

test('legacy Share keeps keyboard focus and announces the outcome', async t => {
  const { page } = await setup(t);
  await clipboard(page, true);
  await ready(page);
  assert.equal(await share(page), page.url());
  assert.equal(await page.locator('#shareMap').evaluate(el => el === document.activeElement), true);
  assert.match(await page.locator('#shareMessage').textContent(), /Đã chép liên kết/);
});

test('default planning mode and off-stage route affordances match the actual map', async t => {
  const { page } = await setup(t);
  await ready(page);
  const route = page.locator('.project-item[data-project="H.1a"] input');
  assert.equal(await route.isChecked(), true);
  await openDisclosure(page, '#advancedFilters');
  await page.locator('[data-stage="2030"]').click();
  assert.equal(await route.isChecked(), false);
  assert.equal(await page.locator('#mapEmpty').isVisible(), true);
  const offstage = page.locator('#offstageProjects');
  assert.equal(await offstage.evaluate(el => el.open), false);
  assert.equal(await route.isVisible(), false);
  await offstage.locator(':scope > summary').click();
  await route.check();
  assert.equal(await page.locator('[data-stage="2030"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await route.isChecked(), true);
  assert.equal(await page.locator('#mapEmpty').isVisible(), false);
  await page.locator('#serviceMode').click();
  assert.equal(await page.locator('#planningLayers').isVisible(), false);
  assert.equal(await page.locator('.project-item').count(), 1);
  assert.equal(await page.locator('.project-item').first().getAttribute('data-project'), 'H.1a');
  assert.equal(await page.evaluate(() => lineLayer.getLayers().length > 0 && lineLayer.getLayers().length < 5), true);
  await page.waitForFunction(() => new URLSearchParams(location.hash.slice(1)).get('mode') === 'service');
  await page.reload();
  await page.locator('#loading').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#serviceMode').getAttribute('aria-pressed'), 'true');
  await page.locator('#planningMode').click();
  await openDisclosure(page, '#advancedFilters');
  assert.equal(await page.locator('#planningLayers').isVisible(), true);
  assert(Number(await page.locator('.project-item').count()) > 1);
});

test('phone first visible action opens search and reset restores the fresh collapsed camera', async t => {
  for (const dims of [[320, 568], [390, 844], [568, 320]]) {
    const { page } = await setup(t, {width:dims[0], height:dims[1], touch:true});
    await ready(page);
    const fresh = await camera(page);
    await page.locator('#panelToggle').tap();
    const input = page.locator('#projectSearch');
    await input.fill('ba son');
    const [a,b] = await Promise.all([input.boundingBox(), page.getByRole('option').first().boundingBox()]);
    assert(a && b && a.y >= 0 && a.y + a.height < dims[1] && b.y >= 0 && b.y + b.height < dims[1], `search and result both visible: ${dims}`);
    await input.press('Tab'); // Leave the combobox before using a lower sidebar control.
    await openDisclosure(page, '#sidebarUtilities');
    await page.locator('#resetFilters').tap();
    assert.equal(await page.locator('#panelToggle').isVisible(), true);
    assert.deepEqual(await camera(page), fresh);
    await page.close();
  }
});

test('station popup and close control fit next to tablet sidebar and short viewport', async t => {
  for (const [width, height] of [[761,800], [768,1024], [1024,400]]) {
    const { page } = await setup(t, {width,height});
    await ready(page);
    await page.locator('#projectSearch').fill('ba son');
    await page.locator('#projectSearch').press('Enter');
    const close = page.locator('.leaflet-popup-close-button');
    await close.waitFor();
    await page.waitForFunction(() => {
      const button = document.querySelector('.leaflet-popup-close-button');
      const b = button.getBoundingClientRect();
      const side = document.getElementById('sidebar').getBoundingClientRect();
      return b.y >= 0 && b.x > side.right && b.right <= innerWidth &&
        button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
    });
    const [box, side] = await Promise.all([close.boundingBox(), page.locator('#sidebar').boundingBox()]);
    assert(box && side && box.y >= 0 && box.x > side.x + side.width && box.x + box.width <= width, `close must fit: ${width}x${height}`);
    const visible = await close.evaluate(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2));
    });
    assert(visible, 'visual close must be hittable');
    const content = page.locator('.leaflet-popup-content');
    const rect = await content.boundingBox();
    assert(rect && rect.y >= 0 && rect.y + rect.height <= height, 'scrollable popup content fits available viewport');
    await close.click();
    await close.waitFor({ state: 'hidden' });
    await page.close();
  }
});

test('Bến Thành dropdown popup remains in the open desktop sidebar free area and its close button is unobstructed', async t => {
  for (const [width,height] of [[768,1024],[1280,800]]) {
    const {page}=await setup(t,{width,height});
    await ready(page,'#z=10&lat=10.775&lng=106.703&stages=2030&fit=0&base=none');
    await page.locator('#projectSearch').fill('Ga Bến Thành');
    await page.getByRole('option').filter({hasText:'L101'}).first().click();
    await page.locator('.leaflet-popup .popup-title').filter({hasText:'Ga Bến Thành'}).waitFor();
    await page.waitForFunction(() => {
      const side = document.querySelector('#sidebar').getBoundingClientRect();
      const popup = document.querySelector('.leaflet-popup').getBoundingClientRect();
      const close = document.querySelector('.leaflet-popup-close-button');
      const b=close.getBoundingClientRect();
      return popup.left >= side.right && popup.right <= innerWidth &&
        popup.top >= 0 && popup.bottom <= innerHeight &&
        close.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
    });
    await page.locator('.leaflet-popup-close-button').click();
    await page.locator('.leaflet-popup').waitFor({state:'hidden'});
  }
});

test('tap exposed station closes the phone sheet before placing popup above map chrome', async t => {
  for (const [width,height] of [[320,568],[390,844],[568,320]]) {
    const { page } = await setup(t, {width,height,touch:true});
    await ready(page, '#z=16&lat=10.78415&lng=106.7084&stages=2030&fit=0');
    await page.locator('#panelToggle').tap();
    await page.waitForFunction(() => document.querySelector('#sidebar').getBoundingClientRect().bottom < innerHeight);
    const tap = await page.evaluate(() => {
      const rect = document.querySelector('#sidebar').getBoundingClientRect();
      const [lng,lat]=stationsData.features.find(f=>f.properties.station_code==='L103').geometry.coordinates;
      const latlng=[lat,lng];
      const pt=map.latLngToContainerPoint(latlng);
      map.panBy([0, pt.y-rect.top+25], {animate:false});
      const {x,y}=map.latLngToContainerPoint(latlng);
      return {x,y};
    });
    await page.touchscreen.tap(tap.x, tap.y);
    const heading = page.locator('.leaflet-popup .popup-title');
    await heading.waitFor();
    assert.equal(await heading.textContent(),'Ga Ba Son');
    assert.equal(await page.locator('#sidebar').getAttribute('aria-hidden'), 'true');
    const close = page.locator('.leaflet-popup-close-button');
    await close.click();
    await close.waitFor({state:'hidden'});
    await page.close();
  }
});

test('pending bundle keeps controls honestly unavailable, then preserves open drawer and URL query', async t => {
  const {page} = await setup(t, {width:320,height:568});
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/data/metro-network-bundle.geojson?*', async route => {
    await gate;
    return route.continue();
  });
  await page.goto(base + '/#z=16&lat=10.78415&lng=106.7084&stages=2030&q=ba+son', {waitUntil:'domcontentloaded'});
  await page.locator('#panelToggle').click();
  assert.equal(await page.locator('#projectSearch').isDisabled(), true);
  assert.equal(await page.locator('#stationToggle').isDisabled(), true);
  assert.equal(await page.locator('#fitToggle').isDisabled(), true);
  release();
  await page.locator('#loading').waitFor({state:'hidden'});
  assert.equal(await page.locator('#sidebar').getAttribute('aria-hidden'),'false');
  assert.equal(await page.locator('#projectSearch').isDisabled(),false);
  assert.equal(await page.locator('#projectSearch').inputValue(),'ba son');
  assert.equal(await page.locator('#searchResults').isVisible(), false, 'restored text must not cover the rider tools before search focus');
  await page.locator('#projectSearch').focus();
  assert.equal(await page.getByRole('option').filter({hasText:'Ga Ba Son'}).isVisible(), true);
});

test('explicit bundle retry recovers from a failed request without reloading the page', async t => {
  const {page} = await setup(t, {width:390,height:844});
  let requests = 0;
  await page.route('**/data/metro-network-bundle.geojson?*', route => {
    requests += 1;
    return requests === 1 ? route.fulfill({status:503,body:'test fixture failure'}) : route.continue();
  });
  await page.goto(base + '/#stages=2035&q=H.3', {waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Thử lại',exact:true}).press('Enter');
  await page.locator('#loading').waitFor({state:'hidden'});
  assert.equal(requests, 2);
  assert.equal(await page.locator('#projectSearch').inputValue(), 'H.3');
  assert.equal(await page.locator('[data-stage="2035"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#panelToggle').evaluate(el => el===document.activeElement), true);
});

for (const asset of ['assets/styles.css','vendor/leaflet/leaflet.css','assets/app.js','vendor/leaflet/leaflet.js']) {
  test(`startup style or script failure allows full reload: ${asset}`, async t => {
    const {page} = await setup(t);
    let fail = true;
    await page.route(`**/${asset}*`, route => fail
      ? route.fulfill({status:503,body:'test fixture failure'})
      : route.continue());
    await page.goto(base + '/', {waitUntil:'domcontentloaded'});
    const reload = page.getByRole('button',{name:'Tải lại trang',exact:true});
    await reload.waitFor();
    assert.equal(await page.locator('#loadingSpinner').isVisible(),false);
    fail = false;
    await reload.click();
    await page.locator('#loading').waitFor({state:'hidden'});
    assert.equal(await page.locator('#projectSearch').isDisabled(), false);
  });
}

test('native raster cap keeps z20 in URL; base-only retry preserves selected station and camera', async t => {
  let fail = true;
  const seen = [];
  const {page} = await setup(t, {width:390,height:844,touch:true,tile:route => {
    const url = route.request().url();
    seen.push(url);
    return fail && url.includes('_Base/') ? route.fulfill({status:503,body:'test provider failure'})
      : route.fulfill({status:200,contentType:'image/png',body:image});
  }});
  await ready(page, '#z=20&lat=10.78415&lng=106.7084&stages=2030&fit=0');
  assert(seen.some(url => url.includes('_Base/') && url.includes('/tile/16/')));
  assert(seen.some(url => url.includes('_Reference/') && url.includes('/tile/16/')));
  assert(!seen.some(url => /\/tile\/(17|18|19|20)\//.test(url)));
  await page.locator('#panelToggle').tap();
  await page.locator('#projectSearch').fill('ba son');
  await page.getByRole('option').filter({hasText:'Ga Ba Son'}).first().tap();
  await page.locator('.leaflet-popup .popup-title').waitFor();
  await page.waitForFunction(() => {
    // Opening the station may still be auto-panning. The old hash can already
    // match one animation frame, so require idle pan + the committed address.
    if (map._panAnim?._inProgress || map._animatingZoom) return false;
    const {lat,lng}=map.getCenter();
    const url=new URLSearchParams(location.hash.slice(1));
    return url.get('lat') === lat.toFixed(5) && url.get('lng') === lng.toFixed(5);
  });
  const former = {url:page.url(), camera:await camera(page)};
  await page.evaluate(() => {
    window.retryCameraMoves = 0;
    map.on('movestart', () => { window.retryCameraMoves += 1; });
  });
  const requests = seen.length;
  fail=false;
  await page.locator('#retryBasemap').tap();
  await page.locator('#basemapNotice').waitFor({state:'hidden'});
  assert(seen.length>requests);
  assert(seen.slice(requests).every(url => url.includes('_Base/') && url.includes('/tile/16/')));
  assert.equal(await page.evaluate(() => window.retryCameraMoves), 0);
  assert.deepEqual(await camera(page),former.camera);
  assert.equal(page.url(),former.url);
  assert.equal(await page.locator('.leaflet-popup .popup-title').textContent(),'Ga Ba Son');
});

test('native forced colors distinguish on/off stage and station switches', { skip: engine==='webkit' }, async t => {
  const {page} = await setup(t,{forcedColors:'active'});
  await ready(page);
  await openDisclosure(page, '#advancedFilters');
  const stage = page.locator('[data-stage="2030"]');
  const active = await stage.screenshot();
  await stage.click();
  const inactive = await stage.screenshot();
  assert.notDeepEqual(active,inactive);
  const stations = page.locator('#stationToggle');
  const checked = await stations.screenshot();
  await stations.uncheck();
  assert.notDeepEqual(checked,await stations.screenshot());
});

test('healthy bundle keeps the immutable warm-cache policy with no duplicate request', {skip:engine==='webkit'}, async t => {
  const context = await browser.newContext({ viewport:{width:1280,height:800} });
  t.after(() => context.close());
  // No Playwright routes in this context; route interception disables Chromium HTTP cache.
  // Prevent provider network access in this synthetic policy check without intercepting requests.
  await context.addInitScript(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src').set;
    const getter = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src').get;
    Object.defineProperty(HTMLImageElement.prototype,'src',{get:getter,set(value) {
      return setter.call(this, typeof value==='string' && value.startsWith('https://server.arcgisonline.com/')
        ? 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>' : value);
    }});
  });
  const path='/data/metro-network-bundle.geojson';
  const before=counts.get(path) ?? 0;
  const page = await context.newPage();
  await ready(page);
  assert.equal(counts.get(path),before+1);
  await page.goto('about:blank');
  await ready(page);
  assert.equal(counts.get(path),before+1);
});

const detailOf = url => new URLSearchParams(new URL(url).hash.slice(1)).get('detail');

test('Share reopens the exact selected station and keeps the shared camera', async t => {
  const { page, context } = await setup(t);
  await clipboard(page);
  await ready(page);
  const search = page.locator('#projectSearch');
  await search.fill('L101');
  await search.press('Enter');
  const popup = page.locator('.leaflet-popup');
  await popup.waitFor();
  assert.match(await popup.innerText(), /Ga Bến Thành.*L101/s);
  await page.waitForFunction(() => !map._panAnim?._inProgress);
  const url = await share(page);
  assert.equal(detailOf(url), 'station:H.1a:L101');
  const hash = new URLSearchParams(new URL(url).hash.slice(1));
  const previousCamera = ['z', 'lat', 'lng'].map(key => Number(hash.get(key)));
  const reopened = await context.newPage();
  await ready(reopened, new URL(url).hash);
  await reopened.locator('.leaflet-popup').waitFor();
  assert.match(await reopened.locator('.leaflet-popup').innerText(), /Ga Bến Thành.*L101/s);
  assert.deepEqual(await camera(reopened), previousCamera);
  assert.equal(await reopened.evaluate(() => document.activeElement.tagName), 'BODY');
  await reopened.keyboard.press('Escape');
  await reopened.locator('.leaflet-popup').waitFor({ state: 'hidden' });
  await reopened.waitForFunction(() => !new URLSearchParams(location.hash.slice(1)).has('detail'));
  await reopened.reload();
  await reopened.locator('#loading').waitFor({ state: 'hidden' });
  assert.equal(await reopened.locator('.leaflet-popup').count(), 0);
  assert.equal(await reopened.locator('#projectSearch').inputValue(), 'L101');
});

test('destination link restores the answer card, while legacy and invalid details do not auto-select', async t => {
  const { page, context } = await setup(t);
  await clipboard(page);
  await ready(page);
  const input = page.locator('#projectSearch');
  await input.fill('Chợ Bến Thành');
  await input.press('Enter');
  await page.locator('#destinationCard').waitFor();
  const url = await share(page);
  assert.equal(detailOf(url), 'destination:ben-thanh-market');
  const reopened = await context.newPage();
  await ready(reopened, new URL(url).hash);
  await reopened.locator('#destinationCard').waitFor();
  assert.match(await reopened.locator('#destinationExit').textContent(), /Lối 3 · đường Phan Chu Trinh/);
  assert.equal(await reopened.locator('#searchResults').isVisible(), false);
  assert.equal(await reopened.evaluate(() => document.activeElement.tagName), 'BODY');
  assert.deepEqual(await camera(reopened), await camera(page));
  const params = new URLSearchParams(new URL(url).hash.slice(1));
  params.delete('detail');
  await reopened.goto(base + '/#' + params);
  await reopened.locator('#destinationCard').waitFor({ state: 'hidden' });
  assert.equal(await reopened.locator('#projectSearch').inputValue(), 'Chợ Bến Thành');
  await reopened.goBack();
  await reopened.locator('#destinationCard').waitFor();
  await reopened.goForward();
  await reopened.locator('#destinationCard').waitFor({ state: 'hidden' });
  const wrongDetails = ['', 'detail=destination:no-such-card', 'detail=<img src=x onerror=alert(1)>',
    'detail=destination:ben-thanh-market&detail=station:H.1a:L101',
    'detail=station:H.1a:L101&stations=0', 'detail=station:H.1a:L101&hide=H.1a',
    'detail=station:H.1a:L101&stages=', 'detail=station:H.2a1:ST02&mode=service'];
  for (const detail of wrongDetails) {
    await reopened.goto('about:blank');
    await ready(reopened, '#q=Chợ+Bến+Thành&z=15&lat=10.77071&lng=106.69682&' + detail);
    assert.equal(await reopened.locator('#destinationCard').isVisible(), false);
    assert.equal(await reopened.locator('.leaflet-popup').count(), 0);
    assert.equal(detailOf(reopened.url()), null);
  }
});

test('on a narrow touch viewport a station can be shared without closing its popup', async t => {
  const { page, context } = await setup(t, { width: 390, height: 844, touch: true });
  await clipboard(page);
  await ready(page);
  await page.locator('#panelToggle').tap();
  await page.locator('#projectSearch').fill('L101');
  await page.getByRole('option', { name: /Ga Bến Thành.*L101/ }).tap();
  const popup = page.locator('.leaflet-popup');
  await popup.waitFor();
  const button = popup.getByRole('button', { name: 'Chia sẻ ga' });
  const status = popup.getByRole('status');
  assert((await button.boundingBox()).height >= 44);
  assert.equal(await status.evaluate(el => getComputedStyle(el).position), 'absolute');
  await button.tap();
  await popup.getByRole('button', { name: 'Đã chép' }).waitFor();
  assert.match(await status.textContent(), /Đã chép liên kết/);
  const url = await page.evaluate(() => window.copiedForTest);
  assert.equal(detailOf(url), 'station:H.1a:L101');
  assert.equal(await page.locator('#sidebar').getAttribute('aria-hidden'), 'true');
  const destination = await context.newPage();
  await ready(destination, new URL(url).hash);
  await destination.locator('.leaflet-popup').waitFor();
  assert.match(await destination.locator('.leaflet-popup').innerText(), /Ga Bến Thành.*L101/s);
});

test('a coded station clicked on the map is shareable without search text', async t => {
  const { page } = await setup(t);
  await clipboard(page);
  await ready(page, '#z=15&lat=10.77636&lng=106.70277&stages=2030');
  const { x, y } = await page.evaluate(() => {
    const feature = stationsData.features.find(({ properties }) => properties.station_code === 'L102' &&
      properties.project_code === 'H.1a');
    const [lng, lat] = feature.geometry.coordinates;
    return map.latLngToContainerPoint([lat, lng]).add([
      map.getContainer().getBoundingClientRect().left, map.getContainer().getBoundingClientRect().top,
    ]);
  });
  await page.mouse.click(x, y);
  const popup = page.locator('.leaflet-popup');
  await popup.waitFor();
  await popup.getByRole('button', { name: 'Chia sẻ ga' }).click();
  await popup.getByRole('button', { name: 'Đã chép' }).waitFor();
  const url = await page.evaluate(() => window.copiedForTest);
  assert.equal(detailOf(url), 'station:H.1a:L102');
  assert.equal(new URLSearchParams(new URL(url).hash.slice(1)).has('q'), false);
  await page.reload();
  await page.locator('#loading').waitFor({ state: 'hidden' });
  assert.match(await popup.innerText(), /Nhà Hát Thành Phố.*L102/is);
});

test('desktop links show the shared station heading and exit in short mobile viewports', async t => {
  const { page } = await setup(t);
  await clipboard(page);
  await ready(page);
  const search = page.locator('#projectSearch');
  await search.fill('L101');
  await search.press('Enter');
  await page.locator('.leaflet-popup').waitFor();
  await page.waitForFunction(() => !map._panAnim?._inProgress);
  const stationUrl = await share(page);
  await search.fill('Chợ Bến Thành');
  await search.press('Enter');
  await page.locator('#destinationCard').waitFor();
  const marketUrl = await share(page);
  for (const [width, height] of [[390, 844], [568, 320]]) {
    const { page: mobile } = await setup(t, { width, height, touch: true });
    await ready(mobile, new URL(stationUrl).hash);
    const title = mobile.locator('.leaflet-popup .popup-title');
    await title.waitFor();
    const station = await title.boundingBox();
    assert(station.y >= 0 && station.y + station.height <= height, 'station heading stays in viewport');
    await mobile.goto('about:blank');
    await ready(mobile, new URL(marketUrl).hash);
    const exit = mobile.locator('#destinationExit');
    await exit.waitFor();
    assert(await exit.evaluate(el => {
      const answer = el.getBoundingClientRect();
      const drawer = el.closest('.sidebar-scroll').getBoundingClientRect();
      return answer.top >= drawer.top && answer.bottom <= drawer.bottom + 1;
    }), 'exit instructions are visible without scrolling');
  }
});

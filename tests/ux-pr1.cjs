/*
 * UX PR1 regression tests through the app's actual static entry. Esri tile
 * responses are fixed; the map/data bundle and click handlers are unmodified.
 * node --test tests/ux-pr1.cjs (METRO_ENGINE=webkit also supported)
 */
const {openDisclosure} = require('./control-ui-helpers.cjs');
const { createServer } = require('node:http');
const { readFile } = require('node:fs/promises');
const { extname, resolve, sep } = require('node:path');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const { chromium, webkit } = require('playwright');

const root = resolve(process.env.METRO_QA_ROOT || resolve(__dirname, '..'));
const engine = process.env.METRO_ENGINE === 'webkit' ? webkit : chromium;
const tile = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.geojson': 'application/geo+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
const positive = [[390, 844], [320, 568], [568, 320]];
let browser, server, base;

before(async () => {
  server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost');
      const file = resolve(root, url.pathname === '/' ? 'index.html' : '.' + url.pathname);
      assert(file.startsWith(root + sep));
      const contents = await readFile(file);
      response.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' }).end(contents);
    } catch {
      response.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await engine.launch(engine === chromium && process.env.CHROMIUM_BIN
    ? { executablePath: process.env.CHROMIUM_BIN }
    : {});
});

after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
});

async function setup(t, { viewport = { width: 1440, height: 900 }, hasTouch = false, hash = '' } = {}) {
  const context = await browser.newContext({ viewport, hasTouch, reducedMotion: 'reduce' });
  t.after(() => context.close());
  await context.route('https://server.arcgisonline.com/**', route =>
    route.fulfill({ status: 200, contentType: 'image/gif', body: tile }));
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base + '/' + hash);
  await page.locator('#loading').waitFor({ state: 'hidden' });
  return { page, errors };
}

const camera = page => page.evaluate(() => {
  const { lat, lng } = map.getCenter();
  return { z: map.getZoom(), lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
});

const input = page => page.getByRole('combobox', { name: 'Tìm ga, tuyến hoặc điểm đến' });
const route = (page, code) => page.locator(`.project-item[data-project="${code}"]`);

async function drawer(page, open) {
  const toggle = page.locator('#panelToggle');
  if ((await toggle.getAttribute('aria-expanded') === 'true') === open) return;
  await (open ? toggle : page.locator('#panelClose')).click();
  await page.waitForFunction(open =>
    document.getElementById('panelToggle').getAttribute('aria-expanded') === String(open), open);
}

async function expectedCamera(page, view) {
  await page.waitForFunction(({ z, lat, lng }) => {
    const ctr = map.getCenter();
    return map.getZoom() === z && Math.abs(ctr.lat - lat) < .00002 && Math.abs(ctr.lng - lng) < .00002;
  }, view);
}

async function inspectMarkers(page) {
  return page.evaluate(() => ({
    radii: stationLayer.getLayers().filter(layer => map.hasLayer(layer)).map(layer => layer.getRadius()),
    labels: stationLabelLayer.getLayers().length,
  }));
}

test('legacy shared camera, deliberately empty stages, Back and Forward roundtrip', async t => {
  const viewA = { z: 15, lat: 10.78415, lng: 106.70840 };
  const viewB = { z: 12, lat: 10.82351, lng: 106.62123 };
  const { page, errors } = await setup(t, {
    hash: '#z=15&lat=10.78415&lng=106.70840&stages=2030&stations=0&fit=0&hide=H.2a1&q=Ba+Son',
  });
  await expectedCamera(page, viewA);
  assert.equal(await input(page).inputValue(), 'Ba Son');
  assert.equal(await page.locator('#stationToggle').isChecked(), false);
  assert.equal(await page.locator('#fitToggle').isChecked(), false);
  assert.equal(await page.evaluate(()=>state.projects['H.2a1']), false);
  await page.evaluate(() => {
    location.hash = '#z=12&lat=10.82351&lng=106.62123&stages=&fit=0';
  });
  await page.locator('#mapEmpty').waitFor();
  await expectedCamera(page, viewB);
  assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('stages'), '');
  assert.equal(await page.evaluate(() => lineLayer.getLayers().length), 0);
  await page.evaluate(() => history.back());
  await expectedCamera(page, viewA);
  assert.equal(await input(page).inputValue(), 'Ba Son');
  assert.equal(await page.locator('#stationToggle').isChecked(), false);
  assert.equal(await page.locator('#fitToggle').isChecked(), false);
  assert.equal(await page.locator('#mapEmpty').isVisible(), false);
  await page.evaluate(() => history.forward());
  await expectedCamera(page, viewB);
  assert.equal(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('stages'), '');
  assert.equal(await page.locator('#mapEmpty').isVisible(), true);
  assert.deepEqual(errors, []);
});

test('outstanding stages are grouped and kept discoverable without fabricating line colors', async t => {
  const { page, errors } = await setup(t);
  const hiddenStage = route(page, 'H.3');
  const running = route(page, 'H.1a');
  const group = page.locator('#offstageProjects');
  await group.locator(':scope > summary').waitFor();
  assert.equal(await group.getAttribute('open'), null);
  assert.equal(await running.isVisible(), true);
  assert.equal(await hiddenStage.isVisible(), false);
  await group.locator(':scope > summary').press('Enter');
  await hiddenStage.waitFor();
  assert.equal(await hiddenStage.getByRole('checkbox').isChecked(), false);
  const swatch = await hiddenStage.evaluate(el => {
    const props=linesData.features.find(f=>f.properties.project_code===el.dataset.project).properties;
    const stroke = lineStyle(props);
    const style = getComputedStyle(el.querySelector('.project-color'));
    const probe = document.createElement('span');
    probe.style.color = stroke.color;
    el.append(probe);
    const expected = getComputedStyle(probe).color;
    probe.remove();
    return { color: style.backgroundColor, image:style.backgroundImage, expected, dash: Boolean(stroke.dashArray) };
  });
  assert.equal(swatch.dash,true);
  assert(swatch.image.includes('repeating-linear-gradient') && swatch.image.includes(swatch.expected), JSON.stringify(swatch));
  await input(page).fill('H.3');
  const matches = await page.getByRole('option').allTextContents();
  assert(matches.some(text => /H\.3.*2035/.test(text)), JSON.stringify(matches));
  assert.equal(await page.locator('[data-stage="2035"]').getAttribute('aria-pressed'), 'false');
  await hiddenStage.getByRole('checkbox').check();
  assert.equal(await page.locator('[data-stage="2035"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.locator('#currentStageProjects').locator('[data-project="H.3"]').isVisible(), true);
  assert.equal(await group.locator('[data-project="H.3"]').count(),0);
  assert.deepEqual(errors, []);
});

for (const [width, height] of positive) {
  test('query clear after blur preserves map/layers, reset returns top at ' + width + 'x' + height, async t => {
    const { page, errors } = await setup(t, { viewport: { width, height }, hasTouch: true });
    const fresh = await camera(page);
    await drawer(page, true);
    assert.deepEqual(await camera(page), fresh, 'opening a sheet does not pan');
    await openDisclosure(page, '#advancedFilters');
    await page.locator('#fitToggle').uncheck();
    await openDisclosure(page, '#advancedFilters');
    await page.locator('[data-stage="2035"]').click();
    await openDisclosure(page, '#advancedFilters');
    await page.locator('#stationToggle').uncheck();
    const search = input(page);
    await search.fill('cho ben thanh');
    await page.getByRole('option').first().waitFor();
    await search.press('Enter');
    await page.locator('#destinationCard').waitFor();
    const before = await camera(page);
    const clear = page.locator('#clearProjectSearch');
    await clear.waitFor();
    await page.locator('#destinationClose').focus();
    assert.equal(await clear.isVisible(), true, 'clear affordance persists after search blur');
    const box = await clear.boundingBox();
    assert(box && box.x>=0 && box.y>=0 && box.x+box.width<=width+1 && box.y+box.height<=height+1,
      JSON.stringify(box));
    await clear.tap();
    assert.equal(await search.inputValue(), '');
    assert.equal(await page.locator('#destinationCard').isVisible(), false);
    assert.equal(await clear.isVisible(), false);
    assert(await search.evaluate(el=>el===document.activeElement),'clear returns focus to the search');
    assert.equal(await page.locator('[data-stage="2035"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('#fitToggle').isChecked(), false);
    assert.equal(await page.locator('#stationToggle').isChecked(), false);
    assert.deepEqual(await camera(page), before);
    await openDisclosure(page, '#sidebarUtilities');
    await page.locator('#resetFilters').scrollIntoViewIfNeeded();
    assert(await page.locator('.sidebar-scroll').evaluate(el=>el.scrollTop)>0,'test has actually scrolled the panel');
    await openDisclosure(page, '#sidebarUtilities');
    await page.locator('#resetFilters').click();
    await drawer(page, true);
    assert.equal(await page.locator('.sidebar-scroll').evaluate(el=>el.scrollTop),0);
    assert.equal(await page.locator('[data-stage="2035"]').getAttribute('aria-pressed'), 'false');
    assert.equal(await page.locator('#fitToggle').isChecked(), true);
    assert.equal(await page.locator('#stationToggle').isChecked(), true);
    await drawer(page, false);
    assert.deepEqual(await camera(page), fresh);
    assert.deepEqual(errors, []);
  });
}

async function freshDowntown(page) {
  return page.evaluate(() => {
    const mapRect = map.getContainer().getBoundingClientRect();
    const markers = ['L101','L102','L103'].map(code => {
      const point = stationsData.features.find(f=>f.properties.project_code==='H.1a' && f.properties.station_code===code);
      const [lng,lat]=point.geometry.coordinates;
      const p=map.latLngToContainerPoint([lat,lng]);
      const top=document.elementFromPoint(p.x+mapRect.left, p.y+mapRect.top);
      return {code,x:p.x,y:p.y, exposed:Boolean(top?.closest('#map')) &&
        !top.closest('.leaflet-control,.leaflet-popup')};
    });
    return { z:map.getZoom(), markers };
  });
}

async function freeAnchor(page) {
  return page.evaluate(() => {
    const mr=map.getContainer().getBoundingClientRect();
    const sr=document.getElementById('sidebar').getBoundingClientRect();
    const open=document.getElementById('panelToggle').getAttribute('aria-expanded')==='true';
    const mobile=innerWidth<=760;
    const left=open&&!mobile?Math.max(0,sr.right-mr.left):0;
    const bottom=open&&mobile?Math.min(mr.height,sr.top-mr.top):mr.height;
    const p=[(mr.width+left)/2,bottom/2];
    const ll=map.containerPointToLatLng(p);
    return {p,ll:[ll.lat,ll.lng],z:map.getZoom()};
  });
}

async function zoomStep(page, direction, ref, touch) {
  const control=page.locator(direction===1 ? '.leaflet-control-zoom-in' : '.leaflet-control-zoom-out');
  if(touch) await control.tap();
  else await control.press('Enter');
  const z=ref.z+direction;
  await page.waitForFunction(expected=>map.getZoom()===expected,z);
  const point=await page.evaluate(latLng => {
    const p=map.latLngToContainerPoint(latLng);
    return [p.x,p.y];
  }, ref.ll);
  const drift=Math.hypot(point[0]-ref.p[0],point[1]-ref.p[1]);
  assert(drift<=3,JSON.stringify({direction,z,anchor:ref.p,point,drift}));
}

for (const [width,height] of [[1440,900],...positive]) {
  test('fresh downtown pins exposed and zoom buttons hold free-map anchor at ' + width + 'x' + height, async t => {
    const { page, errors }=await setup(t,{viewport:{width,height},hasTouch:width<=760});
    const initial=await freshDowntown(page);
    assert(initial.z>=12&&initial.z<=15,JSON.stringify(initial));
    assert(initial.markers.every(p=>p.exposed),JSON.stringify(initial));
    const sign=await freeAnchor(page);
    const touch=width<=760;
    await zoomStep(page,1,sign,touch);
    await zoomStep(page,-1,{...sign,z:sign.z+1},touch);
    const fit=page.getByRole('button',{name:'Toàn mạng đang xem',exact:true});
    await fit.waitFor();
    if(touch) await fit.tap();
    else await fit.click();
    await page.waitForFunction(z=>map.getZoom()<z,initial.z);
    const extent=await page.evaluate(()=>{
      const bounds=L.latLngBounds();
      lineLayer.eachLayer(line=>bounds.extend(line.getBounds()));
      const a=map.latLngToContainerPoint(bounds.getNorthWest()), b=map.latLngToContainerPoint(bounds.getSouthEast());
      const size=map.getSize();
      return {a:[a.x,a.y],b:[b.x,b.y],size:[size.x,size.y]};
    });
    assert(extent.a.every(c=>c>=0)&&extent.b.every((c,i)=>c<=extent.size[i]),JSON.stringify(extent));
    if(touch) {
      const overview=await camera(page);
      await drawer(page,true);
      assert.deepEqual(await camera(page),overview,'expanding the drawer after fitting is passive');
      await fit.tap();
      // Closing still has a separate, actionable hit target after the fit.
      await drawer(page,false);
      assert.equal(await page.locator('#panelToggle').getAttribute('aria-expanded'),'false');
    }
    assert.deepEqual(errors,[]);
  });
}

test('overview hides station layers and hit targets through z10 without blocking search', async t => {
  const { page, errors }=await setup(t,{hash:'#z=10&lat=10.78000&lng=106.70000&stages=2030&fit=0'});
  await expectedCamera(page,{z:10,lat:10.78000,lng:106.70000});
  await openDisclosure(page, '#advancedFilters');
  const markerToggle=page.locator('#stationToggle');
  assert(await markerToggle.isChecked());
  assert.deepEqual(await inspectMarkers(page),{radii:[],labels:0});
  await openDisclosure(page, '#advancedFilters');
  await page.locator('[data-stage="2045"]').press('Enter');
  assert.deepEqual(await inspectMarkers(page),{radii:[],labels:0});
  for(let i=11;i<=13;i++){
    await page.locator('.leaflet-control-zoom-in').press('Enter');
    await page.waitForFunction(z=>map.getZoom()===z,i);
    assert((await inspectMarkers(page)).radii.length>30);
  }
  assert((await inspectMarkers(page)).labels>0);
  for(let i=12;i>=10;i--){
    await page.locator('.leaflet-control-zoom-out').press('Enter');
    await page.waitForFunction(z=>map.getZoom()===z,i);
  }
  assert.deepEqual(await inspectMarkers(page),{radii:[],labels:0});
  await markerToggle.uncheck();
  await page.locator('.leaflet-control-zoom-in').press('Enter');
  await page.waitForFunction(()=>map.getZoom()===11);
  assert.deepEqual(await inspectMarkers(page),{radii:[],labels:0});
  await markerToggle.check();
  assert((await inspectMarkers(page)).radii.length>30);
  await page.locator('.leaflet-control-zoom-out').press('Enter');
  await page.waitForFunction(()=>map.getZoom()===10);
  const search=input(page);
  await search.fill('Ga Ba Son');
  await page.getByRole('option').first().waitFor();
  await search.press('Enter');
  const detail=page.locator('.leaflet-popup').filter({has:page.locator('.popup-title',{hasText:'Ba Son'})});
  await detail.waitFor();
  await page.waitForFunction(()=>document.activeElement.matches('.leaflet-popup .popup-title'));
  assert((await detail.innerText()).includes('L103'));
  await page.keyboard.press('Escape');
  await detail.waitFor({state:'detached'});
  assert(await search.evaluate(el=>el===document.activeElement));
  assert.deepEqual(errors,[]);
});

test('initial overview-edge station beats an overlapping route and closes when its marker is hidden', async t => {
  const {page,errors}=await setup(t,{
    viewport:{width:1280,height:800},
    hash:'#z=11&lat=10.775&lng=106.7&stages=2030&fit=0&base=none&mode=service',
  });
  const point=await page.evaluate(() => {
    const station=stationsData.features.find(f=>f.properties.station_code==='L101');
    const [lng,lat]=station.geometry.coordinates;
    return map.latLngToContainerPoint([lat,lng]);
  });
  await page.mouse.click(point.x,point.y);
  const popup=page.locator('.leaflet-popup .popup-title');
  await popup.waitFor();
  assert.equal(await popup.textContent(),'Ga Bến Thành');
  await page.locator('.leaflet-control-zoom-out').press('Enter');
  await page.waitForFunction(()=>map.getZoom()===10);
  await popup.waitFor({state:'hidden'});
  assert.deepEqual(await inspectMarkers(page),{radii:[],labels:0});
  await page.locator('.leaflet-control-zoom-in').press('Enter');
  await page.waitForFunction(()=>map.getZoom()===11);
  assert((await inspectMarkers(page)).radii.length>0);
  assert.deepEqual(errors,[]);
});

test('low-zoom explicit shared station detail opens without adding station markers', async t => {
  const {page,errors}=await setup(t,{
    hash:'#z=10&lat=10.77071&lng=106.69682&stages=2030&base=none&detail=station:H.1a:L101',
  });
  const detail=page.locator('.leaflet-popup');
  await detail.waitFor();
  assert.match(await detail.innerText(),/Ga Bến Thành.*L101/s);
  assert.deepEqual(await inspectMarkers(page),{radii:[],labels:0});
  assert.equal(await page.evaluate(()=>map.getZoom()),10);
  assert.deepEqual(errors,[]);
});

test('uncovered route opens details except while explicitly picking a nearby pin', async t => {
  const {page,errors}=await setup(t,{
    viewport:{width:1280,height:800},
    hash:'#z=15&lat=10.775&lng=106.703&stages=2030&fit=0&base=none',
  });
  const pos=await page.evaluate(() => {
    const layer=lineLayer.getLayers().find(l=>l.getBounds().contains([10.775,106.703]));
    let points=layer.getLatLngs();
    while(Array.isArray(points[0]))points=points[0];
    const stops=stationLayer.getLayers().map(l=>map.latLngToContainerPoint(l.getLatLng()));
    for(let i=1;i<points.length;i++) {
      const q=map.latLngToContainerPoint(points[i-1]).add(map.latLngToContainerPoint(points[i])).divideBy(2);
      if(q.x>450&&q.x<1100&&q.y>120&&q.y<650&&stops.every(p=>p.distanceTo(q)>15))return q;
    }
    return null;
  });
  assert.ok(pos);
  await page.mouse.click(pos.x,pos.y);
  const detail=page.locator('.leaflet-popup .popup-title');
  await detail.waitFor();
  assert.match(await detail.textContent(),/Tuyến Metro số 1: Bến Thành/);
  await page.locator('.leaflet-popup-close-button').click();
  await detail.waitFor({state:'hidden'});
  await page.locator('#nearbyToggle').click();
  await page.locator('#nearbyArm').click();
  await page.locator('#nearbyPlacement').waitFor();
  await page.mouse.click(pos.x,pos.y);
  await page.locator('#nearbyResults').waitFor();
  assert.equal(await detail.count(),0);
  assert.deepEqual(errors,[]);
});

test('empty legacy stages can be restored by touch above the open short-phone drawer', async t => {
  const { page, errors }=await setup(t,{
    viewport:{width:568,height:320},hasTouch:true,hash:'#z=12&lat=10.78&lng=106.70&stages=&fit=0',
  });
  const restore=page.getByRole('button',{name:'Bật lại lớp mặc định',exact:true});
  await restore.waitFor();
  await drawer(page,true);
  assert(await page.locator('#fitAllNetwork').evaluate(el=>el.hidden || el.disabled));
  await restore.tap();
  await restore.waitFor({state:'hidden'});
  assert.equal(await page.locator('[data-stage="2030"]').getAttribute('aria-pressed'),'true');
  assert(await page.evaluate(()=>lineLayer.getLayers().length>0));
  assert.equal(await page.getByRole('button',{name:'Toàn mạng đang xem',exact:true}).isEnabled(),true);
  assert.deepEqual(errors,[]);
});

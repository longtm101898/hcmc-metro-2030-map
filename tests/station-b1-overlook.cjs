const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const { mkdir, readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { extname, resolve, sep } = require('node:path');
const { test, before, after } = require('node:test');
const { chromium } = require('playwright');

let server, url;
const base = resolve(__dirname, '..');
const mime = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.svg':'image/svg+xml' };
before(async () => {
  server = createServer(async (request, response) => {
    try {
      const path = new URL(request.url, 'http://localhost').pathname;
      const file = resolve(base, '.' + (path === '/game/station' ? path + '.html' : path));
      assert(file.startsWith(base + sep));
      const body = await readFile(file);
      response.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = `http://127.0.0.1:${server.address().port}/game/station`;
});
after(async () => {
  if (server?.listening) await new Promise(resolve => server.close(resolve));
});

const renderers = [ ['Canvas', ['--disable-webgl']], ['WebGL', ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']] ];
const pose = page => page.locator('.b1-map-position').getAttribute('transform');
async function canvasFingerprint(page) {
  const snapshot = await page.locator('#view-canvas').evaluate(canvas => canvas.toDataURL());
  assert(snapshot.startsWith('data:image/png;base64,'));
  return createHash('sha256').update(snapshot).digest('hex');
}
async function checkVistaMesh(page) {
  const mesh = await page.evaluate(() => {
    const zones = window.MetroStationWorld.zones;
    const concourse = zones.find(zone => zone.id === 'concourse');
    const room = concourse.scene;
    const island = zones.find(zone => zone.id === 'platform').scene;
    const components = room.faces.filter(face => face.b2Vista);
    return {
      aperture: room.b2Aperture || [],
      eastEntry: concourse.fare.b2Entry,
      lotus: concourse.b1MapLandmarks.lotus,
      floatingAccents: room.faces.filter(face => ['#4f5651','#e9dcba','#fff6df'].includes(face.fill) &&
        face.p.every(p=>p[1]>=0&&p[1]<.03) &&
        room.b2Aperture &&
        [0,2].every(axis=>{
          const axisExtent=room.b2Aperture.map(p=>p[axis]);
          return Math.max(...face.p.map(p=>p[axis]))>Math.min(...axisExtent)+.0001 &&
            Math.min(...face.p.map(p=>p[axis]))<Math.max(...axisExtent)-.0001;
        })).length,
      sliceMinY: Math.min(...components.flatMap(face => face.p.map(point => point[1]))),
      sliceMaxY: Math.max(...components.flatMap(face => face.p.map(point => point[1]))),
      parts: [...new Set(components.map(face => face.b2SlicePart))],
      sameScene: room === island,
      islandHasClipping: Boolean(island.b2Aperture),
    };
  });
  assert.equal(mesh.aperture.length, 4, 'the vista is clipped by one existing B1 floor opening');
  assert(mesh.aperture.every(point => point[1] === 0));
  assert(mesh.aperture.every(point =>
    Math.abs(point[0] - mesh.eastEntry.x) < 5 &&
    point[2] < mesh.eastEntry.z &&
    point[2] > mesh.eastEntry.z - 12
  ), 'only the east stair opening has a platform vista; the west cut stays scenery-only');
  const xs=mesh.aperture.map(p=>p[0]), zs=mesh.aperture.map(p=>p[2]);
  assert(Math.max(...xs)-Math.min(...xs)>7, 'the aperture includes broad fixed stairs, both escalators and the glazed side gaps');
  assert(mesh.lotus.x>Math.max(...xs)&&mesh.lotus.z<Math.min(...zs), 'the lotus floor stays separate from the void');
  assert.equal(mesh.floatingAccents,0,'floor accents must stop at the new slab edge');
  assert(mesh.sliceMinY < -2 && mesh.sliceMaxY <= 0, 'the B2 scenery stays below the B1 surface');
  for(const part of ['deck','doors','tactile','beam']) assert(mesh.parts.includes(part));
  assert.equal(mesh.sameScene, false, 'the playable B2 scene stays separate');
  assert.equal(mesh.islandHasClipping, false, 'the B1 aperture is not applied to live B2');
}
async function lookDown(page) {
  const canvas = page.locator('#view-canvas');
  await canvas.scrollIntoViewIfNeeded();
  const rect = await canvas.boundingBox();
  const x = rect.x + rect.width * .66;
  await page.mouse.move(x, rect.y + rect.height * .74);
  await page.mouse.down();
  await page.mouse.move(x, rect.y + rect.height * .30, { steps: 8 });
  await page.mouse.up();
}
async function grab(page, name, engine) {
  const dir = process.env.STATION_OVERLOOK_SCREENSHOTS;
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page.locator('#view-canvas').screenshot({ path: resolve(dir, `${engine.toLowerCase()}-${name}.png`) });
}
async function faceOpeningFromSide(page) {
  const canvas = page.locator('#view-canvas');
  await canvas.focus();
  // Move east before coming back alongside the length of the opening. All
  // motion is real keyboard/drag input from the existing guided stop.
  for(let i=0;i<8;i++) await page.keyboard.press('a');
  for(let i=0;i<8;i++) await page.keyboard.press('w');
  const rect = await canvas.boundingBox();
  const x = rect.x + rect.width * .73;
  const y = rect.y + rect.height * .74;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - Math.PI / .014, rect.y + rect.height * .34, { steps: 5 });
  await page.mouse.up();
}
async function glanceAlongDescent(page) {
  const rect = await page.locator('#view-canvas').boundingBox();
  const x = rect.x + rect.width * .41;
  const y = rect.y + rect.height * .46;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + Math.PI / .028, y, { steps: 4 });
  await page.mouse.up();
}
async function sideEvidence(page, engine, go, app) {
  await go.click();
  const beforeSide = await pose(page);
  await faceOpeningFromSide(page);
  await atB1(app);
  assert.notEqual(await pose(page), beforeSide);
  await grab(page, 'b1-glass-side', engine);
  await glanceAlongDescent(page);
  await atB1(app);
  await grab(page, 'b1-glass-diagonal', engine);
}
async function atB1(app) {
  assert.equal(await app.getAttribute('data-zone'), 'concourse');
  assert.equal(await app.getAttribute('data-b1-fare'), 'paid');
  assert.equal(await app.getAttribute('data-b1-view'), 'walk');
}
for (const [engine, args] of renderers) test(`paid B1 look-down stays on B1 until deliberate descent (${engine})`, { timeout: 120000 }, async t => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN || undefined, args });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width:1440, height:900 }, reducedMotion:'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
  await page.goto(url);
  const app = page.locator('#station-app');
  assert.equal(await app.getAttribute('data-scene'), '3d');
  const reported = await app.getAttribute('data-engine');
  assert.match(reported, engine==='Canvas' ? /canvas/i : /webgl/i);
  await checkVistaMesh(page);
  await page.locator('#b1-map summary').click();
  const action = page.locator('#b1-fare-transition');
  await action.click();
  assert.equal(await app.getAttribute('data-b1-fare'), 'public');
  assert.match(await action.textContent(), /Qua cổng/);
  await action.click();
  await atB1(app);

  // Verify the lotus reference is not itself a view or an open descent.
  const select = page.locator('#b1-exit-route'), go = page.locator('#b1-route-go');
  await select.selectOption('lotus');
  await go.click();
  const atLotus = await pose(page);
  await lookDown(page);
  await atB1(app);
  assert.equal(await pose(page), atLotus);
  const descend = page.locator('.wf-stair-action'), look = page.locator('#b1-look-down');
  assert.equal(await descend.isVisible(), false);
  assert.equal(await look.isVisible(), false);
  await grab(page, 'solid-lotus-floor', engine);

  await select.selectOption('b2-stairs');
  await go.click();
  await atB1(app);
  await grab(page, 'b1-stair-arrival', engine);
  const arrivalPose=await pose(page), arrivalFrame=await canvasFingerprint(page);
  const hit=await look.boundingBox();
  assert(hit?.width>=44 && hit?.height>=44, 'the look button has a 44px target immediately on arrival');
  await page.locator('#view-canvas').focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'b1-look-down');
  await page.keyboard.press('Enter');
  await atB1(app);
  assert.equal(await pose(page), arrivalPose, 'looking does not move the B1 walker');
  assert.equal(await look.getAttribute('aria-pressed'), 'true');
  assert.notEqual(await canvasFingerprint(page), arrivalFrame);
  await grab(page, 'b1-look-in-place', engine);
  await page.keyboard.press('Enter');
  assert.equal(await look.getAttribute('aria-pressed'), 'false');
  assert.equal(await canvasFingerprint(page), arrivalFrame, 'looking again restores exact original orientation');
  await lookDown(page);
  const before = await pose(page);
  const forward = page.locator('#walk-forward');
  for(let i=0;i<8;i++) await forward.click();
  const reached = await pose(page);
  assert.notEqual(reached, before, 'the walker moves from the guided stop to the stair lip');
  for(let i=0;i<3;i++) await forward.click();
  const rail = await pose(page);
  const mapY = transform => Number(transform.match(/translate\([^, ]+[, ]+([^ )]+)/)?.[1]);
  assert(Number.isFinite(mapY(rail))&&Math.abs(mapY(rail)-mapY(reached))<.01,
    'the guarded lip prevents forward progress even if the walker slides sideways');
  await atB1(app);
  assert.equal(await descend.isVisible(), true);
  await grab(page, 'b1-stair-lip', engine);
  await page.locator('#view-canvas').focus();
  await page.keyboard.press('=');
  const railFrame = await canvasFingerprint(page);

  // The in-situ view is not the existing panorama/reference mode.
  await page.locator('#b1-public-view').selectOption({ label:'Nhìn xuống ke B2' });
  assert.equal(await app.getAttribute('data-b1-view'), 'gallery');
  await page.locator('#b1-view-return').click();
  await atB1(app);
  assert.equal(await pose(page), rail);
  assert.equal(await canvasFingerprint(page), railFrame, 'leaving inspection restores the exact view, including zoom/pitch');
  await grab(page, 'b1-stair-lip-restored', engine);

  await descend.click();
  assert.equal(await app.getAttribute('data-zone'), 'platform');
  assert.equal(await app.getAttribute('data-b2-source'), 'continuous');
  await page.locator('#b1-transit-return').click();
  await atB1(app);
  assert.equal(await pose(page), rail);
  assert.equal(await descend.isVisible(), true);
  assert.equal(await canvasFingerprint(page), railFrame, 'returning from B2 restores the exact view, including zoom/pitch');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'view-canvas');
  await grab(page, 'b1-after-b2-return', engine);
  await sideEvidence(page, engine, go, app);
  assert.deepEqual(errors, []);
});

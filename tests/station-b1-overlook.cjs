const assert = require('node:assert/strict');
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
// Compare the actual input to the renderer, not a framebuffer hash.
// WebGL's blended panes can reorder equal-depth fragments when returning
// from a different view, even with an exactly restored camera.
const rendererCamera = page => page.evaluate(() => window.__testB1Camera);
async function checkVistaMesh(page) {
  const mesh = await page.evaluate(() => {
    const zones = window.MetroStationWorld.zones;
    const concourse = zones.find(zone => zone.id === 'concourse');
    const room = concourse.scene;
    const island = zones.find(zone => zone.id === 'platform').scene;
    const components = room.faces.filter(face => face.b2Vista);
    const hasSolidB1=(x,z)=>room.faces.some(face=>face.p.every(p=>p[1]===0)&&
      Math.min(...face.p.map(p=>p[0]))<x&&Math.max(...face.p.map(p=>p[0]))>x&&
      Math.min(...face.p.map(p=>p[2]))<z&&Math.max(...face.p.map(p=>p[2]))>z);
    const lotus=concourse.b1MapLandmarks.lotus;
    const shared=window.MetroStationB1Layout;
    const h=shared.clearHall;
    const hallFloor=[-10.27,-8.18,-5.23,-2.17,1.13,4.02,8.16,10.23].every(x=>
      [h.minZ+.17,(h.minZ+h.maxZ)*.5+.03,h.maxZ-.17].every(z=>hasSolidB1(x,z)));
    const treadCenters=room.faces.filter(f=>['#b4b6b0','#acafa9'].includes(f.fill)&&f.p.every(p=>p[1]<=0))
      .map(f=>({y:f.p[0][1],z:f.p.reduce((sum,p)=>sum+p[2],0)/f.p.length}));
    return {
      apertures: room.b2Apertures || [],
      treadCenters,
      layout: room.b2Layout,
      singleLayout: concourse.layout===shared,
      hallFloor,
      oldWestFloor: hasSolidB1(-8.33,-6.03),
      upperStops:[concourse.fare.westEntry,concourse.fare.b2Entry],
      lowerTargets:[concourse.fare.westSight,concourse.fare.b2Sight],
      landingAreas:[concourse.fare.westLook,concourse.fare.b2Portal],
      columnCenters:room.faces.filter(f=>f.smoothRadial).map(f=>f.smoothRadial),
      lotusFloor: hasSolidB1(lotus.x+.03,lotus.z+.03),
      ev2Floor: [-9.91,-8.31,-7.58,-6.51,-5.36,-4.47,-3.35].every(x=>hasSolidB1(x,room.b2Layout.lift.minZ-.12)),
      lowerEscalatorTrim:room.faces.filter(f=>f.escalatorTrim&&f.p.some(p=>p[1]<0)),
      localApproaches:concourse.b1RouteAnchors,
      ev2Entry:concourse.fare.ev2Entry,
      platformLift:island.platformLift,
      lotus,
      floatingAccents: room.faces.filter(face => ['#4f5651','#e9dcba','#fff6df'].includes(face.fill) &&
        face.p.every(p=>p[1]>=0&&p[1]<.03) &&
        room.b2Apertures?.some(aperture=>[0,2].every(axis=>{
          const extent=aperture.map(p=>p[axis]);
          return Math.max(...face.p.map(p=>p[axis]))>Math.min(...extent)+.0001 &&
            Math.min(...face.p.map(p=>p[axis]))<Math.max(...extent)-.0001;
        }))).length,
      sliceMinY: Math.min(...components.flatMap(face => face.p.map(point => point[1]))),
      sliceMaxY: Math.max(...components.flatMap(face => face.p.map(point => point[1]))),
      parts: [...new Set(components.map(face => face.b2SlicePart))],
      sameScene: room === island,
      islandHasClipping: Boolean(island.b2Apertures || island.b2Aperture),
    };
  });
  assert.equal(mesh.apertures.length, 2, 'one lower island must be visible through two distinct B1 openings');
  assert(mesh.apertures.every(points=>points.length===4&&points.every(p=>p[1]===0)));
  const {west,east,lift,liftApron,liftBayColumnZ,feet,flights,platformY,gate1,gate2,clearHall}=mesh.layout;
  const center=b=>(b.minZ+b.maxZ)/2, span=b=>b.maxZ-b.minZ, transverse=b=>b.maxX-b.minX;
  assert(west.maxZ<mesh.lotus.z && mesh.lotus.z<east.minZ, 'the lotus stays on a solid span between the stair groups');
  assert(mesh.lotusFloor && mesh.oldWestFloor, 'neither the lotus nor the false old west hole is cut from the B1 slab');
  assert(mesh.singleLayout&&mesh.hallFloor, 'the full central hall is solid actual stone from the shared spec');
  assert.equal(clearHall.minZ,west.maxZ);
  assert.equal(clearHall.maxZ,east.minZ);
  assert(west.maxZ<gate1.z && gate1.z<east.minZ && east.maxZ<gate2.z,
    'the original Gate 1 edge meets the hall; the east head remains set back from Gate 2');
  assert(span(clearHall)>=15.5 && transverse(clearHall)>=25 &&
    mesh.lotus.z-west.maxZ>mesh.lotus.radius && east.minZ-mesh.lotus.z>mesh.lotus.radius,
    'the enlarged solid hall clears the lotus in both directions without increasing the roof diameter');
  assert(Math.abs(span(east)/span(west)-2.2)<.02 &&
    transverse(west)>7 && Math.abs(transverse(east)-transverse(west))<.4,
    'the long and compact openings remain distinct');
  assert.equal(flights.west.head,west.maxZ);
  assert.equal(flights.east.head,east.maxZ);
  assert(feet.west<flights.west.head && feet.east<flights.east.head,'both flights descend along the same station axis');
  assert(mesh.landingAreas[0].minZ>west.maxZ && mesh.landingAreas[0].maxZ<mesh.lotus.z &&
    mesh.landingAreas[1].minZ>east.maxZ,'the short upper landing opens onto the solid lotus hall');
  for(const [i,flight] of [flights.west,flights.east].entries()){
    assert((flight.head-mesh.upperStops[i].z)*flight.direction>0);
    assert((mesh.lowerTargets[i].z-mesh.upperStops[i].z)*flight.direction>0);
    assert(Math.cos(mesh.upperStops[i].yaw)*flight.direction>.8,'walk arrival faces down its own bank');
    const [a,b]=[mesh.upperStops[i],mesh.lowerTargets[i]], dx=b.x-a.x,dz=b.z-a.z;
    for(const [x,z] of mesh.columnCenters){
      const at=((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz);
      assert(at<=0 || at>=1 || Math.hypot(x-a.x-at*dx,z-a.z-at*dz)>.55,
        'an upright column must not block the view down the stairs');
    }
    const treads=mesh.treadCenters.filter(p=>i===0?p.z<mesh.lotus.z:p.z>mesh.lotus.z).sort((a,b)=>b.y-a.y);
    assert.equal(treads.length,flight.risers,'the actual stair mesh contains all of its treads');
    assert(treads.slice(1).every((p,j)=>(p.z-treads[j].z)*flight.direction>0),
      'the actual rendered treads descend in the direction shown by the map');
  }
  assert(lift.minZ<east.minZ && lift.maxZ>east.minZ && center(lift)<center(east),
    'the lift straddles the west rim, with the door on the solid side');
  assert(Math.abs((lift.minX+lift.maxX)-(east.minX+east.maxX))<.12,
    'EV2 is centered between the long rail sides');
  assert(Math.hypot((lift.minX+lift.maxX)/2-mesh.lotus.x,center(lift)-mesh.lotus.z)>mesh.lotus.radius,
    'the EV2 shaft center is outside the circular roof, rather than touching the lotus center');
  assert(mesh.ev2Floor && liftApron.maxZ===east.minZ && transverse(liftApron)===transverse(east),
    'the full granite approach remains solid across both glass wings and the central door');
  assert(feet.east-lift.maxZ>=3 && lift.maxZ<liftBayColumnZ && liftBayColumnZ<feet.east,
    'there is clear lower floor and a column bay between lift and stair foot');
  assert(mesh.ev2Entry.z<lift.minZ && mesh.ev2Entry.yaw===0,'the EV2 stop faces the door from the B1 apron');
  assert(mesh.localApproaches['b2-west'].every(p=>west.maxZ<p.z && p.z<mesh.lotus.z) &&
    mesh.localApproaches['b2-stairs'].some(p=>p.z>east.minZ&&p.z<east.maxZ&&p.x>east.maxX) &&
    mesh.localApproaches['b2-stairs'].at(-1).z>east.maxZ,
    'the short bank is reached entirely from the solid hall, long bank via its side glazing');
  const playable=mesh.platformLift;
  assert(playable.shaftMinX-playable.islandMinX>2&&playable.islandMaxX-playable.shaftMaxX>2&&
    playable.columnRows.some(z=>z>playable.shaftMaxZ&&z<playable.flightFootZ),
    'the playable B2 lift is also flanked by two aisles and separated by a column bay');
  assert.equal(mesh.floatingAccents,0,'floor accents must stop at both edges');
  assert(mesh.lowerEscalatorTrim.length>0&&mesh.lowerEscalatorTrim.every(f=>f.b2Vista&&f.p.every(p=>p[1]<=0)),
    'Canvas must clip lower stair trim to the holes, not paint it over the elevator apron');
  assert(mesh.sliceMinY<platformY&&mesh.sliceMaxY<=0, 'shared B2 scenery stays below B1');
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
  await page.addInitScript(()=>{
    for(const name of ['MetroStationRenderer','MetroStationLit']){
      let factory;
      Object.defineProperty(window,name,{configurable:true,get:()=>factory,set(make){
        factory=(...args)=>{
          const renderer=make(...args);
          if(renderer?.render){
            const render=renderer.render.bind(renderer);
            renderer.render=(scene,camera,options)=>{
              const {x,y,z,yaw,pitch,fov,horizontalFov,centerY}=camera;
              window.__testB1Camera={x,y,z,yaw,pitch,fov,horizontalFov,centerY};
              return render(scene,camera,options);
            };
          }
          return renderer;
        };
      }});
    }
  });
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
  const readMap = () => page.locator('#b1-map-svg').evaluate(svg => {
    const widths=Object.fromEntries(['west','clearHall','east'].map(id=>[id,
      Number(svg.querySelector(`[data-b1-map-area="${id}"]`)?.getAttribute('width'))]));
    const positions=['west','lotus','ev2','east'].map(id=>
      Number(svg.querySelector(`[data-b1-map-point="${id}"]`)?.getAttribute('cx')));
    const arrows=['west','east'].map(id=>svg.querySelector(`[data-b1-map-flight="${id}"]`)?.getAttribute('d'));
    return {widths,positions,arrows};
  });
  const map=await readMap();
  assert(map.widths.clearHall/map.widths.west>3.2 && Math.abs(map.widths.east/map.widths.west-2.2)<.02);
  for(const [i,d] of map.arrows.entries()){
    const [,start,end]=d.match(/^M ([\d.-]+) [\d.-]+ H ([\d.-]+)/).map(Number);
    assert(end<start,`layout arrow ${i} agrees with the same-direction slopes`);
  }
  assert(map.positions.every((x,i,a)=>i===0||x>a[i-1]), 'the SVG uses the same west → lotus → EV2 → east axis');
  await page.locator('#station-mode-cut').click();
  await page.locator('#cutaway-labels [data-b1-landmark="east"] circle').waitFor();
  assert.match(await page.locator('#cutaway-help').textContent(),/ô ngắn từ sảnh giếng trời.+ô dài từ phía Cổng soát vé 2.+cùng chiều dọc ga/);
  assert.equal(await page.locator('#cutaway-model').getAttribute('aria-describedby'),'cutaway-help');
  const cut=await page.locator('#cutaway-labels').evaluate(group=>['west','lotus','ev2','east'].map(id=>
    Number(group.querySelector(`[data-b1-landmark="${id}"] circle`)?.getAttribute('cx'))));
  assert(cut.every((x,i,a)=>i===0||x>a[i-1]), 'section leader locations have the same orientation as the map');
  await page.locator('#station-mode-walk').click();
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

  await select.selectOption('ev2');
  await go.click();
  await atB1(app);
  assert.match(await page.locator('#b1-route-scope').textContent(),/Chỉ quan sát sảnh EV2/);
  assert.equal(await app.getAttribute('data-b1-look-at'),'');
  assert.equal(await look.isVisible(),false,'the EV2 front must not show the West stair camera action');
  assert.equal(await descend.isVisible(),false,'the lift is not a playable descent');
  await grab(page, 'ev2-solid-apron', engine);
  const ev2Front=await rendererCamera(page), doorStep=page.locator('#walk-forward');
  for(let i=0;i<5;i++) await doorStep.click();
  const ev2Limit=await rendererCamera(page);
  assert(ev2Limit.z>ev2Front.z+.8,'the stone apron can actually be walked across');
  for(let i=0;i<3;i++) await doorStep.click();
  assert.deepEqual(await rendererCamera(page),ev2Limit,'ordinary walking stops before the lift door');
  assert.equal(await look.isVisible(),false);
  await atB1(app);

  // The head is now reached from the central hall, without circling the short hole.
  await select.selectOption('lotus');
  await go.click();
  await select.selectOption('b2-west');
  await go.click();
  await atB1(app);
  assert.equal(await app.getAttribute('data-b1-look-at'), 'west');
  assert.doesNotMatch(await page.locator('#b1-route-scope').textContent(),/Chỉ quan sát sảnh EV2/);
  assert.equal(await descend.isVisible(), false, 'the pictured west flight is for viewing only');
  const westPose=await pose(page), westCamera=await rendererCamera(page);
  await grab(page, 'west-stair-arrival', engine);
  await look.click();
  assert.equal(await look.getAttribute('aria-pressed'), 'true');
  const westAimedPose=await pose(page);
  assert.equal(westAimedPose.split(' rotate(')[0],westPose.split(' rotate(')[0],
    'aiming the west gaze never changes the walker position');
  assert.notEqual(westAimedPose,westPose,'the west gaze may turn toward the opening');
  assert.notDeepEqual(await rendererCamera(page),westCamera);
  assert.equal(await descend.isVisible(), false);
  await grab(page, 'west-look-in-place', engine);
  await look.click();
  assert.equal(await pose(page),westPose,'the west gaze restores its prior heading');
  assert.deepEqual(await rendererCamera(page), westCamera, 'the west gaze is also reversible');
  const step=page.locator('#walk-forward');
  for(let i=0;i<10;i++) await step.click();
  await atB1(app);
  assert.equal(await app.getAttribute('data-b1-look-at'), 'west');
  assert.equal(await descend.isVisible(), false);

  await select.selectOption('b2-stairs');
  await go.click();
  await atB1(app);
  assert.equal(await app.getAttribute('data-b1-look-at'), 'east');
  await grab(page, 'b1-stair-arrival', engine);
  const arrivalPose=await pose(page), arrivalCamera=await rendererCamera(page);
  const hit=await look.boundingBox();
  assert(hit?.width>=44 && hit?.height>=44, 'the look button has a 44px target immediately on arrival');
  await page.locator('#view-canvas').focus();
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'b1-look-down');
  await page.keyboard.press('Enter');
  await atB1(app);
  assert.equal(await pose(page), arrivalPose, 'looking does not move the B1 walker');
  assert.equal(await look.getAttribute('aria-pressed'), 'true');
  assert.notDeepEqual(await rendererCamera(page),arrivalCamera);
  await grab(page, 'b1-look-in-place', engine);
  await page.keyboard.press('Enter');
  assert.equal(await look.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(await rendererCamera(page), arrivalCamera, 'looking again restores exact original orientation');
  await lookDown(page);
  const before = await pose(page);
  const forward = page.locator('#walk-forward');
  for(let i=0;i<8;i++) await forward.click();
  const reached = await pose(page), reachedCamera=await rendererCamera(page);
  assert.notEqual(reached, before, 'the walker moves from the guided stop to the stair lip');
  for(let i=0;i<3;i++) await forward.click();
  const rail = await pose(page);
  assert(Math.abs((await rendererCamera(page)).z-reachedCamera.z)<.008,
    'the guarded lip prevents forward progress even if the walker slides sideways');
  await atB1(app);
  assert.equal(await descend.isVisible(), true);
  await grab(page, 'b1-stair-lip', engine);
  await page.locator('#view-canvas').focus();
  await page.keyboard.press('=');
  const railCamera = await rendererCamera(page);

  // The in-situ view is not the existing panorama/reference mode.
  await page.locator('#b1-public-view').selectOption({ label:'Nhìn xuống ke B2' });
  assert.equal(await app.getAttribute('data-b1-view'), 'gallery');
  await page.locator('#b1-view-return').click();
  await atB1(app);
  assert.equal(await pose(page), rail);
  assert.deepEqual(await rendererCamera(page), railCamera, 'leaving inspection restores the exact view, including zoom/pitch');
  await grab(page, 'b1-stair-lip-restored', engine);

  await descend.click();
  assert.equal(await app.getAttribute('data-zone'), 'platform');
  assert.equal(await app.getAttribute('data-b2-source'), 'continuous');
  await page.locator('#b1-transit-return').click();
  await atB1(app);
  assert.equal(await pose(page), rail);
  assert.equal(await descend.isVisible(), true);
  assert.deepEqual(await rendererCamera(page), railCamera, 'returning from B2 restores the exact view, including zoom/pitch');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'view-canvas');
  await grab(page, 'b1-after-b2-return', engine);
  await sideEvidence(page, engine, go, app);
  assert.deepEqual(errors, []);
});

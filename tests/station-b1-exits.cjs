const assert = require('node:assert/strict');
const { once } = require('node:events');
const { readFile } = require('node:fs/promises');
const { createServer } = require('node:http');
const { extname, resolve, sep } = require('node:path');
const { test, before, after } = require('node:test');
const { chromium } = require('playwright');

let server, browser, url;
const base = resolve(__dirname, '..');
before(async () => {
  server = createServer(async (request, response) => {
    try {
      const path = new URL(request.url, 'http://localhost').pathname;
      const file = resolve(base, '.' + (path === '/game/station' ? path + '.html' : path));
      assert(file.startsWith(base + sep));
      const body = await readFile(file);
      response.writeHead(200, { 'Content-Type': {'.html':'text/html','.css':'text/css','.js':'text/javascript'}[extname(file)] || 'application/octet-stream' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = `http://127.0.0.1:${server.address().port}/game/station`;
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_BIN || undefined,
    args: ['--disable-webgl']
  });
});
after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
});

async function open(t, mobile = false) {
  const ctx = await browser.newContext({
    viewport: mobile ? {width:390,height:844} : {width:1440,height:900},
    isMobile: mobile, hasTouch: mobile, reducedMotion: 'reduce'
  });
  t.after(() => ctx.close());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => { if(response.status() >= 400) errors.push(response.url()); });
  await page.goto(url);
  assert.equal(await page.locator('#station-app').getAttribute('data-scene'), '3d');
  await page.locator('#b1-map summary').click();
  // The <details> toggle that builds the SVG runs after the click.
  await page.locator('#b1-map-svg .b1-map-position').waitFor({state:'attached'});
  return {page, errors};
}
const pose = page => page.locator('.b1-map-position').getAttribute('transform');
// Across the station axis is now the map's vertical component.
const transverse = p => p.match(/translate\(\S+ (\S+)\)/)[1];
const selected = page => page.locator('#b1-exit-route').inputValue();
const branch = page => page.locator('#station-app').getAttribute('data-b1-branch');

for (const mobile of [false, true]) test(`public B1 ↔ all four exits on ${mobile?'mobile':'desktop'}`,{timeout:60000},async t => {
  const {page, errors} = await open(t,mobile);
  const home = await pose(page);
  for (const id of ['1','2','3','6']) {
    const button = page.locator(`#b1-map-routes [data-b1-exit-walk="${id}"]`);
    assert((await button.boundingBox()).height >= 44);
    await button.click();
    assert.equal(await branch(page), id);
    assert.equal(await selected(page), id);
    assert.match(await page.locator('#b1-route-readout').textContent(), /điểm dừng trong nhà/);
    const view = await pose(page);
    await page.locator('#b1-route-inward').click();
    const inward = await pose(page);
    assert.equal(view.split(' rotate')[0], inward.split(' rotate')[0]);
    assert.notEqual(view, inward);
    for(let i=0;i<4;i++)await page.locator('#walk-forward').click();
    assert.notEqual(await pose(page), inward);
    assert.doesNotMatch(await page.locator('#b1-route-readout').textContent(), /điểm dừng trong nhà/);
    await page.locator('#b1-exit-route').selectOption('home');
    await page.locator('#b1-route-go').click();
    assert.equal(await selected(page), 'home');
    assert.equal(await pose(page), home);
  }
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
});

test('reference switches to a walk, and gate approaches never auto-cross', {timeout:60000}, async t => {
  const {page, errors} = await open(t);
  const from = await pose(page);
  await page.locator('#exit-open').click();
  await page.locator('#exit-dialog [data-variant="6"]').click();
  assert.equal(await pose(page), from);
  await page.locator('#exit-walk-to').click();
  assert.equal(await page.locator('#exit-dialog').isVisible(), false);
  assert.equal(await selected(page), '6');
  assert.equal(await branch(page), '6');
  const action = page.locator('#b1-fare-transition');
  await action.click();
  assert.equal(await selected(page), 'gates');
  assert.equal(await action.textContent(), 'Qua cổng (mô phỏng)');
  assert.equal(await page.locator('#station-app').getAttribute('data-b1-fare'), 'public');
  await action.click();
  assert.equal(await page.locator('#station-app').getAttribute('data-b1-fare'), 'paid');
  assert.equal(await page.locator('#b1-map-routes').isVisible(), false);
  await page.locator('#b1-route-go').click(); // lotus
  await action.click();
  assert.equal(await selected(page), 'gate-out');
  assert.equal(await action.textContent(), 'Ra sảnh ngoài (mô phỏng)');
  assert.deepEqual(errors, []);
});

test('Exit 1 to Gate 1 walks through B1 instead of jumping in full motion', {timeout:45000}, async t => {
  const {page, errors} = await open(t);
  await page.locator('#b1-map-routes [data-b1-exit-walk="1"]').click();
  const start = await pose(page);
  await page.locator('#motion-toggle').click();
  await page.locator('#b1-fare-transition').click();
  await page.waitForFunction(() => document.querySelector('#station-app').dataset.b1RouteStop === 'walking');
  assert(await page.locator('.b1-map-path').getAttribute('points'));
  await page.waitForFunction(from => {
    const transform = document.querySelector('.b1-map-position').getAttribute('transform');
    return transform.split(' rotate')[0] !== from.split(' rotate')[0] &&
      document.querySelector('#station-app').dataset.b1RouteStop === 'walking';
  },start);
  await page.waitForFunction(() => document.querySelector('#station-app').dataset.b1RouteStop === 'arrived');
  assert.equal(await selected(page), 'gates');
  assert.equal(await page.locator('#b1-fare-transition').textContent(), 'Qua cổng (mô phỏng)');
  assert.equal(await page.locator('#station-app').getAttribute('data-b1-fare'), 'public');
  assert.deepEqual(errors, []);
});

test('walking in from Exit 1 hands off the keyboard and shows a simulated cue before the rail', {timeout:45000}, async t => {
  const {page, errors} = await open(t);
  const app = page.locator('#station-app'), cue = page.locator('#b1-inward-cue');
  await page.locator('#b1-map-routes [data-b1-exit-walk="1"]').click();
  // Manual steps inside the end-wall branch stay in it rather than snapping to the hall.
  await page.locator('#view-canvas').focus();
  for(const key of ['w','w','s']){
    await page.keyboard.press(key);
    assert.equal(await branch(page),'1');
  }
  const from = await pose(page);
  await page.locator('#b1-route-inward').press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'view-canvas');
  const turned = await pose(page);
  assert.equal(turned.split(' rotate')[0],from.split(' rotate')[0]);
  assert.equal(await selected(page),'gates');
  assert.match(await cue.textContent(), /Mô phỏng.*miệng hành lang/);
  await page.keyboard.press('w');
  assert.notEqual(await pose(page),turned);
  // Exit 1 closes the end of the north corridor on a skewed flight: walking in
  // from the stair foot asks only to bear left onto the corridor axis, never
  // for a turn, and the cue clears without one.
  for(let i=0; i<24 && !(await cue.textContent()).includes('sảnh ngoài'); i++) await page.keyboard.press('w');
  assert.match(await cue.textContent(), /Chếch trái theo sảnh ngoài/);
  for(let i=0; i<24 && await cue.isVisible(); i++){
    assert.doesNotMatch(await cue.textContent(), /Rẽ|Quay/);
    await page.keyboard.press('w');
  }
  assert.equal(await cue.isVisible(),false);
  assert.equal(await branch(page),'');
  assert.equal(await app.getAttribute('data-b1-fare'),'public');
  await page.keyboard.press('Tab');
  assert.notEqual(await page.evaluate(() => document.activeElement.id),'view-canvas');
  assert.deepEqual(errors,[]);
});

test('a diagonal step at the north wall beside Exit 1 slides along it', {timeout:45000}, async t => {
  const {page, errors} = await open(t);
  await page.locator('#b1-map-routes [data-b1-exit-walk="1"]').click();
  await page.waitForFunction(() => document.querySelector('#station-app').dataset.b1Branch === '1');
  await page.locator('#view-canvas').focus();
  // The stair foot stands at the hall edge, so the solid wall beside it is the north wall,
  // a recess's width beyond the escalator: back out along the skewed flight, sidestep north
  // past that recess, then turn to face the wall diagonally.
  for(const key of [...Array(4).fill('s'),...Array(10).fill('d'),'ArrowRight']) await page.keyboard.press(key);
  assert.equal(await branch(page),'');
  const seen = [];
  for(let i=0;i<8;i++){ await page.keyboard.press('w'); seen.push(await pose(page)); }
  assert.equal(new Set(seen).size, seen.length, 'each step keeps moving along the wall');
  assert.equal(new Set(seen.slice(-4).map(transverse)).size, 1, 'the wall still stops the walker');
  assert.equal(await branch(page),'');

  // The same diagonal slides on into the corner of the recess beside the escalator, which
  // is not the Exit 1 foot.
  for(let i=0; i<12; i++) await page.keyboard.press('w');
  const corner = await pose(page);
  await page.keyboard.press('w');
  assert.equal(await pose(page), corner, 'the recess corner stops the walker');
  assert.equal(await branch(page),'');
  // The flight's bay side is open floor, so the skewed edge left to slide on is its foot:
  // sidestep out past the bay side, turn back and walk diagonally into the foot line.
  await page.locator('#b1-map-routes [data-b1-exit-walk="1"]').click();
  await page.locator('#view-canvas').focus();
  for(const key of [...Array(7).fill('a'),'ArrowRight','ArrowRight']) await page.keyboard.press(key);
  assert.equal(await branch(page),'','the open floor beside the flight is outside the Exit 1 foot');
  const inside = [];
  for(let i=0;i<7;i++){ await page.keyboard.press('w'); inside.push(await pose(page)); }
  assert.equal(new Set(inside).size, inside.length);
  assert.notEqual(transverse(inside[4]), transverse(inside[6]), 'the walker is carried along the skewed flight');
  assert.equal(await branch(page),'1');
  assert.deepEqual(errors, []);
});

test('the B1 diagram exposes the added voids and reversible public reference', {timeout:45000}, async t => {
  const {page, errors} = await open(t,true);
  const before = await pose(page);
  const views = page.locator('#b1-public-view');
  await views.selectOption('aisle');
  assert.match(await page.locator('#b1-public-view-note').textContent(),/sàn đá/);
  assert.equal(await pose(page),before);
  await page.locator('#b1-view-return').click();
  assert.equal(await pose(page),before);
  await page.locator('#station-mode-cut').click();
  assert.match(await page.locator('#cutaway-help').textContent(),/hai ô thông tầng/);
  const model=page.locator('#cutaway-model');
  await page.waitForFunction(()=>Number(document.querySelector('#cutaway-model').dataset.faces)>100);
  const count = Number(await model.getAttribute('data-faces'));
  await page.locator('[data-cut-layer="B1"]').uncheck();
  await page.waitForFunction(old=>Number(document.querySelector('#cutaway-model').dataset.faces)<old,count);
  await page.locator('#station-mode-walk').click();
  assert.equal(await pose(page),before);
  assert.deepEqual(errors,[]);
});

test('B1 map exit badges do not overlap, B2 trail does not claim fare-gate passage, and gate crossing stays active when stepping closer', {timeout:45000}, async t => {
  const {page, errors} = await open(t, true);
  await page.locator('#b1-map-svg .b1-map-exit').first().waitFor();
  const badges = await page.evaluate(() => [...document.querySelectorAll('#b1-map-svg .b1-map-exit')].map(el => ({
    cx: Number(el.getAttribute('cx')),
    cy: Number(el.getAttribute('cy')),
    r: Number(el.getAttribute('r')),
  })));
  assert.equal(badges.length, 4);
  for (let i = 0; i < badges.length; i++) {
    for (let j = i + 1; j < badges.length; j++) {
      const dist = Math.hypot(badges[i].cx - badges[j].cx, badges[i].cy - badges[j].cy);
      assert(dist >= badges[i].r + badges[j].r, `exit badges ${i} and ${j} overlap: dist=${dist}`);
    }
  }

  // Opening separate B2 reference from unpaid B1 must not mark a fare-gate step as passed.
  await page.locator('#b1-transit-open').click();
  assert.equal(await page.locator('#station-app').getAttribute('data-zone'), 'approach');
  const trailSteps = await page.locator('.wf-trail li').allTextContents();
  assert.equal(trailSteps.length, 2);
  assert(trailSteps.every(text => !/Cổng vé/i.test(text)));
  assert.equal(await page.locator('.wf-trail li[data-passed="true"]').count(), 0);
  await page.locator('#b1-transit-return').click();
  assert.equal(await page.locator('#station-app').getAttribute('data-zone'), 'concourse');
  assert.equal(await page.locator('#station-app').getAttribute('data-b1-fare'), 'public');

  // Stepping closer to Fare Gate 1 keeps the crossing button ready for one-click crossing.
  const action = page.locator('#b1-fare-transition');
  await action.click();
  assert.equal(await action.textContent(), 'Qua cổng (mô phỏng)');
  await page.locator('#walk-forward').click();
  assert.equal(await action.textContent(), 'Qua cổng (mô phỏng)');
  await action.click();
  assert.equal(await page.locator('#station-app').getAttribute('data-b1-fare'), 'paid');

  // Continuous paid B1 → B2 stair entrance → B2 platform → return to paid B1.
  assert.equal(await page.locator('#b1-exit-route').inputValue(), 'lotus');
  assert.equal(await page.locator('#b1-route-home').count(), 0, 'the picker is the only way home');
  await page.locator('#b1-exit-route').selectOption('b2-stairs');
  await page.locator('#b1-route-go').click();
  assert.equal(await page.locator('#station-app').getAttribute('data-at-b2-portal'), 'true');
  const descendBtn = page.locator('.wf-stair-action');
  assert.equal(await descendBtn.isVisible(), true);
  await descendBtn.click();
  assert.equal(await page.locator('#station-app').getAttribute('data-zone'), 'platform');
  assert.equal(await page.locator('#station-app').getAttribute('data-b2-source'), 'continuous');
  assert.equal(await page.locator('#b1-gallery-note').isHidden(), true);
  await page.locator('#b1-transit-return').click();
  assert.equal(await page.locator('#station-app').getAttribute('data-zone'), 'concourse');
  assert.equal(await page.locator('#station-app').getAttribute('data-b1-fare'), 'paid');
  assert.equal(await page.locator('#station-app').getAttribute('data-at-b2-portal'), 'true');
  assert.deepEqual(errors, []);
});

test('EV1 follows B1F from the west end wall to the first Exit 1 riser', async t => {
  const {page} = await open(t);
  const {ratio,pier,call,pad,mat,entry,door} = await page.evaluate(() => {
    const {layout:{ev1,hall},scene, fare} = window.MetroStationWorld.zones.find(z=>z.id==='concourse');
    const first=scene.faces.find(f=>f.fill==='#777d79'&&f.p.every(v=>v[2]<hall.minZ&&v[1]<.2));
    const span=Math.min(...first.p.map(v=>v[2]))-ev1.wallZ;
    const extent=fill=>{
      const zs=scene.faces.filter(f=>f.fill===fill&&f.p.every(([x,,z])=>x>ev1.x-1&&z<hall.minZ))
        .flatMap(f=>f.p.map(v=>v[2]));
      return [Math.min(...zs),Math.max(...zs)];
    };
    return {ratio:(ev1.z-ev1.wallZ)/span,pier:(ev1.pierZ-ev1.wallZ)/span,
      call:extent('#39464a'),pad:extent('#d9b347'),mat:extent('#454846'),entry:fare.ev1Entry,door:ev1};
  });
  const mid=([a,b])=>(a+b)/2;
  assert(ratio>.47&&ratio<.50&&pier>.74&&pier<.80);
  assert(Math.abs(mid(call)-mid(pad))<.001&&pad[1]<mat[0]);
  assert(Math.abs(mid(mat)-door.z)<.001&&entry.x<door.x&&entry.z===door.z&&entry.yaw===Math.PI/2);
});

test('EV1 bay preserves the door axis, pier clearance and paired end doors',async t=>{
  const {page}=await open(t);
  const bay=await page.evaluate(()=>{
    const {scene,layout:{ev1},obstacles,walkRegions}=window.MetroStationWorld.zones.find(z=>z.id==='concourse');
    const west=walkRegions.find(r=>!r.local&&Math.abs(r.minZ-ev1.wallZ-.23)<.001);
    const width=ev1.x-(west.minX-.23);
    const frame=scene.faces.filter(f=>f.fill==='#8f9997'&&f.p.every(v=>v[2]===ev1.wallZ));
    const xs=frame.flatMap(f=>f.p.map(v=>v[0]));
    const pier=obstacles.find(o=>o.maxX===ev1.x&&ev1.pierZ>o.minZ&&ev1.pierZ<o.maxZ);
    const glass=scene.faces.filter(f=>f.fill==='#273436'&&f.p.every(v=>Math.abs(v[2]-ev1.z)<.62));
    const single=scene.faces.find(f=>f.fill==='#8f9997'&&f.p.every(v=>Math.abs(v[0]-west.minX+.23)<.001));
    const zs=single.p.map(v=>v[2]);
    const notice=scene.signs.find(s=>s.panel==='exit1-poster'&&s.z<-31);
    const side=scene.faces.find(f=>f.fill==='#b6b9b2'&&f.p.every(v=>Math.abs(v[0]-west.minX+.23)<.001));
    const corner=Math.min(...side.p.map(v=>v[2]));
    const exit=scene.signs.find(s=>s.panel==='lift-exit'&&s.z<-31);
    const labels=scene.faces.filter(f=>f.fill==='#b8502c');
    const gap=exit.z-exit.width/2-Math.max(...labels.flatMap(f=>f.p.map(v=>v[2])));
    return {labelCount:labels.length,gap,width,depth:corner-ev1.wallZ,wall:ev1.wallZ,doorX:ev1.x,pierZ:ev1.pierZ,
      clearance:west.minX-.23-notice.x-notice.width/2,pair:Math.max(...xs)-Math.min(...xs),single:Math.max(...zs)-Math.min(...zs),
      center:(Math.max(...xs)+Math.min(...xs))/2-(west.minX-.23),leaves:frame.length,
      projection:ev1.x-pier.minX-.17,axis:ev1.z,windows:glass.map(f=>f.p[0][0]-ev1.x),
      panels:scene.signs.filter(s=>s.z<-31&&s.panel).map(s=>s.panel)};
  });
  assert.equal(bay.axis,-37.15);
  assert.equal(bay.labelCount,2);
  assert(bay.gap>.60,'keep the orange notices near the cabinet and clear of the yellow sign');
  assert.equal(bay.leaves,2);
  assert.equal(bay.doorX,-6.9);
  assert(Math.abs(bay.pierZ+35.57)<.001&&Math.abs(bay.wall+39.906)<.001);
  assert(Math.abs(bay.width-4.442*1.04)<.001&&Math.abs(bay.depth-5.20*1.04)<.001);
  assert(bay.center/bay.width>=.36&&bay.center/bay.width<=.37);
  assert(bay.clearance>.35,'the rail-side notice must remain on its backing');
  assert(Math.abs(bay.pair-1.4)<.001&&Math.abs(bay.single/bay.pair-.55)<.001);
  assert(Math.abs(bay.projection-.70)<.001);
  assert.equal(bay.windows.length,2);
  assert(bay.windows.every(d=>d>.10),'both EV1 leaves sit behind the cladding');
  assert(bay.panels.includes('lift-direction')&&bay.panels.includes('lift-exit'));
});

test('EV1 ceiling meets the hall, supports both hangers and leaves the frame unchanged',async t=>{
  const {page}=await open(t);
  const data=await page.evaluate(()=>{
    const {scene,layout:{ev1,hall}}=window.MetroStationWorld.zones.find(z=>z.id==='concourse');
    const sign=scene.signs.find(s=>s.panel==='lift-direction');
    const local=scene.faces.filter(f=>f.p.every(([x,,z])=>x<=ev1.x&&z<=hall.minZ&&z>=ev1.wallZ));
    const heights=color=>[...new Set(local.filter(f=>f.fill===color).flatMap(f=>f.p.map(v=>+v[1].toFixed(3))))].sort((a,b)=>a-b);
    const joints=local.filter(f=>f.fill==='#858f8d'&&f.p[0][2]<ev1.z)
      .map(f=>+(f.p[0][2]+.005-ev1.wallZ).toFixed(3));
    const frame=scene.faces.find(f=>f.fill==='#424947'&&f.p.every(v=>Math.abs(v[2]-ev1.z)<.63));
    const rods=local.filter(f=>f.fill==='#535b60');
    const supports=new Set(rods.map(f=>f.p[0][0]));
    const panel=local.find(f=>f.fill==='#fffff7'&&f.mat===5);
    const span=i=>Math.max(...panel.p.map(v=>v[i]))-Math.min(...panel.p.map(v=>v[i]));
    const lamp={size:[span(0),span(2)],height:panel.p[0][1],
      clear:Math.max(...panel.p.map(p=>p[0]))<Math.min(...rods.flatMap(f=>f.p.map(p=>p[0])))};
    const ceiling=local.filter(f=>f.mat===2&&f.p.every(v=>v[1]===3.05));
    const area=ceiling.reduce((sum,{p})=>sum+(p[1][0]-p[0][0])*(p[2][2]-p[0][2]),0);
    return {area,joints,lamp,supports:supports.size,top:sign.y+sign.height/2,hangers:heights('#535b60'),
      front:heights('#c0c2ba'),side:heights('#b6b9b2'),head:frame.p[0][1],
      width:Math.abs(frame.p[2][2]-frame.p[0][2])};
  });
  assert(Math.abs(data.area-4.442*1.04*8.706)<.001);
  assert.deepEqual(data.front,[3.05,4.06]);
  assert.deepEqual(data.side,[3.05,4.06]);
  assert.equal(data.supports,2);
  assert(data.lamp.size.every(n=>Math.abs(n-.77)<.001)&&data.lamp.clear);
  assert(data.lamp.height>3.03&&data.lamp.height<3.05);
  assert.deepEqual(data.hangers,[2.85,3.05]);
  assert(Math.abs(data.top-data.hangers[0])<.001);
  assert.equal(data.head,2.24);
  assert(Math.abs(data.width-1.24)<.001);
  assert.deepEqual(data.joints,[.427,.854,1.282,1.709]);
});

test('Canvas keeps the EV1 ceiling in front of the taller hall wall and Exit 1 landing',async t=>{
  const {page}=await open(t);
  const samples=await page.evaluate(()=>{
    const {scene,fare}=window.MetroStationWorld.zones.find(z=>z.id==='concourse');
    const result=[];
    for(const [width,height] of [[850,512],[360,410]]){
      const canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      const renderer=window.MetroStationRenderer(canvas),ctx=canvas.getContext('2d');
      // Sample inside the projected tiles, on both sides of the hanging
      // sign and looking back at the stair soffit and plant room.
      for(const [x,z,yaw,pitch,u,v] of [
        [-10.35,-32.20,1.63,.50,-7.97,-31.34],
        [-8.15,-34.95,.10,.47,-7.39,-32.53],
        [-8.15,-34.95,-2.094,.65,-11.176,-34.214],
        [-8.15,-34.95,-1.57,.52,-11.168,-34.446],
        [-7.60,-38.80,-1.047,.65,-10.787,-35.775],
        [-7.60,-32.20,-2.62,.65,-10.817,-33.885]
      ]){
        renderer.render(scene,{...fare.ev1Entry,x,z,yaw,pitch});
        const tile=scene.faces.find(f=>f.p.every(p=>p[1]===3.05)&&
          f.p[0][0]<u&&f.p[2][0]>u&&f.p[0][2]<v&&f.p[2][2]>v);
        const point=renderer.project([u,3.05,v]);
        const [r,g,b]=ctx.getImageData(Math.floor(point.x),Math.floor(point.y),1,1).data;
        result.push({width,yaw,visible:point.visible,actual:r<<16|g<<8|b,expected:parseInt(tile.fill.slice(1),16)});
      }
    }
    return result;
  });
  assert(samples.every(s=>s.visible&&s.actual===s.expected),JSON.stringify(samples));
});

test('all six EV1 downlight rims clear the stone pier',async t=>{
  const {page}=await open(t);
  const lights=await page.evaluate(()=>{
    const {scene,layout:{ev1,hall},obstacles}=window.MetroStationWorld.zones.find(z=>z.id==='concourse');
    const pier=obstacles.find(o=>o.maxX===ev1.x&&ev1.pierZ>o.minZ&&ev1.pierZ<o.maxZ);
    // Include the walking clearance around the pier as a margin for the trim.
    return scene.faces.filter(f=>f.fill==='#737a76'&&f.p.every(([x,,z])=>
      x<ev1.x&&x>ev1.x-4.62&&z>ev1.wallZ&&z<hall.minZ)).map(({p})=>{
      const xs=p.map(v=>v[0]),zs=p.map(v=>v[2]);
      return Math.max(...xs)<pier.minX||Math.min(...zs)>pier.maxZ||Math.max(...zs)<pier.minZ;
    });
  });
  assert.equal(lights.length,6);
  assert(lights.every(Boolean),'a downlight rim overlaps the EV1 pier clearance');
});

test('EV1 faces one closed door and has two call heights above a transverse tactile stop',async t=>{
  const {page}=await open(t);
  const data=await page.evaluate(()=>{
    const {scene,layout:{ev1},walkRegions}=window.MetroStationWorld.zones.find(z=>z.id==='concourse');
    const bay=walkRegions.find(r=>!r.local&&Math.abs(r.minZ-ev1.wallZ-.23)<.001);
    const wall=bay.minX-.23;
    const opposite=color=>scene.faces.filter(f=>f.fill===color&&f.p.every(([x,,z])=>
      x>=wall&&x<bay.minX&&Math.abs(z-ev1.z)<1));
    const leaves=opposite('#e9ebe6');
    const zs=leaves.flatMap(f=>f.p.map(v=>v[2]));
    const buttons=scene.faces.filter(f=>f.fill==='#eceddf'&&f.p.every(v=>Math.abs(v[2]-ev1.callZ)<.05));
    const icon=scene.signs.find(s=>s.panel==='wheelchair'&&s.z===ev1.callZ);
    const pad=scene.faces.find(f=>f.fill==='#d9b347'&&f.p.every(([x,,z])=>x>ev1.x-1&&Math.abs(z-ev1.callZ)<.3));
    const span=i=>Math.max(...pad.p.map(v=>v[i]))-Math.min(...pad.p.map(v=>v[i]));
    return {leaves:leaves.length,center:(Math.min(...zs)+Math.max(...zs))/2,
      handle:opposite('#4f595c')[0].p[0][2],heights:buttons.map(f=>f.p[0][1]).sort((a,b)=>a-b),
      icon:icon.y,priority:scene.signs.some(s=>s.panel==='lift-priority'&&s.z===ev1.callZ),
      crossbar:span(2)/span(0)};
  });
  assert.equal(data.leaves,1);
  assert(Math.abs(data.center+39.906-5.408*.49)<.001&&data.handle>data.center);
  assert.equal(data.heights.length,2);
  assert(data.priority&&data.heights[0]<data.icon&&data.icon<data.heights[1]);
  assert(data.crossbar>1.5,'the tactile stop extends along the wall');
});

test('Canvas keeps the Exit 1 notice, rail and EV1 board back visible',async t=>{
  const {page}=await open(t);
  const pixels=await page.evaluate(()=>{
    const {scene,exitStops,fare,layout:{ev1}}=window.MetroStationWorld.zones.find(z=>z.id==='concourse');
    const canvas=document.createElement('canvas');
    canvas.width=850;canvas.height=512;
    const renderer=window.MetroStationRenderer(canvas),ctx=canvas.getContext('2d');
    const count=(point,colors)=>{
      const {x,y}=renderer.project(point);
      const {data}=ctx.getImageData(Math.round(x)-6,Math.round(y)-6,13,13);
      let hits=0;
      for(let i=0;i<data.length;i+=4)
        if(colors.includes(data[i]<<16|data[i+1]<<8|data[i+2]))hits++;
      return hits;
    };
    const notice=scene.signs.find(s=>s.panel==='exit1-poster'&&s.z<-31);
    const sign=scene.signs.find(s=>s.panel==='lift-direction');
    const samples=[];
    for(const [yaw,pitch] of [[2.30,.05],[2.15,-.62]]){
      renderer.render(scene,{...exitStops[1],yaw,pitch});
      // At the downward limit only the bottom strip of the notice is on screen.
      samples.push(count([notice.x,notice.y-.31,notice.z],[0xf3f2e9]),
        count([-11.60,.96,-34.31],[0x7b8886,0xd6d9d0]));
    }
    renderer.render(scene,{...fare.ev1Entry,yaw:.62,pitch:.19});
    samples.push(count(sign,[0x334855,0x455760]));
    renderer.render(scene,{...fare.ev1Entry,z:ev1.pierZ,yaw:Math.PI/2,pitch:-.07});
    for(const offset of [.62,1.16,1.70])
      samples.push(count([ev1.x,1.55,ev1.pierZ+offset],[0x918f85]));
    return samples;
  });
  assert(pixels.every(n=>n>10), 'notice, rail, back panel and shelf samples: '+pixels.join(', '));
});

test('EV1 lettering shares a left edge and both lifts use the same exit pictogram',async t=>{
  const {page}=await open(t);
  const panels=await page.evaluate(()=>{
    const zones=window.MetroStationWorld.zones;
    const room=zones.find(z=>z.id==='concourse').scene;
    const platform=zones.find(z=>z.id==='platform').scene;
    return [room.signs.find(s=>s.panel==='lift-direction'),
      room.signs.find(s=>s.panel==='lift-exit'&&s.z<-31),
      platform.signs.find(s=>s.text==='Lối ra'&&s.x<0&&s.width<1)].map(sign=>{
      const ctx=document.createElement('canvas').getContext('2d');
      const lines={};
      ctx.fillText=(text,x,y)=>{
        lines[text]={x:ctx.getTransform().transformPoint({x,y}).x,align:ctx.textAlign,font:ctx.font};
      };
      window.MetroStationPanel(ctx,sign,sign.width,sign.height);
      return lines;
    });
  });
  assert(panels.every(panel=>panel['↓↑']));
  const vn=panels[0]['Thang máy'],en=panels[0].Elevator;
  assert.equal(vn.align,'left');
  assert.equal(en.align,'left');
  assert.equal(vn.x,en.x);
  assert.match(vn.font,/bold|700/);
  assert.doesNotMatch(en.font,/bold|700/);
});

test('Canvas keeps the EV1 arrowhead and underside intact on the approach',async t=>{
  const {page}=await open(t);
  const samples=await page.evaluate(()=>{
    const {scene,fare}=window.MetroStationWorld.zones.find(z=>z.id==='concourse');
    const board=scene.signs.find(s=>s.panel==='lift-direction');
    const {x,y,z,yaw,width:w,height:h}=board;
    const point=(u,v,d=0)=>[x+u*Math.cos(yaw)+d*Math.sin(yaw),y-v,z-u*Math.sin(yaw)+d*Math.cos(yaw)];
    const result=[];
    for(const [width,height] of [[850,512],[360,410]]){
      const canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      const renderer=window.MetroStationRenderer(canvas),ctx=canvas.getContext('2d');
      const hits=(at,[r,g,b])=>{
        const {x,y}=renderer.project(at);
        const {data}=ctx.getImageData(Math.floor(x)-2,Math.floor(y)-2,5,5);
        // On mobile the diagonal can be thinner than one solid pixel.
        let n=0;
        for(let i=0;i<data.length;i+=4)
          if(Math.abs(data[i]-r)+Math.abs(data[i+1]-g)+Math.abs(data[i+2]-b)<24)n++;
        return n;
      };
      for(const [x,z,yaw,pitch] of [[-8.70,-32.20,1.99757,.71449],[-8.70,-32.75,1.50673,.76022],
        [-8.15,-32.20,2.32798,.82],[-8.15,-31.65,2.652,.71],[-8.70,-32.75,1.86673,.76022]]){
        renderer.render(scene,{...fare.ev1Entry,x,z,yaw,pitch});
        // Sample both diagonal strokes, away from the horizontal shaft.
        const arrow=[-.14,.14].map(v=>hits(point(-.39*w-.09*h,v*h),[37,38,28]));
        const underside=[-.40,0,.40].map(u=>hits(point(u,h/2,.0425),[55,67,75]));
        result.push({width,x,z,arrow,underside});
      }
    }
    return result;
  });
  for(const s of samples){
    assert(s.arrow.every(n=>n>0),'clipped arrowhead '+JSON.stringify(s));
    assert(s.underside.every(n=>n>0),'wall covers board '+JSON.stringify(s));
  }
});

test('Canvas keeps the EV1 call panel, exit sign and red cabinet ahead of the cladding',async t=>{
  const {page}=await open(t);
  const samples=await page.evaluate(()=>{
    const {scene,fare}=window.MetroStationWorld.zones.find(z=>z.id==='concourse');
    const result=[];
    for(const [width,height] of [[850,512],[360,410]]){
      const canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      const renderer=window.MetroStationRenderer(canvas),ctx=canvas.getContext('2d');
      for(const [x,z,yaw,pitch] of [[-8.15,-35.50,2.21,-.26],[-7.60,-37.15,2.85,-.30]]){
        renderer.render(scene,{...fare.ev1Entry,x,z,yaw,pitch});
        const {data}=ctx.getImageData(0,0,width,height);
        let cabinet=0,frame=0,display=0;
        for(let i=0;i<data.length;i+=4){
          const color=data[i]<<16|data[i+1]<<8|data[i+2];
          if(color===0xb5352c)cabinet++;
          if(color===0xb9c2be)frame++;
          if(color===0x39464a)display++;
        }
        const yellow=[-38.40,-38.16].map(u=>{
          const p=renderer.project([-6.94,1.09,u]);
          const [r,g,b]=ctx.getImageData(Math.round(p.x),Math.round(p.y),1,1).data;
          return r>200&&g>170&&b<110;
        });
        result.push({width,x,cabinet,frame,display,yellow});
      }
    }
    return result;
  });
  for(const {cabinet,frame,display,yellow} of samples){
    assert(cabinet>400&&frame>20&&display>10&&yellow.every(Boolean),JSON.stringify(samples));
  }
});

test('Canvas shows both EV1 jambs and the lintel from the far end of the bay',async t=>{
  const {page}=await open(t);
  const result=await page.evaluate(()=>{
    const {scene,fare,layout:{ev1}}=window.MetroStationWorld.zones.find(z=>z.id==='concourse');
    const samples=[];
    for(const [width,height] of [[850,512],[360,410]]){
      const canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      const renderer=window.MetroStationRenderer(canvas),ctx=canvas.getContext('2d');
      renderer.render(scene,{...fare.ev1Entry,z:ev1.wallZ+.45,yaw:.70,pitch:-.21});
      for(const [y,dz] of [[1.45,-.639],[1.45,.639],[2.26,0]]){
        const {x,y:v}=renderer.project([ev1.x-.009,y,ev1.z+dz]);
        const {data}=ctx.getImageData(Math.round(x)-2,Math.round(v)-2,5,5);
        let hits=0;
        for(let i=0;i<data.length;i+=4)
          if((data[i]<<16|data[i+1]<<8|data[i+2])===0x646e6d)hits++;
        samples.push({width,dz,hits});
      }
    }
    return samples;
  });
  assert(result.every(s=>s.hits>0),JSON.stringify(result));
});

test('EV1 board clears the Exit 1 column from both corridor approaches', async t => {
  const {page} = await open(t);
  const {board,column} = await page.evaluate(() => {
    const {scene} = window.MetroStationWorld.zones.find(z=>z.id==='concourse');
    const board=scene.signs.find(s=>s.text==='← Thang máy'&&s.z<0);
    const column=scene.faces.find(f=>f.smoothRadial?.[1]<-26&&f.smoothRadial[0]<-10).smoothRadial;
    return {board,column};
  });
  for(const z of [-21.87,-26.82]){
    const x=-13.76, [cx,cz]=column;
    for(const end of [-.5,0,.5]){
      const dx=board.x+end*board.width*Math.cos(board.yaw)-x;
      const dz=board.z-end*board.width*Math.sin(board.yaw)-z;
      const clearance=Math.abs((cx-x)*dz-(cz-z)*dx)/Math.hypot(dx,dz);
      assert(clearance>.51, `sightline at z=${z} clears the column`);
    }
  }
});

for (const mobile of [false, true]) test(`movement controls are labelled 44px targets and EV1 sits beside Exit 1 on ${mobile?'mobile':'desktop'}`, {timeout:45000}, async t => {
  const {page, errors} = await open(t, mobile);
  for (const id of ['look-left','look-right','walk-back','walk-forward','b1-route-go','b1-fare-transition','b1-public-view','motion-toggle']) {
    const box = await page.locator('#'+id).boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, `${id} is ${box.width}×${box.height}`);
  }
  assert.deepEqual(await page.locator('.movement .control-label').allTextContents(), ['Nhìn trái','Nhìn phải','Lùi','Tiến']);
  assert.equal(await page.locator('[data-b1-map-landmark="ev1"]').textContent(), 'EV1');
  const go = async id => {
    await page.locator('#b1-exit-route').selectOption(id);
    await page.locator('#b1-route-go').click();
  };
  await page.locator('[data-b1-exit-walk="1"]').click();
  await page.waitForFunction(() => document.querySelector('#station-app').dataset.b1Branch === '1');
  assert.equal(await page.locator('#b1-lift-note').isVisible(), true);
  assert.match(await page.locator('#b1-lift-note').textContent(), /tường nam sảnh tây/);
  await go('ev1');
  const stop = await pose(page);
  assert.match(await page.locator('#b1-route-readout').textContent(), /EV1 · chỉ quan sát/);
  assert.equal(await branch(page), '');
  assert.equal(await page.locator('#station-app').getAttribute('data-b1-fare'), 'public');
  for(let i=0;i<5;i++)await page.locator('#walk-forward').click();
  assert.notEqual(await pose(page), stop);
  await page.locator('#look-left').click();
  assert.equal(await page.locator('#b1-lift-note').isVisible(), true);
  const clear = await page.locator('#b1-map-svg').evaluate(svg => {
    const marker = key => svg.querySelector('[data-b1-map-'+key+'="ev1"]');
    const door = marker('point'), shaft = marker('area'), tip = marker('callout');
    const player = svg.querySelector('.b1-map-position').transform.baseVal.getItem(0).matrix;
    return Math.abs(door.cx.baseVal.value-shaft.x.baseVal.value-shaft.width.baseVal.value/2)<.01 &&
      door.cy.baseVal.value===shaft.y.baseVal.value &&
      Math.hypot(player.e-tip.cx.baseVal.value,player.f-tip.cy.baseVal.value)>13;
  });
  assert(clear, 'EV1 is anchored on the shaft face with a callout clear of the player');
  await go('gates');
  assert.equal(await page.locator('#b1-lift-note').isVisible(), false);
  await go('ev1');
  assert.equal(await pose(page), stop);
  await go('gates');
  await page.locator('#b1-fare-transition').click();
  assert.equal(await page.locator('#b1-exit-route option[value="ev1"]').evaluate(o=>o.disabled&&o.hidden), true);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
});

for (const mobile of [false, true]) test(`B1 map destination ring clears the gate label and citation links do not steal each other's taps on ${mobile?'mobile':'desktop'}`, {timeout:45000}, async t => {
  const {page, errors} = await open(t, mobile);
  await page.evaluate(() => document.querySelectorAll('#b1-map, .b1-sources').forEach(d => d.open = true));
  await page.waitForSelector('#b1-map-svg .b1-map-destination');
  const clear = await page.evaluate(() => {
    const ring = document.querySelector('#b1-map-svg .b1-map-destination').getBoundingClientRect();
    const label = [...document.querySelectorAll('#b1-map-svg .b1-map-label')].find(el => el.textContent === 'Cổng vé 1').getBoundingClientRect();
    return ring.width > 0 && (label.left >= ring.right || label.right <= ring.left || label.top >= ring.bottom || label.bottom <= ring.top);
  });
  assert.equal(clear, true, 'destination ring does not cross the gate label');
  const hits = await page.evaluate(() => [...document.querySelectorAll('.b1-sources a')].map(a => {
    a.scrollIntoView({block:'center'});
    return [...a.getClientRects()].every(r => [r.top + 1, (r.top + r.bottom) / 2, r.bottom - 1].every(y => document.elementFromPoint(r.left + 3, y) === a));
  }));
  assert.ok(hits.length > 3 && hits.every(Boolean), 'each citation link owns its whole padded box: ' + hits);
  assert.deepEqual(errors, []);
});

for (const mobile of [false, true]) test(`B1 map direction cues stay clear of the exit badges on ${mobile?'mobile':'desktop'}`, {timeout:45000}, async t => {
  const {page, errors} = await open(t, mobile);
  await page.locator('#b1-map-svg .b1-map-exit').first().waitFor();
  const gate2=page.locator('[data-b1-map-landmark="gate2"]');
  assert.equal(await gate2.textContent(),'Cổng vé 2');
  const label=await gate2.boundingBox(), box=await page.locator('#b1-map-svg').boundingBox();
  // The SVG polygon's stroke extends past the actual fare boundary.
  const onBoundary=await page.locator('#b1-map-svg').evaluate(svg=>{
    const paid=svg.querySelector('.b1-map-paid').getBBox();
    const gate=svg.querySelector('[data-b1-map-point="gate2"]');
    return Math.abs(gate.cx.baseVal.value-paid.x-paid.width)<.01 &&
      Math.abs(gate.cy.baseVal.value-paid.y-paid.height/2)<.01;
  });
  const dot=await page.locator('[data-b1-map-point="gate2"]').boundingBox();
  assert(onBoundary);
  assert(label.x>dot.x+dot.width && label.x+label.width<box.x+box.width);
  const crossed = await page.evaluate(() => {
    const badges = [...document.querySelectorAll('#b1-map-svg .b1-map-exit')].map(el => el.getBoundingClientRect());
    return [...document.querySelectorAll('#b1-map-svg .b1-map-label')].filter(el => /^[←↑↓]|→$/.test(el.textContent)).filter(el => {
      const r = el.getBoundingClientRect();
      return badges.some(b => !(r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom));
    }).map(el => el.textContent);
  });
  assert.deepEqual(crossed, []);
  assert.deepEqual(errors, []);
});

test('the three Gate 2 services can be approached from Exit 6 without crossing the fare line', {timeout:45000}, async t => {
  const {page, errors} = await open(t);
  const bank = await page.evaluate(() => {
    const {scene,layout} = window.MetroStationWorld.zones[0];
    const front = scene.signs.filter(s => s.x > 0 && ['Máy bán vé','Quầy vé','Thông tin'].includes(s.text));
    const adjustment = scene.signs.find(s => s.text === 'Điều chỉnh giá vé' && s.x > 0);
    return {front:front.map(s => [s.text,s.z-layout.gate2.z,s.yaw]), inside:adjustment?.z < layout.gate2.z};
  });
  assert.deepEqual(bank.front.map(s => s[0]), ['Máy bán vé','Quầy vé','Thông tin']);
  assert(bank.front.every(([,offset,yaw]) => Math.abs(offset)<.05 && yaw===Math.PI));
  assert(bank.inside);
  await page.locator('[data-b1-exit-walk="6"]').click();
  await page.locator('#view-canvas').focus();
  const walk = async (key,n) => {
    for(let i=0;i<n;i++) await page.keyboard.press(key);
  };
  // Back out of the branch, move up to the public face, then along the windows.
  await walk('s',17);
  await walk('d',15);
  for(const [steps,index] of [[0,0],[5,1],[4,2]]){
    await walk('s',steps);
    const {gap,offset} = await page.evaluate(service => {
      const dot=document.querySelector('[data-b1-map-point="gate2"]');
      const pos=document.querySelector('.b1-map-position').transform.baseVal.getItem(0).matrix;
      const {scene,layout}=window.MetroStationWorld.zones[0];
      const target=scene.signs.find(s=>s.x>0 && s.text===service);
      const scale=document.querySelector('.b1-map-paid').getBBox().height/(layout.paid.maxX-layout.paid.minX);
      return {gap:(pos.e-dot.cx.baseVal.value)/scale,offset:(pos.f-dot.cy.baseVal.value)/scale-target.x};
    },bank.front[index][0]);
    assert(gap>0 && gap<1.5, 'close to the public face of the counter');
    assert(Math.abs(offset)<.55, 'reached the next service along the bank');
  }
  await walk('d',4);
  const stopped=await pose(page);
  await walk('d',2);
  assert.equal(await pose(page),stopped);
  assert.equal(await page.locator('#station-app').getAttribute('data-b1-fare'),'public');
  assert.deepEqual(errors, []);
});

for (const mobile of [false,true]) test(`Canvas retains the three visible screens at Gate 1 on ${mobile?'mobile':'desktop'}`, async t => {
  const {page, errors}=await open(t,mobile);
  if(!mobile)await page.setViewportSize({width:1280,height:800});
  await page.locator('#b1-public-view').selectOption('west');
  await page.locator('#b1-view-return').waitFor();
  const screens=await page.locator('#view-canvas').evaluate(canvas=>{
    // At an oblique angle the screens have different projected heights.
    // Count runs of columns with a patch of pale blue, ignoring thin edges.
    const {width,height}=canvas, h=Math.floor(height*.16);
    const pixels=canvas.getContext('2d').getImageData(0,Math.floor(height*.49),width,h).data;
    let count=0,len=0;
    for(let x=Math.floor(width*.6);x<width;x++){
      let blue=0;
      for(let y=0;y<h;y++){
        const i=(y*width+x)*4;
        if(pixels[i+2]>210 && pixels[i+2]-pixels[i]>16)blue++;
      }
      len=blue>height*.025 ? len+1 : 0;
      if(len===Math.ceil(.035*width))count++;
    }
    return count;
  });
  assert.equal(screens,3);
  assert.deepEqual(errors, []);
});

test('B1F has a single public opening beyond Gate 2, a diagonal flight and a dogleg', async t => {
  const {page, errors} = await open(t);
  const layout = await page.evaluate(() => {
    const {layout, canWalk, branchAt, obstacles, exitStops, bounds} = window.MetroStationWorld.zones[0];
    const {hall, gate2, eastPassage: passage} = layout;
    const {at, two, three, elbow} = passage;
    const openings = [];
    let open = false;
    for(let z=gate2.z-14;z<hall.maxZ;z+=.05){
      const next=canWalk({x:hall.minX-.5,z});
      if(next&&!open)openings.push(z);
      open=next;
    }
    const line=(a,b)=>Array.from({length:101},(_,i)=>({
      x:a.x+(b.x-a.x)*i/100,z:a.z+(b.z-a.z)*i/100
    }));
    const fork=at(0,passage.axisD),turn=at(elbow,passage.axisD),diagonal=at(0,5.36);
    const clear=p=>canWalk(p)&&p.z<=bounds.maxZ&&p.x>=bounds.minX&&!obstacles.some(o=>
      p.x>=o.minX&&p.x<=o.maxX&&p.z>=o.minZ&&p.z<=o.maxZ);
    return {
      openings:openings.map(z=>z-gate2.z),
      branches:[at(0,1),fork,exitStops[2],turn,exitStops[3]].map(branchAt),
      clear:[...line(at(0,-1),fork),...line(fork,diagonal),...line(diagonal,exitStops[2]),...line(fork,turn),
        ...line(turn,exitStops[3])].every(clear),
      diagonal:exitStops[2].z<fork.z&&exitStops[2].x<fork.x,
      dogleg:turn.z>fork.z&&exitStops[3].x<turn.x,
      solid:[two.point(-1.5,6.4),two.point(0,12),three.point(0,7.6),at(6,1)].map(canWalk)
    };
  });
  assert.equal(layout.openings.length,1);
  assert(layout.openings[0]>0);
  assert.deepEqual(layout.branches,[null,null,2,3,3]);
  assert(layout.clear&&layout.diagonal&&layout.dogleg);
  assert.deepEqual(layout.solid,[false,false,false,false]);
  assert.deepEqual(errors,[]);
});

test('the live route between exits 2 and 3 stays inside the fork in both directions', {timeout:45000}, async t => {
  const {page, errors}=await open(t,true);
  const walk=id=>page.locator(`#b1-map-routes [data-b1-exit-walk="${id}"]`).click();
  await walk('2');
  await page.locator('#motion-toggle').click();
  for(const id of ['3','2']){
    await walk(id);
    const inside=await page.evaluate(()=>{
      const svg=document.querySelector('#b1-map-svg');
      const path=[...svg.querySelector('.b1-map-path').points];
      // Horizontal hall strips are rectangles. The widest spans the north wall.
      const hall=[...svg.querySelectorAll('rect.b1-map-floor')].map(r=>r.getBBox())
        .sort((a,b)=>b.width-a.width)[0];
      return path.length>2&&path.every(p=>p.y<hall.y);
    });
    assert(inside,'the route must not loop back to the hall');
    await page.waitForFunction(()=>document.querySelector('#station-app').dataset.b1RouteStop==='arrived');
    assert.equal(await branch(page),id);
    assert.equal(await page.locator('#station-app').getAttribute('data-b1-fare'),'public');
  }
  assert.deepEqual(errors,[]);
});

test('the directory only blocks its pier, and the raised soffit clears the last tread', async t => {
  const {page, errors}=await open(t);
  const check=await page.evaluate(()=>{
    const world=window.MetroStationWorld;
    const {scene,layout,canWalk,exitStops}=world.zones[0];
    const {two,at,axisD,linkHalf,half}=layout.eastPassage;
    // Measure the actual mesh in the axis of the inclined branch.
    const horizontal=scene.faces.filter(f=>f.p.every(([x,y,z])=>{
      const p=two.local({x,z});
      return Math.abs(y-f.p[0][1])<1e-6&&Math.abs(p.x)<1.6&&p.z>two.flight.top-.3&&p.z<two.length;
    }));
    const tread=Math.max(...horizontal.filter(f=>f.mat===14).map(f=>f.p[0][1]));
    const soffit=Math.min(...horizontal.filter(f=>f.mat===12&&f.p[0][1]>tread+.1).map(f=>f.p[0][1]));
    return {
      clearance:soffit-tread,
      sides:[-1.42,1.02].map(x=>canWalk(two.point(x,two.flight.foot-.70))),
      pier:[5.7,6.4,7.1].map(d=>canWalk(two.point(-.94,d))),
      width:linkHalf/half,
      link:[-.9,0,.9].map(offset=>canWalk(at(6,axisD+offset))),
      views:['2','3'].every(id=>{
        const view=world.exit(id);
        return view.scene===scene&&view.camera!==exitStops[id]&&view.camera.x===exitStops[id].x;
      })
    };
  });
  assert(check.clearance>2.8&&check.clearance<3.3);
  assert.deepEqual(check.sides,[true,true]);
  assert.deepEqual(check.pier,[true,false,true]);
  assert(check.width>=.27&&check.width<=.30);
  assert.deepEqual(check.link,[false,true,false]);
  assert(check.views);
  assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test(`return guidance survives the shared fork by ${mobile?'touch':'keyboard'}`,{timeout:45000},async t=>{
  const {page, errors}=await open(t,mobile);
  const inward=page.locator('#b1-route-inward'),cue=page.locator('#b1-inward-cue');
  const advance=async count=>{
    for(let i=0;i<count;i++){
      if(mobile)await page.locator('#walk-forward').tap();
      else await page.keyboard.press('w');
    }
  };
  for(const id of ['2','3']){
    await page.locator('#b1-exit-route').selectOption(id);
    await page.locator('#b1-route-go').click();
    assert.equal(await branch(page),id);
    const turn=()=>mobile?inward.tap():inward.press('Enter');
    await turn();
    if(id==='3'){
      await advance(mobile?8:11);
      assert.match(await cue.innerText(),/Rẽ phải/);
      await turn();
      assert.match(await cue.innerText(),/Đi tiếp/);
      // Cross the longer B1F link and clear the inner corner before turning.
      await advance(mobile?18:24);
    }else await advance(mobile?6:8);
    assert.equal(await branch(page),'');
    assert.match(await page.locator('#b1-route-readout').innerText(),/hành lang chung/);
    assert(await inward.isVisible()&&await cue.isVisible());
    assert.match(await cue.innerText(),id==='3'?/Rẽ trái/:/Rẽ phải/);
    await turn();
    await advance(mobile?7:9);
    assert(await inward.isHidden()&&await cue.isHidden());
    assert.match(await page.locator('#b1-route-readout').innerText(),/sảnh ngoài/);
  }
  assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test(`Exit 2 returns from both edges by ${mobile?'touch':'keyboard'}`,{timeout:45000},async t=>{
  const {page,errors}=await open(t,mobile);
  const inward=page.locator('#b1-route-inward');
  const turn=()=>mobile?inward.tap():inward.press('Enter');
  const advance=()=>mobile?page.locator('#walk-forward').tap():page.keyboard.press('w');
  const press=async(key,n)=>{
    await page.locator('#view-canvas').focus();
    for(let i=0;i<n;i++)await page.keyboard.press(key);
  };
  const position=async()=>(await pose(page)).match(/translate\(([^)]+)\)/)[1].split(' ').map(Number);
  await page.locator('#b1-exit-route').selectOption('2');
  for(const steps of [0,10])for(const side of ['a','d']){
    await page.locator('#b1-route-go').click();
    await press('w',steps);
    const centre=await position();
    await press(side,steps?4:3);
    await turn();
    // Project displacement on the arm's transverse axis in SVG coordinates.
    const offset=async()=>{
      const [u,v]=await position();
      return Math.abs(.6*(u-centre[0])-.8*(v-centre[1]));
    };
    const start=await offset();
    assert(start>2);
    for(let i=0;i<3;i++)await advance();
    assert(await offset()<start-.2,'the first steps must move away from the wall');
    for(let i=0;i<23&&await branch(page)==='2';i++){
      if(!(await page.locator('#b1-inward-cue').innerText()).includes('Đi tiếp'))await turn();
      await advance();
    }
    assert.match(await page.locator('#b1-route-readout').innerText(),/hành lang chung/);
  }
  assert.deepEqual(errors,[]);
});

test('narrow exit approaches preserve the landing, elbow and closed Gate 2',async t=>{
  const {page,errors}=await open(t);
  const result=await page.evaluate(()=>{
    const {layout,scene,canWalk,obstacles}=window.MetroStationWorld.zones[0];
    const {two,three,at,elbow,axisD,half}=layout.eastPassage;
    const sample=(arm,offset)=>[.15,1.7].map(d=>
      [-offset,0,offset].map(x=>canWalk(arm.point(x,d))));
    const z=layout.gate2.z;
    return {
      opening:half*2,
      two:sample(two,1.3),three:sample(three,.86),
      clear:[at(elbow-1,axisD),at(elbow+.75,axisD),two.point(-1,3.45),three.point(.5,5)].every(canWalk),
      blocked:[at(elbow+1,axisD),two.point(-1.5,3.45),three.point(1.3,5)].every(p=>!canWalk(p)),
      closed:obstacles.some(b=>b.minX<0&&b.maxX>0&&b.minZ<z&&b.maxZ>z),
      outward:scene.signs.some(s=>s.text==='Lối ra 3'&&Math.abs(s.yaw-2*Math.PI)<1e-6)
    };
  });
  const narrow=[[false,true,false],[false,true,false]];
  assert.deepEqual(result,{opening:5.2,two:narrow,three:narrow,
    clear:true,blocked:true,closed:true,outward:true});
  assert.deepEqual(errors,[]);
});

test('B1F distances from the unchanged doorway to the first riser and Exit 3 turn',async t=>{
  const {page,errors}=await open(t);
  const m=await page.evaluate(()=>{
    const {layout,scene,canWalk}=window.MetroStationWorld.zones[0];
    const {at,half,two,three,axisD,elbow}=layout.eastPassage;
    const origin=at(0,0);
    const ratio=p=>Math.hypot(p.x-origin.x,p.z-origin.z)/(2*half);
    // Read the first riser from the rendered geometry as well as the layout.
    const riser=scene.faces.find(f=>f.mat===14&&f.p.every(([x,y,z])=>
      Math.abs(two.local({x,z}).z-two.flight.foot)<1e-6));
    const mid=riser.p.reduce((p,[x,,z])=>({x:p.x+x/4,z:p.z+z/4}),{x:0,z:0});
    const steps=scene.faces.filter(f=>f.mat===14&&f.p.every(([x,y,z])=>{
      const p=two.local({x,z});
      return p.z>=two.flight.foot-1e-6&&p.z<=two.flight.top+1e-6&&Math.abs(y-f.p[0][1])<1e-6;
    }));
    const runs=steps.map(f=>{
      const depths=f.p.map(([x,,z])=>two.local({x,z}).z);
      return Math.max(...depths)-Math.min(...depths);
    });
    return {runs,width:2*half,offset:origin.z-layout.gate2.z,angles:[two.yaw,three.yaw],
      foot:ratio(mid),turn:ratio(at(elbow,axisD)),depth:axisD/(2*half),
      stop:[-.6,-.15,.1].map(d=>canWalk(two.point(0,two.flight.foot+d)))};
  });
  assert.equal(m.runs.length,25);
  assert(m.runs.every((run,i)=>i===12?Math.abs(run/m.width-24/112)<.001:run>.2&&run<.22),'two flights separated by a flat landing');
  assert(Math.abs(m.runs.reduce((a,b)=>a+b,0)/m.width-130/112)<.001);
  assert.equal(m.width,5.2);
  assert(Math.abs(m.offset-7.1)<1e-6);
  assert.deepEqual(m.angles,[Math.atan2(-.6,-.8),Math.atan2(-1,.18)]);
  assert(Math.abs(m.foot-292/112)<.01);
  assert(Math.abs(m.turn-339/112)<.01);
  assert(Math.abs(m.depth-37/112)<.01);
  assert.deepEqual(m.stop,[true,false,false]);
  assert.deepEqual(errors,[]);
});

test('Exit 3 guidance distinguishes turning early from facing the open link',async t=>{
  const {page,errors}=await open(t);
  await page.locator('#b1-map-routes [data-b1-exit-walk="2"]').click();
  await page.locator('#b1-route-inward').press('Enter');
  const cue=page.locator('#b1-inward-cue');
  const step=async(k,n)=>{for(let i=0;i<n;i++)await page.keyboard.press(k)};
  await step('w',8);
  await page.locator('#b1-route-inward').press('Enter');
  await step('w',10);
  assert(await cue.isHidden());
  await step('ArrowLeft',11);
  // At the new shallow opening, seven steps overshoot the near turn.
  await step('w',7);
  assert.match(await cue.innerText(),/Lùi lại/);
  await step('s',4);
  assert.match(await cue.innerText(),/Đi thêm/);
  await step('ArrowRight',5);
  assert.match(await cue.innerText(),/Chếch trái/);
  await step('a',2);
  assert.match(await cue.innerText(),/Đi thẳng/);
  await step('w',8);
  assert.equal(await branch(page),'3');
  assert(await cue.isHidden());
  assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test(`Exit 3 checks the projected heading before the first step on ${mobile?'mobile':'desktop'}`,async t=>{
  const {page,errors}=await open(t,mobile);
  await page.locator('#b1-map-routes [data-b1-exit-walk="2"]').click();
  const inward=page.locator('#b1-route-inward'),cue=page.locator('#b1-inward-cue');
  const step=async(k,n)=>{for(let i=0;i<n;i++)await page.keyboard.press(k)};
  const tap=id=>mobile?page.locator(id).tap():page.locator(id).click();
  await inward.press('Enter');
  await step('w',8);
  await inward.press('Enter');
  await step('w',10);
  await step('ArrowLeft',11);
  await step('w',5);
  assert.match(await cue.innerText(),/Rẽ phải tại đây/);
  for(let i=0;i<4;i++)await tap('#look-right');
  assert.match(await cue.innerText(),/Chếch trái/);
  const view=await page.locator('#view-canvas').boundingBox();
  const heading=await page.locator('.zone-heading').boundingBox();
  assert(heading.y>view.y+view.height/2,'no title over the junction signs');
  await tap('#look-left');
  assert.match(await cue.innerText(),/Đi thẳng/);
  for(let i=0;i<6;i++)await tap('#walk-forward');
  assert.equal(await branch(page),'3');
  assert.deepEqual(errors,[]);
});

for(const mobile of [false,true])test(`Exit 3 left turn clears both jambs by ${mobile?'touch':'click'}`,{timeout:45000},async t=>{
  const {page,errors}=await open(t,mobile);
  const cue=page.locator('#b1-inward-cue');
  const tap=async(id,n)=>{
    for(let i=0;i<n;i++)await (mobile?page.locator(id).tap():page.locator(id).click());
  };
  // Back up along the inclined arm to the elbow, looking down the link.
  for(const offset of [-1,0,2]){
    await page.locator('#b1-map-routes [data-b1-exit-walk="3"]').click();
    await page.locator('#view-canvas').focus();
    for(let i=0;i<10;i++)await page.keyboard.press('s');
    for(let i=0;i<5;i++)await page.keyboard.press('ArrowRight');
    for(let i=0;i<Math.abs(offset);i++)await page.keyboard.press(offset<0?'s':'w');
    // All three offsets reach the mouth via the same assisted step.
    assert.match(await cue.innerText(),/← Lối 3 · Rẽ trái tại đây/);
    assert(await cue.isVisible());
    await tap('#look-left',3);
    assert.match(await cue.innerText(),offset<0?/↗ Lối 3 · Bấm Tiến để căn phải/:/↑ Lối 3 · Tiến vào hành lang/);
    const before=Number(transverse(await pose(page)));
    await tap('#walk-forward',6);
    assert(before-Number(transverse(await pose(page)))>7,'advance beyond the narrow mouth');
    assert(await cue.isHidden());
    assert.equal(await branch(page),'3');
  }
  assert.deepEqual(errors,[]);
});

test('return directions can be cancelled and expire on changing arms',async t=>{
  const {page,errors}=await open(t);
  const cue=page.locator('#b1-inward-cue'),cancel=page.locator('#b1-cancel-inward');
  const turn=()=>page.locator('#b1-route-inward').press('Enter');
  const step=async(k,n)=>{for(let i=0;i<n;i++)await page.keyboard.press(k)};
  await page.locator('#b1-map-routes [data-b1-exit-walk="2"]').click();
  await turn();
  const origin=await pose(page);
  await cancel.click();
  assert(await cancel.isHidden()&&await cue.isHidden());
  assert.equal(await pose(page),origin);
  await turn();
  await step('w',8);
  await turn();
  await step('w',5);
  assert(await cancel.isVisible());
  await step('ArrowLeft',6);
  await step('w',8);
  assert.equal(await branch(page),'3');
  assert(await cancel.isHidden()&&await cue.isHidden());
  assert.deepEqual(errors,[]);
});

test('one correction reaches the link when a full turn would skip the safe heading',async t=>{
  const {page,errors}=await open(t);
  const cue=page.locator('#b1-inward-cue');
  const turn=()=>page.locator('#b1-route-inward').press('Enter');
  const step=async(k,n)=>{for(let i=0;i<n;i++)await page.keyboard.press(k)};
  await page.locator('#b1-map-routes [data-b1-exit-walk="2"]').click();
  await turn();
  await step('w',8);
  await turn();
  await step('w',10);
  await step('ArrowLeft',11);
  await step('w',5);
  await step('a',3);
  for(let i=0;i<3;i++)await page.locator('#look-right').click();
  await page.locator('#view-canvas').focus();
  await step('ArrowLeft',1);
  assert.match(await cue.innerText(),/Chếch phải/);
  await page.locator('#look-right').click();
  assert.match(await cue.innerText(),/Đi thẳng/);
  for(let i=0;i<8;i++)await page.locator('#walk-forward').click();
  assert.equal(await branch(page),'3');
  assert.deepEqual(errors,[]);
});

test('B1F junction retains the approved anchors while only the scenery extends past Exit 3',async t=>{
  const {page,errors}=await open(t);
  const m=await page.evaluate(()=>{
    const {layout,canWalk,scene}=window.MetroStationWorld.zones[0];
    const {at,elbow,axisD,two,three,half}=layout.eastPassage;
    const bend=at(elbow,axisD),end=three.point(0,three.length);
    const near=(a,b)=>Math.abs(a-b)<1e-6;
    const flanks=[-1.45,1.10].map(t=>scene.faces.filter(f=>f.mat===3&&
      f.p.some(p=>p[1]===0)&&f.p.every(([x,,z])=>{
        const p=two.local({x,z});
        return near(p.x,t)&&p.z>=two.flight.foot-1e-6&&p.z<=two.flight.top+1e-6;
      })).length);
    return {door:at(0,0),foot:two.point(-.175,two.flight.foot),bend,flanks,
      bay:[at(elbow+1.3,axisD),at(elbow,axisD-1.1)].map(canWalk),
      beyond:[three.point(0,6.75),three.point(0,6.76),end].map(canWalk),
      length:Math.hypot(end.x-bend.x,end.z-bend.z)/(2*half),
      mesh:scene.faces.some(f=>f.p.every(([x,,z])=>near(three.local({x,z}).z,three.length)))};
  });
  const point=(p,x,z)=>assert(Math.hypot(p.x-x,p.z-z)<1e-6);
  point(m.door,-18.70,47.32084507);
  point(m.foot,-29.02,38.53584507);
  point(m.bend,-20.41785714,62.97616260);
  assert.deepEqual(m.flanks,[25,25]);
  assert.deepEqual(m.bay,[false,false]);
  assert.deepEqual(m.beyond,[true,false,false]);
  assert(m.mesh&&Math.abs(m.length-384/112)<.001);
  assert.deepEqual(errors,[]);
});

async function junctionWalk(t,exit,mobile=false){
  const {page,errors}=await open(t,mobile);
  await page.locator(`#b1-map-routes [data-b1-exit-walk="${exit}"]`).click();
  const canvas=page.locator('#view-canvas');
  const press=async(key,n)=>{
    await canvas.focus();
    for(let i=0;i<n;i++)await page.keyboard.press(key);
  };
  const tap=async(id,n=1)=>{
    const button=page.locator('#'+id);
    for(let i=0;i<n;i++)await (mobile?button.tap():button.click());
  };
  const expectCue=async pattern=>{
    const cue=page.locator('#b1-inward-cue');
    assert(await cue.isVisible(),String(pattern));
    assert.match(await cue.innerText(),pattern);
  };
  const turn=async by=>{
    await canvas.scrollIntoViewIfNeeded();
    const r=await canvas.boundingBox();
    const x=r.x+r.width/2,y=r.y+r.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x-by/.007,y,{steps:2});
    await page.mouse.up();
  };
  return {page,errors,tap,press,turn,expectCue};
}

test('one right correction at the deep edge reaches Exit 3 off axis',async t=>{
  const {page,errors,tap,press,expectCue}=await junctionWalk(t,2);
  await tap('b1-route-inward');
  await press('w',8);
  await tap('b1-route-inward');
  await press('w',5);
  await tap('look-left',2);
  await press('ArrowLeft',8);
  await tap('b1-cancel-inward');
  await press('w',2);
  await press('a',3);
  await tap('look-right',3);
  await expectCue(/Chếch phải/);
  await tap('look-right');
  await expectCue(/Đi thẳng/);
  await tap('walk-forward',8);
  assert.equal(await branch(page),'3');
  assert.deepEqual(errors,[]);
});

test('an early left at Exit 3 keeps recovery guidance while the wall stays solid',async t=>{
  const {page,errors,tap,press,turn,expectCue}=await junctionWalk(t,3,true);
  await press('s',10);
  await turn(Math.atan2(1,.18));
  await press('s',2);
  // Face the jamb squarely after three left nudges. A diagonal step
  // could slide along the wall and reach the bay.
  await turn(3*.48-Math.PI/2);
  await expectCue(/Đi thêm/);
  await tap('look-left',3);
  await expectCue(/Nhìn phải/);
  const wall=transverse(await pose(page));
  await tap('walk-forward',6);
  assert.equal(transverse(await pose(page)),wall);
  await expectCue(/Nhìn phải/);
  await tap('look-right',3);
  await tap('walk-forward',2);
  await expectCue(/Rẽ trái tại đây/);
  await tap('look-left',3);
  await expectCue(/Tiến vào hành lang/);
  await tap('walk-forward',5);
  assert(Number(wall)-Number(transverse(await pose(page)))>5);
  assert.deepEqual(errors,[]);
});

for(const [steps,looks] of [[4,2],[5,3]])test(`return from Exit 3 and switch to Exit 2 after ${steps} steps across the hall`,async t=>{
  const {page,errors,tap,turn,expectCue}=await junctionWalk(t,3);
  await tap('b1-route-inward');
  await tap('walk-forward',6);
  await expectCue(/Sắp rẽ phải/);
  await tap('walk-forward',2);
  await expectCue(/Rẽ phải.*Quay vào sảnh/);
  await tap('b1-route-inward');
  await tap('walk-forward',18);
  // Cross the common hall, then face the diagonal run from its right shoulder.
  await turn(Math.PI/2);
  await tap('walk-forward',steps);
  await turn(Math.atan2(-.6,-.8)+Math.PI/2);
  await tap('walk-forward',5);
  await tap('b1-cancel-inward');
  await expectCue(/Lối 2.*Nhìn trái/);
  await tap('look-left',looks);
  await expectCue(/Tiến một bước/);
  await tap('walk-forward');
  await expectCue(/Nhìn phải/);
  await tap('look-right',looks);
  await expectCue(/Lối 2.*Đi thẳng/);
  await tap('walk-forward',6);
  assert.equal(await branch(page),'2');
  assert.deepEqual(errors,[]);
});

test('holding forward past the return turn offers a one-step recovery',async t=>{
  const {page,errors,tap,expectCue}=await junctionWalk(t,3,true);
  await tap('b1-route-inward');
  await tap('motion-toggle');
  const forward=page.locator('#walk-forward');
  await forward.scrollIntoViewIfNeeded();
  const r=await forward.boundingBox();
  const touch=await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent',{type:'touchStart',
    touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
  try{
    await page.waitForFunction(()=>document.querySelector('#b1-inward-cue').textContent.includes('Lùi một bước'),
      null,{timeout:10000});
  }finally{
    await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  }
  await tap('motion-toggle');
  await tap('walk-back');
  await expectCue(/Rẽ phải.*Quay vào sảnh/);
  await tap('b1-route-inward');
  await expectCue(/Đi tiếp/);
  assert.deepEqual(errors,[]);
});

test('an oblique approach to Exit 3 keeps turn guidance even at the far jamb',async t=>{
  const {page,errors,tap,press,turn,expectCue}=await junctionWalk(t,2);
  await tap('b1-route-inward');
  await press('w',8);
  await tap('b1-route-inward');
  await press('w',5);
  await turn(-Math.PI);
  await tap('b1-cancel-inward');
  await press('w',2);
  await press('d',4);
  await tap('look-right',5);
  await expectCue(/Đi thẳng/);
  await tap('walk-forward',22);
  await expectCue(/Rẽ trái tại đây/);
  await tap('look-left',3);
  await expectCue(/Nhìn trái thêm/);
  // The narrower jamb now guides the fourth diagonal step along its
  // wall. Correct the heading while still at the jamb, before that slide.
  await tap('walk-forward',3);
  await expectCue(/Nhìn trái thêm/);
  const before=Number(transverse(await pose(page)));
  await tap('look-left');
  await expectCue(/↖ Lối 3 · Bấm Tiến để căn trái/);
  await tap('walk-forward',5);
  assert(before-Number(transverse(await pose(page)))>5);
  assert.equal(await branch(page),'3');
  assert.deepEqual(errors,[]);
});

test('B1F widths continue to the directories in the mesh and walkable footprint',async t=>{
  const {page,errors}=await open(t);
  const result=await page.evaluate(()=>{
    const {layout,scene,canWalk}=window.MetroStationWorld.zones[0];
    const {two,three,at,axisD,elbow,half}=layout.eastPassage;
    const floors=scene.faces.filter(f=>f.mat===1&&f.p.every(p=>p[1]===0));
    // Intersect in world space. A constant local depth cuts Exit 3 on
    // a slant and misses wall returns on the far side of a floor tile.
    function section(arm,d){
      const origin=arm.point(0,d),s=Math.sin(arm.yaw),c=Math.cos(arm.yaw);
      const spans=[];
      for(const {p} of floors){
        const hits=[];
        for(let i=0;i<p.length;i++){
          const [x,,z]=p[i],[X,,Z]=p[(i+1)%p.length];
          const a=(x-origin.x)*s+(z-origin.z)*c;
          const b=(X-origin.x)*s+(Z-origin.z)*c;
          if(a*b>0||a===b)continue;
          const k=a/(a-b);
          hits.push((x-origin.x+k*(X-x))*c-(z-origin.z+k*(Z-z))*s);
        }
        if(hits.length)spans.push([Math.min(...hits),Math.max(...hits)]);
      }
      // Ignore other corridors and disconnected slivers of a recess.
      const runs=[];
      for(const [lo,hi] of spans.sort((a,b)=>a[0]-b[0])){
        const last=runs.at(-1);
        if(last&&lo<=last[1]+1e-7)last[1]=Math.max(last[1],hi);
        else runs.push([lo,hi]);
      }
      const [l,r]=runs.find(([lo,hi])=>lo<=0&&hi>=0);
      const walk=t=>canWalk({x:origin.x+t*c,z:origin.z-t*s});
      return [Math.round((r-l)*112/(2*half)),...[l+.19,l+.21,r-.21,r-.19].map(walk)];
    }
    return {two:[1,5.5,6.05].map(d=>section(two,d)),
      three:[1,5.5,6.05,6.3,6.6].map(d=>section(three,d)),
      after:section(three,7.2),
      pier:[-.5,-.29,-.27,0,1.02,1.04].map(t=>canWalk(two.point(t,6.4))),
      turn:[-.65,-.54,.54,.65].map(d=>canWalk(at(elbow-.99,axisD+d)))};
  });
  const narrow=[false,true,true,false];
  for(const [arm,width] of [['two',53],['three',30]])
    for(const cut of result[arm])assert.deepEqual(cut,[width,...narrow]);
  assert.deepEqual(result.after,[54,false,false,false,false]);
  assert.deepEqual(result.pier,[false,false,true,true,true,false]);
  assert.deepEqual(result.turn,narrow);
  assert.deepEqual(errors,[]);
});

test('Exit 3 return distinguishes alignment from the turn across the link',async t=>{
  const {tap,press,expectCue,errors}=await junctionWalk(t,3,true);
  // The former left recess is now outside the walker footprint.
  // Approach the same alignment step from the opposite edge.
  await press('d',2);
  await tap('b1-route-inward');
  await expectCue(/Đi tiếp về giữa lối/);
  await tap('walk-forward',6);
  await expectCue(/Quay vào sảnh.*căn hướng.*Tiến/);
  await tap('b1-route-inward');
  await expectCue(/Đi tiếp.*Sắp rẽ phải/);
  await tap('walk-forward');
  await expectCue(/Rẽ phải.*Quay vào sảnh/);
  await tap('b1-route-inward');
  await expectCue(/Đi tiếp/);
  assert.deepEqual(errors,[]);
});

test('Exit 2 directory clears the left return from the full approach',async t=>{
  const {page,errors}=await open(t);
  const check=await page.evaluate(()=>{
    const {scene,layout,canWalk}=window.MetroStationWorld.zones[0];
    const {two}=layout.eastPassage;
    const sign=scene.signs.find(s=>s.panel==='directory'&&s.number===2);
    const centre=two.local(sign);
    const edges=[centre.x-sign.width/2,centre.x+sign.width/2];
    const guide=two.landing.guide;
    return {edges,depth:centre.z,pier:two.landing.pierDepth,
      path:[0,5.5,6.2,6.5,7,8.5].every(d=>canWalk(two.point(guide,d))),
      clearance:guide-.17-two.landing.pierEdge};
  });
  // Both the viewer and the entire panel are inside the same convex run.
  assert(check.edges[0]>-1.225&&check.edges[1]<-.48);
  assert(check.depth<check.pier&&check.path&&check.clearance>.05);
  assert.deepEqual(errors,[]);
});

test('Exit 3 previews the turn before reaching the jamb',async t=>{
  const {press,turn,expectCue,errors}=await junctionWalk(t,3);
  await press('s',10);
  await turn(Math.atan2(1,.18));
  await press('s',6);
  await expectCue(/sắp rẽ trái/);
  await press('w',4);
  await expectCue(/Đi thêm rồi rẽ trái/);
  await press('w',2);
  await expectCue(/Rẽ trái tại đây/);
  assert.deepEqual(errors,[]);
});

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

async function open(t, width, height) {
  const mobile = width < 681;
  const ctx = await browser.newContext({viewport:{width,height}, isMobile:mobile, hasTouch:mobile, reducedMotion:'reduce'});
  t.after(() => ctx.close());
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  assert.equal(await page.locator('#station-app').getAttribute('data-scene'), '3d');
  return {page, errors};
}
const box = (page, selector) => page.locator(selector).boundingBox();

test('desktop cutaway controls are not covered by the side column', {timeout:45000}, async t => {
  const {page, errors} = await open(t, 1280, 800);
  await page.locator('#station-mode-cut').click();
  const cutTool = page.locator('#station-cutaway button:visible').last();
  const hit = await cutTool.evaluate(el => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  });
  assert.ok(hit, 'nothing covers the cutaway controls on desktop');
  assert.ok(await page.locator('.station-side').isHidden(), 'side column is hidden in cutaway mode');
  assert.deepEqual(errors, []);
});

test('desktop keeps the scene, movement pad and route picker on one screen', {timeout:45000}, async t => {
  const {page, errors} = await open(t, 1280, 800);
  const scene = await box(page, '#view-canvas'), pad = await box(page, '.movement'), side = await box(page, '.station-side');
  assert(side.x >= scene.x + scene.width, 'route column sits beside the scene');
  for (const id of ['#b1-exit-route', '#b1-route-go', '#walk-forward', '#objective']) {
    const b = await box(page, id);
    assert(b.y >= 0 && b.y + b.height <= 800, id + ' is on the first screen');
  }
  await page.locator('#b1-map summary').click();
  await page.locator('#b1-map-routes [data-b1-exit-walk="2"]').click();
  assert.equal(await page.evaluate(() => scrollY), 0);
  assert.equal(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), true);
  assert.deepEqual(await box(page, '#view-canvas'), scene);
  assert.deepEqual(await box(page, '.movement'), pad);
  await page.waitForFunction(() => document.querySelector('#station-app').dataset.b1Branch);
  for (const selector of ['.zone-heading', '.b1-view-controls']) {
    const b = await box(page, selector);
    assert(b.y > scene.y + scene.height / 2, selector + ' stays clear of the overhead signs in an exit branch');
    assert(b.y + b.height <= scene.y + scene.height, selector + ' stays inside the scene');
  }
  assert.equal(await page.locator('.movement-hint').isVisible(), true);
  assert.equal((await page.locator('#reset-button').innerText()).trim(), 'Bắt đầu lại');
  assert.match(await page.locator('#reset-button').getAttribute('aria-label'), /^Bắt đầu lại/,
    'the accessible name starts with the visible label');
  assert.deepEqual(errors, []);
});

test('phone keeps the single B1 view picker and route actions inside the screen', {timeout:45000}, async t => {
  const {page, errors} = await open(t, 390, 844);
  const scene = await box(page, '#view-canvas');
  const chips = page.locator('.b1-view-controls .b1-overview:visible');
  const count = await chips.count();
  assert.equal(count, 1, 'one picker replaces the separate view chips');
  assert.deepEqual(await page.locator('#b1-public-view option').evaluateAll(o => o.map(x => x.value)),
    ['', 'layout', 'branches', 'gallery', 'west', 'east', 'exits', 'aisle']);
  for (let i = 0; i < count; i++) {
    const b = await chips.nth(i).boundingBox();
    assert(b.height >= 44);
    assert(b.x >= scene.x && b.x + b.width <= scene.x + scene.width, 'chip ' + i + ' is inside the scene');
    assert(b.y + b.height <= scene.y + scene.height);
  }
  assert.equal(await page.evaluate(() => { const s = document.getElementById('b1-public-view'); return s.scrollWidth <= s.clientWidth; }), true);
  for (const view of ['layout', 'branches', 'gallery']) {
    await page.locator('#b1-public-view').selectOption(view);
    assert.equal(await page.locator('#station-app').getAttribute('data-b1-view'), view);
    const back = await box(page, '#b1-view-return');
    assert(back.x >= scene.x && back.x + back.width <= scene.x + scene.width, 'return chip is inside the scene');
  }
  // Keyboard: the picker keeps focus so arrow keys browse views, and Escape closes the view.
  await page.locator('#b1-public-view').focus();
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#station-app').getAttribute('data-b1-view'), 'west');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#station-app').getAttribute('data-b1-view'), 'east', 'arrow keys keep browsing');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#station-app').getAttribute('data-b1-view'), 'walk');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'b1-public-view', 'focus returns to the picker');
  assert.equal(await page.locator('#b1-public-view').inputValue(), '');
  const go = await box(page, '#b1-route-go'), fare = await box(page, '#b1-fare-transition');
  assert.equal(go.y, fare.y, 'the two route actions share one row');
  assert.equal(await page.locator('.movement-hint').isVisible(), false);
  assert.equal(await page.locator('.mission-actions #ground-open').count(), 1);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
});

test('the view picker clears the Exit 3 directory at close range', async t=>{
  const {page, errors}=await open(t,1280,800);
  await page.locator('#b1-exit-route').selectOption('3');
  await page.locator('#b1-route-go').click();
  const canvas=page.locator('#view-canvas');
  await canvas.focus();
  for(let i=0;i<4;i++)await page.keyboard.press('w');
  const r=await canvas.boundingBox();
  const x=r.x+r.width/2,y=r.y+r.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+13,y+18,{steps:2});
  await page.mouse.up();
  const pixels=await canvas.evaluate(canvas=>{
    // Test against the rendered directory, including pixels behind the DOM.
    const {width,height}=canvas,rect=canvas.getBoundingClientRect();
    const picker=document.querySelector('#b1-public-view').getBoundingClientRect();
    const data=canvas.getContext('2d').getImageData(0,0,width,height).data;
    let yellow=0,covered=0;
    for(let y=height>>1;y<height;y++)for(let x=width>>1;x<width;x++){
      const i=(y*width+x)*4;
      if(data[i]<220||data[i+1]<180||data[i+2]>90)continue;
      yellow++;
      const u=rect.left+x*rect.width/width,v=rect.top+y*rect.height/height;
      if(u>=picker.left&&u<picker.right&&v>=picker.top&&v<picker.bottom)covered++;
    }
    return {yellow,covered};
  });
  assert(pixels.yellow>1000);
  assert.equal(pixels.covered,0);
  assert.deepEqual(errors,[]);
});

for(const [width,height] of [[1280,800],[390,844]])test(`Canvas keeps the Exit 3 directory visible from the right at ${width}px`,async t=>{
  const {page,errors}=await open(t,width,height);
  await page.locator('#b1-exit-route').selectOption('3');
  await page.locator('#b1-route-go').click();
  const canvas=page.locator('#view-canvas');
  await canvas.focus();
  for(const key of 'wwwwddd')await page.keyboard.press(key);
  const r=await canvas.boundingBox();
  const x=r.x+r.width*.35,y=r.y+r.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+111,y+13,{steps:2});
  await page.mouse.up();
  const visible=await canvas.evaluate(c=>{
    // Exclude the hanging lightbox in the upper left of the frame.
    const {width:w,height:h}=c;
    const pixels=c.getContext('2d').getImageData(w*.5,h*.32,w*.48,h*.56).data;
    let yellow=0,ink=0;
    for(let i=0;i<pixels.length;i+=4){
      if(pixels[i]>210&&pixels[i+1]>160&&pixels[i+2]<90)yellow++;
      if(pixels[i]<90&&pixels[i+1]<90&&pixels[i+2]<90)ink++;
    }
    return yellow>w*h*.035&&ink>w*h*.001;
  });
  assert(visible,'both the yellow directory and its lettering must survive wall sorting');
  assert.deepEqual(errors,[]);
});

test('desktop title clears the Exit 2 street names on approach',async t=>{
  const {page,errors}=await open(t,1280,800);
  await page.locator('#b1-exit-route').selectOption('2');
  await page.locator('#b1-route-go').click();
  const canvas=page.locator('#view-canvas');
  await canvas.focus();
  await page.keyboard.press('w');
  await page.keyboard.press('w');
  const r=await canvas.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+32,y+16,{steps:2});
  await page.mouse.up();
  const heading=await box(page,'.zone-heading > :first-child');
  assert(heading.x>r.x+r.width/2,'title stays on the opposite side of the left pier');
  assert.deepEqual(errors,[]);
});

test('both departure boards and the Gate 2 signs have physical backs',async t=>{
  const {page,errors}=await open(t,1280,800);
  const backs=await page.evaluate(()=>{
    const {layout,scene}=window.MetroStationWorld.zones[0];
    const panels=scene.signs.filter(s=>s.panel==='departures'||
      (Math.abs(s.z-layout.gate2.z)<1&&['Cấm ra','Cửa 2','Lối ra tầng trệt 2, 3'].includes(s.text)));
    return panels.map(s=>scene.faces.some(({p})=>{
      if(p.length!==4)return false;
      // A full-width metal face behind the text, parallel to it. It should
      // survive a grazing view even when the front-only lettering is culled.
      const sin=Math.sin(s.yaw),cos=Math.cos(s.yaw);
      const depth=p.map(([x,,z])=>(x-s.x)*sin+(z-s.z)*cos);
      const u=p.map(([x,,z])=>(x-s.x)*cos-(z-s.z)*sin);
      return depth.every(d=>d>.05&&d<.2)&&Math.min(...u)<=-s.width/2&&Math.max(...u)>=s.width/2&&
        p.some(([,y])=>y<=s.y-s.height/2)&&p.some(([,y])=>y>=s.y+s.height/2);
    }));
  });
  assert.deepEqual(backs,[true,true,true,true,true]);
  assert.deepEqual(errors,[]);
});

test('both labels clear the Exit 3 directory after sidestepping right',async t=>{
  const {page,errors}=await open(t,1280,800);
  await page.locator('#b1-exit-route').selectOption('3');
  await page.locator('#b1-route-go').click();
  const canvas=page.locator('#view-canvas');
  await canvas.focus();
  for(const key of 'wwwwddd')await page.keyboard.press(key);
  const r=await canvas.boundingBox();
  for(const selector of ['#zone-stack','#b1-public-view']){
    const b=await box(page,selector);
    assert(b.x>r.x+r.width/2,selector+' should leave the left half clear');
  }
  assert.deepEqual(errors,[]);
});

test('Canvas keeps the rear tiles behind the Exit 2 upper landing',async t=>{
  const {page,errors}=await open(t,1280,800);
  await page.locator('#b1-exit-route').selectOption('2');
  await page.locator('#b1-route-go').click();
  const canvas=page.locator('#view-canvas');
  await canvas.focus();
  for(let i=0;i<8;i++)await page.keyboard.press('w');
  const r=await canvas.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+(Math.atan2(-.6,-.8)+2.495)/.007,y+(.24-.022)/.006,{steps:2});
  await page.mouse.up();
  const colors=await canvas.evaluate(c=>{
    const ctx=c.getContext('2d');
    const sample=(u,v)=>Array.from(ctx.getImageData(c.width*u,c.height*v,1,1).data);
    return [sample(.49,.54),sample(.487,.595),sample(.54,.595),sample(.49,.60),sample(.54,.60)];
  });
  // The panel is green, even on a shaded seam. The tiles are warm grey.
  for(const [r,g,b] of colors)assert(g>r&&g>b,'the landing panel should cover the tiled wall');
  assert.deepEqual(errors,[]);
});

test('phone keeps the Exit 3 directory clear when looking up or down',async t=>{
  const {page,errors}=await open(t,390,844);
  await page.locator('#b1-exit-route').selectOption('3');
  await page.locator('#b1-route-go').click();
  const canvas=page.locator('#view-canvas');
  await canvas.focus();
  for(const key of 'wwwwd')await page.keyboard.press(key);
  const r=await canvas.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
  const picker=page.getByRole('combobox',{name:'Góc nhìn sảnh B1'});
  const tilt=async dy=>{
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x,y+dy,{steps:3});
    await page.mouse.up();
  };
  const check=async()=>{
    const menu=await picker.boundingBox(),title=await box(page,'#zone-stack');
    assert(menu.height>=44&&menu.width>=44);
    assert(menu.y>=title.y+title.height&&menu.y+menu.height<=r.y+r.height);
    // Sample the rendered board, excluding the upper left lightbox.
    const counts=await canvas.evaluate(c=>{
      const {width:w,height:h}=c,rect=c.getBoundingClientRect();
      const data=c.getContext('2d').getImageData(0,0,w,h).data;
      const labels=['zone-stack','b1-public-view'].map(id=>document.getElementById(id).getBoundingClientRect());
      let yellow=0,covered=0;
      for(let y=0;y<h;y++)for(let x=Math.floor(w*.39);x<w;x++){
        const i=4*(y*w+x);
        if(data[i]<215||data[i+1]<160||data[i+2]>100)continue;
        yellow++;
        const u=rect.left+x*rect.width/w,v=rect.top+y*rect.height/h;
        if(labels.some(b=>b.left<=u&&u<b.right&&b.top<=v&&v<b.bottom))covered++;
      }
      return {yellow,covered};
    });
    assert(counts.yellow>3000);
    assert.equal(counts.covered,0);
  };
  await check();
  await tilt(68);
  await check();
  await tilt(-138);
  await check();
  await tilt(70);
  await check();
  assert.deepEqual(errors,[]);
});

test('phone view picker leaves the EV2 threshold and tactile strip visible',async t=>{
  const {page,errors}=await open(t,390,844);
  const go=async id=>{
    await page.locator('#b1-exit-route').selectOption(id);
    await page.locator('#b1-route-go').click();
  };
  await go('gates');
  await page.locator('#b1-fare-transition').click();
  await go('ev2');
  const canvas=page.locator('#view-canvas');
  const bounds=await canvas.boundingBox();
  for(const dy of [0,-32]){
    if(dy){
      const x=bounds.x+bounds.width/2,y=bounds.y+bounds.height/2;
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x,y+dy,{steps:3});
      await page.mouse.up();
    }
    const picker=await box(page,'#b1-public-view'),title=await box(page,'#zone-stack');
    assert(picker.height>=44&&picker.y>=title.y+title.height);
    assert(picker.y+picker.height<bounds.y+bounds.height/2);
    assert(picker.x<bounds.x+bounds.width/4);
    const counts=await canvas.evaluate(c=>{
      const {width:w,height:h}=c,r=c.getBoundingClientRect();
      const data=c.getContext('2d').getImageData(0,0,w,h).data;
      const menu=document.getElementById('b1-public-view').getBoundingClientRect();
      let strip=0,covered=0;
      for(let y=Math.floor(h*.65);y<h;y++)for(let x=Math.floor(w*.55);x<w;x++){
        const i=4*(y*w+x);
        if(data[i]<=180||data[i+1]<=125||data[i+2]>=110)continue;
        strip++;
        const u=r.x+x*r.width/w,v=r.y+y*r.height/h;
        if(u>=menu.left&&u<menu.right&&v>=menu.top&&v<menu.bottom)covered++;
      }
      return {strip,covered};
    });
    assert(counts.strip>1000);
    assert.equal(counts.covered,0);
  }
  assert.deepEqual(errors,[]);
});

test('Canvas keeps the Exit 2 inset visible when looking down at the pier',async t=>{
  const {page,errors}=await open(t,1280,800);
  await page.locator('#b1-exit-route').selectOption('2');
  await page.locator('#b1-route-go').click();
  const canvas=page.locator('#view-canvas');
  await canvas.focus();
  for(const key of 'wwaa')await page.keyboard.press(key);
  const r=await canvas.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  await page.mouse.move(x+29,y-95,{steps:3});
  await page.mouse.up();
  const inset=await canvas.evaluate(c=>{
    const {width:w,height:h}=c;
    const pixels=c.getContext('2d').getImageData(w*.45,h*.5,w*.25,h*.5).data;
    let count=0;
    for(let i=0;i<pixels.length;i+=4)
      if(pixels[i]===236&&pixels[i+1]===236&&pixels[i+2]===229)count++;
    return count/(w*h);
  });
  assert(inset>.004,'the pale inset should be in front of the tiled pier');
  assert.deepEqual(errors,[]);
});

test('EV2 side glass joins the preserved B1 frontage to the wider shaft',async t=>{
  const {page,errors}=await open(t,1280,800);
  const glass=await page.evaluate(()=>{
    const {scene,layout:{lift,east}}=window.MetroStationWorld.zones[0];
    const centre=(lift.minX+lift.maxX)/2;
    return scene.faces.filter(f=>f.fill==='#a4b6b650').map(({p})=>{
      const edge=p.find(([,,z])=>Math.abs(z-lift.minZ)<1e-6);
      const rim=p.find(([,,z])=>Math.abs(z-east.minZ)<1e-6);
      return [edge[0]-centre,rim[0]-centre].map(n=>Number(n.toFixed(2)));
    });
  });
  assert.deepEqual(glass,[[-1.84,-1.30],[1.84,1.30]]);
  assert.deepEqual(errors,[]);
});

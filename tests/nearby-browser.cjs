/*
 * Nearby station regression tests through the static application entry.
 * Uses actual station geometry; GPS callbacks and raster tiles are fixtures.
 * node --test tests/nearby-browser.cjs (METRO_ENGINE=webkit also supported)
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
const tile = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64');
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.geojson':'application/geo+json','.svg':'image/svg+xml'};
const baSon = [10.78203,106.70841];
const taoDan = [10.77339,106.68983];
const gpsPoint = [10.773396681257,106.689824711543];
// Real station geometry: this supplied point is about 399 m from both Line 1 stations.
const betweenStations = [10.7731403742,106.6995104931];
const outOfArea = [7.1123456421,108.7765432198];
const at = ([lat,lng], extra = 'stages=2030&fit=0&base=none') => '#z=15&lat=' + lat + '&lng=' + lng + '&' + extra;
let browser, server, origin;

before(async () => {
  server = createServer(async (req,res) => {
    try {
      const {pathname} = new URL(req.url,'http://localhost');
      const target = resolve(root,pathname === '/' ? 'index.html' : '.' + pathname);
      assert(target.startsWith(root + sep));
      const content = await readFile(target);
      res.writeHead(200,{'Content-Type':mime[extname(target)] || 'application/octet-stream'}).end(content);
    } catch {
      res.writeHead(404).end();
    }
  }).listen(0,'127.0.0.1');
  await once(server,'listening');
  origin='http://127.0.0.1:'+server.address().port;
  browser=await engine.launch(engine === chromium && process.env.CHROMIUM_BIN ? {executablePath:process.env.CHROMIUM_BIN} : {});
});

after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise(done => server.close(done));
});

async function setup(t, {viewport={width:1440,height:900},touch=false,hash=at(baSon),gpsUnavailable=false}={}) {
  const context=await browser.newContext({viewport,hasTouch:touch,reducedMotion:'reduce'});
  t.after(() => context.close());
  const external=[],net=[],errors=[];
  await context.route(/^https:\/\//,route=>{
    const {hostname,pathname}=new URL(route.request().url());
    external.push(route.request().url());
    if (hostname === 'server.arcgisonline.com' && pathname.includes('/MapServer/tile/')) {
      return route.fulfill({status:200,contentType:'image/gif',body:tile});
    }
    return route.abort();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>net.push({url:request.url(),body:request.postData()}));
  await page.addInitScript(({gpsUnavailable})=>{
    const trace=window.qaNearby = {requests:[],watches:0,writes:[],clipboard:'',permissionReads:0};
    if (gpsUnavailable) {
      Object.defineProperty(navigator,'geolocation',{value:undefined,configurable:true});
    } else {
      Object.defineProperty(navigator,'geolocation',{
        configurable:true,
        value:{
          getCurrentPosition(success,error,options) {trace.requests.push({success,error,options});},
          watchPosition() {trace.watches++; return 1;},
          clearWatch() {},
        },
      });
    }
    if (navigator.permissions?.query) {
      const actual=navigator.permissions.query.bind(navigator.permissions);
      navigator.permissions.query=(descriptor)=>{
        if (descriptor.name === 'geolocation') trace.permissionReads++;
        return actual(descriptor);
      };
    }
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value) {
      trace.writes.push([String(key),String(value)]);
      return original.call(this,key,value);
    };
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      writeText:async url=>{trace.clipboard=url;},
    }});
  },{gpsUnavailable});
  await page.goto(origin+'/'+hash,{waitUntil:'domcontentloaded'});
  await page.locator('#loading').waitFor({state:'hidden'});
  assert(!await page.locator('#loading').isVisible());
  return {page,external,net,errors};
}

const hashParams = url => [...new URLSearchParams(new URL(url).hash.slice(1)).entries()];
const center = page => page.evaluate(()=>{
  const {lat,lng}=map.getCenter();
  return [map.getZoom(),lat,lng];
});
async function expectCoord(page, [lat,lng]) {
  await page.waitForFunction(([lat,lng])=>{
    const current=map.getCenter();
    return Math.abs(current.lat-lat)<.000002 && Math.abs(current.lng-lng)<.000002;
  },[lat,lng]);
}
async function tapMap(page, point, touch=false) {
  const pixel = await page.evaluate(([lat,lng])=>{
    const box=map.getContainer().getBoundingClientRect();
    const point=map.latLngToContainerPoint([lat,lng]);
    const x=Math.round(box.left+point.x),y=Math.round(box.top+point.y);
    const target=document.elementFromPoint(x,y);
    return {x,y,actual:target?.closest('#map')?.id,interceptor:target?.id || target?.className?.baseVal || target?.className || target?.tagName};
  },point);
  assert.equal(pixel.actual,'map',`expected visible map hit at ${pixel.x},${pixel.y}, intercepted by ${pixel.interceptor}`);
  await (touch ? page.touchscreen.tap(pixel.x,pixel.y) : page.mouse.click(pixel.x,pixel.y));
}
async function gpsReply(page, index, outcome, metadata={accuracy:16}) {
  await page.evaluate(({index,outcome,metadata})=>{
    const pending=qaNearby.requests[index];
    if (Array.isArray(outcome)) {
      const [latitude,longitude]=outcome;
      pending.success({coords:{latitude,longitude,...metadata},timestamp:Date.now()});
    } else {
      pending.error({code:outcome,message:'fixture location failure',PERMISSION_DENIED:1,POSITION_UNAVAILABLE:2,TIMEOUT:3});
    }
  },{index,outcome,metadata});
}
async function share(page) {
  await openDisclosure(page, '#sidebarUtilities');
  await page.locator('#shareMap').press('Enter');
  await page.waitForFunction(()=>document.querySelector('#shareMap').textContent === 'Đã chép');
  return page.evaluate(()=>qaNearby.clipboard);
}
async function noLeak(seen, allowed=false) {
  const {page,net,external,errors}=seen;
  const trace=await page.evaluate(()=>({
    count:qaNearby.requests.length,watches:qaNearby.watches,writes:qaNearby.writes,
    permissionReads:qaNearby.permissionReads,clipboard:qaNearby.clipboard,
    local:Object.entries(localStorage),session:Object.entries(sessionStorage),
  }));
  assert.equal(trace.watches,0);
  if (!allowed) {
    assert.equal(trace.count,0);
    assert.equal(trace.permissionReads,0);
  }
  assert.deepEqual(errors,[]);
  assert(external.every(url=>new URL(url).hostname === 'server.arcgisonline.com'),external.join(', '));
  const transport=JSON.stringify({url:decodeURIComponent(page.url()),net,trace});
  for (const point of [gpsPoint,outOfArea,betweenStations]) for (const coordinate of point) {
    assert(!transport.includes(String(coordinate)),'precise fixture coordinates leaked');
    assert(!transport.includes(coordinate.toFixed(5)),'rounded fixture coordinates leaked');
  }
}

test('fresh legacy entry preserves ordinary station clicks and never asks for GPS or an address',async t=>{
  const seen=await setup(t);
  const {page,external}=seen;
  assert.deepEqual(external,[],'None should not request tile or geocoding endpoints');
  assert.equal(await page.locator('#nearbyPanel').isVisible(),false,'Nearby remains opt-in');
  const initial=await center(page);
  // A station marker is opened by a real map click before Nearby is activated.
  await tapMap(page,baSon);
  await page.locator('.leaflet-popup .popup-title').filter({hasText:'Ga Ba Son'}).waitFor();
  assert.equal((await center(page))[0],initial[0]);
  await noLeak(seen);
});


const panel = page => page.locator('#nearbyPanel');
const operating = page => page.locator('#nearbyOperating li[data-nearby-station]');
const planning = page => page.locator('#nearbyPlanning li[data-nearby-station]');
const radius = (page,n) => page.locator('[name="nearbyRadius"][value="' + n + '"]');
const placement = page => page.locator('#nearbyPlacement');
const button = (page,id) => page.locator('#nearby' + id);
const status = page => page.locator('#nearbyStatus');
async function openNearby(page,method='click') {
  if (await panel(page).isVisible()) return;
  const mobileLauncher=page.locator('#panelToggle');
  if (await mobileLauncher.isVisible() && await mobileLauncher.getAttribute('aria-expanded')==='false') await mobileLauncher[method]();
  await button(page,'Toggle')[method]();
  await panel(page).waitFor();
}
async function contains(locator, pattern) {
  await locator.filter({hasText:pattern}).first().waitFor();
}
async function gpsCount(page,n) {
  await page.waitForFunction(n=>qaNearby.requests.length===n,n);
}

test('arming is one explicit map pin, preserves camera and does not open the clicked station popup',async t=>{
  const seen=await setup(t);
  const {page}=seen;
  const initial=await center(page);
  await openNearby(page);
  await button(page,'Arm').click();
  await placement(page).waitFor();
  await tapMap(page,baSon);
  await placement(page).waitFor({state:'hidden'});
  await panel(page).waitFor();
  await contains(operating(page),/Ga Ba Son/i);
  assert.equal(await page.locator('.leaflet-popup').count(),0);
  assert.deepEqual(await center(page),initial);
  await tapMap(page,baSon);
  await page.locator('.leaflet-popup .popup-title').filter({hasText:'Ga Ba Son'}).waitFor();
  await noLeak(seen);
});

test('distinct planned results, exact 500/1000 bounds and no autozoom', async t=>{
  const seen=await setup(t,{hash:at(taoDan)});
  const {page}=seen;
  const initial=await center(page);
  await openNearby(page);
  assert.equal(await radius(page,500).isChecked(),true);
  await button(page,'Arm').press('Enter');
  await placement(page).waitFor();
  await tapMap(page,taoDan);
  await contains(planning(page),/Tao Đàn/i);
  assert.equal(await operating(page).count(),0);
  assert.equal((await planning(page).allTextContents()).filter(row=>/Tao Đàn/i.test(row)).length,2,
    'co-located stations on B.2 and H.2a1 are distinct records, not an inferred transfer');
  assert.match(await panel(page).innerText(),/đường chim bay|đường thẳng/i);
  await radius(page,1000).press('Space');
  assert.equal(await radius(page,1000).isChecked(),true);
  await contains(operating(page),/Bến Thành/i);
  const row=await operating(page).filter({hasText:/Bến Thành/i}).innerText();
  assert.match(row,/\b(?:8[0-5]\d)\s*m\b|\b0[,.]8\s*km\b/,row);
  assert.equal((await operating(page).allTextContents()).some(row=>/Ba Son|Nhà Hát Thành Phố/i.test(row)),false);
  assert.deepEqual(await center(page),initial);
  await noLeak(seen);
});

test('Bến Thành is one planned nearby location while retaining both visible routes', async t => {
  const benThanh = [10.77071,106.69682];
  const seen = await setup(t,{hash:at(benThanh)});
  const {page} = seen;
  await openNearby(page);
  await button(page,'Arm').press('Enter');
  await placement(page).waitFor();
  await tapMap(page,benThanh);
  await contains(operating(page),/Bến Thành/i);
  await contains(planning(page),/Bến Thành/i);
  const benThanhPlan = planning(page).filter({hasText:/Bến Thành/i});
  assert.equal(await benThanhPlan.count(),1);
  assert.match(await benThanhPlan.innerText(),/H\.2a1[\s\S]*H\.2a2/);
  await page.locator('.project-item[data-project="H.2a1"] .project-checkbox').uncheck();
  assert.equal(await benThanhPlan.count(),1);
  assert.match(await benThanhPlan.innerText(),/H\.2a2/);
  assert.doesNotMatch(await benThanhPlan.innerText(),/H\.2a1/);
  assert.equal(await operating(page).filter({hasText:/Bến Thành/i}).count(),1);
  await noLeak(seen);
});

test('results follow actual layer, route and service filters but not the marker checkbox',async t=>{
  const seen=await setup(t,{hash:at(taoDan)});
  const {page}=seen;
  await openNearby(page);
  await button(page,'Arm').press('Enter');
  await placement(page).waitFor();
  await tapMap(page,taoDan);
  await contains(planning(page),/Tao Đàn/i);
  const planned=await planning(page).allTextContents();
  await openDisclosure(page, '#advancedFilters');
  await page.locator('#stationToggle').uncheck();
  assert.deepEqual(await planning(page).allTextContents(),planned);
  assert.equal(await page.evaluate(()=>stationLayer.getLayers().length),0);
  await page.locator('.project-item[data-project="H.2a1"] .project-checkbox').uncheck();
  assert.equal((await planning(page).allTextContents()).filter(row=>/Tao Đàn/i.test(row)).length,1);
  await openDisclosure(page, '#advancedFilters');
  await page.locator('[data-stage="2030"]').press('Enter');
  assert.equal(await planning(page).count(),0);
  assert.equal(await operating(page).count(),0);
  await openDisclosure(page, '#advancedFilters');
  await page.locator('[data-stage="2030"]').press('Enter');
  await contains(planning(page),/Tao Đàn/i);
  await radius(page,1000).press('Space');
  await contains(operating(page),/Bến Thành/i);
  await page.locator('#serviceMode').press('Enter');
  assert.equal(await planning(page).count(),0);
  await contains(operating(page),/Bến Thành/i);
  assert.equal(await page.locator('#stationToggle').isChecked(),false);
  await noLeak(seen);
});

test('Escape and explicit cancel leave the map in ordinary station mode; no layers remain after Clear',async t=>{
  const seen=await setup(t);
  const {page}=seen;
  await openNearby(page);
  await button(page,'Arm').press('Enter');
  await placement(page).waitFor();
  await page.keyboard.press('Escape');
  await placement(page).waitFor({state:'hidden'});
  await panel(page).waitFor();
  assert.equal(await operating(page).count(),0);
  await button(page,'Arm').click();
  await placement(page).waitFor();
  await button(page,'Cancel').click();
  await placement(page).waitFor({state:'hidden'});
  await panel(page).waitFor();
  await tapMap(page,baSon);
  await page.locator('.leaflet-popup .popup-title').filter({hasText:'Ga Ba Son'}).waitFor();
  await page.keyboard.press('Escape');
  await button(page,'Arm').click();
  await tapMap(page,baSon);
  await contains(operating(page),/Ba Son/i);
  await button(page,'Clear').press('Enter');
  await operating(page).first().waitFor({state:'hidden'});
  assert.equal(await planning(page).count(),0);
  assert.equal(await placement(page).isVisible(),false);
  assert.equal(await page.evaluate(()=>{
    let left=0;
    map.eachLayer(layer=>{ if (/^nearby-(pin|radius)$/.test(layer.options?.className || '')) left++; });
    return left;
  }),0,'Clear removes the noninteractive map pin and radius layers');
  await noLeak(seen);
});

test('only one-shot opted-in GPS, off-area empty/no phantom station, normal map and no leaked coords',async t=>{
  const seen=await setup(t,{hash:at(baSon,'stages=2030&fit=0&q=Ba+Son')});
  const {page,net,external}=seen;
  const initial=await center(page);
  const oldShare=await share(page);
  await openNearby(page);
  assert.equal(await page.evaluate(()=>qaNearby.requests.length),0);
  const startCount=net.length,externalStart=external.length;
  await button(page,'Locate').press('Enter');
  await gpsCount(page,1);
  await button(page,'Locate').press('Enter');
  assert.equal(await page.evaluate(()=>qaNearby.requests.length),1,'busy activation must not start a second request');
  // Exact fixture position is delivered only after activation.
  await gpsReply(page,0,gpsPoint);
  await contains(planning(page),/Tao Đàn/i);
  assert.equal(await operating(page).count(),0);
  assert.deepEqual(await center(page),initial);
  assert.equal(net.length,startCount,'GPS cannot trigger a tile or other request');
  assert.equal(external.length,externalStart);
  assert.equal(await share(page),oldShare);
  await button(page,'Locate').press('Enter');
  await gpsCount(page,2);
  await gpsReply(page,1,outOfArea);
  await operating(page).first().waitFor({state:'hidden'});
  assert.equal(await planning(page).count(),0);
  assert.match((await status(page).textContent()) || await panel(page).innerText(),/ngoài khung|không có|chưa có/i);
  assert.deepEqual(await center(page),initial);
  assert.equal(await share(page),oldShare);
  await noLeak(seen,true);
});

test('coarse device position warns for the selected radius, retains the caution on failure, and clears for a map pin',async t=>{
  const seen=await setup(t);
  const {page,net}=seen;
  const initial=await center(page);
  const originalShare=await share(page);
  const requestCount=net.length;
  await openNearby(page);
  await button(page,'Locate').press('Enter');
  await gpsCount(page,1);
  await gpsReply(page,0,betweenStations,{accuracy:600});
  const warning=/sai số vị trí.*bán kính/i;
  await contains(status(page),warning);
  assert.equal(await status(page).getAttribute('role'),'status');
  for (const name of [/Bến Thành/i,/Nhà Hát Thành Phố/i]) {
    const row=operating(page).filter({hasText:name});
    assert.match(await row.innerText(),/400 m/);
  }
  await radius(page,1000).check();
  assert.doesNotMatch(await status(page).innerText(),warning);
  await radius(page,500).check();
  await contains(status(page),warning);

  await button(page,'Locate').press('Enter');
  await gpsCount(page,2);
  await contains(status(page),/đang lấy vị trí.*sai số vị trí/i);
  await gpsReply(page,1,1);
  await contains(status(page),/chưa cấp quyền.*sai số vị trí/i);
  assert.deepEqual(await center(page),initial);
  assert.equal(net.length,requestCount,'GPS cannot request tiles or other resources');
  assert.equal(await share(page),originalShare);
  await button(page,'Arm').click();
  await tapMap(page,baSon);
  assert.match(await status(page).innerText(),/Điểm đã ghim/);
  assert.doesNotMatch(await status(page).innerText(),warning);
  await noLeak(seen,true);
});

test('accuracy equal to radius warns; precise, unknown, stale and cleared fixes stay distinct on mobile',async t=>{
  const seen=await setup(t,{viewport:{width:390,height:844},touch:true});
  const {page}=seen;
  await openNearby(page,'tap');
  const locate=button(page,'Locate');
  const warning=/sai số vị trí.*bán kính/i;
  const unknown=/không báo độ chính xác/i;
  let request=0;
  async function reply(metadata) {
    await locate.tap();
    await gpsCount(page,request+1);
    await gpsReply(page,request++,betweenStations,metadata);
  }
  await reply({accuracy:500});
  await contains(status(page),warning);
  for (const accuracy of [16,0]) {
    await reply({accuracy});
    assert.doesNotMatch(await status(page).innerText(),warning);
    assert.doesNotMatch(await status(page).innerText(),unknown);
  }
  for (const metadata of [{},{accuracy:-1},{accuracy:'600'},{accuracy:null},{accuracy:Infinity},{accuracy:NaN}]) {
    await reply(metadata);
    await contains(status(page),unknown);
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await button(page,'Center').tap();
  assert.doesNotMatch(await status(page).innerText(),unknown);
  await reply({accuracy:600});
  await contains(status(page),warning);
  await button(page,'Clear').tap();
  assert.doesNotMatch(await status(page).innerText(),warning);
  await locate.tap();
  await gpsCount(page,request+1);
  await button(page,'Close').tap();
  await gpsReply(page,request,betweenStations,{accuracy:600});
  await openNearby(page,'tap');
  assert.doesNotMatch(await status(page).innerText(),warning);
  assert.equal(await page.locator('#nearbyResults').isVisible(),false);
  await noLeak(seen,true);
});

for (const [width,height] of [[320,568],[568,320]]) {
  test('coarse GPS warning fits the narrow drawer after an actual tap at '+width+'×'+height,async t=>{
    const seen=await setup(t,{viewport:{width,height},touch:true});
    const {page}=seen;
    const initial=await center(page);
    await openNearby(page,'tap');
    const locate=button(page,'Locate');
    await locate.tap();
    await gpsCount(page,1);
    await gpsReply(page,0,betweenStations,{accuracy:600});
    await contains(status(page),/sai số vị trí/i);
    const boxes=await status(page).evaluate(element=>{
      const drawer=element.closest('#nearbyPanel').parentElement.getBoundingClientRect();
      const status=element.getBoundingClientRect();
      return [status.top,status.bottom,drawer.top,Math.min(drawer.bottom,innerHeight)];
    });
    assert(boxes[0]>=boxes[2] && boxes[1]<=boxes[3],`warning must fit the drawer: ${boxes.join(', ')}`);
    assert.deepEqual(await center(page),initial);
    await noLeak(seen,true);
  });
}

test('a known place replaces a coarse device fix without adopting its warning or late reply',async t=>{
  const seen=await setup(t);
  const {page}=seen;
  const initial=await center(page);
  const originalShare=await share(page);
  await openNearby(page);
  await button(page,'Locate').press('Enter');
  await gpsCount(page,1);
  await gpsReply(page,0,betweenStations,{accuracy:600});
  const warning=/sai số vị trí/i;
  await contains(status(page),warning);

  await button(page,'Locate').press('Enter');
  await gpsCount(page,2);
  await page.locator('#addressToggle').press('Enter');
  await page.locator('#addressLandmark').press('Enter');
  await contains(page.locator('#nearbyPlaceName'),/Landmark 81/);
  assert.match(await page.locator('#nearbyClosestOperating').innerText(),/Tân Cảng/);
  assert.doesNotMatch(await status(page).innerText(),warning);
  await gpsReply(page,1,betweenStations,{accuracy:600});
  await contains(page.locator('#nearbyPlaceName'),/Landmark 81/);
  assert.doesNotMatch(await status(page).innerText(),warning);
  assert.deepEqual(await center(page),initial);
  assert.equal(await share(page),originalShare);
  await noLeak(seen,true);
});

test('permission failure, timeout and stale callbacks cannot create or restore private origins',async t=>{
  const seen=await setup(t);
  const {page}=seen;
  await openNearby(page);
  await button(page,'Locate').press('Enter');
  await gpsCount(page,1);
  const opts=await page.evaluate(()=>qaNearby.requests[0].options);
  assert.equal(opts.enableHighAccuracy,false);
  assert(opts.timeout > 0 && opts.timeout <= 10000);
  await gpsReply(page,0,1);
  await contains(panel(page),/quyền|từ chối|không có quyền/i);
  assert.equal(await operating(page).count(),0);
  await button(page,'Locate').press('Enter');
  await gpsCount(page,2);
  await gpsReply(page,1,3);
  await contains(panel(page),/hết thời gian|quá lâu|kịp|chưa lấy được/i);
  assert.equal(await operating(page).count(),0);
  await button(page,'Locate').press('Enter');
  await gpsCount(page,3);
  await button(page,'Close').press('Enter');
  await panel(page).waitFor({state:'hidden'});
  await gpsReply(page,2,gpsPoint);
  await openNearby(page);
  assert.equal(await planning(page).count(),0);
  assert.equal(await operating(page).count(),0);
  await button(page,'Locate').press('Enter');
  await gpsCount(page,4);
  await button(page,'Center').press('Enter');
  assert.match(await status(page).innerText(),/ghim giữa khung/i);
  const chosenStatus=await status(page).innerText();
  await gpsReply(page,3,gpsPoint);
  assert.equal(await status(page).innerText(),chosenStatus);
  assert.equal((await planning(page).allTextContents()).some(row=>/Tao Đàn/i.test(row)),false);
  await button(page,'Clear').press('Enter');
  assert.equal(await operating(page).count(),0);
  await button(page,'Locate').press('Enter');
  await gpsCount(page,5);
  await button(page,'Clear').press('Enter');
  await gpsReply(page,4,gpsPoint);
  assert.equal(await planning(page).count(),0,'cancel while pending discards a completed late reply');
  assert.equal(await operating(page).count(),0);
  await noLeak(seen,true);
});

test('legacy q, explicit coordinates, and empty stages survive private GPS across Share and Back/Forward',async t=>{
  const legacy=at(baSon,'stages=&stations=0&fit=0&q=Ba+Son&base=none');
  // Distinct zoom levels give precise centers without Leaflet's same-zoom CSS-pixel quantization.
  const other=at(taoDan,'stages=2030&fit=0&q=Tao+Dan&base=none').replace('#z=15','#z=14');
  const seen=await setup(t,{hash:legacy});
  const {page}=seen;
  const initial=await share(page);
  assert.equal(new URL(initial).hash.includes('stages='),true);
  await openNearby(page);
  await button(page,'Locate').click();
  await gpsCount(page,1);
  await gpsReply(page,0,gpsPoint);
  assert.equal(await operating(page).count(),0);
  assert.equal(await planning(page).count(),0);
  assert.equal(await share(page),initial);
  await page.evaluate(hash=>location.hash=hash,other);
  await expectCoord(page,taoDan);
  assert.equal(await page.locator('#projectSearch').inputValue(),'Tao Dan');
  const moved=await share(page);
  await openNearby(page);
  await button(page,'Locate').click();
  await gpsCount(page,2);
  await page.evaluate(()=>history.back());
  await expectCoord(page,baSon);
  await gpsReply(page,1,gpsPoint);
  assert.equal(await page.locator('#projectSearch').inputValue(),'Ba Son');
  assert.deepEqual(hashParams(await share(page)),hashParams(initial));
  await page.evaluate(()=>history.forward());
  await expectCoord(page,taoDan);
  assert.deepEqual(hashParams(await share(page)),hashParams(moved));
  await openNearby(page);
  assert.equal(await planning(page).count(),0,'history must not reanimate a private origin');
  await noLeak(seen,true);
});

for (const [width,height] of [[320,568],[568,320]]) {
  test('Nearby actual touch opens, arms and commits one pin at '+ width + '×' + height,async t=>{
    const seen=await setup(t,{viewport:{width,height},touch:true});
    const {page}=seen;
    const initial=await center(page);
    await openNearby(page,'tap');
    await button(page,'Arm').tap();
    await placement(page).waitFor();
    await tapMap(page,baSon,true);
    await panel(page).waitFor();
    await contains(operating(page),/Ba Son/i);
    await placement(page).waitFor({state:'hidden'});
    assert.deepEqual(await center(page),initial);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await button(page,'Clear').tap();
    assert.equal(await operating(page).count(),0);
    await noLeak(seen);
  });
}

test('no geolocation browser API still allows map center without errors',async t=>{
  const seen=await setup(t,{gpsUnavailable:true});
  const {page}=seen;
  await openNearby(page);
  if (await button(page,'Locate').isEnabled()) {
    await button(page,'Locate').press('Enter');
    await contains(panel(page),/không hỗ trợ|không thể|không lấy được|không khả dụng/i);
  }
  const initial=await center(page);
  const expected=await page.evaluate(()=>map.containerPointToLatLng(freeViewportCenter()));
  await button(page,'Center').press('Enter');
  assert.match(await status(page).innerText(),/ghim giữa khung/i);
  const rendered=await page.evaluate(()=>{
    const pins=[];
    map.eachLayer(layer=>{
      if (layer.options?.className==='nearby-pin') pins.push(layer.getLatLng());
    });
    return pins;
  });
  assert.equal(rendered.length,1);
  assert(Math.abs(rendered[0].lat-expected.lat)<.000001 && Math.abs(rendered[0].lng-expected.lng)<.000001,
    'keyboard uses the center of the visible map, not the covered canvas');
  assert.deepEqual(await center(page),initial);
  await noLeak(seen);
});


test('short landscape: a real drag keeps picking armed; explicit drawer reopening cancels it', async t => {
  const seen = await setup(t, { viewport:{width:568,height:320}, touch:true });
  const { page } = seen;
  await openNearby(page, 'tap');
  await button(page, 'Arm').tap();
  await placement(page).waitFor();
  const start = await center(page);
  await page.evaluate(() => {
    map.once('dragstart', () => { qaNearby.dragStarted = true; });
    map.once('moveend', () => { qaNearby.dragFinished = true; });
  });
  await page.mouse.move(360,185);
  await page.mouse.down();
  await page.mouse.move(420,210,{steps:8});
  await page.mouse.up();
  await page.waitForFunction(() => qaNearby.dragFinished); // Wait out Leaflet's own drag inertia.
  assert(await page.evaluate(() => qaNearby.dragStarted), 'must exercise the real Leaflet drag');
  const panned = await center(page);
  assert.notDeepEqual(panned,start);
  assert(await placement(page).isVisible(), 'the already closed drawer must not cancel picking during map drag');
  await page.touchscreen.tap(284,160);
  await panel(page).waitFor();
  await placement(page).waitFor({ state:'hidden' });
  assert.match(await status(page).innerText(), /Điểm đã ghim/);
  assert.deepEqual(await center(page),panned,'picking does not change the manually panned camera');

  await button(page,'Arm').tap();
  await placement(page).waitFor();
  await page.locator('#panelToggle').tap();
  await placement(page).waitFor({ state:'hidden' });
  await panel(page).waitFor();
  assert.match(await status(page).innerText(), /Đã hủy đặt ghim/);
  await noLeak(seen);
});

test('optional walking reference adds only local straight-line equivalents without changing eligible stations or sharing', async t => {
  for (const [width, height] of [[1440,900], [390,844]]) {
    const touch = width < 760;
    const seen = await setup(t,{viewport:{width,height},touch});
    const {page} = seen;
    const turn = touch ? 'tap' : 'click';
    const before = await center(page);
    const linkBefore = page.url();
    await openNearby(page,turn);
    assert.equal(await page.locator('#nearbyWalkingToggle').isVisible(),false);
    await button(page,'Locate')[turn]();
    await gpsCount(page,1);
    await gpsReply(page,0,betweenStations,{accuracy:16});
    const toggle=page.locator('#nearbyWalkingToggle');
    assert.equal(await toggle.isChecked(),false);
    async function snapshot() {
      return page.locator('li[data-nearby-station]').evaluateAll(rows => rows.map(row =>
        [row.dataset.nearbyStation, row.querySelector('.nearby-distance').textContent]));
    }
    await operating(page).first().waitFor();
    const nearest=await snapshot();
    assert.equal(await page.locator('.nearby-walking-reference').count(),0);
    await toggle[turn]();
    assert.deepEqual(await snapshot(),nearest);
    assert.match(await page.locator('#nearbyWalkingNote').innerText(), /đường chim bay.*3,6 km\/h.*Không phải thời gian theo lối đi thực tế/s);
    assert.match(await operating(page).first().innerText(), /≈ 7 phút quy đổi đường chim bay/);
    assert.equal(await planning(page).locator('.nearby-walking-reference').count(),0);
    assert.deepEqual(await center(page),before);
    assert.equal(page.url(),linkBefore);
    await radius(page,1000)[turn]();
    const expanded=await snapshot();
    assert(expanded.length >= nearest.length);
    await toggle[turn]();
    assert.deepEqual(await snapshot(),expanded);
    assert.equal(await page.locator('.nearby-walking-reference').count(),0);
    assert.equal(await page.locator('#nearbyWalkingNote').isVisible(),false);
    await toggle[turn]();
    await button(page,'Close')[turn]();
    await openNearby(page,turn);
    assert.equal(await toggle.isChecked(),false);
    assert.equal(page.url(),linkBefore);
    assert.deepEqual(await center(page),before);
    assert.deepEqual(seen.external,[]);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await noLeak(seen,true);
  }
});

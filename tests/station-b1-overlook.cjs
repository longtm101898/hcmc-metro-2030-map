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
    const {scene:island,obstacles} = zones.find(zone => zone.id === 'platform');
    const components = room.faces.filter(face => face.b2Vista);
    const hasSolidB1=(x,z)=>room.faces.some(face=>face.p.every(p=>p[1]===0)&&
      Math.min(...face.p.map(p=>p[0]))<x&&Math.max(...face.p.map(p=>p[0]))>x&&
      Math.min(...face.p.map(p=>p[2]))<z&&Math.max(...face.p.map(p=>p[2]))>z);
    const lotus=concourse.b1MapLandmarks.lotus;
    const shared=window.MetroStationB1Layout;
    const h=shared.clearHall;
    const insideLift=(x,z)=>x>shared.lift.minX&&x<shared.lift.maxX&&z>shared.lift.minZ&&z<shared.lift.maxZ;
    const hallFloor=[-10.27,-8.18,-5.23,-2.17,1.13,4.02,8.16,10.23].every(x=>
      [h.minZ+.17,(h.minZ+h.maxZ)*.5+.03,h.maxZ-.17].every(z=>hasSolidB1(x,z)!==insideLift(x,z)));
    const treadCenters=room.faces.filter(f=>['#b4b6b0','#acafa9'].includes(f.fill)&&f.p.every(p=>p[1]<=0))
      .map(f=>({y:f.p[0][1],z:f.p.reduce((sum,p)=>sum+p[2],0)/f.p.length}));
    const centers=fill=>island.faces.filter(f=>f.fill===fill&&f.p.every(p=>p[0]>0))
      .map(f=>(Math.min(...f.p.map(p=>p[2]))+Math.max(...f.p.map(p=>p[2])))/2);
    const {shaftMinZ,shaftMaxZ,escalatorFootZ}=island.platformLift;
    const bounds=(fill,include=()=>true)=>island.faces.filter(f=>f.fill===fill&&f.p.every(include))
      .map(({p})=>[0,1,2].flatMap(i=>[Math.min(...p.map(v=>v[i])),Math.max(...p.map(v=>v[i]))]));
    // Both sloping rail runs must meet the level landing at all three heights.
    const railJoints=[shared.west,shared.east].map((pit,i)=>{
      const f=i?shared.flights.east:shared.flights.west;
      const x=(pit.minX+pit.maxX)/2+f.bank.fixed[1]-.09;
      const z=f.head-f.lead-(f.landingIndex+1)*f.run-f.landing;
      return room.faces.filter(face=>face.fill==='#d0d4d0'&&face.p.every(v=>Math.abs(v[0]-x)<.024)&&
        Math.abs(face.p[0][0]-face.p[1][0])>.04&&Math.abs(face.p[0][2]-face.p[2][2])>.15)
        .flatMap(face=>face.p.filter(v=>Math.abs(v[2]-z)<1e-5).map(v=>+v[1].toFixed(5)));
    });
    const westExtent=part=>components.filter(f=>f.b2SlicePart===part&&f.p.every(v=>v[2]<shared.west.minZ))
      .flatMap(f=>f.p.map(v=>v[2]));
    const fixtures=(scene,dx,dy,dz)=>scene.faces
      .filter(f=>['#65c3da','#c2382f','#d9b347'].includes(f.fill)&&f.p.every(v=>v[2]-dz>0))
      .map(f=>[f.fill,...f.p.flatMap(([x,y,z])=>[x-dx,y-dy,z-dz].map(v=>v.toFixed(4)))].join(',')).sort();
    const offset=shared.lift.maxZ-shaftMaxZ;
    return {
      obstacles,
      westBeam:westExtent('beam'),westColumns:westExtent('column'),
      landingAbove:fixtures(room,(shared.lift.minX+shared.lift.maxX)/2,shared.platformY,offset),
      landingBelow:fixtures(island,0,0,0),
      exitAbove:room.signs.find(s=>s.text==='Lối ra'&&s.z>shared.east.maxZ&&s.x<shared.east.maxX),
      localLights:bounds('#fffbe8'),
      cabinet:bounds('#b73d40'),
      railJoints,
      displays:island.signs.filter(s=>s.text==='Tuyến 1'&&s.y===1.49),
      ribs:bounds('#f2cf6c',([x,,z])=>x>.62&&x<.96&&z>shaftMinZ-1.65&&z<shaftMinZ-.55),
      chord:bounds('#234b96',([,y])=>y>=2.84),
      divider:bounds('#d0d4d0',([x,y,z])=>x>.05&&x<.11&&y<.9&&z>escalatorFootZ-.50&&z<escalatorFootZ+1.5),
      panes:bounds('#8ca9ae39'),
      transoms:bounds('#637c7a4d'),
      crosspieces:bounds('#c9cec2'),
      card:bounds('#eef3f5'),
      cards:[room,island].map(s=>s.signs.find(f=>f.panel==='lift-instructions'&&f.y<2&&f.y>1)),
      b1Call:room.signs.find(f=>f.text==='B1'&&f.z<shared.lift.minZ&&f.z>shared.lift.minZ-.1),
      upperBars:room.faces.filter(f=>f.fill==='#b8c4c1').map(f=>f.p),
      slashes:bounds('#8b3b38'),
      stripe:bounds('#ddb94e'),
      symbols:bounds('#994e4a'),
      mural:island.signs.find(s=>s.panel==='metro-mural'),
      muralB1:room.signs.find(s=>s.panel==='metro-mural'),
      leaves:bounds('#9ca9a9',([,y,z])=>y<2.4&&z>shaftMinZ&&z<shaftMinZ+.2),
      call:island.signs.find(s=>s.text==='B2'&&s.z<shaftMinZ),
      exits:island.signs.filter(s=>s.text.includes('Lối ra')),
      callPad:bounds('#d8b145',([x,,z])=>x>.4&&x<1.2&&z>shaftMinZ-.56&&z<shaftMinZ),
      seats:bounds('#264670',([,,z])=>z>shaftMaxZ&&z<shaftMaxZ+3),
      fascia:bounds('#e5ebe1',([,,z])=>z>shaftMinZ&&z<shaftMaxZ),
      openShaft:!hasSolidB1((shared.lift.minX+shared.lift.maxX)/2,shared.lift.minZ+.50),
      trim:bounds('#919ea1',([,y,z])=>y<.2&&Math.abs(z-escalatorFootZ)<.6),
      pads:['#d8b145','#e4be4e'].flatMap(tint=>bounds(tint,
        ([x,,z])=>x>-3&&x<0&&z>escalatorFootZ-1.2&&z<escalatorFootZ)),
      soffit:bounds('#778585'),
      arrows:centers('#fffdf4'),
      seams:centers('#3c5260'),
      screenMarks:centers('#e2dfce'),
      pillars:island.faces.filter(f=>f.smoothRadial).map(f=>f.smoothRadial),
      apertures: room.b2Apertures || [],
      treadCenters,
      darkEdges:room.faces.filter(f=>f.nosing&&f.fill==='#474f53')
        .map(f=>Math.min(...f.p.map(p=>p[2]))),
      layout: room.b2Layout,
      singleLayout: concourse.layout===shared,
      hallFloor,
      westFloor: hasSolidB1(-8.33,shared.west.minZ-.3),
      openings: [shared.west,shared.east].map(r=>!hasSolidB1(-8.33,(r.minZ+r.maxZ)/2)),
      liveTreads:island.faces.filter(f=>['#b4b6b0','#acafa9'].includes(f.fill))
        .map(f=>({y:f.p[0][1],z:f.p.reduce((sum,p)=>sum+p[2],0)/f.p.length})),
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
  const {west,east,lift,liftApron,liftBayColumnZ,feet,flights,platformY,gate1,gate2,clearHall}=mesh.layout;
  assert.deepEqual(mesh.apertures,[east,west,lift].map(({minX,maxX,minZ,maxZ})=>
    [[minX,0,minZ],[maxX,0,minZ],[maxX,0,maxZ],[minX,0,maxZ]]),
    'the Canvas mask matches both stair wells and the glass shaft, including the part outside the rim');
  const center=b=>(b.minZ+b.maxZ)/2, span=b=>b.maxZ-b.minZ, transverse=b=>b.maxX-b.minX;
  assert(west.maxZ<mesh.lotus.z && mesh.lotus.z<east.minZ, 'the lotus stays on a solid span between the stair groups');
  assert(mesh.lotusFloor && mesh.westFloor&&mesh.openings.every(Boolean), 'cut the wells and preserve the adjacent floor');
  assert(mesh.singleLayout&&mesh.hallFloor, 'the central floor stays solid outside the EV2 shaft');
  assert.equal(clearHall.minZ,west.maxZ);
  assert.equal(clearHall.maxZ,east.minZ);
  assert(west.maxZ<gate1.z && gate1.z<east.minZ && east.maxZ<gate2.z,
    'the original Gate 1 edge meets the hall; the east head remains set back from Gate 2');
  assert(span(clearHall)>=15.5 && transverse(clearHall)>=25 &&
    mesh.lotus.z-west.maxZ>mesh.lotus.radius && east.minZ-mesh.lotus.z>mesh.lotus.radius,
    'the enlarged solid hall clears the lotus in both directions without increasing the roof diameter');
  assert(feet.west>=west.minZ && Math.abs(span(clearHall)/span(west)-497/225)<.02);
  // The B2F landing now determines the stair end of the long well.
  // Its lift rim, the west well and the original Gate 2 datum stay fixed.
  assert(Math.abs((gate2.z-east.minZ)/span(west)-784/225)<.001 &&
    gate2.z-east.maxZ>5 &&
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
    // Both flights descend in -Z. The dark strips must be at the downhill
    // edges, including the landing, where a fixed offset from the back fails.
    const edges=mesh.darkEdges.filter(z=>i===0?z<mesh.lotus.z:z>mesh.lotus.z).sort((a,b)=>b-a);
    assert.equal(edges.length,flight.risers);
    for(const [j,z] of edges.entries()){
      const drop=flight.head-flight.lead-(j+1)*flight.run-(j>=flight.landingIndex?flight.landing:0);
      assert(z>drop&&z<drop+.05,'dark band stays just above the next riser');
    }
    assert.equal(treads.length,flight.risers,'the actual stair mesh contains all of its treads');
    assert(treads.slice(1).every((p,j)=>(p.z-treads[j].z)*flight.direction>0),
      'the actual rendered treads descend in the direction shown by the map');
  }
  const {columns,office}=mesh.layout;
  assert(office.minX>west.maxX && office.minX-west.maxX<1.2 && office.maxZ>west.maxZ);
  assert(columns.offset+columns.radius+.35<transverse(east)/2);
  for(const {near,far,side} of columns.bays)for(const z of [near,far]){
    const x=(east.minX+east.maxX)/2+side*columns.offset;
    assert(mesh.columnCenters.some(([cx,cz])=>Math.hypot(cx-x,cz-z)<.001));
  }
  const original=mesh.treadCenters.filter(t=>t.z>east.minZ).sort((a,b)=>b.y-a.y);
  const live=mesh.liveTreads.sort((a,b)=>b.y-a.y);
  assert.equal(live.length,original.length);
  for(const [i,p] of live.entries()){
    assert(Math.abs(p.y+platformY-original[i].y)<1e-6);
    assert(Math.abs(p.z-mesh.platformLift.flightFootZ-(original[i].z-feet.east))<1e-6);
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
  assert(Math.abs(playable.flightFootZ-playable.shaftMaxZ-(feet.east-lift.maxZ))<1e-6);
  const width=playable.islandMaxX-playable.islandMinX;
  const close=(a,b)=>Math.abs(a-b)<1e-6;
  assert(close(playable.shaftMaxX-playable.shaftMinX,2.60)&&close(transverse(lift),2.60));
  assert(close(span(lift),3)&&close(playable.shaftMaxZ,4.524)&&close(playable.shaftMinZ,1.524));
  assert(mesh.openShaft&&close(east.minZ-lift.minZ,1.86)&&close(lift.minZ-mesh.ev2Entry.z,2.77));
  assert.equal(mesh.panes.length,6);
  assert.equal(mesh.transoms.length,2);
  for(const [a,b,y,top,z] of mesh.transoms){
    assert(close(Math.min(Math.abs(a),Math.abs(b)),.59)&&close(Math.max(Math.abs(a),Math.abs(b)),1.30));
    assert(a*b>0&&y>2.39&&close(top,3.55)&&close(z,playable.shaftMinZ-.008));
  }
  assert.equal(mesh.crosspieces.length,2);
  for(const [i,[a,b,y,top,z]] of mesh.crosspieces.entries()){
    const [l,r,bottom,cap,glassZ]=mesh.transoms[i];
    assert(a>=l&&b<=r&&y>=bottom&&top<cap&&z>glassZ,'crosspiece inside its glass wing');
  }
  assert.equal(mesh.card.length,1);
  const [left,right,bottom,top]=mesh.card[0];
  assert(left>mesh.call.x+.09&&right<playable.shaftMaxX&&bottom<mesh.call.y&&top>mesh.call.y,
    'instruction card beside the B2 indicator');
  assert(mesh.call.squareTexture&&mesh.b1Call.squareTexture,'near-square floor labels use square textures');
  for(const [i,indicator] of [mesh.b1Call,mesh.call].entries()){
    const card=mesh.cards[i];
    assert(card.height>card.width&&card.x-card.width/2>indicator.x+indicator.width/2);
    assert(Math.abs(card.y-indicator.y)<.06&&Math.abs(card.z-indicator.z)<.01);
  }
  assert.equal(mesh.upperBars.length,2);
  for(const bar of mesh.upperBars){
    const xs=bar.map(([x])=>Math.abs(x-(lift.minX+lift.maxX)/2));
    assert(close(Math.max(...xs),transverse(lift)/2-.38)&&close(Math.min(...xs),.615));
    assert(bar.every(([,,z])=>z>lift.minZ&&z<lift.minZ+.28),'bar between glass and guide');
  }
  assert.equal(mesh.slashes.length,8);
  assert.equal(mesh.stripe.length,1);
  for(const [i,[a,b,y,h,z]] of mesh.slashes.entries()){
    const [l,r,bottom,top,ring]=mesh.symbols[i];
    assert(l<a&&b<r&&bottom<y&&h<top&&z<ring&&bottom>mesh.stripe[0][3]);
  }
  assert.equal(mesh.symbols.length,8);
  assert.equal(new Set(mesh.symbols.map(([x])=>x)).size,4);
  assert.equal(new Set(mesh.symbols.map(([,,y])=>y)).size,2);
  assert(mesh.symbols.every(([,,y])=>y>top),'both symbol rows above the card');
  assert(mesh.mural.frontOnly&&mesh.mural.yaw===Math.PI&&mesh.muralB1.b2Vista);
  assert(close(mesh.mural.x,0)&&close(mesh.mural.z-playable.shaftMaxZ,mesh.muralB1.z-lift.maxZ));
  assert(close(mesh.mural.y+platformY,mesh.muralB1.y));
  assert(mesh.panes.every(([a,b,y,,z])=>z>playable.shaftMinZ+.01||y>2.3||b<-.51||a>.51),
    'glass leaves the opening clear');
  assert(mesh.panes.some(([a,b,,,z,t])=>close(a,-1.30)&&close(b,1.30)&&
    close(z,playable.shaftMaxZ)&&close(z,t)),'the back of the lower shaft is glazed');
  assert.deepEqual(mesh.leaves.map(([a,b])=>[a,b].map(x=>+x.toFixed(2))),[[-.51,-.01],[.01,.51]]);
  assert(mesh.obstacles.some(r=>close(r.minX,-1.50)&&close(r.maxX,1.50)&&r.minZ<playable.shaftMaxZ));
  assert(mesh.call.x>0&&mesh.call.yaw===0&&mesh.callPad.some(([a,b])=>a<mesh.call.x&&b>mesh.call.x));
  assert(mesh.exits.some(s=>s.x<0&&s.z<playable.shaftMinZ&&s.yaw===0));
  assert.equal(mesh.exits.filter(s=>s.z>playable.shaftMaxZ&&s.width>4).length,1);
  assert.equal(mesh.fascia.length,2);
  assert(mesh.fascia.every(([a,b])=>b<playable.shaftMinX||a>playable.shaftMaxX));
  assert(mesh.seats.length>0&&mesh.parts.includes('seats'));
  assert(mesh.seats.every(([a,b,,,z,t])=>mesh.obstacles.some(o=>o.minX<a&&o.maxX>b&&o.minZ<z&&o.maxZ>t)));
  assert(close((playable.flightFootZ-playable.shaftMaxZ)/width,1.19));
  assert(close((playable.escalatorFootZ-playable.shaftMaxZ)/width,1.05));
  assert(close(playable.escalatorFootZ-playable.shaftMaxZ,flights.east.escalatorFoot-lift.maxZ));
  assert(close(east.minZ,15.36)&&close(playable.escalatorFootZ-playable.shaftMaxZ,10.920)&&
    close(playable.flightFootZ-playable.shaftMaxZ,12.376),'keep the B1 rim and both approved offsets');
  for(const heights of mesh.railJoints){
    assert.equal(heights.length,12);
    for(const h of new Set(heights))assert.equal(heights.filter(v=>v===h).length,4,'rail ends share a height');
  }
  assert(mesh.seats.every(([,,,,a,b])=>b-a<=.641),'sort the backrest by seat on Canvas');
  assert(mesh.divider.length&&mesh.divider.every(([,,,,a,b])=>b-a<=flights.east.run+.001),
    'divider spans stay short enough to sort against individual steps');
  assert.equal(mesh.ribs.length,9);
  assert(mesh.ribs.every(([a,b,,,z,t])=>t-z>b-a),'the guide ribs run toward the call button');
  assert(mesh.chord.some(([a,b])=>b-a>8),'the upper beam clears the exit sign');
  assert(mesh.westBeam.length&&mesh.westColumns.length);
  assert(Math.min(...mesh.westBeam)>Math.max(...mesh.westColumns),'west beam clears both columns');
  assert.equal(mesh.landingBelow.length,14,'four screens, eight extinguisher faces and two pads');
  assert.deepEqual(mesh.landingAbove,mesh.landingBelow,'screens, extinguishers and upper pads survive descent');
  assert(mesh.exitAbove);
  assert(mesh.exits.some(s=>s.yaw===0&&close(s.y,mesh.exitAbove.y-platformY)&&
    close(s.z,mesh.exitAbove.z-lift.maxZ+playable.shaftMaxZ)),'upper exit board in both scenes');
  assert(mesh.localLights.length&&mesh.localLights.every(([l,r,y,,,z])=>y>4&&y<-platformY&&
    (z<playable.shaftMinZ||l>playable.shaftMaxX||r<playable.shaftMinX)),'lights stop at the shaft');
  assert(mesh.cabinet.length&&mesh.cabinet.every(([,,,,,z])=>z<playable.shaftMinZ-3),
    'the service cabinet is outside the walking area');
  assert.equal(mesh.displays.length,4);
  assert.equal(columns.bays.length,2);
  for(const {side,near,far} of columns.bays){
    const screens=mesh.displays.filter(s=>close(s.x,side*columns.offset));
    assert.deepEqual(screens.map(s=>s.yaw).sort(),[0,Math.PI]);
    for(const {x,z} of screens)assert(mesh.obstacles.some(o=>o.minX<x&&x<o.maxX&&o.minZ<z&&z<o.maxZ));
    assert(close((far-near)/width,side<0?.67:.44));
    assert(near>lift.maxZ&&far<flights.east.escalatorFoot);
    for(const z of [near,far])assert(mesh.pillars.some(([x,pz])=>
      close(x,side*columns.offset)&&close(pz-playable.shaftMaxZ,z-lift.maxZ)));
  }
  const {fixed,lanes}=flights.east.bank;
  assert(close(fixed[1]-fixed[0],2.50)&&close(fixed[1]-lanes.at(-1)[0],5.30));
  assert(mesh.soffit.length>0&&mesh.soffit.every(([a,b,y])=>close(a,fixed[0])&&close(b,fixed[1])&&y>=-1e-6));
  assert(mesh.soffit.some(([,,low,high,z,t])=>close(low,high)&&close(t-z,flights.east.landing)),
    'the stair underside levels out under the landing');
  const grid18=columns.rows.filter(([,z])=>z>feet.east);
  assert.equal(grid18.length,2);
  for(const [x,z] of grid18){
    assert(close((z-lift.maxZ)/width,(x<0?342:294)/212));
    const pz=z-lift.maxZ+playable.shaftMaxZ;
    assert(mesh.columnCenters.some(([cx,cz])=>close(cx,x+(east.minX+east.maxX)/2)&&close(cz,z)));
    assert(mesh.pillars.some(([cx,cz])=>close(cx,x)&&close(cz,pz)));
    assert(mesh.obstacles.some(r=>r.minX<x&&x<r.maxX&&r.minZ<pz&&pz<r.maxZ));
    assert(Math.abs(x)-columns.radius-.021>2.65+.061,'grid 18 clears the outside rails');
  }
  assert(mesh.trim.length>0);
  const railStart=Math.min(...mesh.trim.map(r=>r[4]));
  assert(mesh.pads.every(r=>r[5]<railStart),'warning tiles stop before the handrail bases');
  assert(mesh.pads.length>4&&close(railStart-Math.max(...mesh.pads.map(r=>r[5])),.08));
  const pads=mesh.pads.sort((a,b)=>a[0]-b[0]);
  assert(close(pads[0][0],lanes.at(-1)[0]+.10)&&close(pads.at(-1)[1],lanes[0][1]-.10));
  assert(pads.slice(1).every(([a],i)=>close(a,pads[i][1])),'continuous warning field across both lanes');
  assert.equal(mesh.arrows.length,24,'four door pairs on each of three cars');
  assert.equal(mesh.screenMarks.length,mesh.arrows.length);
  for(let i=0;i<mesh.arrows.length;i+=2){
    const mid=(mesh.arrows[i]+mesh.arrows[i+1])/2;
    assert(mesh.seams.some(z=>Math.abs(z-mid)<.002),'queue faces a train door');
    assert(Math.abs((mesh.screenMarks[i]+mesh.screenMarks[i+1])/2-mid)<.01,
      'the two screen-door stickers straddle the same train door');
  }
  assert(playable.shaftMinX-playable.islandMinX>2&&playable.islandMaxX-playable.shaftMaxX>2,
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
              if(renderer.project)window.__testProject=renderer.project;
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
  // The <details> toggle that builds the SVG runs after the click.
  await page.locator('#b1-map-svg .b1-map-position').waitFor({state:'attached'});
  await page.waitForFunction(()=>['west','clearHall','east'].every(id=>
    document.querySelector(`[data-b1-map-area="${id}"]`)?.width.baseVal.value>0));
  const readMap = () => page.locator('#b1-map-svg').evaluate(svg => {
    const widths=Object.fromEntries(['west','clearHall','east'].map(id=>[id,
      Number(svg.querySelector(`[data-b1-map-area="${id}"]`)?.getAttribute('width'))]));
    const positions=['ev1','west','lotus','ev2','east'].map(id=>
      Number(svg.querySelector(`[data-b1-map-point="${id}"]`)?.getAttribute('cx')));
    const arrows=['west','east'].map(id=>svg.querySelector(`[data-b1-map-flight="${id}"]`)?.getAttribute('d'));
    const clearance=['west','east'].map(id=>{
      const dot=svg.querySelector(`[data-b1-map-point="${id}"]`).getBBox();
      const arrow=svg.querySelector(`[data-b1-map-flight="${id}"]`).getBBox();
      return dot.y-(arrow.y+arrow.height);
    });
    return {widths,positions,arrows,clearance};
  });
  const map=await readMap();
  assert(map.clearance.every(gap=>gap>1),'both dots leave the arrowheads visible');
  assert(Math.abs(map.widths.clearHall/map.widths.west-497/225)<.02 &&
    Math.abs(map.widths.east/map.widths.clearHall-(1.14+1.19*10.4+.12+29*.192+.52)/15.76)<.001,
    'the long aperture spans EV2, the B2F landing and all 29 treads');
  for(const [i,d] of map.arrows.entries()){
    const [,start,end]=d.match(/^M ([\d.-]+) [\d.-]+ H ([\d.-]+)/).map(Number);
    assert(end<start,`layout arrow ${i} agrees with the same-direction slopes`);
  }
  assert(map.positions.every((x,i,a)=>i===0||x>a[i-1]), 'the SVG uses the same west → lotus → EV2 → east axis');
  await page.locator('#station-mode-cut').click();
  await page.locator('#cutaway-labels [data-b1-landmark="east"] circle').waitFor();
  assert.match(await page.locator('#cutaway-help').textContent(),/ô ngắn từ sảnh giếng trời.+ô dài từ phía Cổng soát vé 2.+cùng chiều dọc ga/);
  assert.equal(await page.locator('#cutaway-model').getAttribute('aria-describedby'),'cutaway-help');
  const cut=await page.locator('#cutaway-labels').evaluate(group=>['ev1','west','lotus','ev2','east'].map(id=>
    Number(group.querySelector(`[data-b1-landmark="${id}"] circle`)?.getAttribute('cx'))));
  assert(cut.every((x,i,a)=>i===0||x>a[i-1]), 'section leader locations have the same orientation as the map');
  const upper=page.locator('[data-b1-landmark="ev1"] circle');
  const ground=page.locator('[data-cut-layer="G"]');
  await ground.uncheck();
  await upper.waitFor({state:'detached'});
  await ground.check();
  await upper.waitFor();
  const anchor=page.locator('[data-b1-landmark="ev2"] circle');
  for(let i=0;i<=4;i++){
    if(i){
      const previous=await anchor.getAttribute('cx');
      await page.locator('[data-cut-orbit="right"]').click();
      await page.waitForFunction(cx=>document.querySelector('[data-b1-landmark="ev2"] circle')?.getAttribute('cx')!==cx,previous);
    }
    const fill=await anchor.evaluate(c=>{
      const point=new DOMPoint(c.cx.baseVal.value,c.cy.baseVal.value);
      return [...document.querySelectorAll('#cutaway-faces polygon')].filter(p=>p.isPointInFill(point)).at(-1)?.getAttribute('fill');
    });
    assert.equal(fill,'#a9d8de','EV2 guide lands on shaft glass');
    assert(await upper.evaluate(c=>{
      const point=new DOMPoint(c.cx.baseVal.value,c.cy.baseVal.value);
      return [...document.querySelectorAll('#cutaway-faces polygon[fill="#d6eae6"]')].some(p=>p.isPointInFill(point));
    }), 'EV1 guide follows the G–B1 shaft roof');
  }
  await page.locator('#station-mode-walk').click();
  const action = page.locator('#b1-fare-transition');
  await action.click();
  assert.equal(await app.getAttribute('data-b1-fare'), 'public');
  assert.match(await action.textContent(), /Qua cổng/);
  // Read the presented frame in CSS pixels for both rendering paths.
  await page.setViewportSize({width:390,height:844});
  const png=await page.locator('#view-canvas').screenshot({scale:'css'});
  const front=await page.evaluate(async encoded=>{
    const image=new Image();
    image.src='data:image/png;base64,'+encoded;
    await image.decode();
    const ctx=new OffscreenCanvas(image.width,image.height).getContext('2d');
    ctx.drawImage(image,0,0);
    const zone=window.MetroStationWorld.zones[0],signs=zone.scene.signs;
    const panel=(type,accept)=>{
      const s=signs.find(b=>b.panel===type&&b.z<zone.layout.east.minZ);
      const {x,y,scale}=window.__testProject([s.x,s.y,s.z]);
      const w=Math.floor(s.width*scale),h=Math.floor(s.height*scale);
      const data=ctx.getImageData(Math.round(x-w/2),Math.round(y-h/2),w,h).data;
      let count=0;
      for(let i=0;i<data.length;i+=4)if(accept(data[i],data[i+1],data[i+2]))count++;
      return count;
    };
    return {
      red:panel('restriction',(r,g,b)=>r>170&&g<100&&b<105),
      black:panel('departures',(r,g,b)=>r<55&&g<55&&b<55),
      barrier:zone.obstacles.includes(zone.fare.barrier)&&zone.scene.faces.some(f=>f.fareBarrier),
      exit:signs.some(b=>b.text==='Lối ra tầng trệt 2, 3'&&b.secondary==='Ground Floor Exits 2, 3'&&
        Math.abs(b.z-zone.layout.gate2.z)<1&&b.frontOnly),
      oldSign:signs.some(b=>b.text.includes('Lối ra 4, 5 đi Nhà hát')),
    };
  },png.toString('base64'));
  assert(front.red>25&&front.black>150,'mobile Gate 1 retains the prohibition disc and the departure display');
  assert(front.barrier&&front.exit&&!front.oldSign);
  await page.setViewportSize({width:1440,height:900});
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

  await select.selectOption('paid-view');
  await go.click();
  const reverse=await rendererCamera(page);
  const lotus=await page.evaluate(()=>window.MetroStationB1Layout.lotus);
  assert(reverse.x>lotus.x&&Math.abs(reverse.z-lotus.z)<.1&&Math.abs(reverse.yaw+Math.PI/2)<.01,
    'the return view faces the dial along the Gate 1 axis');
  assert(await page.evaluate(()=>{
    const label=document.querySelector('[data-b1-map-landmark="lotus"]').getBoundingClientRect();
    const ring=document.querySelector('.b1-map-destination').getBoundingClientRect();
    return ring.width>0&&ring.bottom<label.top;
  }),'the return marker clears the lotus caption');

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
  if(engine==='Canvas'){
    // Count exposed granite, not the yellow strip, risers or railings.
    const fraction=await page.locator('#view-canvas').evaluate(canvas=>{
      const {width,height}=canvas;
      const {data}=canvas.getContext('2d').getImageData(0,0,width,height);
      let count=0;
      for(let i=0;i<data.length;i+=4){
        const rgb=data[i]*65536+data[i+1]*256+data[i+2];
        if(rgb===0xb4b6b0 || rgb===0xacafa9)count++;
      }
      return count/(width*height);
    });
    assert(fraction>.002,'the west stop exposes the actual treads without taking a step');
  }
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
  await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(()=>document.querySelector('#view-canvas').clientWidth<390);
  await page.waitForFunction(()=>{
    const canvas=document.querySelector('#view-canvas');
    return canvas.width<=canvas.clientWidth*2;
  });
  assert(await page.evaluate(()=>{
    const board=window.MetroStationWorld.zones[0].scene.signs.find(s=>s.panel==='platforms'&&s.z>0);
    return [-1,1].every(side=>window.__testProject([board.x+side*board.width/2,board.y,board.z]).visible);
  }),'both platform numbers fit on the phone');
  await page.setViewportSize({width:1440,height:900});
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
  if(engine==='Canvas'){
    // The far lift posts must not cut a vertical gap through the blue band.
    const gaps=await page.locator('#view-canvas').evaluate(canvas=>{
      const sign=window.MetroStationWorld.zones[0].scene.signs.find(s=>s.b2Vista&&s.z>0&&s.width>5);
      const {x,y,scale}=window.__testProject([sign.x,sign.y,sign.z]);
      const dx=canvas.width/canvas.getBoundingClientRect().width;
      const dy=canvas.height/canvas.getBoundingClientRect().height;
      const w=Math.floor(.7*sign.width*scale*dx),h=Math.floor(sign.height*scale*dy);
      const {data}=canvas.getContext('2d').getImageData(x*dx-w/2,y*dy-h/2,w,h);
      let missing=0;
      for(let col=0;col<w;col++){
        let blue=false;
        for(let row=0;row<h;row++){
          const i=(row*w+col)*4;
          if(data[i+2]-data[i]>60){blue=true;break;}
        }
        if(!blue)missing++;
      }
      return missing;
    });
    assert.equal(gaps,0,'the blue panel stays in front of the EV2 frame');
  }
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
  if(engine==='Canvas'){
    const ties=await page.locator('#view-canvas').evaluate(canvas=>{
      const {data}=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
      const colors=new Set([0x4b4e4d,0x626564,0x6f716f]);
      let count=0;
      for(let i=0;i<data.length;i+=4)if(colors.has(data[i]<<16|data[i+1]<<8|data[i+2]))count++;
      return count;
    });
    assert.equal(ties,0,'the platform hides the track sleepers at arrival');
  }
  // Aim across each post with a .75 tap whose two endpoints are clear.
  const press=async (key,n)=>{
    await page.locator('#view-canvas').focus();
    for(let i=0;i<n;i++)await page.keyboard.press(key);
  };
  await press('a',6);
  await press('w',1);
  const backStep=page.locator('#walk-back');
  await backStep.click();
  for(const x of [2.96,-2.89]){
    if(x<0)await press('d',13);
    const before=await rendererCamera(page);
    assert(Math.abs(before.x-x)<.001&&Math.abs(before.z-14.394)<.001);
    await backStep.click();
    assert(Math.abs((await rendererCamera(page)).z-before.z)<.001,'step cannot tunnel through a beam post');
  }
  await press('d',2);
  await backStep.click();
  assert((await rendererCamera(page)).z>15,'the aisle alongside the post is open');
  await page.locator('#guide-button').click();
  await page.locator('#guide-button').click();
  for(const width of [1280,390]){
    await page.setViewportSize({width,height:width===390?844:800});
    await page.waitForFunction(()=>{
      const canvas=document.querySelector('#view-canvas');
      return Math.abs(canvas.width/canvas.height-canvas.clientWidth/canvas.clientHeight)<.01;
    });
    assert(await page.evaluate(()=>{
      const {scene,checkpoints}=window.MetroStationWorld.zones.find(z=>z.id==='platform');
      const plaque=scene.signs.find(s=>s.text==='Bến Thành'&&s.x>0&&Math.abs(s.z-checkpoints[1].pose.z)<.01);
      return plaque&&[-1,1].every(i=>[-1,1].every(j=>window.__testProject(
        [plaque.x,plaque.y+i*plaque.height/2,plaque.z+j*plaque.width/2]).visible));
    }),'the whole station plaque fits at the screen-door checkpoint');
  }
  await page.setViewportSize({width:1440,height:900});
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

test('Canvas hides stair stripes below the soffit and retains them at the upper landing',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-webgl']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(url);
  const counts=await page.evaluate(()=>{
    const {zones}=window.MetroStationWorld;
    const {scene,checkpoints}=zones.find(z=>z.id==='platform');
    const head=zones.find(z=>z.id==='approach').checkpoints[0].pose;
    const canvas=document.createElement('canvas');
    canvas.width=850;canvas.height=512;
    const renderer=window.MetroStationRenderer(canvas), ctx=canvas.getContext('2d');
    const count=pose=>{
      renderer.render(scene,pose);
      const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
      let stripes=0, underside=0, yellow=0, pillar=0;
      for(let i=0;i<data.length;i+=4){
        const color=data[i]<<16|data[i+1]<<8|data[i+2];
        if(color===0x474f53||color===0xe1dfd7)stripes++;
        if(color===0x778585)underside++;
        if(color===0xefc943)yellow++;
        const x=(i/4)%canvas.width;
        // Stay inside the right stair edge, clear of the outer rail.
        if(x>530&&x<725&&i/4<canvas.width*220&&
          (color===0xe0e3dd||color===0xd9ddd8||color===0xe3e6df||color===0xcfd5d1))pillar++;
      }
      return {stripes,underside,yellow,pillar};
    };
    const side={...checkpoints.find(c=>c.id==='screen-doors').pose,x:4.1,z:21.05,yaw:-Math.PI/2,pitch:.12};
    const foot={...zones.find(z=>z.id==='platform').camera,yaw:0,pitch:-.53};
    return {below:count(side),above:count(head),foot:count(foot)};
  });
  assert(counts.foot.yellow>800,'yellow step edges visible at the foot');
  assert.equal(counts.foot.pillar,0,'no column painted across the stair treads');
  assert(counts.below.underside>10000&&counts.below.stripes<20);
  assert(counts.above.stripes>1000&&counts.above.underside<20);
});

test('Canvas retains the two brushed EV2 leaves when looking down at the B1 call pad',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-webgl']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(url);
  const {leaves,header}=await page.evaluate(()=>{
    const {scene,fare,layout:{lift}}=window.MetroStationWorld.zones[0];
    const canvas=document.createElement('canvas');
    canvas.width=850;canvas.height=512;
    const renderer=window.MetroStationRenderer(canvas),ctx=canvas.getContext('2d');
    renderer.render(scene,{...fare.ev2Entry,pitch:-.43});
    const leaves=[-1,1].map(side=>{
      const p=renderer.project([fare.ev2Entry.x+side*.30,.65,lift.minZ-.033]);
      const pixels=ctx.getImageData(p.x-15,p.y-3,30,6).data;
      const tones=new Set();
      for(let i=0;i<pixels.length;i+=4)if(pixels[i]>140)tones.add(pixels[i]);
      return tones.size;
    });
    renderer.render(scene,{...fare.ev2Entry,pitch:.52});
    const header=[-1,1].map(side=>{
      const {x,y}=renderer.project([fare.ev2Entry.x+side*.30,3.52,lift.minZ-.027]);
      return Array.from(ctx.getImageData(x,y,1,1).data);
    });
    return {leaves,header};
  });
  assert.deepEqual(header,[[166,176,173,255],[166,176,173,255]],'steel visible either side of the blade');
  assert(leaves.every(n=>n>=2),'steel bands on both leaves remain in front of the reveal');
});

test('B2 column fixtures block walking and train windows remain visible along the platform',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-webgl']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(url);
  const {fixtures,glass}=await page.evaluate(()=>{
    const {scene,bounds,obstacles,checkpoints}=window.MetroStationWorld.zones.find(z=>z.id==='platform');
    // Check both red faces per extinguisher. Its centre is exactly
    // on the inner boundary of the column's own collision rectangle.
    const fixtures=scene.faces.filter(f=>f.fill==='#c2382f').map(f=>
      f.p.every(([x,,z])=>obstacles.some(b=>x>b.minX&&x<b.maxX&&z>b.minZ&&z<b.maxZ)));

    const canvas=document.createElement('canvas');
    canvas.width=850;canvas.height=512;
    const renderer=window.MetroStationRenderer(canvas),ctx=canvas.getContext('2d');
    const stop=checkpoints.find(p=>p.id==='screen-doors').pose;
    // Sample the middle of the adjacent windows through the platform
    // glazing in each direction. The opaque car body is much lighter.
    const edge=scene.platformLift.islandMaxX;
    const windows=scene.faces.filter(f=>f.fill==='#2e4d60'&&f.p[0][0]>edge&&f.p[0][0]<edge+1)
      .map(f=>({x:f.p[0][0],z:(f.p[0][2]+f.p[1][2])/2}))
      .sort((a,b)=>Math.abs(a.z-stop.z)-Math.abs(b.z-stop.z));
    const glass=[1,-1].map(direction=>{
      const pane=windows.find(w=>(w.z-stop.z)*direction>1);
      renderer.render(scene,{...stop,x:bounds.maxX,yaw:direction>0?0:Math.PI,pitch:direction>0?.03:.08});
      const point=renderer.project([pane.x,.90,pane.z]);
      if(!point?.visible)return false;
      const [r,g,b]=ctx.getImageData(point.x,point.y,1,1).data;
      return r<100&&b>g&&g>r;
    });
    return {fixtures,glass};
  });
  assert.equal(fixtures.length,8,'four extinguishers with two red faces each');
  assert(fixtures.every(Boolean),'every extinguisher is fully inside the blocked footprint');
  assert.deepEqual(glass,[true,true],'the car body must not cover the windows at grazing angles');
});

test('Canvas keeps the two EV2 displays, call indicator and stair edges visible',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-webgl']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(url);
  const samples=await page.evaluate(()=>{
    const {scene,camera}=window.MetroStationWorld.zones.find(z=>z.id==='platform');
    const canvas=document.createElement('canvas');
    canvas.width=850;canvas.height=512;
    const renderer=window.MetroStationRenderer(canvas),ctx=canvas.getContext('2d');
    const render=(x,z,yaw,pitch)=>renderer.render(scene,{...camera,x,z,yaw,pitch});
    const count=(point,width,height,match)=>{
      const {x,y}=renderer.project(point);
      const data=ctx.getImageData(x-width/2,y-height/2,width,height).data;
      let n=0;
      for(let i=0;i<data.length;i+=4)if(match(data[i],data[i+1],data[i+2]))n++;
      return n;
    };
    const card=scene.signs.find(s=>s.panel==='lift-instructions'&&s.y<2);
    const instructions=[-1.61,0,1.61].map(x=>{
      render(x,.49,Math.atan2(card.x-x,card.z-.49),-.06);
      return count(card,20,32,(r,g,b)=>r<105&&g<125&&b>r+30);
    });
    const displays=[],backs=[];
    render(0,10,Math.PI,.40);
    const mural=scene.signs.find(s=>s.panel==='metro-mural');
    const sky=count(mural,112,58,(r,g,b)=>r===123&&g===184&&b===201);
    const train=count(mural,112,58,(r,g,b)=>r===19&&g===77&&b===132);
    for(const x of [2.06,-1.99]){
      const side=Math.sign(x);
      render(x,9.244,Math.PI,-.13);
      displays.push(count([side*2.84,.89,7.123],32,32,(r,g,b)=>g>200&&b>200));
      backs.push(count([side*.10,.65,6.50],14,14,(r,g,b)=>r>90&&g>100&&b>100));
    }
    render(2.06,-1.476,0,-.19);
    displays.push(count([2.84,.89,5.669],16,16,(r,g,b)=>g>200&&b>200));
    render(.26,.174,.44,-.20);
    const label=count([.78,1.49,1.489],48,34,(r,g,b)=>r>210&&g>145&&b<160);
    render(1.16,16.394,0,.24);
    const edges=count([1.38,3.1,21.2],36,120,(r,g,b)=>r===63&&g===71&&b===73);
    return {displays,backs,label,edges,sky,train,instructions};
  });
  assert(samples.displays.every(n=>n>150),'column hides the lit display');
  assert(samples.backs.every(n=>n>120),'bench spine hides a steel back');
  assert(samples.sky>20&&samples.train>20,'EV2 mural lost behind the fascia');
  assert(samples.instructions.every(n=>n>10),'B2 card covered at an angle '+samples.instructions);
  assert(samples.label>25,'B2 call panel text lost against its backing');
  assert(samples.edges>30,'upper risers merge when viewed from below');
});

test('B2 tactile junctions stop at EV2 and match the landing seen from B1',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-webgl']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(url);
  const {above,below,aed,bins,doors}=await page.evaluate(()=>{
    const {zones}=window.MetroStationWorld;
    const {scene}=zones.find(z=>z.id==='platform');
    const b1=zones.find(z=>z.id==='concourse').scene;
    const {lift}=window.MetroStationB1Layout;
    const rect=(f,x=0,z=0)=>{
      const xs=f.p.map(p=>p[0]-x),zs=f.p.map(p=>p[2]-z);
      return [Math.min(...xs),Math.max(...xs),Math.min(...zs),Math.max(...zs)].map(v=>+v.toFixed(5));
    };
    const paving=(room,dx,dz)=>room.faces.filter(f=>
      ['#d8b145','#e4be4e','#b63836','#fffdf4'].includes(f.fill) &&
      (room===scene||f.b2SlicePart==='tactile'))
      .map(f=>[...rect(f,dx,dz),f.mat,f.fill]);
    return {
      above:paving(b1,(lift.minX+lift.maxX)/2,lift.maxZ-scene.platformLift.shaftMaxZ),
      below:paving(scene,0,0),
      aed:scene.signs.find(s=>s.text==='AED'),
      bins:scene.faces.filter(f=>f.fill==='#dfad32').map(f=>rect(f)),
      doors:scene.faces.filter(f=>f.fill==='#d9ddd6'&&f.p.every(p=>p[2]<-7)).map(f=>rect(f)),
    };
  });
  const shared=tiles=>tiles.filter(([, ,z,t])=>z>=-7&&t<=18);
  assert.deepEqual(shared(above),shared(below),'same floor markings across the descent');
  const at=(x,z)=>below.find(([l,r,a,b])=>l<=x&&x<r&&a<=z&&z<b)?.[4];
  assert(!below.some(([l,r,a,b])=>r>1.3&&l<2.4&&b>-.126&&a<8.004),
    'no strip along the glass between the two cross aisles');
  for(const [x,z] of [[.79,-6.65],[1.845,8.004]]){
    for(const dx of [-.35,.35])assert.equal(at(x+dx,z+.70),8,'expanded stud field');
    for(const dx of [-1,1])assert.equal(at(x+dx,z+.20),7,'guide on each side of T');
    assert.equal(at(x,z+1),7);
    assert.equal(at(x,z-.20),undefined,'no fourth arm');
  }
  assert.equal(at(.79,.9),7);
  assert.equal(at(.79,1.1),8,'stop at the call station');
  assert.equal(at(1.845,16.50),8,'stop at the stair foot');
  const stem=below.filter(([l,r,a,b])=>l>1&&r<2.5&&a>=8.824&&b<=16.33);
  assert(stem.length>0&&stem.every(([l,r,,,mat])=>l===1.64&&r===2.05&&mat===7),
    'retain the approved lateral position of the stair guide');
  for(const [i,[l,r,a,b]] of below.entries()){
    assert(!below.slice(i+1).some(([x,y,z,t])=>x<r&&y>l&&z<b&&t>a),
      'no coplanar overlap of tiles, queue arrows or red paint');
  }
  for(const edge of [-4.39,4.13]){
    const side=Math.sign(edge);
    const marks=color=>below.filter(([l,r,,,m,c])=>c===color&&m===7&&
      [l,r].every(x=>side*x>3&&side*x<=Math.abs(edge)));
    assert.equal(marks('#fffdf4').length,24,'two white arrows at each door');
    assert(marks('#b63836').length>=12,'interrupted red paint on the passenger side');
    for(const [l,r,a,b] of marks('#fffdf4')){
      assert.equal(at(edge+side*.65,(a+b)/2),8,'wider warning surface at each door');
    }
  }
  assert(aed&&aed.z< -6.65&&doors.length===2&&bins.length);
  assert(aed.x-aed.width/2>Math.max(...doors.map(d=>d[1]))&&aed.x+aed.width/2<bins[0][0],
    'AED stands between the service doors and the yellow bin');
});

test('Canvas preserves EV2 post occlusion and mural perspective from either side',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-webgl']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(url);
  const samples=await page.evaluate(()=>{
    const {scene,camera}=window.MetroStationWorld.zones.find(z=>z.id==='platform');
    const header=scene.faces.find(f=>f.fill==='#a6adab');
    const withoutHeader={...scene,faces:scene.faces.filter(f=>f!==header)};
    const withoutFrame={...scene,faces:scene.faces.filter(f=>!f.p.every(([x,y,z])=>
      Math.abs(x)<.6&&y<=2.40&&Math.abs(z-header.p[0][2])<.19))};
    const mural=scene.signs.find(s=>s.panel==='metro-mural');
    const samples=[];
    for(const [width,height] of [[850,512],[360,410]]){
      const canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      const renderer=window.MetroStationRenderer(canvas),ctx=canvas.getContext('2d');
      const pixel=(world,view,point)=>{
        renderer.render(world,{...camera,...view});
        const {x,y}=renderer.project(point);
        return Array.from(ctx.getImageData(x,y,1,1).data);
      };
      for(const side of [0,-1,1]){
        // The ray to the steel passes through the near post only from the sides.
        const view=side?{x:side*1.61,z:2.094,yaw:-side*1.918769,pitch:.67113}
          :{x:0,z:-1.476,yaw:0,pitch:.4};
        const point=[side*.31,2.94,header.p[0][2]];
        const steel=pixel(scene,view,point),behind=pixel(withoutHeader,view,point);
        // Sky just inside the near edge, above the tallest building.
        const sky=side&&pixel(scene,{x:side*1.61,z:5.394,yaw:-side*2.03841,pitch:.83},
          [mural.x+side*1.16*mural.height,mural.y+.38*mural.height,mural.z]);
        const edge=[side*.59,2.34,header.p[0][2]+.12];
        const frame=pixel(scene,view,edge),bare=pixel(withoutFrame,view,edge);
        samples.push({width,side,steel,behind,sky,frame,bare});
      }
    }
    return samples;
  });
  for(const {width,side,steel,behind,sky,frame,bare} of samples){
    const pose='width '+width+', side '+side;
    if(!side)assert.notDeepEqual(steel,behind,'header visible from front, '+pose);
    else{
      assert.deepEqual(steel,behind,'post hides header, '+pose);
      assert.deepEqual(frame,bare,'post hides jamb, '+pose);
      assert.deepEqual(sky,[123,184,201,255],'sky reaches the near edge, '+pose);
    }
  }
});

test('Canvas clips the top of EV2 to the B2 ceiling but keeps the back plate in the opening',async t=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-webgl']});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(url);
  const samples=await page.evaluate(()=>{
    const {scene,camera}=window.MetroStationWorld.zones.find(z=>z.id==='platform');
    const back=scene.faces.find(f=>f.fill==='#a8b3b4');
    const samples=[];
    for(const [width,height] of [[880,528],[360,410]]){
      const canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      const r=window.MetroStationRenderer(canvas),ctx=canvas.getContext('2d');
      const view={...camera,x:0,z:-1.66,yaw:0,pitch:.36};
      const read=(world,points)=>{
        r.render(world,view);
        return points.map(at=>{
          const {x,y}=r.project(at);
          return Array.from(ctx.getImageData(x,y,1,1).data);
        });
      };
      // The two posts are beyond the near ceiling edge. The back plate is
      // seen through the notch between the wings, below the projected edge.
      const roof=[[-1.15,4.298,1.225],[1.15,4.298,1.225],[-1.05,4.298,1.33]];
      const plate=[[0,6.2,back.p[0][2]]];
      const ceiling=read({...scene,faces:scene.faces.filter(f=>f.cpuBelow),signs:[]},roof);
      const under=read(scene,roof);
      const steel=read(scene,plate);
      const bare=read({...scene,faces:scene.faces.filter(f=>f!==back&&f.fill!=='#929e9f')},plate);
      samples.push({width,ceiling,under,steel,bare});
    }
    return samples;
  });
  for(const {width,ceiling,under,steel,bare} of samples){
    assert.deepEqual(under,ceiling,'EV2 overlaps the ceiling at '+width);
    assert.notDeepEqual(steel,bare,'lamp shows through the EV2 back plate at '+width);
  }
});

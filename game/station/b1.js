/* Bến Thành B1: original interpretive geometry, not an as-built station model.
   Eye-level atrium: Oki/Nikken gallery #02. Daylight on floor: gallery #01.
   Opening-day gate silhouettes: TTXVN 22 Dec 2024, photos 8 and 9.
   Public B1 zoning: passenger diagram dated 20 Dec 2024, photographed
   in situ by Traveloka; HURC, TTXVN and UTH MetroVN corroborate amenities.
   Coordinates, equipment counts and passages below are illustrative.
   Public references inform forms and materials; no reference photos are texture assets. */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const lerp = (a,b,t) => a + (b-a)*t;
  const vec = (a,b,t) => a.map((v,i) => lerp(v,b[i],t));
  const length3 = (v) => Math.hypot(v[0],v[1],v[2]);
  const add = (a,b) => a.map((v,i)=>v+b[i]);
  const d = (a,b) => a.map((v,i)=>v-b[i]);
  const mul = (v,k) => v.map(x=>x*k);
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const avg = vertices => vertices.reduce((sum,v)=>add(sum,v),[0,0,0]).map(v=>v/vertices.length);
  const smooth = x => {const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
  const rgbMix = (a,b,t) => '#'+[1,3,5].map(i=>Math.round(lerp(parseInt(a.slice(i,i+2),16),parseInt(b.slice(i,i+2),16),t)).toString(16).padStart(2,'0')).join('');
  function last(g,mat,opts) { Object.assign(g.out.faces.at(-1), {mat},opts); }
  function poly(g,pts,fill,mat=2,opts) { g.face(pts,fill); last(g,mat,opts); }
  function plate(g,x0,z0,x1,z1,y,fill,mat=2,opts) {g.xz(x0,z0,x1,z1,y,fill);last(g,mat,opts);}
  function facade(g,x0,y0,x1,y1,z,fill,mat=2,opts) {g.xy(x0,y0,x1,y1,z,fill);last(g,mat,opts);}
  function box(g,x,y,z,w,h,depth,tones,mat=2,opts) {
    const k=g.out.faces.length;g.box(x,y,z,w,h,depth,tones);
    for(let i=k;i<g.out.faces.length;i++)Object.assign(g.out.faces[i],{mat},opts);
  }
  function rod(g,a,b,width,height,palette,mat=3) {
    const v=d(b,a), len=length3(v);
    if(len<.001)return;
    const sideways=[v[2],0,-v[0]],s=length3(sideways);
    const x=s>.003?mul(sideways,width/(2*s)):[width/2,0,0];
    // Beams carry a visible shaded underside in every camera view.
    const deep=s>.003?[0,-height,0]:[0,0,height];
    const points=[add(a,x),d(a,x),d(b,x),add(b,x)];
    const bottom=points.map(p=>add(p,deep));
    poly(g,bottom,palette[0],mat);
    poly(g,[points[0],points[3],bottom[3],bottom[0]],palette[1],mat);
    poly(g,[points[1],points[2],bottom[2],bottom[1]],palette[2],mat);
    poly(g,[points[0],points[1],bottom[1],bottom[0]],palette[1],mat);
    poly(g,[points[3],points[2],bottom[2],bottom[3]],palette[1],mat);
    poly(g,points,palette[2],mat);
  }
  window.MetroStationB1 = ({scene,column,overheadSign}) => {
    const g=scene('#738eaa','#282d32');
    // The north public corridor is about one column bay wide between its wall and
    // the Fare Gate 1 line, close to the width of the gate bank itself (MetroVN/UTH
    // B1F plan; photos 411 and 246). northBay widens that side only; illustrative.
    const layout=window.MetroStationB1Layout;
    const {minX:left,maxX:right,minZ:near,maxZ:far}=layout.hall, low=4.06;
    const {x:cx,z:cz,radius:R}=layout.lotus,roofScale=R/10.65;
    const circle=(r,a,y)=>[cx+r*Math.sin(a),y,cz+r*Math.cos(a)];
    const sections=48;
    let faces=g.out.faces;
    const slice=(r,i,y)=>circle(r,i*TAU/sections,y);
    const steel=['#a8abad','#777d7e','#c4c6c4'];
    const beamPaint=['#fffbed','#b0a99a','#f0e8d9'];
    const glass=['#92b1ca','#aeccdf','#bfd3e8','#9fbfd9'];
    const tile=['#989995','#9b9c98','#a1a19c','#9e9f9b','#9a9c98'];
    const warmTile=['#b5b7ae','#b9bab0','#b4b6ac','#bdbeb5'];
    const hallStone=['#c4bcb0','#c8c0b5','#c2baaf','#c5beb2','#c2bcb2','#c7c0b4'];
    // Approximate one photographed daylight condition, not measured lux.
    const canopyShade=(x,z)=>{
      const rr=Math.hypot(x-cx,z-cz);
      const penetration=smooth((rr-(R-.13))/1.9);
      const lobby=smooth((z-(cz+R+5.2))/4.0);
      return penetration*(1-.75*lobby);
    };
    const shade=(tone,x,z,n=1)=>rgbMix(tone,'#1f2729',canopyShade(x,z)*n);
    g.out.light={room:1,height:4.55,pitch:2.62,offset:2.58,phase:.7,toplight:[cx,cz,R,low]};
    const contact = [];
    const obstacles = [];
    // The central floor under the lotus stays intact. The two adjoining
    // stair voids expose the same B2 island; the gallery remains separate.
    // Schematic simulation topology, not surveyed positions or distances.
    // Model x runs north (−) to south (+) and z west (−) to east (+).
    // Gate 1 is on the north edge of the paid area, off the north public
    // corridor, with the lotus floor straight beyond it (MetroVN/UTH B1F
    // zoning plan, grids 13–14; verified photos 138 and 405). Gate 2 closes
    // the east end. Two side aisles wrap the paid space without entering it.
    const {office}=layout;
    const paidInterior=layout.paid, paidEdgeX=paidInterior.maxX, boundaryZ=paidInterior.minZ-.39;
    const bank2z=layout.gate2.z, gateZ=layout.gate1.z, gateX=-.30;
    // The Gate 1 bank is authored in a local frame (line on z=boundaryZ, entry
    // toward +z) and then turned a quarter onto the north edge, facing the lotus.
    const quarter=([x,y,z])=>[z-boundaryZ-.39-paidEdgeX,y,gateZ-x];
    const quarterPose=p=>{const [x,,z]=quarter([p.x,0,p.z]);return {...p,x,z,yaw:p.yaw+Math.PI/2};};
    const publicGate=quarterPose({x:gateX,y:1.64,z:boundaryZ-3.65,yaw:0,pitch:.015,fov:1.08,horizontalFov:1.56,centerY:.49});
    const paidGate={...publicGate,x:quarter([0,0,boundaryZ+2.18])[0],yaw:-Math.PI/2};
    // Eye-level and still under the rim; leave some open stone between the
    // visitor and clock rather than starting tight on the same ornament.
    const lotusStop={...publicGate,x:cx-5.90,z:cz-3.10,yaw:1.087,pitch:.10,
      fov:1.16,horizontalFov:1.49,centerY:.49};
    const firstPaid={...paidGate,yaw:Math.PI/2+.04,pitch:.06};
    // UTH #144: look across the face of the clock, back towards Gate 1.
    const lookBack={...publicGate,x:cx+11.6,z:cz,yaw:-Math.PI/2,pitch:.055,fov:.94,horizontalFov:1.18};
    // The short head opens onto the lotus hall; the long head is beyond
    // EV2 and the long glass rim beside Gate 2. Both descend in the same
    // longitudinal direction, as shown in MetroVN/UTH B1F, B2F and its 3D
    // mesh; exact bearings and distances are not surveyed. Each approach
    // keeps the fixed stair to the visitor's left of the escalators.
    const {platformY,west:westPit,east:stairPit,lift,liftApron,flights}=layout;
    const pits=[stairPit,westPit],liftMidX=(lift.minX+lift.maxX)*.5;
    // #132: keep the B1 glass frontage at about 3.3 door widths,
    // independent of the shaft and lower door dimensions.
    const jamb=1.84,doorHalf=.57,frame=doorHalf+.045;
    const wing=jamb-(lift.maxX-lift.minX)/2;
    const flightFor=pit=>pit===stairPit?flights.east:flights.west;
    const stairFoot=pit=>flightFor(pit).foot;
    const atApproach=(pit,distance)=>{
      const {head,direction}=flightFor(pit);
      return head-direction*distance;
    };
    const {columns,beamZ}=layout, liftBayColumnZ=columns.bays[0].near;
    const b2Sight={x:-5.7,y:platformY,z:stairFoot(stairPit)-1.35};
    const westSight={x:-5.10,y:platformY,z:stairFoot(westPit)-.65};
    const headView=(pit,target,pitch,setback=1.48,x=-5.7)=>{
      const z=atApproach(pit,setback);
      return {...publicGate,x,z,yaw:Math.atan2(target.x-x,target.z-z),
        pitch,fov:1.16,horizontalFov:1.45,centerY:.47};
    };
    const b2Entry={...headView(stairPit,b2Sight,-.115,1.10),fov:1.28,horizontalFov:1.55,centerY:.51};
    // Walk straight from the lotus hall to the short upper landing. At the
    // long opening, walk along the glass before turning back from Gate 2.
    const westEntry={...headView(westPit,westSight,-.095,1.12,liftMidX),yaw:Math.PI,fov:1.29,horizontalFov:1.63};
    const ev2Entry={...publicGate,x:liftMidX,z:lift.minZ-2.77,yaw:0,pitch:.035,
      fov:1.39,horizontalFov:1.39,centerY:.52};
    const eastApron=atApproach(stairPit,1.75);
    const b1RouteAnchors={
      'b2-west':[{x:-3.75,z:atApproach(westPit,3.70)},{x:westEntry.x,z:atApproach(westPit,2.75)}],
      'b2-stairs':[{x:-.86,z:stairPit.minZ+.90},{x:-.86,z:stairPit.maxZ-1.60},
        {x:-.86,z:eastApron},{x:-3.48,z:eastApron}],
      ev2:[{x:-3.75,z:ev2Entry.z+1.40}],
    };
    const headArea=(pit,distance)=>{
      const a=atApproach(pit,.1),b=atApproach(pit,distance);
      return {minX:pit.minX-.18,maxX:pit.maxX+.18,minZ:Math.min(a,b),maxZ:Math.max(a,b)};
    };
    const b2Portal=headArea(stairPit,2.85),westLook=headArea(westPit,2.95);

    // The glass shaft exposes B2 through the same cut as the floor mesh.
    const floorCuts=[...pits,lift];
    function floorAccent(points,color,material,options){
      const clip=(vertices,axis,edge,side)=>{
        if(!vertices.length)return vertices;
        const clipped=[];
        let before=vertices.at(-1), inside=(before[axis]-edge)*side>=0;
        for(const next of vertices){
          const nextInside=(next[axis]-edge)*side>=0;
          if(inside!==nextInside)clipped.push(vec(before,next,(edge-before[axis])/(next[axis]-before[axis])));
          if(nextInside)clipped.push(next);
          before=next;inside=nextInside;
        }
        return clipped;
      };
      let pieces=[points];
      for(const {minX,maxX,minZ,maxZ} of floorCuts)pieces=pieces.flatMap(piece=>{
        if(piece.every(p=>p[0]<=minX)||piece.every(p=>p[0]>=maxX)||
           piece.every(p=>p[2]<=minZ)||piece.every(p=>p[2]>=maxZ))return [piece];
        const centre=clip(clip(piece,0,minX,1),0,maxX,-1);
        return [clip(piece,0,minX,-1),clip(piece,0,maxX,1),clip(centre,2,minZ,-1),clip(centre,2,maxZ,1)]
          .filter(vertices=>vertices.length>=3&&Math.abs(vertices.reduce((sum,p,i)=>{
            const q=vertices[(i+1)%vertices.length];return sum+p[0]*q[2]-p[2]*q[0];
          },0))>1e-6);
      });
      for(const piece of pieces)poly(g,piece,color,material,options);
    }
    const quarterTurn=build=>turned(quarter,Math.PI/2,build);
    function turned(quarter,yaw,build){
      const f0=g.out.faces.length,s0=g.out.signs.length,o0=obstacles.length,c0=contact.length;
      build();
      const all=g.out.faces;
      for(let i=f0;i<all.length;i++)all[i].p=all[i].p.map(quarter);
      for(const sign of g.out.signs.slice(s0)){
        [sign.x,sign.y,sign.z]=quarter([sign.x,sign.y,sign.z]);
        if(Number.isFinite(sign.yaw))sign.yaw+=yaw;
      }
      for(let i=o0;i<obstacles.length;i++){
        const o=obstacles[i],a=quarter([o.minX,0,o.minZ]),b=quarter([o.maxX,0,o.maxZ]);
        obstacles[i]={minX:Math.min(a[0],b[0]),maxX:Math.max(a[0],b[0]),minZ:Math.min(a[2],b[2]),maxZ:Math.max(a[2],b[2])};
      }
      for(let i=c0;i<contact.length;i++){
        const [x,z,w,depth]=contact[i],q=quarter([x,0,z]);
        contact[i]=[q[0],q[2],depth,w];
      }
    }
    function standingColumn(x,z,r,round=false) {
      const extent = r + .15;
      obstacles.push({minX:x-extent,maxX:x+extent,minZ:z-extent,maxZ:z+extent});
      if(!round){column(g,x,z,r,low);return;}
      // The nearby columns read as cylindrical cladding, not flat-sided
      // blocks. Keep their existing drawn radii and collision footprints.
      const strips=36;
      const rim=(rho,a,y)=>[x+rho*Math.cos(a),y,z+rho*Math.sin(a)];
      for(let j=0;j<strips;j++){
        const a=j*TAU/strips,b=(j+1)*TAU/strips;
        const sheen=.50+.40*Math.cos((a+b)*.5-.64);
        const tint=rgbMix('#9ca6a7','#c7cecd',sheen);
        poly(g,[rim(r,a,.114),rim(r,b,.114),rim(r,b,low-.003),rim(r,a,low-.003)],tint,3,{smoothRadial:[x,z]});
        poly(g,[rim(r+.017,a,.009),rim(r+.017,b,.009),rim(r+.017,b,.099),rim(r+.017,a,.099)],
          rgbMix('#737c7c','#b5bfbd',sheen),3,{smoothRadial:[x,z]});
        if(j%3===0)poly(g,[rim(r+.003,a,.121),rim(r+.003,a+.013,.121),rim(r+.003,a+.013,low-.012),rim(r+.003,a,low-.012)],'#7f8b8c',3,{alpha:.37});
      }
    }
    g.out.contact=contact;

    // Walkable B1 is deliberately wider beneath the atrium than in the
    // perimeter passage. This is a photo-matched impression, not real routing.
    for(let z=near,i=0;z<far;z+=1.28,i++) {
      for(let x=left,j=0;x<right;x+=1.28,j++) {
        const xx=Math.min(x+1.28,right),zz=Math.min(far,z+1.28);
        const radial=Math.hypot(x+.64-cx,z+.64-cz);
        const idx=(i*7+j*3)%tile.length;
        // Beneath the overhang the same stone has less daylight; concentrate
        // the shadow in the annulus only, then ease back to the outer lobby.
        const innerToShade=smooth((radial-(R-.95))/.98);
        const shadeToLobby=smooth((radial-(R+1.8))/6.00);
        const slate=rgbMix(tile[idx],'#585f60',innerToShade*(.51+(i+j)%3*.018));
        const floor=rgbMix(slate,warmTile[(i*7+j*3)%warmTile.length],shadeToLobby*.95);
        // Work with the same floor material; barely warmer tiles identify
        // the simulated paid area without painting passenger-map legend colors onto it.
        const stone=z>paidInterior.minZ&&z<paidInterior.maxZ&&x>-paidEdgeX&&x<paidEdgeX?rgbMix(floor,'#a6a094',.13):floor;
        // Beyond the lotus approach, the DRFC opened-hall photograph reads
        // as pale mottled stone interrupted by narrow, low-contrast joints.
        const threshold=smooth((z-22.14)/4.44);
        const lobby=threshold>.13;
        // Matte pale gray circulation stone photographed along the public
        // outside aisle. Keep this distinct from the striped TVM apron.
        const publicWest=smooth((-12.65-x)/1.3)*smooth((9.2-z)/2.2)*smooth((z+12.4)/2.8);
        const finish=rgbMix(rgbMix(stone,hallStone[(11*i+j*7+i*j)%hallStone.length],threshold),
          ['#c6c9c8','#c6c8c7','#cbcdcb'][(i*3+j)%3],publicWest*.86);
        const joint=rgbMix(rgbMix(stone,'#484e49',.31),rgbMix(finish,'#827d75',.16),threshold);
        const seam=lobby?.005:.008;
        const cutPit=floorCuts.find(p=>xx>p.minX&&x<p.maxX&&zz>p.minZ&&z<p.maxZ);
        if(!cutPit){
          plate(g,x,z,xx,zz,0,finish,lobby?13:1,{layer:-1});
          plate(g,x,z,Math.min(x+seam,xx),zz,.0017,joint,lobby?2:6,{layer:-.98});
          plate(g,x,z,xx,Math.min(z+seam,zz),.0017,joint,lobby?2:6,{layer:-.98});
        }else{
          // A tile at the east lip can intersect both the well and EV2.
          floorAccent([[x,0,z],[x,0,zz],[xx,0,zz],[xx,0,z]],finish,lobby?13:1,{layer:-1});
        }
      }
    }
    // A small original sculpture, not a texture/replica of Nguyễn Thu
    // Thủy's July 2026 work. Published overall form and silhouette are
    // blue-white folded lotus ceramic on a dark plinth, centered under
    // the Toplight. This placement/orientation uses simulation coordinates.
    // Its clock face is turned to Gate 1 and the south side, as seen through the
    // gate line in MetroVN/UTH photos 138 and 405.
    const clockFaces=g.out.faces.length;
    const faceGate=([x,y,z])=>[cx+z-cz,y,cz-x];
    const clockZ=cz, clockY=2.11;
    box(g,-.49,.006,clockZ-.32,.98,.854,.64,
      ['#3d4145','#2e3235','#565e61'],6);
    box(g,-.12,.84,clockZ-.12,.24,.54,.24,
      ['#414b57','#293840','#737f83'],3);
    const dial=(rr,t,z)=>[rr*Math.sin(t),clockY+rr*Math.cos(t),clockZ+z];
    for(const side of [-1,1]){
      // Twelve double folds with glazed blue edges and a stepped bezel.
      // Both faces share the same silhouette inside the original collider.
      const at=(r,t,z)=>dial(r,t,z*side);
      const disc=(r,z,fill,mat=2)=>poly(g,Array.from({length:48},(_,i)=>at(r,i*TAU/48,z)),fill,mat);
      for(let i=0;i<12;i++){
        const a=i*TAU/12,h=TAU/24;
        const tip=at(1.25,a,.086), ridge=at(.91,a,.305);
        for(const dir of [-1,1]){
          const t=a+h*dir, valley=at(.97,t,.126), root=at(.55,t,.173);
          const fold=at(.91,a+dir*h*.67,.194);
          poly(g,[root,valley,tip],dir<0?'#d4e2e3':'#849eb8');
          poly(g,[root,tip,ridge],dir<0?'#f3f3ea':'#aec3d5');
          poly(g,[root,ridge,at(.56,a,.211)],'#365987');
          poly(g,[tip,valley,dial(.97,t,0),dial(1.25,a,0)],'#335477');
          poly(g,[vec(tip,valley,.12),vec(tip,valley,.83),fold],dir<0?'#617fa4':'#385c8d');
          poly(g,[vec(tip,ridge,.23),vec(tip,ridge,.82),fold],'#e8eeeb');
          poly(g,[root,fold,vec(root,ridge,.58)],'#466894');
        }
      }
      for(const [r,z,tone,mat] of [[.68,.275,'#234268',2],[.635,.292,'#c5b88a',3],
          [.586,.309,'#52667a',3],[.548,.323,'#e5dcc3',3],[.507,.337,'#233b52',2],[.474,.35,'#f1f1e5',2]])
        disc(r,z,tone,mat);
      for(let i=0;i<12;i++){
        const a=i*TAU/12;
        poly(g,[at(.378,a-.033,.36),at(.448,a-.026,.36),
          at(.448,a+.026,.36),at(.378,a+.033,.36)],'#182e49',2);
        poly(g,[at(.588,a,.325),at(.61,a-.045,.325),at(.634,a,.325),at(.61,a+.045,.325)],'#274b70',2);
      }
      // Static hands face the same way when seen from either side.
      for(const [a,len,w] of [[-TAU/6,.337,.035],[TAU/6,.25,.061]]){
        const t=a*side;
        poly(g,[at(.055,t-2.1,.374),at(len,t-w,.374),
          at(len,t+w,.374),at(.055,t+2.1,.374)],'#142d43',2);
      }
      disc(.041,.389,'#b18d50',3);
    }
    // Small suspended clock under the solid soffit, offset as in UTH #144.
    // Its mounting point is illustrative. Both clocks show a fixed time.
    const stemZ=cz+R+.33;
    box(g,.657,3.27,stemZ-.013,.026,low-3.27,.026,steel,3);
    const dialPoint=(r,a,z)=>[.67+r*Math.sin(a),3.08+r*Math.cos(a),stemZ+z];
    for(let i=0;i<32;i++){
      const a=TAU*i/32,b=TAU*(i+1)/32;
      poly(g,[dialPoint(.205,a,-.054),dialPoint(.205,b,-.054),
        dialPoint(.205,b,.054),dialPoint(.205,a,.054)],'#333e48',3);
    }
    for(const side of [-1,1]){
      const point=(r,a,d)=>dialPoint(r,a,d*side);
      for(const [r,d,color] of [[.205,.054,'#202c3d'],[.182,.058,'#ecefed']])
        poly(g,Array.from({length:32},(_,i)=>point(r,TAU*i/32,d)),color,2);
      for(let i=0;i<12;i++){
        const a=TAU*i/12;
        poly(g,[point(.142,a-.043,.063),point(.173,a-.043,.063),
          point(.173,a+.043,.063),point(.142,a+.043,.063)],'#24384b',2);
      }
      for(const [a,len] of [[-TAU/6,.141],[TAU/6,.102]]){
        const t=a*side;
        poly(g,[point(.02,t+Math.PI,.068),point(len,t-.072,.068),point(len,t+.072,.068)],'#152332',2);
      }
    }
    // Both clocks face Gate 1. Only the floor sculpture blocks walking.
    for(const face of g.out.faces.slice(clockFaces))face.p=face.p.map(faceGate);
    obstacles.push({minX:cx-.48,maxX:cx+.48,minZ:cz-1.4,maxZ:cz+1.4});

    // Relative exit placement and landmark names: the Exit 1 stair/escalator closes
    // the west end of the north public corridor, in the north-west corner, so its
    // foot faces a walker coming from Fare Gate 1 with no turn into a side wall
    // (MetroVN/UTH B1F plan, grid 6; photo 411 sees it straight down the corridor
    // from Gate 1, photo 245 from close by). The flight is skewed about 30° north
    // of the corridor axis, as on that plan; the angle is illustrative. Lift EV1 faces it from the
    // south wall of the west hall, on the left as approached (B1F plan, photos 245 and 99).
    // Exits 2 & 3 on the north-east gallery past the lotus; Exit 6 at the far east/Hàm Nghi end.
    // Place names follow the yellow exit plaques photographed by Tuổi Trẻ (11/2026).
    const passage=layout.eastPassage;
    const mouths=[
      {number:1,side:-1,a:-19.80,b:-14.90,dmax:3.20,H:3.90,kind:'escalator',place:'Công viên 23/9 · Phạm Ngũ Lão'},
      {shared:true,side:-1,a:passage.center-passage.half,b:passage.center+passage.half},
      {number:6,side:1,a:bank2z+5.8,b:bank2z+9.8,dmax:8.28,H:3.37,kind:'steps',place:'Lê Lai · Lê Lợi · Huỳnh Thúc Kháng'}
    ].map(m=>({...m,wall:m.side<0?left:right}));
    // Exit 1 is authored like the side-wall branches (mouth a..b on
    // the north wall) and then turned a quarter onto the west end wall. The stair
    // branch is also swung about its north jamb, which widens its opening in
    // the end wall and leaves a wedge of hall floor in front of the foot.
    const exit1Skew=Math.PI/6, skC=Math.cos(exit1Skew), skS=Math.sin(exit1Skew), exit1Span=mouths[0].b-mouths[0].a;
    // The escalator does not stand against the north wall: a recess about as wide as the
    // escalator lies between them (B1F plan, grid 6; Tuổi Trẻ photograph, photo 245).
    const exit1Recess=1.5;
    const exit1End={minX:left+.20+exit1Recess,maxX:left+.20+exit1Recess+exit1Span/skC};
    mouths[0].end=exit1End;
    const skew=([x,y,z],k=1)=>{const u=x-exit1End.minX,d=z-near;return [exit1End.minX+u*skC+k*d*skS,y,near-k*u*skS+d*skC];};
    const stairEnd=([x,y,z])=>skew([exit1End.minX+exit1Span-(z-mouths[0].a),y,near+x-mouths[0].wall]);
    // World point in the frame where the Exit 1 flight runs straight west.
    const stairLocal=p=>{const [x,,z]=skew([p.x,0,p.z],-1);return {x,z};};
    const exit1X=exit1End.minX+.49*exit1Span/skC;
    const exit1Z=mouths[0].a+exit1End.maxX-exit1X;
    const tactileX=-8.9;
    // The directory column is the next one of the hall's row, one bay west of its neighbour,
    // so it stands well clear of the stair foot (B1F plan, grid 6; photo 245).
    const directoryZ=-27.6;
    // Depth of hall floor in front of the stair foot that counts as standing at Exit 1.
    // It spans the foot only: the recess corner beside the escalator is not Exit 1.
    const exit1Apron=3.0;
    // Service block in the south-west corner; the hall is the L around it.
    // Its north face runs on west past the stair foot, where the hall keeps a bay
    // south of the flight that ends in a wall with a double door (B1F plan, grid 5-6;
    // photos 245, 99). The strip from the stair foot to the block's east end is
    // longer than it is wide, as on that plan; depths are illustrative.
    const {ev1}=layout;
    const westBlock={x:ev1.x,z:-18.4};
    // Photo 99: the door reaches about 73% of the local ceiling height.
    const alcoveWidth=(ev1.x-exit1End.maxX)*ev1.bayScale;
    const westBay={x:ev1.x-alcoveWidth,z:ev1.wallZ},bayCeiling=3.05;
    // Share the stone courses across the end wall and the pier. A joint
    // at the door head lets the wall stop cleanly at both jambs.
    const stoneCourses=(draw)=>{
      const levels=[.125,.635,1.145,1.655,2.16,2.605,bayCeiling];
      for(let i=1;i<levels.length;i++){
        const y=levels[i-1],top=levels[i];
        draw(y,top-.009,i);
        draw(top-.009,top,0);
      }
    };
    // Bay-side edge of the Exit 1 flight at a depth behind the foot line; foot1 is its foot corner.
    const side1=depth=>skew([exit1End.minX+exit1Span,0,near-depth]);
    const foot1=side1(0);
    // A wedge-shaped plant room fills the angle between the flight and the bay. Its stone east
    // face stands a little behind the foot line and its south face is the bay's north wall
    // (B1F plan, grid 5-6; photos 95, 245). A short railing on a stone kerb closes the gap
    // between the foot corner and that face (photo 95, Tuổi Trẻ photograph).
    const room1=side1((foot1[2]-ev1.returnZ)/skC);
    const rail1=[westBay.x-.06,0,foot1[2]-(westBay.x-.06-foot1[0])*skS/skC];
    const walkRegions=[
      {minX:left+.18,maxX:westBlock.x-.23,minZ:near+.23,maxZ:far-.23},
      {minX:westBay.x+.23,maxX:westBlock.x-.23,minZ:westBay.z+.23,maxZ:near+1},
      {minX:left+.18,maxX:right-.18,minZ:westBlock.z+.23,maxZ:paidInterior.minZ+.15},
      {minX:left+.18,maxX:office.minX-.02,minZ:paidInterior.minZ-.15,maxZ:office.maxZ+.15},
      {minX:left+.18,maxX:paidEdgeX-.02,minZ:office.maxZ,maxZ:paidInterior.maxZ+.15},
      {minX:left+.18,maxX:right-.18,minZ:paidInterior.maxZ-.15,maxZ:far-.23}
    ];
    const exitStops={};
    const navPoints=[{x:tactileX,z:near+.5}];
    // This simulated point minimizes exposure to lightwell columns, and
    // stays the physical reset and optical scene origin.
    const home={x:-4.55,y:1.64,z:-17.6,yaw:.145,pitch:.012,fov:1.03,horizontalFov:1.42,centerY:.49};
    const ev1Entry={...home,x:ev1.x-3.45,z:ev1.z,yaw:Math.PI/2,pitch:-.085,fov:1.08,horizontalFov:1.40,centerY:.5};
    // Same mesh, separate eye-level photographs to compare. These poses do
    // not name a route, move the walker or change the simulated fare side.
    const publicViews={
      // An oblique gate-and-ticket-machine view can stay close without
      // compressing the separate staffed frontage into the same phone frame.
      west:{...home,x:-14.9,z:.5,yaw:.62,pitch:.03,fov:.97,horizontalFov:1.37},
      east:{...home,x:3.2,z:bank2z+7.9,yaw:Math.PI-.11,pitch:.018,fov:.94,horizontalFov:1.37},
      exits:{...home,x:exit1X+1.1,z:near+12.4,yaw:Math.PI+.09,pitch:.06,fov:.96,horizontalFov:1.34},
      aisle:{...home,x:-13.65,z:-3.30,yaw:.048,pitch:.035,fov:.97,horizontalFov:1.28}
    };
    const inRect=(p,r)=>(r.local&&(p=r.local(p)),p.x>=r.minX-1e-8&&p.x<=r.maxX+1e-8&&p.z>=r.minZ-1e-8&&p.z<=r.maxZ+1e-8);
    const canWalk=p=>walkRegions.some(r=>inRect(p,r));
    for (const x of [left,right]) {
      for(let z=near,i=0;z<far;z+=2.25,i++) {
        const zz=Math.min(far,z+2.25);
        if(x>westBlock.x&&zz<=westBlock.z)continue;
        let pieces=[[z,zz]];
        for(const m of mouths){
          if(!m.end&&m.side===Math.sign(x))pieces=pieces.flatMap(([a,b])=>m.b<=a||m.a>=b?[[a,b]]:
            [[a,Math.max(a,m.a)],[Math.min(b,m.b),b]].filter(([l,r])=>r-l>.0001));
        }
        for(const [z,zz] of pieces){
        g.yz(0,z,.14,zz,x,'#747b7c');last(g,3);
        const archBay=zz>cz-9.8&&z<cz+14.8;
        const westDecision=x===left&&zz>boundaryZ&&z<4.3;
        const publicPanel=westDecision||zz<boundaryZ+.02||(!archBay&&z>23.8);
        g.yz(.14,z,1.96,zz,x,publicPanel?(i%4===1?'#e1dbd1':'#dcd8cf'):shade(i%3===0?'#c7cbc6':'#c2c6c2',x,(z+zz)/2,archBay?.54:.61),
          publicPanel?'#a5a49a25':'#5963603b');last(g,2);
        g.yz(1.96,z,low,zz,x,publicPanel?'#e4e1d8':shade('#d4d6ce',x,(z+zz)/2,archBay?.49:.52),
          publicPanel?'#a5a49a25':'#68767140');last(g,2);
        if(publicPanel) {
          const inset=x-Math.sign(x)*.015;
          g.yz(1.951,z,1.961,zz,inset,'#b5b1a7');last(g,2);
          g.yz(.015,z,.098,zz,inset,'#a3a49b');last(g,3);
        }
        if(archBay&&!publicPanel&&zz-z>.33){
          // Ends/corners remain in the original envelope; small panels
          // give the line of wall beyond the freestanding columns scale.
          const px=x-Math.sign(x)*.035, mid=(z+zz)*.5;
          for(const [a,b] of [[z+.027,mid-.016],[mid+.016,zz-.027]]) {
            g.yz(.158,a,1.949,b,px,shade('#c3c9c3',x,mid,.53),'#59636058');last(g,2);
            g.yz(1.982,a,3.505,b,px,shade('#d2d6ce',x,mid,.50),'#6876713d');last(g,2);
          }
        }
        }
      }
    }
    // A few shallow, original wall inserts make the long public lane read
    // independently of the fare frontage. No posters, text or door positions
    // are reproduced from the rider photograph. Inserts lie flush with the
    // modeled perimeter and never intrude into the walker footprint.
    for(const [z,tone,shadeTone] of [[20.6,'#6f8183','#889b9c'],[23.0,'#7a817e','#a1aaa5'],[25.4,'#818889','#999f9d']]){
      const x=left+.044, w=1.28;
      g.yz(.78,z,2.26,z+w,x,'#a5a7a2');last(g,3);
      g.yz(.815,z+.033,2.224,z+w-.032,x+.006,'#bdbdb4');last(g,3);
      g.yz(.856,z+.074,2.181,z+w-.077,x+.012,tone);last(g,2);
      poly(g,[[x+.015,.858,z+.19],[x+.015,.858,z+.50],[x+.015,2.175,z+w-.15],[x+.015,2.175,z+w-.35]],shadeTone,2);
    }
    for(const branch of mouths){
      if(branch.shared){
        walkRegions.push(...passage.regions);
        navPoints.push(...passage.nodes);
        exitStops[2]=passage.two.stop;
        exitStops[3]=passage.three.stop;
        window.MetroStationEastPassage(g,passage,low);
        continue;
      }
      if(!branch.end){buildBranch(branch);continue;}
      const w0=walkRegions.length,n0=navPoints.length,firstFace=g.out.faces.length;
      turned(stairEnd,exit1Skew-Math.PI/2,()=>buildBranch(branch));
      const turn=p=>{const [x,,z]=stairEnd([p.x,0,p.z]);return {...p,x,z};};
      for(let i=w0;i<walkRegions.length;i++){
        // Kept as a rectangle in the straight frame, reaching back over the wedge.
        const r=walkRegions[i],x0=exit1End.minX+exit1Span-(r.maxZ-branch.a),x1=exit1End.minX+exit1Span-(r.minZ-branch.a);
        const z0=near+r.minX-branch.wall,z1=near+r.maxX-branch.wall+exit1Span*skS/skC;
        walkRegions[i]={minX:x0,maxX:x1,minZ:z0,maxZ:z1,local:stairLocal,axis:{x:skS,z:skC},
          corners:[[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>{const q=skew([x,0,z]);return {x:q[0],z:q[2]};})};
      }
      for(let i=n0;i<navPoints.length;i++)navPoints[i]=turn(navPoints[i]);
      exitStops[branch.number]={...turn(exitStops[branch.number]),yaw:Math.PI+exit1Skew};
      // Wedge of hall floor between the end-wall line and the skewed foot, carried on to the
      // plant room's east face. The foot itself has no wall on the bay side, so the floor and
      // the tactile line run along it to the lift (photos 245, 95).
      const A=[exit1End.minX,near],B=[westBay.x,near];
      const tri=y=>[[A[0],y,A[1]],[B[0],y,B[1]],[foot1[0],y,foot1[2]]];
      const gap=y=>[B,[foot1[0],foot1[2]],[room1[0],room1[2]],[B[0],room1[2]]].map(([x,z])=>[x,y,z]);
      poly(g,tri(0),'#aca9a0',1,{layer:-1});
      poly(g,tri(low),'#d6d5cc',12);
      poly(g,gap(0),'#aca9a0',1,{layer:-1});
      poly(g,gap(low),'#c6c7c0',2,{cpuLayer:-.6});
      const T=side1(branch.dmax);
      poly(g,[[foot1[0],branch.H,foot1[2]],[room1[0],branch.H,room1[2]],[room1[0],low,room1[2]],[foot1[0],low,foot1[2]]],'#a4aba4');
      poly(g,[[room1[0],.125,room1[2]],[T[0],.125,T[2]],[T[0],low,T[2]],[room1[0],low,room1[2]]],'#d1d0c8',2);
      poly(g,[[room1[0],0,room1[2]],[T[0],0,T[2]],[T[0],.125,T[2]],[room1[0],.125,room1[2]]],'#737f7b',3);
      // Keep the notice and its backing on the same grid. Short courses
      // behind the rail avoid sorting a floor-to-ceiling face by its midpoint
      // when the Canvas camera looks down from the stair.
      {
        const x=(room1[0]+B[0])/2+.25,z=room1[2];
        const xs=[room1[0],room1[0]+.49,x-.26,x+.26,B[0]];
        const ys=[0,.125,.42,.78,1.13,1.87,low];
        for(let i=1;i<xs.length;i++)for(let j=1;j<ys.length;j++)
          facade(g,xs[i-1],ys[j-1],xs[i],ys[j],z,j===1?'#737f7b':'#d3cdc1',j===1?3:2,
            {cpuBias:.22,cpuVisible:view=>view.z>=z});
        g.sign(x,1.50,z+.014,'KHÔNG',.2,{secondary:'MA TÚY',panel:'exit1-poster',
          bg:'#f3f2e9',width:.52,height:.74,yaw:Math.PI,frontOnly:true,projectPanel:true});
      }
      // From below, any part of the taller landing projected onto the
      // EV1 ceiling lies behind it. Clip just that overlap in Canvas so
      // the rest of each wall keeps its normal depth against the stairs.
      const ceiling=[[westBay.x,bayCeiling,westBay.z],[ev1.x,bayCeiling,westBay.z],
        [ev1.x,bayCeiling,near],[westBay.x,bayCeiling,near]];
      for(let i=firstFace;i<g.out.faces.length;i++){
        const face=g.out.faces[i];
        if(face.p.some(p=>p[1]>bayCeiling))face.cpuOccluder=ceiling;
      }
      // Railing on its kerb, along the foot line from the flight's corner.
      {
        const steel=['#a1a8a5','#7b8886','#d6d9d0'],at=(t,y)=>[foot1[0]+(rail1[0]-foot1[0])*t,y,foot1[2]+(rail1[2]-foot1[2])*t];
        for(let i=0;i<4;i++){
          const a=i/4,b=(i+1)/4;
          rod(g,at(a,.28),at(b,.28),.20,.28,['#a9a79e','#b9b7ae','#c6c4bb'],2);
          for(const y of [.62,.98])rod(g,at(Math.max(.03,a),y),at(Math.min(.97,b),y),.045,.04,steel);
        }
        for(const t of [.03,.5,.97]){const [x,,z]=at(t);box(g,x-.025,.28,z-.025,.05,.70,.05,steel,3);}
      }
      // Floor in front of that railing, in the stair's own frame so steps slide along it.
      {
        const a=exit1End.minX+exit1Span-.37,b=exit1End.minX+exit1Span+Math.hypot(rail1[0]-foot1[0],rail1[2]-foot1[2])-.17;
        const c=near+.23,d=near+exit1Span*skS/skC;
        walkRegions.push({minX:a,maxX:b,minZ:c,maxZ:d,local:stairLocal,axis:{x:skS,z:skC},
          corners:[[a,c],[b,c],[b,d],[a,d]].map(([x,z])=>{const q=skew([x,0,z]);return {x:q[0],z:q[2]};})});
      }
    }
    function buildBranch(branch){
      // Exit 1 has no throat: its walk ends at the warning strip of a foot that stands at the hall edge.
      const {wall,side,a,b,dmax,H,number}=branch, span=b-a, endWalk=number===1?dmax-2.75:dmax-3.18;
      const p=(u,y,d)=>[wall+side*d,y,a+u];
      const quad=(a,y,b,h,d,col,mat=2)=>poly(g,[p(a,y,d),p(b,y,d),p(b,h,d),p(a,h,d)],col,mat);
      const skirt=(u,y,dd,h,de,col,mat=2)=>poly(g,[p(u,y,dd),p(u,y,de),p(u,h,de),p(u,h,dd)],col,mat);
      const slab=(a,dd,b,de,y,col,mat=2,opts)=>poly(g,[p(a,y,dd),p(b,y,dd),p(b,y,de),p(a,y,de)],col,mat,opts);
      const rect=(a0,b0,c0,d0)=>{
        const ax=wall+side*a0,bx=wall+side*b0;
        return {minX:Math.min(ax,bx),maxX:Math.max(ax,bx),minZ:a+c0,maxZ:a+d0};
      };
      const node=(d,u=span/2)=>({x:wall+side*d,z:a+u});
      walkRegions.push(rect(-.33,endWalk,.24,span-.24));
      navPoints.push(node(-.63),node(.17),node(endWalk-.40));
      // Picture-taking stop on the original continuous branch floor.
      // Backing off the steps improves 390px framing; the physical end,
      // path topology and collision boundaries are unaffected.
      const lookBack={1:2.53,6:2.25}[number];
      const lookSide={1:-.09,6:.19}[number];
      exitStops[number]={
        ...node(endWalk-lookBack,span/2+lookSide),
        y:1.64,yaw:side*Math.PI/2,pitch:.049,fov:1.04,horizontalFov:1.43,centerY:.5
      };
      quad(0,H,span,low,0,'#a4aba4');
      const sideTone=['#d1d0c8','#d7d6cd','#cccac1','#d9d7cd'];
      // Exit 1 has no wall on its fixed-flight side: the foot is open to the west bay (photos 245, 95).
      for(const u of number===1?[span]:[0,span]){
        skirt(u,0,0,.125,dmax,'#737f7b',3);
        for(let d0=0,j=0;d0<dmax;d0+=.76,j++)for(let y=.125,i=0;y<H;y+=.59,i++)
          skirt(u,y,d0,Math.min(H,y+.581),Math.min(dmax,d0+.750),
            sideTone[(j*3+i*2+(u===0?0:1))%4]);
      }
      // Tile run and a subtle continuous directional strip, not street guidance.
      for(let d0=0,j=0;d0<dmax;d0+=.82,j++)for(let u=0,i=0;u<span;u+=.76,i++){
        const dd=Math.min(dmax,d0+.812),uu=Math.min(span,u+.749);
        slab(u,d0,uu,dd,0,['#a9a69c','#b0ada3','#aca9a0','#b2aea4'][(i*3+j*2)%4],1,{layer:-1});
      }
      slab(0,0,span,dmax,-.016,'#737f79',1,{layer:-2});
      for(let d0=0,j=0;d0<dmax;d0+=1.43,j++){
        const dd=Math.min(dmax,d0+1.42), u=span*.48;
        slab(0,d0,span,dd,H,j%3===0?'#d0cec6':'#dbd9d0',12);
        if(j%2===0&&dd-d0>.75)slab(u-.37,d0+.22,u+.37,d0+.84,H-.017,'#fffbef',5);
        if(j%3===1&&dd-d0>.6)slab(span-.91,d0+.23,span-.34,d0+.72,H-.012,'#778984',3);
      }
      // The distant Exit 1 approach marking is only scenery. Near the
      // photographed mouths, branch-mesh owns the appropriate gờ/dots.
      // In particular, don't substitute dots down the centre of Exit 2.
      quad(0,0,span,H,dmax,'#708a83');
      window.MetroStationBranchMesh?.(g,branch);
      // Double-sided junction: a local, illustrative return marker is
      // readable on the inland walk. It labels existing floor, not a new exit.
      const backDepth=number===6?.12:number===1?dmax-2.8+.41:1.52;
      g.sign(wall+side*backDepth,number===1?2.68:2.82,a+span*(number===1?.56:.69),'Sảnh ngoài B1',.22,{
        bg:'#24434b',color:'#f5f3dc',yaw:-side*Math.PI/2,frontOnly:true,
        width:1.86,height:.36,maxPx:19,minPx:5
      });
      // Street operation is not represented. Small in-scene names use no
      // directional arrows and occur at the modeled junction only.
      // Exit 1 has a single hanging board at the stair foot (branch-mesh);
      // its street names are on the column directory (photos 95, 245).
      if(number!==1)g.sign(wall-side*.085,2.93,(a+b)/2,'Lối ra '+number,.30,{
        bg:'#ecce43',color:'#25261c',yaw:side*Math.PI/2,frontOnly:true,
        secondary:branch.place,width:3.30,height:.54,maxPx:19,minPx:5
      });
    }
    // The hall column standing in front of the stair foot, on its south side, carries
    // the yellow Exit 1 directory band; no other column stands there (B1F plan, photos 95, 245).
    // One sign per line keeps each texture near its own proportions.
    {
      const x=-11.65,z=directoryZ+.53;
      let y=1.62+.70;
      for(const [text,size,height,secondary] of [['Lối ra 1',.20,.34,'Exit'],['Công viên 23/9',.115,.20],['Đ. Phạm Ngũ Lão',.115,.20],
        ['Đ. Lê Lai',.115,.20],['Buýt 28 · 69 · 155 · 156',.10,.20],['Đ. Trần Hưng Đạo',.115,.26]]){
        g.sign(x,y-height/2,z,text,size,{bg:'#ecce43',color:'#25261c',secondary,width:.92,height,yaw:Math.PI,frontOnly:true,maxPx:17,minPx:0});
        y-=height;
      }
    }
    // The lit exit board throws a yellow glow on the ceiling in front of the stair foot
    // (photos 95, 245). Extent is illustrative. It paints with the ceiling in the
    // painter-ordered fallback, so nearer columns and boards stay in front of it.
    plate(g,exit1End.minX+.15,near+.12,exit1End.maxX-.6,near+2.1,low-.062,'#eed759',5,{cpuLayer:-.35});
    // Three white service doors in the north wall starting at the corner of the recess beside the escalator (Tuổi Trẻ photograph).
    for(let i=0;i<3;i++){
      const z0=near+.12+i*1.12;
      g.yz(.02,z0,2.10,z0+1.0,left+.014,'#e9ebe6');last(g,2,{depthBias:-1.2});
      g.yz(.98,z0+.80,1.12,z0+.86,left+.022,'#59636a');last(g,3,{depthBias:-1.8});
    }
    // The west end wall is open at the Exit 1 stair foot and, south of it, at the bay.
    // Recess between the north wall and the escalator, closed by a granite-clad wall just
    // behind the foot line (B1F plan; Tuổi Trẻ photograph). Its depth is illustrative.
    {
      const d=.35,x1=exit1End.minX-d*skS/skC,z=near-d;
      poly(g,[[left,0,near],[exit1End.minX,0,near],[x1,0,z],[left,0,z]],'#aca9a0',1,{layer:-1});
      poly(g,[[left,low,near],[exit1End.minX,low,near],[x1,low,z],[left,low,z]],'#d6d5cc',12);
      g.yz(0,z,low,near,left,'#dcd8cf');last(g,2);
      for(let u=left,i=0;u<x1-.01;u+=.62,i++)for(let y=0,j=0;y<low;y+=1.02,j++)
        facade(g,u,y,Math.min(x1,u+.61),Math.min(low,y+1.01),z,['#a3a6a2','#9b9e9a','#a9aca8'][(i+j*2)%3],2);
    }
    {
      const {x:x0,z}=westBay,x1=westBlock.x;
      // Photo 99: pale stone along the lift wall, darker field tile beyond it.
      const border=x1-1.48;
      for(const [start,end,tones] of [[x0,border,['#928d85','#96918a']],[border,x1,['#d1d1c8','#c9cbc4']]]){
        for(let u=start,i=0;u<end-.01;u+=.74,i++)for(let v=z,j=0;v<near-.01;v+=.92,j++)
          plate(g,u,v,Math.min(u+.74,end),Math.min(v+.92,near),0,tones[(i+j)%2],1,{layer:-1});
      }
      // Close the two exposed edges of the dropped ceiling against the
      // higher concourse and the wedge at the foot of the Exit 1 flight.
      facade(g,x0,bayCeiling,x1,low,near,'#c0c2ba',2,{cpuVisible:view=>view.z>=near});
      g.yz(bayCeiling,room1[2],low,near,x0,'#b6b9b2');
      last(g,2,{cpuVisible:view=>view.x<=x0});
      // In Canvas, paint this lower ceiling after the hall ribs and
      // before the hanging sign, including when looking out from EV1.
      // Recessed ceiling modules, with a warm reflection over the yellow board.
      const col=i=>lerp(x0,x1,i/5),row=j=>lerp(z,near,j/10);
      for(let i=0;i<5;i++)for(let j=0;j<10;j++){
        const u=col(i),v=row(j),du=col(i+1),dv=row(j+1);
        const glow=Math.exp(-((col(i+.5)-(x1-.83))**2+(row(j+.5)-(near-1.47))**2)/1.85);
        plate(g,u,v,du,dv,bayCeiling,rgbMix('#d4d4cd','#f6e399',glow),2,{cpuLayer:-.30});
        plate(g,u,v,u+.012,dv,bayCeiling-.005,'#989e99',3,{cpuLayer:-.29});
        plate(g,u,v,du,v+.012,bayCeiling-.005,'#989e99',3,{cpuLayer:-.29});
      }
      // #99 and #245: square diffuser beside the sign, clear of its two hangers.
      for(const [r,drop,tone,mat] of [[.407,.009,'#959d9b',3],[.385,.014,'#fffff7',5]]){
        const u=col(2.5),v=row(8.5);
        plate(g,u-r,v-r,u+r,v+r,bayCeiling-drop,tone,mat,{cpuLayer:-.29+drop});
      }
      // Move just the downlight beside the pier one ceiling module inward.
      for(const j of [1.5,4.5,7.5])for(const u of [col(1.5),col(j===4.5?3.5:4.5)]){
        const v=row(j);
        for(const [r,d,color,mat] of [[.117,.012,'#737a76',3],[.09,.018,'#fffbe9',5]])
          poly(g,Array.from({length:12},(_,i)=>[u+r*Math.cos(i*TAU/12),bayCeiling-d,v+r*Math.sin(i*TAU/12)]),
            color,mat,{cpuLayer:-.28+d});
      }
      for(const v of [row(2.5),row(7.5)]){
        const u=col(2.5);
        for(let i=0;i<6;i++){
          const r=.31-.046*i;
          plate(g,u-r,v-r,u+r,v+r,bayCeiling-.012-.004*i,i%2?'#545e5e':'#a5aba6',3,{cpuLayer:-.27+i*.004});
        }
      }
      // North wall of the bay: the south face of the plant room beside the flight (B1F plan, photo 245).
      // Viewed from the steps, the end face hides this return completely.
      // Its reverse side must not overpaint the last rail section in Canvas.
      const baySide={cpuVisible:view=>view.x>=x0};
      // B1F locates the single leaf halfway along the return. The view out
      // of EV1 (MK24, 00:51) shows a closed white door with a right handle.
      // Its width is illustrative. The wall remains a walking boundary.
      // B1F shows the single door about 60/110 as wide as the pair.
      // B1F: the pair centres 167/460 of the way from the plant room.
      const door=lerp(x0,x1,.365),half=.70;
      const singleZ=lerp(z,room1[2],.49),singleHalf=half*.55;
      for(const [a,b] of [[z,singleZ-singleHalf],[singleZ+singleHalf,room1[2]]]){
        g.yz(.125,a,bayCeiling,b,x0,'#cfc9bd');last(g,2,baySide);
        g.yz(0,a,.125,b,x0,'#737f7b');last(g,3,baySide);
      }
      g.yz(2.16,singleZ-singleHalf,bayCeiling,singleZ+singleHalf,x0,'#cfc9bd');last(g,2,baySide);
      {
        const cpuAnchor=[x0,1.08,singleZ];
        const detail=(y,a,Y,b,depth,color,mat=3)=>{
          g.yz(y,singleZ+a,Y,singleZ+b,x0+depth,color);
          last(g,mat,{...baySide,cpuAnchor,cpuBias:-2*depth});
        };
        detail(0,-singleHalf,2.16,singleHalf,0,'#8f9997');
        detail(.02,-singleHalf+.04,2.12,singleHalf-.04,.012,'#e9ebe6',2);
        detail(1.43,-.13,1.49,.13,.018,'#495864');
        const latch=singleHalf-.11;
        detail(.97,latch-.045,1.08,latch+.02,.024,'#818b8c');
        detail(1.025,latch-.16,1.055,latch,.04,'#4f595c');
      }
      // End wall in stone cladding with a white double door (photos 245, 99).
      const jambL=door-half,jambR=door+half;
      for(const [a,b] of [[x0,jambL],[jambR,x1]])
        facade(g,a,0,b,.125,z,'#737f7b',3);
      const stones=['#d3cdc1','#d7d0c6','#d0cabe'];
      stoneCourses((y,top,row)=>{
        const span=(a,b,count)=>{
          for(let j=0;j<count;j++){
            const u=lerp(a,b,j/count),v=lerp(a,b,(j+1)/count);
            const color=row?stones[(row+j)%stones.length]:'#b8b2a8';
            facade(g,u,y,v-.009,top,z,color);
            facade(g,v-.009,y,v,top,z,'#b8b2a8');
          }
        };
        span(x0,jambL,1);
        if(y>=2.16)span(jambL,jambR,2);
        span(jambR,x1,2);
      });
      for(const k of [-1,1]){
        const a=door+Math.min(0,k*half),b=a+half;
        const cpuAnchor=[(a+b)/2,1.08,z];
        facade(g,a,0,b,2.16,z,'#8f9997',3,{cpuAnchor});
        facade(g,a+(k<0?.045:.012),.02,b-(k>0?.045:.012),2.11,z+.012,'#e9ebe6',2,{cpuAnchor,cpuBias:-.02});
        const handle=door+k*.085;
        facade(g,handle-.021,.95,handle+.021,1.12,z+.02,'#59636a',3,{cpuAnchor,cpuBias:-.04});
      }
    }
    // Pale cladding and recessed joints, not invented doors or corridors.
    facade(g,left,0,right,low,far,'#b8b8ae');
    for(let x=left,i=0;x<right;x+=2.16,i++){
      const xx=Math.min(right,x+2.16);
      facade(g,x+.009,.16,xx-.009,2.02,far-.012,i%3?'#d7d3c9':'#cecac1');
      facade(g,x+.009,2.033,xx-.009,low-.032,far-.012,i%4?'#dedbd3':'#d6d4cb');
      facade(g,x,.025,xx,.113,far-.017,'#a4a59c',3);
    }
    for(const x of [-6.46,-3.12,3.07,6.40]){
      box(g,x,0,far-.23,.154,low,.22,['#a4a8a5','#909793','#c3c7bf'],3);
    }
    for(const z of [directoryZ,-21.3,-15.0,cz+9.5,cz+16.7,cz+25.5]) {
      for(const x of [-11.65,11.65]) {
        if(x>westBlock.x&&z<westBlock.z)continue;
        const n=faces.length;standingColumn(x,z,.51,z<25.5||z>26.2);
        for(let j=n;j<faces.length;j++){
          faces[j].mat=3;
          faces[j].fill=shade(faces[j].fill,x,z,z<25.5?.26:.43);
        }
        contact.push([x,z,.54,.48]);
      }
    }
    // Round white columns framing the lotus skylight bay (B1F plan grids 12–15; photo 138).
    for(const [x,z] of [
      [-10.85,3.10],[-10.85,11.86],
      [6.95,3.50],[6.95,11.46],[6.95,16.50]
    ]){
      const n=faces.length;standingColumn(x,z,.46,true);
      for(let j=n;j<faces.length;j++){
        faces[j].mat=3;
        faces[j].fill=shade(faces[j].fill,x,z,.20);
      }
      contact.push([x,z,.49,.45]);
    }

    // Ceiling with circular, genuine open aperture. A concentric polygonal
    // trim runs to each room edge rather than covering the opening with a grid.
    const outer = a => {
      const vx=Math.sin(a), vz=Math.cos(a);
      const kl=Math.abs(vx)>.00001 ? (vx<0?cx-left:right-cx)/Math.abs(vx) : 1e6;
      const kz=vz>.00001?(far-cz)/vz:vz<-.00001?(near-cz)/vz:1e6;
      return circle(Math.min(kl,kz),a,low);
    };
    for(let i=0;i<sections;i++){
      const a=i*TAU/sections,b=(i+1)*TAU/sections;
      const innerA=slice(R,i,low),innerB=slice(R,i+1,low),outerA=outer(a),outerB=outer(b);
      const midA=vec(innerA,outerA,Math.min(.78,2.25/length3(d(outerA,innerA))));
      const midB=vec(innerB,outerB,Math.min(.78,2.25/length3(d(outerB,innerB))));
      // One flat backing behind the lower panels. A consistent backing
      // prevents the original radial wedges from drawing a zigzag seam
      // where the rectangular modules meet the curved inner margin.
      const flat='#909a92';
      // The backing is the top of the room: the painter-ordered fallback draws it
      // first, so a large wedge cannot cover a hanging sign below it.
      poly(g,[outerA,outerB,midB,midA],flat,2,{cpuLayer:-.6});
      poly(g,[midA,midB,innerB,innerA],flat,2,{cpuLayer:-.6});
    }
    // Finish the narrow corner spaces not met by a radial segment.
    for(const x of [left,right]) for(const z of [near,far]) {
      const a=Math.atan2(x-cx,z-cz),i=Math.floor((a+TAU)*sections/TAU) % sections;
      poly(g,[outer(i*TAU/sections),[x,low,z],outer((i+1)*TAU/sections)],'#c6c7c0',2,{cpuLayer:-.6});
    }
    // A rolled lower return makes the high drum and the low perimeter
    // ceiling two actual planes in the walking view. Keep the clear span
    // and the original headroom/collision profile untouched.
    const soffit=[
      [R-.066,low-.196,'#c8cdc8'],[R+.038,low-.216,'#e3e5df'],
      [R+.278,low-.184,'#d8dcd7'],[R+.67,low-.094,'#cdd3ce'],
      [R+1.16,low-.017,'#bec5c0']
    ];
    for(let i=0;i<sections;i++){
      for(let b=0;b<soffit.length-1;b++){
        const [r0,y0,c]=soffit[b], [r1,y1]=soffit[b+1];
        poly(g,[slice(r0,i,y0),slice(r0,i+1,y0),slice(r1,i+1,y1),slice(r1,i,y1)],c,b<2?3:2,{cpuLayer:-.51});
      }
      // A thin curved construction seam in the existing stone, underneath
      // the separate ochre guidance strip. It does not signify a route.
      const joint=R+.46;
      floorAccent([slice(joint,i,.0036),slice(joint,i+1,.0036),slice(joint+.011,i+1,.0036),slice(joint+.011,i,.0036)],
        '#4f5651',2,{layer:-.91});
    }
    // The large pale ceiling modules sit on the existing flat lower plane.
    // Cut full panels short of the round opening and the existing gate slats.
    for(let z=near+.14,i=0;z<25.28;z+=1.58,i++){
      const zz=Math.min(z+1.58,25.28);
      for(let x=left+.12,j=0;x<right-.12;x+=1.73,j++){
        const xx=Math.min(x+1.73,right-.12);
        const dx=Math.max(x-cx,0,cx-xx),dz=Math.max(z-cz,0,cz-zz);
        const nearR=Math.hypot(dx,dz);
        if(nearR<R+1.23||nearR>R+7.3||xx-x<.14||zz-z<.14)continue;
        const midx=(x+xx)*.5,midz=(z+zz)*.5;
        const base=rgbMix('#9aa398','#aeb5aa',.28+.45*smooth((nearR-R-1.2)/4));
        plate(g,x,z,xx,zz,low-.006,'#87938b',2);
        plate(g,x+.012,z+.012,xx-.012,zz-.012,low-.015,shade(base,midx,midz,.14),2);
      }
    }
    // Perimeter downlights + subtle ceiling panel joints; none crosses the skylight.
    for(let z=near+1.5,zi=0;z<far-1;z+=2.76,zi++){
      for(const [xi,x] of [-16.4,-12.3,-8.1,-4.1,.9,5.3,10.15].entries()){
        const r0=Math.hypot(x+.45-cx,z+.35-cz);
        // The long well has its own transverse slots, including its head.
        if(r0<R+1.2 || (x+.9>stairPit.minX && x<stairPit.maxX &&
          z+1.42>stairPit.minZ && z<stairPit.maxZ+.34))continue;
        // Direct daylight dominates the concourse. Keep isolated recessed
        // points under the lip; keep the dedicated gate rows lively.
        if(r0<R+6.3&&(zi+xi*2)%3===0)continue;
        const nearCollar=r0<R+6.1;
        const length=nearCollar?.50:.76, depth=nearCollar?.44:.60;
        plate(g,x-.09,z-.065,x+length+.11,z+depth+.06,low-.01,nearCollar?'#8c9490':'#acad9e',3);
        plate(g,x,z,x+length,z+depth,low-.025,nearCollar?'#ece7d6':'#fcf8e9',5);
        if(z>25.35||r0>R+7.4)plate(g,x-1.25,z+1.4,x+1.1,z+1.414,low-.008,'#9da39c',6);
      }
    }

    // The wall and floor share the same offset from the aperture.
    const sunCenter=[cx-1.02*roofScale,0,cz+1.22*roofScale];
    const sunAngle=Math.atan2(sunCenter[0]-cx,sunCenter[2]-cz);
    // The bright vertically fluted silver-white collar sits below the daylight dome
    // (photos 123, 138). Báo Đầu Tư photo 1 shows the angular lattice above, not on this fascia.
    for(let i=0;i<sections;i++) {
      const a=i*TAU/sections,b=(i+1)*TAU/sections;
      const at=(r,u,y)=>circle(r,lerp(a,b,u),y);
      const wallR=R-.075;
      const exposure=Math.cos(a-sunAngle);
      const grey=rgbMix('#88969f','#b6c1c6',.46+.26*exposure+(i%3)*.025);
      poly(g,[at(wallR,0,low-.16),at(wallR,1,low-.16),at(wallR,1,7.45),at(wallR,0,7.45)],grey);
      // Subtle vertical fluting ribs matching the corrugated aluminum cladding in photo 123.
      for(const u of [.18,.52,.84]){
        poly(g,[at(wallR-.012,u,low-.12),at(wallR-.012,u+.06,low-.12),at(wallR-.012,u+.06,7.42),at(wallR-.012,u,7.42)],
          '#aeb8bc',3,{alpha:.42});
      }
      poly(g,[at(wallR-.04,0,low-.21),at(wallR-.04,1,low-.21),at(wallR-.04,1,low+.02),at(wallR-.04,0,low+.02)],'#d6d8d1',2,{cpuLayer:-.51});
      // Sunlight through the outer folds falls in tapering shafts on the
      // fluted collar (Nikken #01–02). Stay below the upper glazing.
      if(exposure>-.78 && i%2===0){
        const level=low+.84+.38*(1-exposure);
        const lean=.35*Math.sin(a-sunAngle);
        const rim=wallR-.032;
        poly(g,[at(rim,.49+lean,level),at(rim,.12,7.4),at(rim,.9,7.4)],
          '#fff9e9',5,{alpha:.47+.23*exposure,cpuBias:-.12});
      }
      // Nikken #01/#02: keep the distant glow separate from the glass.
      // Extend the sky above the opening for steep views from the B1 floor.
      const sky=wallR+2.65;
      const bay=(r,u,v,y,h,tone,mat,opts)=>poly(g,
        [at(r,u,y),at(r,v,y),at(r,v,h),at(r,u,h)],tone,mat,opts);
      bay(sky,0,1,7.39,12.92,rgbMix('#76acd1','#e9f6ff',.48+.37*exposure),5,{cpuLayer:-.86});
      // Distant sunlit parapet, then an inset reveal and a glazed pane.
      const parapet=9.15+.48*Math.sin(a*4)+.34*Math.cos(a*7);
      bay(sky-.32,0,1,7.39,parapet,i%4?'#9cacc0':'#839aae',2,{cpuLayer:-.85});
      bay(sky-.33,0,1,parapet,parapet+.09,'#f1e6cf',5,{cpuLayer:-.85});
      const tint=rgbMix('#7ea5ca','#c2d8e8',.53+.43*exposure);
      bay(wallR,0,1,7.45,8.61,tint,4,{alpha:.29});
      bay(wallR-.013,0,1,8.18,8.59,rgbMix('#dba58b','#ffe8cb',.5+.41*exposure),5,{alpha:.49});
      poly(g,[at(wallR,0,7.45),at(wallR+.14,0,7.45),at(wallR+.14,0,8.61),at(wallR,0,8.61)],
        '#718296',3);
      poly(g,[at(wallR-.02,.02,7.52),at(wallR-.02,.23,7.52),at(wallR-.02,.71,8.55),at(wallR-.02,.50,8.55)],
        '#f6fcff',5,{alpha:i%3===1?.27:.12});
      for (const y of [7.49,8.4,8.64]) rod(g,at(wallR-.05,0,y),at(wallR-.05,1,y),.055,.055,steel);
      rod(g,at(wallR-.05,0,7.47),at(wallR-.05,0,8.52),.046,.026,steel);
      // Public upper guard is a separate plane in front of the glazing;
      // thin uprights leave the daylight band and outside view unobstructed.
      // Its size and spacing are illustrative, without a surveyed upper route.
      const guardR=wallR-.20;
      poly(g,[at(guardR,0,7.92),at(guardR,1,7.92),at(guardR,1,7.965),at(guardR,0,7.965)],'#66747a',3);
      for(let j=0;j<4;j++) {
        const u=(j+.5)/4, du=.014;
        poly(g,[at(guardR,u-du,7.46),at(guardR,u+du,7.46),at(guardR,u+du,7.93),at(guardR,u-du,7.93)],'#697b82',3);
      }
      if(i%3===0) {
        const center=at(R+.57,.36,low-.027);
        const plateRing=Array.from({length:14},(_,j)=>[center[0]+.101*Math.cos(j*TAU/14),center[1],center[2]+.101*Math.sin(j*TAU/14)]);
        poly(g,plateRing,'#f5ead3',5);
        const spool=Array.from({length:16},(_,j)=>[center[0]+1.12*Math.cos(j*TAU/16),.009,center[2]+.98*Math.sin(j*TAU/16)]);
        floorAccent(spool,'#e9dcba',5,{alpha:.040,layer:-.63});
      }
      poly(g,[at(wallR,0,8.61),at(wallR,1,8.61),at(R-.25,1,8.79),at(R-.25,0,8.79)],'#d8d6ca');
      // AIJ Fig. 6 shows directional sunlight here; the photo essay shows
      // diffuse light. Use a few soft reflected sectors, not white panels.
      if((i>=2&&i<=6)||(i>=39&&i<=43)){
        const pattern=i%6;
        const left= -.16+(pattern%3)*.155, right= .48+(pattern%4)*.102;
        const root=at(wallR-.04,left,7.415-(pattern===4?.17:0));
        const out=at(wallR-.042,right,7.415);
        const tipA=at(wallR-.06,.09+(pattern%5)*.182,5.30+(pattern%3)*.223);
        const tipB=at(wallR-.06,.18+(pattern%5)*.182,5.29+(pattern%3)*.223);
        poly(g,[root,out,tipB,tipA],'#f4efe2',5,{alpha:pattern%3===0?.09:.15,depthBias:-.042});
      }
    }

    // Several concentric staggered bands of folded opaque / sky cells.
    // Public diameter / canopy height description: ~21.6m / 6m. Heights
    // in this illustrative room are not real reduced-level measurements.
    const roofY=y=>8.78+(y-8.78)*.85;
    const rings=[[1.02,14.55],[2.21,14.34],[3.72,13.70],[5.16,12.94],[6.92,11.83],[8.64,10.38],[10.42,8.78]]
      .map(([r,y])=>[r*roofScale,roofY(y)]);
    const parts=20, unique=new Set();
    const rp=(i,j)=>circle(rings[j][0],(i+(j%2)*.5)*TAU/parts,rings[j][1]);
    const checksum=p=>p.map(v=>Math.round(v*1000)).join(',');
    const seg=(a,b,w=.12,h=.16)=>{
      const key=[checksum(a),checksum(b)].sort().join('|');if(unique.has(key))return;unique.add(key);
      rod(g,a,b,w,h,beamPaint,2);
    };
    function triangle(a,b,c,color,glazed) {
      const verts=[a,b,c], center=avg(verts);
      for(let i=0;i<3;i++)seg(verts[i],verts[(i+1)%3],.158,.252);
      if(glazed){
        const inset=verts.map(p=>add(vec(center,p,.74),[0,.232,0]));
        poly(g,inset,color,5);
        // One consistent solar direction affords a bright chalk-white reveal
        // and clearly shaded returns; neither treatment is a photo texture.
        for(let i=0;i<3;i++){
          const j=(i+1)%3;
          const m=vec(verts[i],verts[j],.5);
          const fromCenter=[m[0]-center[0],0,m[2]-center[2]];
          const ray=length3(fromCenter);
          const alignment=dot(fromCenter,[-.86,0,.51])/Math.max(ray,.0001);
          const litFace=alignment>.27;
          const choice=litFace?'#f2eee2':i===1?'#b5b09f':'#d4cfc0';
          poly(g,[verts[i],verts[j],inset[j],inset[i]],choice,litFace?5:2);
          if(litFace){
            const nearA=vec(verts[i],inset[i],.31),nearB=vec(verts[j],inset[j],.31);
            const farA=vec(verts[i],inset[i],.83),farB=vec(verts[j],inset[j],.83);
            poly(g,[nearA,nearB,farB,farA],'#fffdf0',5,{alpha:.67,depthBias:-.026});
          }
        }
      }else{
        const ridge=add(center,[0,-.118,0]);
        poly(g,[a,b,ridge],color,2);
        poly(g,[b,c,ridge],center[0]>cx?'#c7bcaa':'#dfd5c2',2);
        poly(g,[c,a,ridge],center[2]>cz?'#e9e2d4':'#ede8dd',2);
      }
    }
    // The public eye-level image resolves about twelve broad rays close
    // to the aperture. Keep the outer triangulation and authored rise fixed;
    // the join from those broad folds is an illustrative 12-to-20 transition.
    const corePieces=12, coreStep=TAU/corePieces, outerStep=TAU/parts;
    const coreAt=(angle,ring)=>circle(rings[ring][0],angle,rings[ring][1]);
    const coreSky=angle=>circle(.865*roofScale,angle,roofY(14.83));
    const outerJoin=angle=>{
      const sector=Math.floor(angle/outerStep+1e-8), u=Math.max(0,angle/outerStep-sector);
      return vec(rp(sector,2),rp(sector+1,2),u);
    };
    function solidFold(ends, fill) {
      const center=avg(ends), inset=ends.map(p=>add(vec(center,p,.91),[0,.102,0]));
      poly(g,inset,fill,2);
      for(let k=0;k<ends.length;k++){
        const q=(k+1)%ends.length;
        poly(g,[ends[k],ends[q],inset[q],inset[k]],k%2?'#dfdcd0':'#b4b0a4',2);
      }
    }
    poly(g,Array.from({length:corePieces},(_,i)=>coreSky(i*coreStep)),'#a8c5df',5);
    for(let i=0;i<corePieces;i++){
      const start=i*coreStep,finish=(i+1)*coreStep;
      const a=coreAt(start,0),b=coreAt(finish,0),backA=coreSky(start),backB=coreSky(finish);
      const solar=Math.cos((start+finish)*.5-.56);
      poly(g,[a,b,backB,backA],rgbMix('#a7a597','#ece7da',smooth((solar+1)/2)),2);
      if(solar>.08){
        const qa=vec(a,backA,.38),qb=vec(b,backB,.38);
        poly(g,[qa,qb,backB,backA],'#fffdf3',5,{alpha:.44+solar*.39,depthBias:-.017});
      }
      seg(a,b,.08,.115);
      const c=coreAt(start,1),d=coreAt(finish,1);
      solidFold([a,b,d,c],'#b2b2a8');
      seg(a,c,.115,.168);
      const e=outerJoin(start),f=outerJoin(finish);
      const middle=[];
      for(let k=1;k<parts;k++)if(k*outerStep>start+1e-7&&k*outerStep<finish-1e-7)middle.push(rp(k,2));
      solidFold([c,d,f,...middle.reverse(),e],'#c7c5b9');
      seg(c,e,.115,.168);
    }
    for(let i=0;i<parts;i++){
      for(let j=3;j<rings.length;j++){
        const a0=rp(i,j-1),b0=rp(i+1,j-1),c0=rp(i,j),d0=rp(i+1,j);
        const sides=j%2?[[a0,b0,c0],[b0,d0,c0]]:[[a0,b0,d0],[a0,d0,c0]];
        for(let k=0;k<2;k++){
          const glazed=(j+i+k*2)%4<2;
          triangle(...sides[k],glazed?glass[(i+j+k)%glass.length]:'#f5efdf',glazed);
        }
      }
    }
    // Three ordered annuli inspired by the floor in the elevated Nikken #01
    // view. Small feather passes hint at reflected, diffused spill; the
    // directly lit center retains the photographed sharp triangular form.
    const ground=(r,a,y)=>[sunCenter[0]+r*roofScale*Math.sin(a),y,sunCenter[2]+r*roofScale*Math.cos(a)];
    const pools=[[1.95,3.10,11,.19,.72],[3.49,5.54,13,.37,1.00],[5.86,8.86,15,-.12,1.06]];
    for(let ring=0;ring<pools.length;ring++){
      const [inner,outer,n,phase,strength]=pools[ring];
      for(let i=0;i<n;i++){
        if(ring===2 && [1,3,4,13].includes(i))continue;
        const step=TAU/n,a=(i+phase)*step,sub=(i%4)*.13;
        const tri = [ground(inner+sub,a-step*.315,.006),ground(inner+sub,a+step*.315,.006),
          ground(outer-(i%3)*.14,a+step*.075,.006)];
        const c=avg(tri), passes=[[1.129,.055],[1.039,.113],[.95,.606]];
        passes.forEach(([scale,opacity],j)=>{
          floorAccent(tri.map(p=>{const k=vec(c,p,scale);return [k[0],.006+j*.0015,k[2]];}),'#fff6df',5,
            {alpha:opacity*strength,layer:-.71+j*.008,depthBias:-.036-j*.008});
        });
      }
    }

    // Soft static highlights on Canvas. Clip with the floor mesh and
    // leave the tactile strips above the light. WebGL reflects the lights.
    function floorGlint(x,z){
      for(const [size,alpha] of [[.38,.055],[.21,.095],[.09,.25]]){
        const points=Array.from({length:12},(_,k)=>{
          const t=k*TAU/12;
          return [x+size*Math.cos(t),.008,z+.78*size*Math.sin(t)];
        });
        floorAccent(points,'#fff9e8',5,{alpha,layer:-.61,gpuSkip:true});
      }
    }
    for(const x of [liftMidX-1.88,liftMidX+1.88]){
      floorGlint(x,lift.minZ-1.37);
      floorGlint(x,westPit.maxZ+1.17);
    }
    for(const z of [cz-3.6,cz-1.62,cz+1.62,cz+3.6])floorGlint(cx+3.32,z);

    // Soft contact and reflected light on the polished stone, local to
    // the clock plinth and EV2. Keep them below the raised guidance ribs.
    function stoneSheen(x,z,rx,rz,color,opacity){
      for(let j=0;j<4;j++){
        const radius=1-j*.21;
        const ring=Array.from({length:20},(_,k)=>{
          const angle=k*TAU/20;
          return [x+rx*radius*Math.cos(angle),.009,z+rz*radius*Math.sin(angle)];
        });
        floorAccent(ring,color,5,{alpha:opacity*(1+j*.38),layer:-.60});
      }
    }
    stoneSheen(cx,cz,.93,1.25,'#1d292e',.083);
    for(const side of [-1,1]){
      stoneSheen(cx+side*.81,cz,.57,.61,'#536c81',.048);
      stoneSheen(cx+side*1.85,cz-1.77,.65,.19,'#fff8e5',.054);
      stoneSheen(liftMidX+side*.86,lift.minZ-.09,.55,.33,'#182728',.072);
      stoneSheen(liftMidX+side*1.48,lift.minZ-.84,.17,.78,'#fcfbf1',.063);
    }

    // Directional band in ochre (schematic wayfinding, not an accessibility plan).
    function tactile(a,b) {
      const delta=d(b,a), len=length3(delta), side=mul([delta[2],0,-delta[0]],.143/len);
      const aa=add(a,side),bb=d(a,side),cc=d(b,side),dd=add(b,side);
      poly(g,[aa,bb,cc,dd],'#bf943f',7,{layer:-.55});
      for(let j=1;j<=3;j++){
        const offset=mul(side,(j-2)*.47);
        const a1=add(add(a,offset),[0,.003,0]),b1=add(add(b,offset),[0,.003,0]);
        const sliver=mul(side,.061);
        poly(g,[d(a1,sliver),d(b1,sliver),add(b1,sliver),add(a1,sliver)],'#dfb75b',7,{layer:-.53});
      }
    }
    const tactileRuns=[
      [[-5.05,.013,-23.8],[-5.05,.013,-14.2],[-12.6,.013,-10.6]],
      // Only the observed cross strip in front of the pedestal (#144).
      [[cx+1.18,.013,cz-5.42],[cx+1.18,.013,cz+5.42]],
      [[13.1,.013,bank2z+.6],[13.1,.013,bank2z+7.2],[14.5,.013,bank2z+9.2]],
    ];
    for(const run of tactileRuns)for(let i=1;i<run.length;i++)tactile(run[i-1],run[i]);

    // The B1 corridor and gate footage show broad flush ceiling modules, not
    // louvers. Shallow gray joints, two recessed lines and separate round
    // gate lights are illustrative; no fixture spacing is claimed.
    const ceilingStart=stairPit.maxZ+.34, ceilingEnd=far-.54, seam=.008;
    const panelX=[left+.03,-17.04,-15.30,-13.56,-11.82,-10.08,-8.34,-6.6,-4.86,-3.12,-1.38,.36,2.10,3.84,5.58,7.32,9.06,10.80,12.54,14.28,right-.03];
    const panelY=low-.045;
    for(let z=ceilingStart,i=0;z<ceilingEnd;z+=1.62,i++){
      const endZ=Math.min(z+1.62,ceilingEnd);
      for(let j=0;j<panelX.length-1;j++){
        const x=panelX[j],endX=panelX[j+1];
        const inset=(j===6||j===10)?.012:seam;
        const tint=['#e2ded6','#e5e1d9','#ddd9d1','#e1ddd4'][(3*i+j)%4];
        plate(g,x,z,endX,endZ,panelY+.007,'#bdbab0',2,{layer:-.03});
        plate(g,x+inset,z+seam,endX-seam,endZ-seam,panelY,tint,2);
      }
    }
    const eastShift=bank2z-30;
    for(const x of [-4.86,2.10]){
      plate(g,x-.026,26.18+eastShift,x+.026,34.48+eastShift,panelY-.007,'#8c8d83',6);
      plate(g,x-.018,26.18+eastShift,x-.011,34.48+eastShift,panelY-.013,'#bab9ad',3);
    }
    for(const z of [26.74,29.99,33.24,36.49,39.73].map(z=>z+eastShift)){
      for(const x of [-11.14,-7.68,6.53,9.76]){
        plate(g,x-.349,z-.349,x+.349,z+.349,panelY-.009,'#b8bab1',3);
        plate(g,x-.318,z-.318,x+.318,z+.318,panelY-.017,'#fffaf0',5);
      }
    }
    for(const [x,z] of [[-8.77,28.18],[8.64,29.97],[-9.11,34.40],[10.33,38.08]].map(([x,z])=>[x,z+eastShift])){
      plate(g,x-.29,z-.24,x+.29,z+.24,panelY-.015,'#b5b2a6',2);
      for(let i=0;i<6;i++)plate(g,x-.25,z-.172+i*.063,x+.25,z-.151+i*.063,panelY-.019,'#84857b',3);
    }
    const puck=(x,z,r,y,tone,mat)=>poly(g,Array.from({length:20},(_,i)=>{
      const t=i*TAU/20;return [x+r*Math.cos(t),y,z+r*Math.sin(t)];
    }),tone,mat);
    for(const [x,z] of [[-3.62,29.37],[.96,29.14],[3.30,31.60],[-2.2,34.82],[1.54,36.42]].map(([x,z])=>[x,z+eastShift])){
      puck(x,z,.168,panelY-.013,'#a0aaa4',3);
      puck(x,z,.141,panelY-.021,'#fffdf3',5);
    }
    for(const [x,z] of [[-.85,30.42],[-2.3,27.15],[4.88,35.44]].map(([x,z])=>[x,z+eastShift])){
      puck(x,z,.104,panelY-.011,'#9ea7a1',3);
      puck(x,z,.081,panelY-.019,'#87938d',2);
    }
    for(const x of [-5.85,5.85]){
      // The row sits behind the upper arrival, not on the head landing.
      // Keep it ahead of the Gate 2 rails without moving a visitor around
      // a column left at the old absolute coordinate.
      for(const z of [bank2z-1.05,bank2z+6.6]){
        const n=faces.length;standingColumn(x,z,.365,true);
        for(let j=n;j<faces.length;j++)faces[j].mat=3;
        contact.push([x,z,.4,.45]);
      }
    }
    // Short steel infill on the fare boundary, between the central housings.
    // Walking and route planning see it closed from either side (#138).
    const barrier={minX:-paidEdgeX-.16,maxX:-paidEdgeX+.16,minZ:gateZ-.66,maxZ:gateZ+1.26};
    obstacles.push(barrier);
    const gates=[-3.66,-2.62,-1.57,.66,1.7,2.74];
    function housing(x,z=boundaryZ,hasArrow=false,secondBank=false){
      const w=.31,d=.94;
      box(g,x,.02,z,w,.82,d,['#717775','#a0a7a3','#414a4a'],3);
      // Opening-day steel turnstiles have sloped shoulders with dark,
      // inset reader windows. Engrave hardware into the same volume; the
      // pads/status glyphs are scenery, not a claim of real gate operation.
      const sections=[[0,.84],[.27,.96],[.57,.91],[d,.84]];
      const point=(u,i)=>[x+u,sections[i][1],z+sections[i][0]];
      for(let i=0;i<sections.length-1;i++){
        const a=point(0,i),b=point(w,i),c=point(w,i+1),e=point(0,i+1);
        poly(g,[a,b,c,e],['#b9c0bd','#a4aeaa','#919e9a'][i],3);
        poly(g,[a,e,[e[0],.839,e[2]],[a[0],.839,a[2]]],'#7e8a86',3);
        poly(g,[b,c,[c[0],.839,c[2]],[b[0],.839,b[2]]],'#7e8a86',3);
      }
      const onShoulder=(u,v,bias=.004)=>[x+u,.84+v*(.96-.84)/.27+bias,z+v];
      const pad=(u0,v0,u1,v1,bg,bias)=>poly(g,
        [onShoulder(u0,v0,bias),onShoulder(u1,v0,bias),onShoulder(u1,v1,bias),onShoulder(u0,v1,bias)],bg,3);
      pad(.037,.025,w-.037,.253,'#536260',.005);
      pad(.056,.04,w-.056,.24,'#202b31',.009);
      pad(.080,.135,w-.080,.223,'#9fbccc',.013);
      pad(.089,.143,w-.089,.215,'#c4e4ec',.016);
      pad(.11,.067,w-.11,.105,'#5d7070',.015);
      // A narrow brushed relief, set back above the kick plate.
      facade(g,x+.025,.13,x+w-.025,.82,z-.003,'#909995',3);
      for(const t of [x+.012,x+w-.027])facade(g,t,.10,t+.015,.817,z-.005,'#bac1ba',3);
      facade(g,x+.023,.092,x+w-.023,.106,z-.006,'#545c5c',3);
      facade(g,x+.073,.34,x+w-.073,.51,z-.008,'#26343b',6);
      const zz=z-.023,c=x+w/2,y=.42;
      if(secondBank){
        // UTH #375, paid side. The half-turn puts the first group on
        // screen right. These static symbols do not open the fare boundary.
        const rear=z+d;
        facade(g,c-.052,y-.012,c+.052,y+.012,zz,'#ffbc58',5);
        facade(g,x+.021,.12,x+w-.021,.82,rear+.004,'#a6b1af',3);
        facade(g,c-.099,.36,c+.099,.57,rear+.01,'#192930',6,{cpuBias:-.07});
        const led=(points,color)=>poly(g,points.map(([u,v])=>[c-u,.465+v,rear+.019]),color,5,{cpuBias:-.12});
        if(hasArrow){
          led([[-.078,-.018],[.015,-.018],[.015,.018],[-.078,.018]],'#52f4a8');
          led([[0,-.065],[.078,0],[0,.065]],'#52f4a8');
        }else{
          for(const k of [-1,1])led([[-.068,-.044*k],[.044,.068*k],[.068,.044*k],[-.044,-.068*k]],'#ff4353');
        }
        const reader=(u,v,h)=>[x+u,.84+(d-v)*.07/(d-.57)+h,z+v];
        for(const [a,b,h,color] of [[.038,.032,.006,'#233037'],[.076,.077,.012,'#a5d9e6']])
          poly(g,[reader(a,.57+b,h),reader(w-a,.57+b,h),reader(w-a,d-b,h),reader(a,d-b,h)],color,3);
      }else if(hasArrow){
        const arrow=[[.005,-.054],[.067,0],[.005,.054]];
        facade(g,c-.062,y-.013,c+.006,y+.013,zz,'#61edb0',5);
        poly(g,arrow.map(([u,v])=>[c+u,y+v,zz]),'#61edb0',5);
      }else{
        for(const slope of [-1,1])
          poly(g,[[-.045,-.062],[.062,.045],[.045,.062],[-.062,-.045]].map(([u,v])=>
            [c+u,y+v*slope,zz]),'#fa425a',5);
      }
      facade(g,x+.018,.024,x+w-.018,.076,z-.005,'#414b4b',3);

      return {minX:x-.16,maxX:x+w+.16,minZ:z-.18,maxZ:z+d+.18};
    }
    const shutter=(a,b,z)=>{
      const mid=(a+.31+b)/2;
      poly(g,[[a+.311,.35,z+.41],[mid-.015,.42,z+.52],[mid-.015,.69,z+.52],[a+.311,.75,z+.41]],'#2785bf',5);
      poly(g,[[b-.002,.35,z+.41],[mid+.015,.42,z+.52],[mid+.015,.69,z+.52],[b-.002,.75,z+.41]],'#338dc7',5);
      return {minX:a+.3,maxX:b+.01,minZ:z+.31,maxZ:z+.65};
    };
    quarterTurn(()=>{
      gates.forEach(x=>{
        obstacles.push(housing(x,boundaryZ,x>0));
        contact.push([x+.15,boundaryZ+.47,.34,.41]);
      });
      const rail={fareBarrier:true}, metal=['#596569','#39484b','#cdd6d6'];
      for(const y of [.09,1.035])box(g,-1.26,y,boundaryZ+.36,1.92,.045,.06,metal,3,rail);
      for(let i=0;i<=12;i++){
        const width=i%6===0?.042:.018;
        box(g,-1.24+i*1.88/12-width/2,.12,boundaryZ+.37,width,.92,.04,metal,3,rail);
      }
      for(const i of [0,1,3,4])obstacles.push(shutter(gates[i],gates[i+1],boundaryZ));
    });
    // The second documented bank is scenery at a deliberately schematic
    // opposite edge; its position and access path are not modeled facts.
    const bank2=[-3.66,-2.62,-1.57,.66,1.7,2.74];
    const turn=p=>[-p[0],p[1],bank2z+.39-p[2]];
    function markSide(o){
      const a=turn([o.minX,0,o.maxZ]),b=turn([o.maxX,0,o.minZ]);
      // A half-turn reverses x as well as z. Order *both* transformed
      // axes before using the same boxes for movement and route planning.
      return {minX:Math.min(a[0],b[0]),maxX:Math.max(a[0],b[0]),
        minZ:Math.min(a[2],b[2]),maxZ:Math.max(a[2],b[2])};
    }
    for(let i=0;i<bank2.length;i++){
      const x=bank2[i], start=faces.length;
      obstacles.push(markSide(housing(x,0,i<3,true)));
      if(i===2){
        // Photo 375: steel divider between the two groups of readers.
        // Retain the former collision footprint and the closed fare boundary.
        const next=bank2[i+1];
        rail(x+.31,.46,next,.46,1.04);
        obstacles.push(markSide({minX:x+.3,maxX:next+.01,minZ:.31,maxZ:.65}));
      }else if(i<bank2.length-1)obstacles.push(markSide(shutter(x,bank2[i+1],0)));
      for(let j=start;j<faces.length;j++)faces[j].p=faces[j].p.map(turn);
      contact.push([-x-.15,bank2z-.08,.34,.41]);
    }
    // Photo 375: a steel receptacle against the paid side of the divider.
    // Its shallow body fits inside the closed barrier's collision footprint.
    const binZ=bank2z-.25;
    box(g,.05,.01,binZ,.5,.61,.15,['#acb2ab','#727e7a','#c9ceca'],3);
    for(const x of [.09,.34]){
      plate(g,x,binZ+.035,x+.17,binZ+.11,.625,'#465154',3);
      facade(g,x,.24,x+.17,.43,binZ-.005,'#d0d6cd',2,{cpuBias:-.08});
      facade(g,x+.03,.31,x+.14,.36,binZ-.01,x<.3?'#53867a':'#966456',2,{cpuBias:-.10});
    }
    quarterTurn(()=>{
    // Overhead gate signs follow photo 138: paired blue boards flanking the center
    // aisle — "Cấm vào / No Entry" over the left exit-only lanes and "Cửa 1 / Gate 1"
    // over the right entry lanes, leaving a clear center sightline to the PIDS and clock.
    overheadSign(g,1.83,2.69,boundaryZ+.75,'Cửa 1',.24,'Gate 1',{top:low,span:.88,
      bg:'#0f6fc4',color:'#f6f8f4',width:1.86,height:.47,maxPx:21,yaw:0,frontOnly:true});
    overheadSign(g,-2.43,2.69,boundaryZ+.75,'Cấm vào',.23,'No Entry',{top:low,span:.88,
      bg:'#0f6fc4',width:1.96,height:.47,panel:'restriction',projectPanel:true,yaw:0,frontOnly:true});
    g.sign(1.58,2.83,boundaryZ+1.06,'Cửa 1',.24,{bg:'#0f6fc4',color:'#f6f8f4',secondary:'Gate 1',width:2.22,height:.38,yaw:Math.PI,frontOnly:true,maxPx:19});
    });
    // UTH #375: distinct signs towards the paid side and a black display
    // above the approach. No live times or unverified onward directions.
    // Use a solid housing as the back of each sign. Its faces project
    // even at grazing angles where the Canvas text renderer culls labels.
    const suspended=(x,y,z,yaw,w,h,text,secondary,bg,extra={})=>
      window.MetroStationLightbox(g,x,y,z,yaw,w,h,low,
        {text,secondary,bg,color:'#f6f8f4',...extra});
    const departures=(x,y,z,yaw,width)=>suspended(x,y,z,yaw,width,.46,
      'Bến Xe Suối Tiên','Giờ tàu mô phỏng','#10151a',{color:'#ffb745',panel:'departures'});
    departures(-4.75,3.04,bank2z-3.50,0,4.05);
    suspended(-1.94,2.65,bank2z-.55,0,1.97,.46,'Cấm ra','No Exit','#135095',{panel:'restriction'});
    suspended(1.26,2.65,bank2z-.55,0,2.92,.46,'Lối ra tầng trệt 2, 3','Ground Floor Exits 2, 3','#f7d342',{color:'#192324'});
    suspended(1.6,2.82,bank2z+.66,Math.PI,2.26,.48,'Cửa 2','Gate 2','#0f6fc4',{maxPx:19});

    // These low straight boundaries partition the paid area. The real-like
    // platform overlook and its own gallery railing are in transit.js.
    const railSteel=['#818e8f','#566366','#bac3bf'];
    function rail(ax,az,bx,bz,H=1.12){
      // Public AFC perimeter in the January 2025 rider view is mostly
      // slender metal balusters. Keep transparent glass at the separate
      // gallery, rather than adding dark glass infill here.
      const len=Math.hypot(bx-ax,bz-az), n=Math.max(1,Math.ceil(len/.216));
      const polished=['#a1a8a5','#7b8886','#d6d9d0'];
      for(let i=0;i<=n;i++){
        const t=i/n, width=i%(Math.max(1,Math.round(n/len*1.35)))===0?.047:.027;
        const x=lerp(ax,bx,t),z=lerp(az,bz,t);
        box(g,x-width/2,.091,z-width/2,width,H-.105,width,polished,3);
      }
      rod(g,[ax,H,az],[bx,H,bz],.047,.038,polished,3);
      rod(g,[ax,.106,az],[bx,.106,bz],.038,.029,polished,3);
    }
    // UTH #127 and POIs 96/97/122: the customer side lines up with Gate 2.
    // The short return, staffed bay and south wall close the paid boundary.
    const eastCounter={x:paidEdgeX,z:bank2z,depth:2.34,width:7.89,back:-1};
    // Slim steel boundaries at both gates frame the paid/public separation.
    // On the B1F zoning plan, the south edge of the paid hall is a solid
    // architectural wall (office/WC/future stair frontage), not an open public aisle.
    for(const [ax,az,bx,bz] of [
      [-paidEdgeX,office.minZ,office.minX,office.minZ],
      // North edge, west to east: ticket machines, fare-adjustment machine, Gate 1 bank,
      // then the ticket and information bays; the rest of the edge is railed.
      [-paidEdgeX,boundaryZ+.39,-paidEdgeX,gateZ-7.5],
      [-paidEdgeX,gateZ+8.74,-paidEdgeX,bank2z],
      [-paidEdgeX,bank2z,-3.12,bank2z],[3.71,bank2z,eastCounter.x-eastCounter.width,bank2z]
    ]){
      rail(ax,az,bx,bz);
      obstacles.push({minX:Math.min(ax,bx)-.17,maxX:Math.max(ax,bx)+.17,
        minZ:Math.min(az,bz)-.17,maxZ:Math.max(az,bz)+.17});
    }
    // South wall of the paid concourse (B1F plan line L1A; photo 138): pale modular
    // cladding, geometric blue-gold accent panel behind the lotus clock, and WC sign.
    {
      const swX=paidEdgeX, zStart=boundaryZ+.39, zEnd=bank2z;
      for(let z=zStart,i=0;z<zEnd-.01;z+=2.25,i++){
        const zz=Math.min(zEnd,z+2.25);
        g.yz(0,z,.14,zz,swX,'#747b7c');last(g,3);
        g.yz(.14,z,2.05,zz,swX,i%3===0?'#d5d7d1':'#d0d3cd','#8a939030');last(g,2);
        g.yz(2.05,z,low,zz,swX,'#dfe0d9','#8a939030');last(g,2);
      }
      // Return walls sealing the south ancillary block at west and east ends.
      facade(g,swX,0,right,low,zStart,'#cfd1cb',2);
      facade(g,swX,0,right,low,zEnd,'#cfd1cb',2);
      // Original geometric decorative wall panel on the south-west lotus bay (photo 138).
      const mz0=1.2, mz1=5.4, mx=swX-.04;
      g.yz(.18,mz0,3.25,mz1,mx,'#2a4468');last(g,2,{depthBias:-.12});
      for(let k=0;k<4;k++){
        const za=mz0+.18+k*1.0, zb=za+.88;
        g.yz(.32,za,3.10,zb,mx-.012,k%2?'#365780':'#233b5c');last(g,2,{depthBias:-.18});
        poly(g,[[mx-.022,1.72,za+.12],[mx-.022,2.62,(za+zb)/2],[mx-.022,1.72,zb-.12],[mx-.022,.82,(za+zb)/2]],
          k%2?'#8ea8bd':'#c4b07e',2,{depthBias:-.24});
      }
      // Blue restroom wayfinding sign east of the lotus on the south wall (photo 138).
      g.sign(swX-.08,2.85,15.0,'← Nhà vệ sinh',.18,{bg:'#174174',color:'#f4f6f0',
        secondary:'Toilets',width:1.95,height:.40,yaw:Math.PI/2,frontOnly:true,maxPx:18});
      obstacles.push({minX:swX-.17,maxX:right,minZ:zStart-.17,maxZ:zEnd+.17});
    }
    // South-west station office frontage closing the west edge south of the short void
    // (B1F plan grids 10–12; photo 123). Keeps the north-west sightline from home open.
    {
      const {minX:x0,maxX:x1,minZ:z0,maxZ:z1}=office;
      // The projecting office closes the southern side of the short bank.
      // Tile both faces, including the public side visible from home.
      for(const z of [z0,z1])for(let x=x0,i=0;x<x1-.01;x+=2.25,i++){
        const xx=Math.min(x1,x+2.25);
        facade(g,x,0,xx,.14,z,'#747b7c',3);
        facade(g,x,.14,xx,2.05,z,i%2?'#d4d6d0':'#cfd2cc',2);
        facade(g,x,2.05,xx,low,z,'#dedfd8',2);
      }
      for(let z=z0;z<z1;z+=1.5){
        const end=Math.min(z1,z+1.5);
        g.yz(0,z,.14,end,x0,'#747b7c');last(g,3);
        g.yz(.14,z,low,end,x0,'#d4d6d0','#969e9e42');last(g,2);
      }
      // A one-sided shutter must never show through its opaque backing.
      const shutterFront={cpuMinZ:z1,depthBias:-.10};
      facade(g,x0+.1,.14,x0+4.3,2.65,z1+.025,'#9ea5a4',3,shutterFront);
      for(let y=.26;y<2.58;y+=.14)
        facade(g,x0+.15,y,x0+4.25,y+.025,z1+.032,'#828a89',3,{...shutterFront,depthBias:-.15});
      facade(g,-paidEdgeX,1.12,x0,2.55,z0,'#8fa6ad32',4);
      rod(g,[-paidEdgeX,2.55,z0],[x0,2.55,z0],.045,.04,['#aeb7b4','#808c8b','#d5dad6'],3);
      obstacles.push({minX:x0-.17,maxX:x1+.17,minZ:z0-.17,maxZ:z1+.17});
    }
    // Original shallow wall-integrated service elevations. Thanh Niên's
    // Gate 1 view shows recessed machines; UTH shows a ticket window and a
    // distinct information bay. East uses an independently composed flat-
    // ceiling frontage. Counts, alignment, reach and operation are not copied.
    function publicFrontage({x,z,depth=.70,width,back=1,parts}){
      const start=faces.length, firstSign=g.out.signs.length;
      const silver=['#c3c9c7','#a4aeac','#dde1de'];
      const solid=['#d1d6d2','#afb7b5','#e1e4df'];
      const steel=['#a8b1b2','#8d989a','#c4cecc'];
      const face=(a,y,b,h,d,tone,mat=2,opts)=>facade(g,a,y,b,h,d,tone,mat,opts);
      // Split only the broad faces of the shell. A single back wall sorted by
      // its centre can otherwise overpaint the far machines in oblique Canvas views.
      const volume=(a,y,d,w,h,t,pal=solid,mat=2)=>{
        if(w<.85)return box(g,a,y,d,w,h,t,pal,mat);
        const count=Math.ceil(w/.45);
        for(let i=0;i<count;i++){
          const u=a+w*i/count,v=a+w*(i+1)/count;
          face(u,y,v,y+h,d,pal[0],mat);
          face(u,y,v,y+h,d+t,pal[0],mat);
        }
        for(const u of [a,a+w]){g.yz(y,d,y+h,d+t,u,pal[1]);last(g,mat);}
        plate(g,a,d,a+w,d+t,y+h,pal[2],mat);
        plate(g,a,d,a+w,d+t,y,pal[1],mat);
      };
      const label=(u,y,d,vi,en,w=.92,h=.32)=>{
        g.sign(u,y,d,vi,.206,{bg:'#174174',color:'#fcfbf7',secondary:en,
          width:w,height:h,frontOnly:true,projectPanel:true,depthBias:-.27,yaw:0,maxPx:25,minPx:4});
      };
      const narrowRib=(a,y,b,h,d)=>{
        for(let u=a;u<b;u+=.30)face(u,y,Math.min(b,u+.30),h,d,'#a8b1b2',3);
        for(let u=a+.014,i=0;u<b-.015;u+=.06,i++)
          face(u,y,u+.012,h,d-.005,i%4===0?'#b7bfbd':'#969fa0',3);
      };
      // The deeper back and two wall-width returns hold a real opening in
      // the elevation; a single collider encloses all inset scenery.
      volume(0,.006,depth-.12,width,low-.006,.18,solid);
      volume(0,.002,.0,.18,low,depth,solid);
      volume(width-.18,.002,.0,.18,low,depth,solid);
      volume(.18,2.97,.008,width-.36,low-2.97,depth-.005,solid);
      volume(.18,.007,.027,width-.36,.108,depth-.02,silver,3);
      face(.19,2.948,width-.19,2.979,-.003,'#a6afad',3);
      const fittings=faces.length;
      let end=.18;
      for(const [kind,l,r,count=0] of parts){
        if(l>end+.03){
          volume(end,.115,.015,l-end,2.83,depth-.02,solid);
          narrowRib(end+.009,.139,l-.01,2.944,.007);
        }
        if(kind==='tvm'){
          // Shared high band and repeated faces within one metal recess,
          // instead of a row of standalone appliances on the walking floor.
          volume(l,.119,.27,r-l,2.37,.22,steel,3);
          narrowRib(l+.032,.147,r-.034,2.471,.264);
          for(const u of [l,r-.096])volume(u,.113,.018,.096,2.40,.31,silver,3);
          volume(l,.116,.058,r-l,.27,.29,silver,3);
          volume(l,2.245,.063,r-l,.252,.284,silver,3);
          const stride=(r-l-.28)/count;
          for(let i=0;i<count;i++){
            const a=l+.144+i*stride,b=a+stride-.037;
            const panel=faces.length;
            face(a,.41,b,2.215,.148,'#bdc8cb',3);
            face(a+.022,1.65,b-.022,2.176,.142,'#24466a',2);
            face(a+.052,1.694,b-.052,1.73,.134,'#668d9b',5);
            const c=(a+b)/2, sw=Math.min(.316,(b-a)*.32);
            face(c-sw-.036,1.13,c+sw+.036,1.58,.139,'#263c4a',6);
            face(c-sw,1.168,c+sw,1.545,.132,i%2===0?'#d1e9f2':'#b7d6e4',5);
            face(c-.145,.815,c+.145,.888,.13,'#42545c',6);
            face(c-.104,.573,c+.104,.615,.132,'#717d7d',3);
            // Recess, bezel, glass and slots share the same cabinet.
            for(let j=panel;j<faces.length;j++)faces[j].cpuBias=-.24-(j-panel)*.045;
          }
          label((l+r)/2,2.67,.015,'Máy bán vé','Ticket machines',2.12,.425);
          // Báo Đầu Tư photo 10: a bright map panel above flush machines.
          // This is an abstract graphic, not a copy or a current route map.
          const m=(l+r)/2, half=Math.min(1.45,(r-l)*.32);
          face(m-half,3.13,m+half,3.78,-.012,'#485760',3);
          face(m-half+.044,3.18,m+half-.044,3.73,-.018,'#e1e9ea',5);
          for(let j=0;j<5;j++){
            const y=3.25+j*.079, x=m-half+.15+j*.094;
            face(x,y,m+half-.23-(j%2)*.14,y+.016,-.023,['#4484a2','#849392','#a47d62'][j%3],2);
          }
          // Geometric face positions are original. Bands are local to the
          // bank shown in the photograph; no tactile continuity is inferred.
          for(let j=0;j<7;j++){
            const a=-.20-(j+1)*.48,b=a+.47;
            plate(g,l-.09,a,r+.09,b,.009,j%2?'#a0a5a5':'#d4d6d2',13,{layer:-.94});
          }
        }else{
          const info=kind==='info', y=info?.266:1.04;
          const u=l+.094,v=r-.094;
          volume(l,.117,.017,r-l,y-.113,depth-.023,solid);
          if(y>.35)narrowRib(l+.025,.146,r-.025,y-.012,.009);
          volume(l,2.407,.033,r-l,.311,depth-.045,solid);
          narrowRib(l+.024,2.42,r-.025,2.706,.026);
          for(const x of [l,r-.091])volume(x,y,.041,.091,2.41-y,depth-.065,silver,3);
          // UTH #126/#129: suggest a lit room, desk and reflections in the
          // glazing. Everything stays inside the closed, shallow service bay.
          const mid=(u+v)*.5;
          for(const a of [u,mid]){
            const b=a+(v-u)*.5;
            face(a,y+.017,b,2.384,.23,'#e3e4d9',5,{cpuBias:-.12});
            face(a,y+.017,b,1.31,.21,'#829091',2,{cpuBias:-.18});
            face(a,2.22,b,2.31,.20,'#fffdf0',5,{cpuBias:-.24});
            face(a,1.30,b,1.35,.19,'#48585d',3,{cpuBias:-.25});
            face(a+.07,1.35,a+.34,1.55,.17,'#32414a',6,{cpuBias:-.38});
            face(a+.43,1.35,a+.54,1.54,.17,'#faf8ee',5,{cpuBias:-.38});
            face(a,y+.017,b,2.384,.13,'#87b2c34d',4,{cpuBias:-.42});
            poly(g,[[a,1.61,.12],[b,1.95,.12],[b,2.09,.12],[a,1.75,.12]],
              '#f4ffff36',4,{cpuBias:-.45});
          }
          for(const x of info?[u+.016,mid,v-.018]:[u+.016,v-.018])
            face(x,y+.027,x+.033,2.401,.099,'#dae1dc',3,{cpuBias:-.56});
          if(info)for(const x of [mid-.065,mid+.065])
            face(x,.87,x+.023,1.26,.08,'#384447',3,{cpuBias:-.59});
          if(!info){
            volume(l+.068,1.01,.005,r-l-.14,.077,.30,steel,3);
            face((u+v)/2-.22,1.081,(u+v)/2+.22,1.182,.116,'#394c54',6);
          }
          label((l+r)/2,2.586,.009,info?'Thông tin':'Quầy vé',info?'Information':'Ticket counter',
            Math.min(1.7,r-l-.12),.36);
        }
        end=r;
      }
      if(end<width-.20){
        volume(end,.115,.011,width-.18-end,2.83,depth-.02,solid);
        narrowRib(end+.007,.141,width-.194,2.945,.005);
      }
      // The rear solid ties each integrated bay to the existing wall-scale
      // hall elements without narrowing or closing the outer public aisles.
      const place=([u,y,v])=>[x+back*u,y,z+back*v];
      for(let i=start;i<faces.length;i++){
        faces[i].p=faces[i].p.map(place);
        // From inside Gate 2 the entire shop interior is behind the rear wall.
        if(back===-1 && i>=fittings)faces[i].cpuMinZ=z;
      }
      for(const sign of g.out.signs.slice(firstSign)){
        [sign.x,sign.y,sign.z]=place([sign.x,sign.y,sign.z]);
        if(back===-1)sign.yaw=Math.PI;
      }
      const a=place([-.14,0,-.16]),b=place([width+.14,0,depth+.22]);
      obstacles.push({minX:Math.min(a[0],b[0]),maxX:Math.max(a[0],b[0]),
        minZ:Math.min(a[2],b[2]),maxZ:Math.max(a[2],b[2])});
    }
    // Gate 1's ticket and information bays stand in the gate line itself, east of the
    // gates and facing the north corridor (B1F plan; MetroVN/UTH photos 126, 129, 214).
    const westCounter={x:-8.6,z:boundaryZ+.39,depth:1.1,width:4.6,parts:[
      ['ticket',.3,2.35],['info',2.48,4.34]
    ]};
    quarterTurn(()=>publicFrontage(westCounter));
    // Gate 1's ticket machines stand in the same line west of the gates, facing the north
    // corridor: the MetroVN/UTH pins put them there, and its routed photo 246 turns right
    // off the corridor to reach them before the gates. An earlier revision set them in the west hall.
    quarterTurn(()=>publicFrontage({x:4.3,z:boundaryZ+.39,depth:.75,width:3.2,parts:[['tvm',.2,3.0,4]]}));
    // Gate 2's information and ticket frontage is on the south (Exit 5/6) side
    // of the gate line: the MetroVN/UTH B1F zoning plan draws the station office
    // there, and its verified photos show the counters left of the gates from outside.
    publicFrontage({...eastCounter,parts:[
      ['tvm',.28,3.44,3],['ticket',3.58,5.55],['info',5.69,7.63]
    ]});
    // Both fare-adjustment machines face the paid concourse. The two gate
    // frames use opposite local normals.
    function machine(x,z,reverse){
      const w=.78,h=1.94,d=.62,start=faces.length;
      const place=([X,Y,Z])=>reverse?[2*x+w-X,Y,2*z+d-Z]:[X,Y,Z];
      box(g,x,.01,z,w,h,d,['#888f8e','#64767a','#c5cbc6'],3);
      facade(g,x+.037,.24,x+w-.037,h-.06,z-.005,'#7d939c',3);
      facade(g,x+.087,.99,x+w-.087,1.52,z-.009,'#1f3647',6);
      facade(g,x+.123,1.026,x+w-.123,1.475,z-.014,'#bddae1',5);
      facade(g,x+.19,.68,x+w-.19,.77,z-.016,'#3d4e55',7);
      for(let i=start;i<faces.length;i++)faces[i].p=faces[i].p.map(place);
      g.sign(...place([x+w*.5,1.77,z-.025]),'Điều chỉnh giá vé',.16,{bg:'#183360',color:'#f1f1e8',
        secondary:'Fare adjustment',width:.75,height:.22,projectPanel:true,frontOnly:true,
        yaw:reverse?Math.PI:0,maxPx:15,minPx:3});
      obstacles.push({minX:x-.17,maxX:x+w+.17,minZ:z-.17,maxZ:z+d+.17});
    }
    quarterTurn(()=>machine(3.34,boundaryZ+.08,true));
    // UTH POI 92 is inside the fare line, on the reverse of the public office.
    const rearZ=eastCounter.z-eastCounter.depth-.06;
    const adjustX=eastCounter.x-6.0;
    machine(adjustX-.39,rearZ-.62,false);
    g.sign(adjustX,2.39,rearZ-.02,'Điều chỉnh giá vé 2',.18,{
      bg:'#174174',secondary:'Fare adjustment',width:1.86,height:.38,
      projectPanel:true,frontOnly:true,yaw:0,maxPx:22,minPx:3,depthBias:-.17});
    for(let x=eastCounter.x-eastCounter.width+.04;x<eastCounter.x;x+=1.12)
      facade(g,x,.045,Math.min(x+1.10,eastCounter.x),2.13,rearZ-.01,'#adb6b4',2);
    // Local public decision cue, mounted beside the existing branch,
    // separate from fares and not an arrow or surveyed directory.
    const decisionX=left+.044, decisionZ=-4.01;
    g.yz(1.15,decisionZ-.51,2.83,decisionZ+.51,decisionX,'#9fa9a9');last(g,3);
    g.yz(1.19,decisionZ-.47,2.79,decisionZ+.47,decisionX+.009,'#ecd355');last(g,5);
    g.yz(1.29,decisionZ-.39,2.26,decisionZ+.39,decisionX+.018,'#edecdf');last(g,2);
    for(const [i,width] of [.46,.32,.53,.38].entries()){
      const h=1.99-i*.158;
      g.yz(h,decisionZ-.27,h+.018,decisionZ-.27+width,decisionX+.025,'#a6a99d');last(g,3);
    }
    g.sign(decisionX+.027,2.535,decisionZ,'Lối ra',.25,{bg:'#ecd355',color:'#202727',
      secondary:'Exits',width:.77,height:.47,yaw:-Math.PI/2,frontOnly:true,maxPx:22});
    // A traveler photo documents a public directory. It is not a wall
    // across the open view. Keep its original safety footprint represented
    // by a low thin rail, and a modest freestanding insert to one side.
    // The abstract graphic carries no station plan, arrows or text.
    const boardZ=bank2z+10.08,boardX=.48;
    obstacles.push({minX:boardX-3.31,maxX:boardX+3.31,minZ:boardZ-.17,maxZ:boardZ+.48});
    rail(boardX-3.16,boardZ,boardX+3.16,boardZ,.96);
    // Abstract information panels mounted on the existing barrier.
    for(const [i,accent] of ['#367ba8','#319e95','#42689a'].entries()){
      const x=boardX-2.97+i*1.25,z=boardZ+.12;
      box(g,x+.53,.88,z,.084,.63,.06,['#707877','#858f8d','#cacec8'],3);
      box(g,x,1.17,z,1.16,.82,.09,['#263636','#4d615f','#718181'],3);
      for(const side of [-1,1]){
        const front=z+.045+side*.05;
        facade(g,x+.05,1.22,x+1.11,1.94,front,'#e6f4f6',5);
        facade(g,x+.05,1.75,x+1.11,1.94,front+side*.005,accent,5);
        facade(g,x+.11,1.29,x+.5,1.68,front+side*.005,i===1?'#e7b65c':'#7accc6',5);
        for(let j=0;j<3;j++)
          facade(g,x+.55,1.58-j*.115,x+1.04-j*.055,1.63-j*.115,front+side*.005,accent,5);
      }
    }
    const bx=boardX+1.66;
    for(const x of [bx-.64,bx+.59])
      box(g,x,.032,boardZ-.028,.063,1.77,.115,['#a8afad','#797f7c','#d4d6ce'],3);
    box(g,bx-.70,1.01,boardZ-.035,1.40,.84,.08,['#9da4a1','#757f7e','#d3d5ce'],3);
    facade(g,bx-.648,1.06,bx+.647,1.8,boardZ-.043,'#e5e5dc',5);
    facade(g,bx-.648,1.692,bx+.647,1.8,boardZ-.049,'#a7a99d',3);
    facade(g,bx-.61,1.105,bx+.61,1.16,boardZ-.050,'#a1a99e',3);
    quarterTurn(()=>g.sign(-1.93,2.98,boundaryZ+1.46,'Lối ra 1, 2, 3',.215,{bg:'#edd247',color:'#192324',secondary:'Ground Floor Exit 1, 2, 3',width:1.86,height:.46,yaw:Math.PI,frontOnly:true,maxPx:17}));
    // The west public hall is L-shaped on the MetroVN/UTH B1F plan: staff and plant
    // rooms fill its south-west corner, leaving a strip in front of the Exit 1
    // stair foot and a passage south beside the paid area. Lift EV1 is set in the
    // north face of that block, across the strip from the stair foot and so on the
    // left of a walker coming from Gate 1 (plan grid 6-7; photos 245, 99).
    // Form follows the station's glass-and-stainless lifts; dimensions are illustrative.
    {
      const {x,z:zm,callZ,shaft:{minZ:z0,maxZ:z1}}=ev1;
      const wallFace=(y,a,Y,b,d,tone,mat=3,cpuAnchor)=>{
        g.yz(y,a,Y,b,x-d,tone);
        last(g,mat,{cpuAnchor,cpuBias:d>0?-.05-d*3:0});
      };
      // Wall bays stop either side of the lift surround, so the painter-ordered
      // fallback renderer never draws a wall bay over the doors or the cabinet.
      // Sort the backing wall with the suspended sign. At steep angles
      // the wall's low centroid would otherwise cover one end of the box.
      const boardHeight=.40,boardTop=bayCeiling-.20;
      const boardFace=[x-.74,boardTop-boardHeight/2,near-1.482];
      const pierSide=.70,shelfStart=ev1.pierZ+pierSide/2;
      const bays=3,bayWidth=.54,shelfEnd=shelfStart+bays*bayWidth;
      for(const [a,b,step] of [[z1+.12,shelfStart,.48],[shelfEnd,near,.48],[near,westBlock.z,2.25]]){
        for(let z=a;z<b-.01;z+=step){
          const zz=Math.min(b,z+step);
          wallFace(.125,z,bayCeiling,zz,0,'#cfc9bd',2,a===shelfEnd?boardFace:undefined);
          if(z>=near){
            // Only the upper strip can project behind the dropped ceiling.
            // Paint it after the hall soffit but before the EV1 tiles.
            g.yz(bayCeiling,z,low,zz,x,'#cfc9bd');
            last(g,2,{cpuLayer:-.32});
          }
          wallFace(0,z,.125,zz,0,'#737f7b');
        }
      }
      for(let u=x;u<right-.01;u+=2.25){
        const uu=Math.min(right,u+2.25);
        facade(g,u,.125,uu,low,westBlock.z,'#cfc9bd',2);
        facade(g,u,0,uu,.125,westBlock.z,'#737f7b',3);
      }
      // A real opening in the cladding, with two recessed steel leaves.
      // Keep the threshold on the existing EV1 plan anchor.
      const jamb=.62,head=2.24,recess=.145;
      const cladding=(a,b,bottom=0,cpuAnchor)=>{
        wallFace(bottom||.10,a,bayCeiling,b,0,'#aab3b1',3,cpuAnchor);
        if(!bottom)wallFace(0,a,.10,b,0,'#737d7c');
      };
      // A tall backing panel sorts in front of its fittings when looking
      // down the wall in Canvas. Sort each fitting and its own backing
      // from the same point, then order the surfaces by their stand-off.
      const cabinetZ=westBay.z+.075,cabinetEnd=cabinetZ+.44,noticeEnd=cabinetEnd+.49;
      const cabinetAnchor=[x,1,(cabinetZ+cabinetEnd)/2],noticeAnchor=[x,1.45,(cabinetEnd+noticeEnd)/2];
      const exitZ=z0+.02,exitWidth=.36;
      const callAnchor=[x,1.25,callZ],exitAnchor=[x,1.335,exitZ];
      const headAnchor=[x,head,zm],leftAnchor=[x,1.25,(zm+jamb+z1+.12)/2];
      const split=callZ-.12;
      cladding(westBay.z,cabinetEnd,0,cabinetAnchor);
      cladding(cabinetEnd,noticeEnd,0,noticeAnchor);
      cladding(noticeEnd,split,0,exitAnchor);
      cladding(split,zm-jamb,0,callAnchor);
      cladding(zm-jamb,zm+jamb,head,headAnchor);
      cladding(zm+jamb,z1+.12,0,leftAnchor);
      // Five equal panels from the corner to the right jamb (photo 99).
      // Sort joints with their own backing, behind all surface fixtures.
      for(let i=1;i<5;i++){
        const z=lerp(westBay.z,zm-jamb,i/5);
        const anchor=z<cabinetEnd?cabinetAnchor:z<noticeEnd?noticeAnchor:z<split?exitAnchor:callAnchor;
        wallFace(.1,z-.005,bayCeiling,z+.005,.005,'#858f8d',3,anchor);
      }
      wallFace(.1,z1-.005,bayCeiling,z1+.005,.005,'#858f8d',3,leftAnchor);
      // Photo 99: two white labels to the left of the frame. Indicate
      // their colored headings and print without reproducing contact data.
      for(const [a,b,top,ink] of [[zm+.71,zm+.89,1.68,'#864841'],[zm+.92,zm+1.13,1.61,'#2c5079']]){
        wallFace(1.35,a,top,b,.012,'#f5f5ee',2,leftAnchor);
        wallFace(top-.063,a+.018,top-.033,b-.018,.018,ink,2,leftAnchor);
        for(let y=1.39;y<top-.08;y+=.046)
          wallFace(y,a+.023,y+.012,b-.023,.018,'#788582',2,leftAnchor);
      }
      for(const side of [-1,1]){
        const edge=zm+side*jamb;
        facade(g,x,0,x+recess,head,edge,side<0?'#59605e':'#717873',3,
          {cpuVisible:view=>(view.z-edge)*side<0});
        wallFace(.03,Math.min(edge,edge+side*.038),head+.04,Math.max(edge,edge+side*.038),
          .009,'#646e6d',3,side<0?callAnchor:leftAnchor);
      }
      plate(g,x,zm-jamb,x+recess,zm+jamb,head,'#424947',3);
      plate(g,x-.035,zm-jamb,x+recess,zm+jamb,.03,'#7b8280',3);
      wallFace(head,zm-jamb,head+.04,zm+jamb,.009,'#646e6d',3,headAnchor);
      // Split at the windows and seam so the fallback never paints a
      // whole leaf over a window, even at a glancing angle.
      for(const side of [-1,1]){
        const strip=(a,b,Y0,Y1,tone)=>{
          const l=zm+side*a,r=zm+side*b;
          wallFace(Y0,Math.min(l,r),Y1,Math.max(l,r),-recess,tone);
        };
        strip(0,.012,.03,head,'#303a3d');
        const steel=side<0?'#888e89':'#949991';
        strip(.012,.145,.03,head,steel);
        strip(.145,.355,.03,1.07,steel);
        strip(.145,.355,1.07,1.78,'#273436');
        strip(.145,.355,1.78,head,steel);
        strip(.355,jamb,.03,head,steel);
      }
      // The call panel and the tactile stop use the same centreline.
      wallFace(.84,callZ-.083,1.66,callZ+.083,.021,'#717a7b',3,callAnchor);
      wallFace(.87,callZ-.066,1.63,callZ+.066,.027,'#b9c2be',3,callAnchor);
      wallFace(1.41,callZ-.06,1.62,callZ+.06,.034,'#39464a',3,callAnchor);
      // Photo 99 and MK24 at 01:42: two call heights, with the blue
      // wheelchair symbol between them. The display is a static B1 view.
      for(const y of [1.00,1.30]){
        for(const [radius,depth,tone] of [[.041,.036,'#273435'],[.031,.041,'#eceddf']]){
          poly(g,Array.from({length:16},(_,i)=>[x-depth,y+radius*Math.cos(i*TAU/16),callZ+radius*Math.sin(i*TAU/16)]),
            tone,3,{cpuAnchor:callAnchor,cpuBias:-.05-depth*3});
        }
      }
      const callSign={yaw:Math.PI/2,frontOnly:true,projectPanel:true,squareTexture:true,
        cpuAnchor:callAnchor,depthBias:-.18,minPx:0};
      g.sign(x-.04,1.515,callZ,'↑B1',.048,{...callSign,bg:'#293235',color:'#ffc36e',width:.116,height:.08});
      g.sign(x-.04,1.15,callZ,'Xe lăn',.04,{...callSign,panel:'wheelchair',bg:'#2169a1',width:.087,height:.087});
      g.sign(x-.025,1.795,callZ,'Ưu tiên',.05,{...callSign,panel:'lift-priority',bg:'#f0f1e9',width:.204,height:.25});
      g.sign(x-.04,1.335,exitZ,'Lối ra',.085,{color:'#25261c',secondary:'Exit',bg:'#ecce43',
        width:exitWidth,height:.77,yaw:Math.PI/2,frontOnly:true,panel:'lift-exit',projectPanel:true,cpuAnchor:exitAnchor,depthBias:-.17});
      // Photo 99: two red compartments close to the corner and separate
      // orange notices. The small print is represented by bands only.
      {
        const panel=(y,a,Y,b,d,color)=>wallFace(y,cabinetZ+a,Y,cabinetZ+b,d,color,3,cabinetAnchor);
        panel(.10,0,1.85,.44,.022,'#761f24');
        panel(.12,.015,1.43,.425,.03,'#b5352c');
        panel(1.45,.015,1.83,.425,.03,'#bc3832');
        panel(.67,.367,.81,.385,.048,'#c5c6bd');
        panel(1.56,.105,1.72,.192,.04,'#742328');
        panel(1.61,.13,1.69,.167,.05,'#dbb99a');
        panel(1.74,.09,1.76,.235,.04,'#ede1cf');
        const note=(y,a,Y,b,d,color)=>wallFace(y,cabinetEnd+a,Y,cabinetEnd+b,d,color,2,noticeAnchor);
        // Cluster the notices against the cabinet, leaving bare cladding
        // between the orange pair and the yellow lift exit sign (#99).
        for(const a of [.025,.175]){
          note(1.42,a,1.85,a+.13,.012,'#b8502c');
          for(const y of [1.49,1.56,1.63,1.76])note(y,a+.015,y+.012,a+.115,.018,'#e4a067');
        }
        note(1.05,.032,1.36,.255,.012,'#e4e3dc');
        note(1.29,.05,1.30,.237,.018,'#97352b');
      }
      // A stone-clad pier stands out from the wall on the hall side of the doors (B1F plan, photo 99).
      {
        const pz=ev1.pierZ-pierSide/2;
        const front=x-pierSide;
        const pierCourse=(y,top,row)=>{
          const tone=row===0?'#b8b2a8':row%2?'#d3cdc1':'#d7d0c6';
          for(const z of [pz,shelfStart])
            facade(g,front,y,x,top,z,tone,2,{cpuVisible:v=>z===pz?v.z<pz:v.z>shelfStart});
          g.yz(y,pz,top,shelfStart,front,row===0?'#ada89f':row%2?'#c6c0b4':'#c9c3b8');
          last(g,2,{cpuVisible:v=>v.x<front});
        };
        pierCourse(0,.125,1);
        stoneCourses(pierCourse);
        obstacles.push({minX:x-pierSide-.17,maxX:x,minZ:pz-.17,maxZ:shelfStart+.17});
      }
      // Photo 245 and B1F: shallow open bays on the hall side of the pier.
      // Keep their front edge inside the existing .23 wall clearance.
      for(let i=0;i<bays;i++){
        const a=shelfStart+i*bayWidth,b=a+bayWidth,front=x-.17;
        // Sort the whole unit at the wall so trim cannot paint over the
        // nearer stone pier when looking back towards the hall.
        const cpuAnchor=[x,1.64,(a+b)/2];
        const trim=(y,l,Y,r)=>{
          g.yz(y,l,Y,r,front,'#e4e1d7');
          last(g,2,{cpuAnchor,cpuBias:-.08});
        };
        wallFace(0,a,.125,b,0,'#737f7b');
        wallFace(.125,a,.72,b,0,'#aaa9a1');
        wallFace(.72,a,2.63,b,0,'#918f85',2,cpuAnchor);
        wallFace(2.63,a,bayCeiling,b,0,'#cfc9bd',2);
        plate(g,front,a,x,b,.72,'#89877f',2,{cpuAnchor,cpuBias:-.04});
        plate(g,front,a,x,b,2.63,'#d2cdc1',2,{cpuAnchor,cpuBias:-.04});
        for(const [y,Y] of [[.755,.99],[1.025,2.595]]){
          for(const z of [a+.018,b-.018])
            facade(g,front,y,x,Y,z,'#b4b1a6',2,{cpuAnchor,cpuBias:-.04});
          for(const h of [y,Y])plate(g,front,a+.018,x,b-.018,h,h===y?'#d2cdc1':'#89877f',2,{cpuAnchor,cpuBias:-.05});
          for(const z of [a,b-.018])trim(y,z,Y,z+.018);
        }
        for(const h of [.72,.99,2.595])trim(h,a,h+.035,b);
        if(i===bays-1)facade(g,front,.72,x,2.63,b,'#c4c0b3',2,{cpuVisible:view=>view.z>b});
      }
      // Solid housing seen from inside the bay. Only the approach face
      // carries an arrow. The hangers enter the top of the housing.
      {
        const yaw=Math.PI-.55,width=1.40,height=boardHeight,depth=.075;
        const top=boardTop,face=boardFace;
        const offset=depth/2+.005;
        const at=(u,y)=>[face[0]+u*Math.cos(yaw)+offset*Math.sin(yaw),y,
          face[2]-u*Math.sin(yaw)+offset*Math.cos(yaw)];
        const housing=faces.length;
        rod(g,at(-width/2,top),at(width/2,top),depth,height,['#37434b','#334855','#455760']);
        for(const u of [-.45,.45]){
          const [a,,b]=at(u,top);
          box(g,a-.012,top,b-.012,.024,bayCeiling-top,.024,['#535b60','#747c7e','#949b99'],3);
        }
        // Keep box, hangers and decal ahead of the wall as one group.
        // Retain a small depth difference to order its front, back and ends.
        for(const f of faces.slice(housing)){
          f.cpuAnchor=vec(face,avg(f.p),.06);
          f.cpuBias=-.42;
        }
        g.sign(...face,'← Thang máy',.18,{panel:'lift-direction',secondary:'Elevator',bg:'#ecce43',color:'#25261c',
          width,height,yaw,projectPanel:true,depthBias:-.48,frontOnly:true,maxPx:16,minPx:2});
      }
      // Photo 99: a dark mat under the leaves, a separate stop at the call panel.
      plate(g,x-.62,zm-.51,x-.03,zm+.51,.012,'#454846',2,{layer:-.55});
      // The crossbar of the T runs along the wall. It stops short of
      // the mat and shares its centreline with the approach strip.
      const padX=x-.67,padDepth=.30,padWidth=.56;
      tactile([tactileX+.30,.013,callZ],[padX-padDepth/2,.013,callZ]);
      plate(g,padX-padDepth/2,callZ-padWidth/2,padX+padDepth/2,callZ+padWidth/2,.013,'#d9b347',7,{layer:-.55});
      for(let i=-1;i<=1;i++)for(let j=-2;j<=2;j++){
        const u=padX+i*padDepth/3,v=callZ+j*padWidth/5;
        plate(g,u-.025,v-.025,u+.025,v+.025,.017,'#f3ce6c',7,{layer:-.53});
      }
    }
    // Yellow tactile guidance: from the corridor past Fare Gate 1 (photos 411, 348) the
    // line crosses to the south side of the directory column, runs on into the bay to
    // the lift, and a branch turns along the stair foot to the fixed flight
    // (photos 245, 95, 99). Where it crosses over between the two is not photographed
    // and is illustrative.
    // It carries on east past the gate, where a warning pad marks the junction
    // and a spur turns in to the gate bank (photos 246, 309, 402).
    {
      const zj=gateZ, zb=westBlock.z+1.9, zs=zb-4.3, zw=ev1.callZ, w=.14;
      // End each short spur in front of its actual window (#126, #129).
      const serviceStops=westCounter.parts.map(([,a,b])=>gateZ-westCounter.x-(a+b)/2);
      plate(g,exit1X-w,zb,exit1X+w,Math.max(...serviceStops),.011,'#d4ae45',7);
      for(const z of serviceStops){
        const end=-paidEdgeX-.41;
        tactile([exit1X,.013,z],[end,.013,z]);
        for(const [x,w,h] of [[exit1X,.25,.25],[end,.17,.39]])
          plate(g,x-w,z-h,x+w,z+h,.019,'#e6bf58',7,{layer:-.52});
      }
      poly(g,[[exit1X-w,.0112,zb+.02],[exit1X+w,.0112,zb+.02],[tactileX+w,.0112,zs-.02],[tactileX-w,.0112,zs-.02]],'#d4ae45',7);
      plate(g,tactileX-.30,zw-.30,tactileX+.30,zw+.30,.013,'#d9b347',7);
      // Branch to the fixed flight's warning strip: it runs along the stair foot from the
      // lift line, across the open floor beside the flight (photos 245, 95).
      {
        // Stay on the hall side of the kerb. Turn toward the warning
        // strip only opposite the middle of the fixed flight.
        const turn=(u,d,y=.013)=>stairEnd([left+.95+d,y,mouths[0].a+exit1Span/2-.77-u]);
        const [ex,,ez]=turn(0,0), bz=ez-(tactileX-ex)*skS/skC, n=w/skC;
        plate(g,tactileX-.30,bz-.36,tactileX+.30,bz+.36,.013,'#d9b347',7);
        // Reach the stair junction first, then turn at the separate EV1 pad.
        plate(g,tactileX-w,bz+.36,tactileX+w,zs,.011,'#d4ae45',7);
        tactile([tactileX,.013,bz-.36],[tactileX,.013,zw+.30]);
        poly(g,[[tactileX-.30,.0112,bz+n+.30*skS/skC],[tactileX-.30,.0112,bz-n+.30*skS/skC],turn(.26,-w,.0112),turn(.26,w,.0112)],'#d4ae45',7);
        poly(g,[turn(-.26,-.26),turn(.26,-.26),turn(.26,.26),turn(-.26,.26)],'#d9b347',7,{layer:-.55});
        tactile(turn(0,-.26),turn(0,-1.41));
      }
      plate(g,exit1X-.30,zj-.30,exit1X+.30,zj+.30,.013,'#d9b347',7);
      plate(g,exit1X+.30,zj-.14,-paidEdgeX-1.44,zj+.14,.011,'#d4ae45',7);
      // Blue boards hang across the corridor either side of the gate, each read
      // only on the approach to it: Line 1 from the Exit 1 side, Line 1 and
      // Information from the east (photos 246, 309). Wording and spacing are
      // illustrative; the backs are blank so no arrow points past the gate.
      const mid=(left-paidEdgeX)*.5, blue={top:low,span:1.3,bg:'#0f6fc4',color:'#f6f8f4',width:2.5,height:.46,frontOnly:true,minPx:2,maxPx:19};
      const blank={bg:'#8d9396',width:2.5,height:.46,frontOnly:true,minPx:0};
      overheadSign(g,mid,2.78,zj-3.4,'L1 Tuyến 1 →',.20,'Line 1 · Cửa 1',{...blue,yaw:0});
      g.sign(mid,2.78,zj-3.4+.012,'\u00a0',.20,{...blank,yaw:Math.PI});
      // Looking west, a smaller information blade precedes the line arrow (#309).
      for(const [x,z,width,text,sub] of [
        [mid,zj+2.4,2.5,'← L1 Tuyến 1','Line 1 · Cửa 1'],
        [mid+1.02,zj+6.5,1.88,'?  Thông tin','Information']
      ]){
        overheadSign(g,x,2.78,z,text,.20,sub,{...blue,width,projectPanel:true,yaw:Math.PI});
        g.sign(x,2.78,z-.024,'\u00a0',.20,{...blank,width,projectPanel:true,yaw:0});
      }
    }
    quarterTurn(()=>plate(g,gateX-.60,boundaryZ-1.05,gateX+.60,boundaryZ-.62,.013,'#d9b347',7));
    // Public-hall conveniences against the north wall (MetroVN/UTH station data and
    // photos 108, 134, 141): drink vending machines just east of Exit 1 and opposite Fare
    // Gate 1, and a glazed ATM booth in the north-east hall by Exits 2 and 3.
    {
      const x=left+.05;
      const front=(y,a,Y,b,d,tone,mat=3)=>{g.yz(y,a,Y,b,x+d,tone);last(g,mat);};
      const vending=(z,tones,glass)=>{
        const w=.92,d=.74,h=1.9;
        box(g,x,.01,z,d,h,w,tones,3);
        for(const [y,a,Y,b,tone,mat] of [[.62,z+.07,h-.12,z+w-.30,glass,5],[.62,z+w-.25,1.42,z+w-.07,'#27343a',6],[.16,z+.12,.44,z+w-.12,'#20292c',6]]){
          g.yz(y,a,Y,b,x+d+.006,tone);last(g,mat,{depthBias:-.45});
        }
      };
      const drinks=(z,third=false)=>{
        // Photo 108: a red machine, then a round column at the wall, then the blue and green ones.
        if(third){
          vending(z-1.85,['#c0392f','#9c2d25','#d65a50'],'#ecd9d2');
          const n=faces.length;standingColumn(x+.40,z-.46,.36,true);
          for(let j=n;j<faces.length;j++)faces[j].mat=3;
          obstacles.push({minX:left,maxX:x+.74+.17,minZ:z-2.02,maxZ:z});
        }
        vending(z,['#2f6fb5','#255a94','#4a86c6'],'#cfe3ea');
        vending(z+1.0,['#1f9a80','#187a66','#3cb39a'],'#d7ebe2');
        g.sign(x+.80,2.16,z+.96,'Máy bán nước',.15,{bg:'#f2f1e8',color:'#1c2526',secondary:'Drinks',
          width:1.3,height:.32,yaw:-Math.PI/2,frontOnly:true,maxPx:13,minPx:3});
        obstacles.push({minX:left,maxX:x+.74+.17,minZ:z-.17,maxZ:z+1.92+.17});
        contact.push([x+.37,z+.96,.5,1.0]);
      };
      drinks(-21.0,true);
      drinks(gateZ+2.6);
      // Waiting seats and a litter bin against the same wall, between Exit 1 and
      // Fare Gate 1 (photos 246, 309, 402).
      const seats=z=>{
        const w=2.3,d=.56;
        box(g,x+.02,.40,z,d,.06,w,['#8d9698','#737c7e','#a5adae'],3);
        box(g,x+.02,.46,z,.07,.44,w,['#8d9698','#737c7e','#a5adae'],3);
        for(let i=1;i<4;i++)front(.47,z+i*w/4-.012,.88,z+i*w/4+.012,.095,'#5d6668',3);
        for(const leg of [z+.18,z+w-.24])box(g,x+.20,.01,leg,.22,.39,.06,['#59625f','#4a5350','#6c7572'],3);
        box(g,x+.02,.01,z+w+.30,.40,.78,.40,['#aeb5b3','#8f9795','#c6cbc9'],3);
        obstacles.push({minX:left,maxX:x+d+.17,minZ:z-.17,maxZ:z+w+.70+.17});
        contact.push([x+.30,z+w*.5,.4,w*.5]);
      };
      seats(-15.4);
      seats(gateZ-7.4);
      const az0=passage.center-passage.half-3.15, az1=az0+1.9, ad=1.5, amid=(az0+az1)*.5;
      box(g,x,0,az0,ad,.12,az1-az0,['#b9c0bd','#9aa3a0','#d2d6d1'],3);
      box(g,x,2.3,az0,ad,.5,az1-az0,['#1d4f9c','#173f7d','#2c62b3'],2);
      box(g,x+.04,.12,amid-.33,.5,1.7,.66,['#d9dedc','#b4bcba','#e8ebe7'],3);
      front(1.02,amid-.2,1.42,amid+.2,.546,'#27414f',6);
      for(const z of [az0,az1])
        poly(g,[[x,.12,z],[x+ad,.12,z],[x+ad,2.3,z],[x,2.3,z]],'#8fb4be55',4);
      front(.12,az0,2.3,az0+.55,ad,'#8fb4be55',4);
      front(.12,az1-.55,2.3,az1,ad,'#8fb4be55',4);
      g.sign(x+ad+.02,2.55,amid,'ATM',.2,{bg:'#1d4f9c',color:'#f4f6f0',secondary:'Rút tiền · Cash',
        width:1.5,height:.4,yaw:-Math.PI/2,frontOnly:true,maxPx:16,minPx:3});
      obstacles.push({minX:left,maxX:x+ad+.17,minZ:az0-.17,maxZ:az1+.17});
      contact.push([x+ad*.5,amid,ad*.5,1.0]);
    }
    // Restroom (WC) frontage inside the paid concourse beside Fare Gate 2: the MetroVN/UTH
    // data and plan put the accessible and men's/women's rooms on the paid side, not in the public hall.
    {
      // Keep the doors in the clear bay between the round column and
      // the back of the ticket office. Leave a reveal at either end.
      const wz1=rearZ-.29, wz0=wz1-3.72, wx=paidEdgeX-.14;
      box(g,wx,0,wz0,.5,2.5,wz1-wz0,['#c2c7c0','#aab0aa','#d3d7d0'],2);
      for(const z of [wz0+.92,wz1-.92]){
        g.yz(.04,z-.69,2.29,z+.69,wx-.02,'#526267');last(g,3,{cpuBias:-.23});
        g.yz(.04,z-.63,2.23,z+.63,wx-.03,'#899897');last(g,3,{cpuBias:-.29});
        g.yz(.84,z+.42,1.14,z+.46,wx-.04,'#e6e5dc');last(g,3,{cpuBias:-.56});
      }
      g.sign(wx-.05,2.74,(wz0+wz1)*.5,'Nhà vệ sinh · WC',.21,{bg:'#1b457d',color:'#f4f6f0',secondary:'Restroom',width:2.35,height:.44,projectPanel:true,yaw:Math.PI/2,frontOnly:true,maxPx:17});
      obstacles.push({minX:wx-.12,maxX:wx+.62,minZ:wz0-.12,maxZ:wz1+.12});
    }
    // Paired yellow + blue HURC overhead corridor sign along the west public concourse (per baodautu-corridor.jpg).
    overheadSign(g,-7.6,2.78,-11.0,'← Lối ra 1 · Công viên 23/9',.20,'Exit 1 · 23/9 Park',{top:low,span:1.4,
      bg:'#edd247',color:'#1b2220',width:2.85,height:.46,maxPx:18,yaw:-Math.PI*.35,projectPanel:true});
    overheadSign(g,-5.3,2.78,-11.2,'↑ L1 Tuyến 1',.20,'Line 1 · Cổng soát vé 1',{top:low,span:.95,
      bg:'#14438e',color:'#f6f8f4',width:1.95,height:.46,maxPx:18,yaw:-Math.PI*.35,projectPanel:true});
    // Overhead wayfinding cue in the east public gallery pointing toward Exits 2, 3 and 6.
    overheadSign(g,-6.87,2.82,bank2z+3.95,'← Lối ra 2, 3 · Chợ Bến Thành',.20,'Exit 2, 3 · Lối ra 6 → Hàm Nghi',{top:low,span:1.5,
      bg:'#edd247',color:'#1b2220',width:3.25,height:.48,maxPx:18,minPx:3.5,yaw:-Math.PI*.12,frontOnly:true,projectPanel:true});
    // Blank back, so the Gate 2 view does not show bare hangers or a reversed arrow.
    g.sign(-6.87,2.82,bank2z+3.95,'\u00a0',.20,{bg:'#8d9396',width:3.25,height:.48,yaw:Math.PI*.88,frontOnly:true,projectPanel:true,minPx:0});

    // One scenic island under B1, not two miniature independent wells.
    // The playable scene reuses the stair and EV2 in its own coordinate frame.
    const vistaFirst=g.out.faces.length;
    window.MetroStationB2Slice?.(g,{x:liftMidX,y:platformY,z:-9.12,
      minZ:Math.min(westPit.minZ,stairFoot(westPit))-6.50,maxZ:stairPit.maxZ+5.75,
      decks:[stairFoot(westPit)+flights.west.direction*1.7,beamZ],columns,
      eastMinZ:stairPit.minZ});
    const hasB2Vista=g.out.faces.length>vistaFirst;
    if(hasB2Vista){
      g.out.b2Apertures=floorCuts.map(({minX,maxX,minZ,maxZ})=>
        [[minX,0,minZ],[maxX,0,minZ],[maxX,0,maxZ],[minX,0,maxZ]]);
      g.out.b2Layout={...layout,liftBayColumnZ,gate1Z:paidGate.z,gate2Z:bank2z};
      for(const face of g.out.faces.slice(vistaFirst)){
        face.b2Vista=true;
        face.cpuLayer=face.b2SlicePart==='backing'?-4.2:face.b2SlicePart==='deck'?-4.1:
          ['column','fixture'].includes(face.b2SlicePart)?-3.7:face.b2SlicePart==='beam'?-3.6:-4;
      }
    }
    // Reuse the physical bank and lift in the playable scene. Do not copy
    // B1-only slab clipping or Canvas paint layers into the reverse view.
    const eastAssembly={faces:[],signs:[]};
    // Split long sloping trim at the slab so the Canvas painter can't
    // draw its below-floor half over the solid EV2 approach. WebGL uses
    // the same surface and depth; nothing about the stair or a rail moves.
    function splitEscalatorTrim(first){
      const clip=(points,side)=>{
        let a=points.at(-1), answer=[];
        for(const b of points){
          const wasInside=a[1]*side>=0, isInside=b[1]*side>=0;
          if(wasInside!==isInside){
            const p=vec(a,b,a[1]/(a[1]-b[1]));p[1]=0;answer.push(p);
          }
          if(isInside)answer.push(b);
          a=b;
        }
        return answer;
      };
      const list=g.out.faces;
      for(const face of list.splice(first)){
        if(face.p.some(p=>p[1]<0)&&face.p.some(p=>p[1]>0)){
          for(const side of [1,-1]){
            const points=clip(face.p,side);
            if(points.length>=3)list.push({...face,p:points,escalatorTrim:true,
              ...(side<0?{cpuLayer:-3,b2Vista:hasB2Vista}:{})});
          }
        }else list.push(face);
      }
    }
    // Short, original route motif on the far glass only (#132 and #388).
    // Draw separate decals between posts so the uncovered glass stays clear.
    function railBand(a,b,z,side){
      const mid=(a+b)*.5;
      facade(g,a,.72,b,.99,z,'#184366',2,{cpuBias:-.055});
      poly(g,[[a,.73,z+side*.004],[a,.81,z+side*.004],[mid,.94,z+side*.004],
        [b,.91,z+side*.004],[b,.73,z+side*.004]],'#318e99',2,{cpuBias:-.08});
      facade(g,a+.04,.81,b-.04,.87,z+side*.009,'#eff7ea',5,{cpuBias:-.11});
      for(const x of [a+.17,mid,b-.17])
        facade(g,x-.035,.78,x+.035,.90,z+side*.013,'#edd382',5,{cpuBias:-.16});
    }
    function descent(pit){
      const {minX:sx0,maxX:sx1,minZ:sz0,maxZ:sz1}=pit, scx=(sx0+sx1)*.5, first=g.out.faces.length, firstSign=g.out.signs.length;
      const east=pit===stairPit, {direction,bank}=flightFor(pit), fallbackDepth=-2.2;
      // Undo the half turn below when reading the shared platform spans.
      const local=([a,b])=>direction<0?[scx-b,scx-a]:[scx+a,scx+b];
      const [frontTread,stairRight]=local(bank.fixed), lanes=bank.lanes.map(local);
      // #123 / #130: a ribbed stem on the fixed stair side and two
      // separate warning fields. All positions are local before the half turn.
      const warningStart=g.out.faces.length;
      const stem=frontTread+.43;
      tactile([stem,.013,sz0-3.95],[stem,.013,sz0-.56]);
      for(const [a,b] of [[frontTread+.05,stairRight-.05],[lanes[0][0],lanes.at(-1)[1]]]){
        plate(g,a,sz0-.56,b,sz0-.14,.014,'#d9b347',7);
        for(let x=a+.04;x<b-.02;x+=.085)
          plate(g,x,sz0-.54,x+.019,sz0-.16,.017,'#e6c765',7);
      }
      const warningEnd=g.out.faces.length;
      if(!hasB2Vista)plate(g,sx0,sz0,sx1,sz1,fallbackDepth,'#31484f',2);
      const fascia=hasB2Vista?-.25:fallbackDepth;
      poly(g,[[sx0,fascia,sz0],[sx0,fascia,sz1],[sx0,0,sz1],[sx0,0,sz0]],'#59676a',2);
      poly(g,[[sx1,fascia,sz1],[sx1,fascia,sz0],[sx1,0,sz0],[sx1,0,sz1]],'#59676a',2);
      if(!east){
        // The compact west well has a much deeper transverse fascia than
        // the east gallery (#123 / #388). It blocks the long axis up high,
        // while tiles, tactile and screen doors remain visible underneath.
        const apronFascia=hasB2Vista?-1.10:fallbackDepth;
        facade(g,sx0,apronFascia,sx1,0,sz1,'#929b9d',3);
        for(let x=sx0,i=0;x<sx1-.002;x+=.24,i++)
          facade(g,x,apronFascia+.009,Math.min(x+.236,sx1),-.012,sz1-.006,i%2?'#919a9c':'#969fa1',3);
        // Clean brushed metallic bottom and top edge trim on the deep transverse fascia (photo 388).
        facade(g,sx0,apronFascia,sx1,apronFascia+.048,sz1-.012,'#bac2c3',3);
        facade(g,sx0,-.045,sx1,0,sz1-.012,'#b8c0c1',3);
        // UTH #388: square plate with a dark round centre at the left
        // end of the west fascia, clear of the lip and glass above.
        const x=sx0+.54,y=apronFascia+.29;
        facade(g,x-.19,y-.19,x+.19,y+.19,sz1-.021,'#c8ccc7',3,{cpuBias:-.28});
        for(const [r,depth,tint] of [[.155,.028,'#828986'],[.131,.035,'#edeee6'],[.095,.042,'#272e30']]){
          poly(g,Array.from({length:24},(_,i)=>[x+r*Math.cos(i*TAU/24),
            y+r*Math.sin(i*TAU/24),sz1-depth]),tint,3,{cpuBias:-.28-depth});
        }
      }else{
        // The EV2 shaft occupies part of the western lip of the east void.
        const lx0=sx0+sx1-lift.maxX,lx1=sx0+sx1-lift.minX;
        // A visible fascia edge supports the broad landing; unlike the
        // west deep drop, it leaves the long east look-through open.
        const lip=hasB2Vista?-.57:fascia;
        facade(g,sx0,lip,lx0,0,sz1,'#869295',2);
        facade(g,lx1,lip,sx1,0,sz1,'#869295',2);
      }
      // Build in the visitor's local frame: granite on the left and parallel
      // escalators on the right. Rotate the entire assembly only when the
      // head is at maxZ. The photographed EV2 rim stays at minZ independently.
      const shaftEnd=g.out.faces.length;
      const stX0=frontTread, stX1=stairRight;
      const {risers,lead,run:profileRun,landing,landingIndex}=flightFor(pit);
      const treadCount=hasB2Vista?risers:10, run=hasB2Vista?profileRun:.42;
      const drop=hasB2Vista?(-platformY/treadCount):.18;
      const landingLength=hasB2Vista?landing:0;
      const treadZ=i=>sz0+lead+i*run+(i>landingIndex?landingLength:0);
      // Adjacent rails share a height at every joint. The entire landing
      // is level, then the second flight starts at that same elevation.
      const railBase=i=>-drop*(landingLength&&i<=landingIndex?i*(landingIndex+1)/landingIndex:i);
      const stairPalette=['#8a9699','#6c7778','#d0d4d0'];
      // Tie the first riser to the slab so no slit of the B2 island appears
      // between the head landing and the fixed stair when walking up close.
      plate(g,stX0,sz0-.009,stX1,treadZ(0),.005,'#b6b8b0',1);
      facade(g,stX0,-drop,stX1,.005,treadZ(0),'#787e78',2);
      for(let i=0;i<treadCount;i++){
        const zA=treadZ(i), zB=treadZ(i+1), yTop=-drop*(i+1);
        plate(g,stX0,zA,stX1,zB,yTop,
          i%4?'#b4b6b0':'#acafa9',1,{tread:true});
        if(i>0){
          // The vertical edge remains visible from below eye level even
          // when the horizontal nosing is hidden behind the next riser.
          const cap=yTop+drop-.021;
          for(const [lo,hi,tint] of [[yTop,cap,'#656b68'],[cap,yTop+drop,'#3f4749']])
            poly(g,[[stX0,lo,zA],[stX1,lo,zA],[stX1,hi,zA],[stX0,hi,zA]],tint,2,{riser:true});
        }
        // Contrasting granite + dark anti-slip nosing strips so individual treads read cleanly (photos 388, 404).
        // Local +Z points downhill. The next drop is at zB, including
        // the long landing. Sort both strips ahead of their tread on Canvas.
        const trim={nosing:true,cpuBias:-(zB-zA)/2};
        plate(g,stX0+.025,zB-.036,stX1-.025,zB-.010,yTop+.006,'#e1dfd7',3,trim);
        plate(g,stX0+.025,zB-.066,stX1-.025,zB-.038,yTop+.007,'#474f53',3,trim);
        const railA=railBase(i),railB=railBase(i+1);
        for(const x of [stX0+.09,stX1-.09]){
          if(i%3===0||i===landingIndex||i===landingIndex+1||i===treadCount-1){
            const height=lerp(railA,railB,.1365/(zB-zA))+.845-yTop;
            box(g,x-.025,yTop,zA+.11,.05,height,.053,stairPalette,3);
          }
          for(const h of [.42,.65,.86])
            rod(g,[x,railA+h,zA],[x,railB+h,zB],.047,.030,stairPalette,3);
        }
      }
      // Close the exposed sides and underside of the long flight. Split at
      // each tread for Canvas depth sorting and level off at the landing.
      if(east&&hasB2Vista){
        const soffit=(a,b,top,y0,y1)=>{
          for(const x of [stX0,stX1])
            poly(g,[[x,top,a],[x,top,b],[x,y1,b],[x,y0,a]],'#929d9d',2);
          if(y0>platformY)
            poly(g,[[stX0,y0,a],[stX1,y0,a],[stX1,y1,b],[stX0,y1,b]],'#778585',2,{cpuLayer:-3.05});
        };
        facade(g,stX0,-2*drop,stX1,-drop,treadZ(0),'#929d9d',2);
        for(let i=0;i<treadCount-1;i++){
          const a=treadZ(i), top=-(i+1)*drop;
          const y0=Math.max(platformY,top-drop),y1=Math.max(platformY,top-2*drop);
          soffit(a,a+run,top,y0,y1);
          if(i===landingIndex)soffit(a+run,treadZ(i+1),top,y1,y1);
        }
      }
      // The lower comb of the long escalator projects past the stairs.
      const rampEndZ=treadZ(treadCount)+(hasB2Vista?Math.abs(flightFor(pit).foot-flightFor(pit).escalatorFoot):0);
      const rampEndY=hasB2Vista?platformY+.027:fallbackDepth+.25;
      for(const [ex0,ex1] of lanes){
        {
          const a=sz0+.08,b=rampEndZ;
          plate(g,ex0,sz0-.29,ex1,a,.009,'#5e686a',3);
          for(let j=0;j<6;j++){
            const z=sz0-.25+j*.046;
            plate(g,ex0+.029,z,ex1-.029,z+.014,.014,'#b4bcb9',3);
          }
          if(east&&hasB2Vista){
            // #155: a steel apron spans the gap to the warning field.
            plate(g,ex0,b,ex1,b+bank.railReach+.05,platformY+.018,'#9ba6a6',3);
            const comb={stepCenter:[(ex0+ex1)/2,platformY+.018,b+(bank.railReach+.05)/2]};
            for(let j=0;j<5;j++)
              plate(g,ex0+.08,b+.02+j*.036,ex1-.08,b+.034+j*.036,platformY+.022,'#667377',3,comb);
          }
          for(let i=0;i<treadCount;i++){
            const k=i/treadCount,v=(i+1)/treadCount,z=lerp(a,b,k),end=lerp(a,b,v);
            const y=lerp(-.045,rampEndY,v);
            plate(g,ex0+.015,z,ex1-.015,end,y,i%4===0?'#333e43':'#424d51',3);
            const step=east?{stepCenter:[(ex0+ex1)/2,y,(z+end)/2]}:undefined;
            plate(g,ex0+.042,z+.022,ex1-.042,z+.068,y+.007,'#efc943',7,step);
            poly(g,[[ex0+.015,y,z],[ex1-.015,y,z],[ex1-.015,lerp(-.045,rampEndY,k),z],
              [ex0+.015,lerp(-.045,rampEndY,k),z]],'#313a3f',3);
            for(let j=1;j<=3;j++){
              const zz=lerp(z,end,.22+j*.17);
              plate(g,ex0+.056,zz,ex1-.056,zz+.010,y+.004,'#687276',3,step);
            }
          }
          for(const edge of [ex0,ex1]){
            const side=edge===ex0?-1:1;
            // Keep glass, skirt and trim close in depth to the steps
            // behind them, including at a grazing angle on Canvas.
            const parts=east?treadCount:1;
            for(let i=0;i<parts;i++){
              const t=i/parts,u=(i+1)/parts;
              const at=(v,h,k)=>[edge,lerp(h,rampEndY+k,v),lerp(a,b,v)];
              const body=g.out.faces.length;
              poly(g,[at(t,-.07,0),at(u,-.07,0),at(u,.72,.73),at(t,.72,.73)],'#8eafb637',4);
              poly(g,[at(t,-.17,-.15),at(u,-.17,-.15),at(u,.10,.12),at(t,.10,.12)],'#959e9e',3);
              const top=v=>[edge+side*.018,lerp(.82,rampEndY+.84,v),lerp(a,b,v)];
              rod(g,top(t),top(u),.032,.027,stairPalette,3);
              splitEscalatorTrim(body);
            }
            const turnover=(z,y,dir)=>{
              const profile=i=>[edge,y+.18+.68*Math.cos(i*Math.PI/22),z+dir*.43*Math.sin(i*Math.PI/22)];
              for(let i=0;i<11;i++)rod(g,profile(i),profile(i+1),.056,.042,['#383e40','#22292c','#535c61'],3);
              box(g,edge-.061,y+.005,dir<0?z-bank.railReach+.02:z,.122,.15,bank.railReach,['#919ea1','#656f73','#b5bebc'],3);
            };
            turnover(a,0,-1);turnover(b,rampEndY,1);
            if(east&&hasB2Vista){
              const nose={layer:-3,b2Vista:true};
              const z=b+bank.railReach;
              // Dark rounded skirt below the curved rubber return.
              for(const dx of [-.058,.058]){
                const outline=[[edge+dx,rampEndY+.14,b]];
                for(let i=0;i<=10;i++){
                  const t=i*Math.PI/20;
                  outline.push([edge+dx,rampEndY+.15+.65*Math.cos(t),b+.413*Math.sin(t)]);
                }
                poly(g,outline,'#283236',3,nose);
              }
              facade(g,edge-.045,rampEndY+.035,edge+.045,rampEndY+.124,z+.002,'#1b292c',3,nose);
              facade(g,edge-.027,rampEndY+.07,edge+.027,rampEndY+.093,z+.006,'#f28c65',5,nose);
            }
          }
        }
        // Each handrail is split where it passes the slab, so the canvas fallback can
        // paint the lower run before the floor and the upper run after it.
        const y0=east?.86:.88,y1=rampEndY+(east?.86:.90);
        const za=sz0+.08,zb=rampEndZ,zs=za+(zb-za)*(y0+.07)/(y0-y1);
        for(const rx of east?[ex0,ex1]:[ex0+.06,ex1-.06]){
          const cap=['#343d40','#2a3134','#6b7478'];
          const capWidth=.057,capHeight=.040;
          rod(g,[rx,y0,za],[rx,-.07,zs],capWidth,capHeight,cap,3);
          const low=g.out.faces.length;
          const parts=east?treadCount:1;
          const point=i=>[rx,lerp(-.07,y1,i/parts),lerp(zs,zb,i/parts)];
          for(let i=0;i<parts;i++)rod(g,point(i),point(i+1),capWidth,capHeight,cap,3);
          for(const face of g.out.faces.slice(low))face.layer=-3;
        }
      }
      if(east&&hasB2Vista){
        const x=(stairRight+lanes[0][0])/2, end=rampEndZ+bank.railReach;
        const knots=[treadZ(treadCount),rampEndZ-.52,end-.06,end];
        for(const z of knots.slice(0,-1))
          box(g,x-.024,platformY,z-.024,.048,.79,.048,stairPalette,3);
        // Long faces sort ahead of the escalator skirt on Canvas.
        // Split at the uprights and keep each span shorter than a tread.
        for(let i=1;i<knots.length;i++){
          const a=knots[i-1],b=knots[i],n=Math.ceil((b-a)/run);
          for(const h of [.33,.82]){
            const at=j=>[x,platformY+h,lerp(a,b,j/n)];
            for(let j=0;j<n;j++)rod(g,at(j),at(j+1),.046,.045,stairPalette,3);
          }
        }
      }
      // In the canvas fallback, everything below the slab is painted before the
      // floor, so the shaft only shows through its own opening. The shaft shell goes
      // first: sorted by centre depth alone, its far wall would cover the lower treads.
      g.out.faces.slice(first).forEach((face,i)=>{
        if(face.p.every(v=>v[1]<=.001))face.layer=first+i<shaftEnd?-3.2:-3;
      });
      const bankEnd=faces.length;
      // Three-sided glass balustrade around the stair-well opening.
      const glassEdges=[[sx0,sz0,sx0,sz1],[sx1,sz0,sx1,sz1]];
      if(east){
        const lx0=sx0+sx1-lift.maxX,lx1=sx0+sx1-lift.minX;
        // Both rim guards meet the shaft at the same rail line. Its door
        // faces the flat landing, so no rail or false bridge blocks it.
        glassEdges.push([sx0,sz1,lx0,sz1],[lx1,sz1,sx1,sz1]);
      }else glassEdges.push([sx0,sz1,sx1,sz1]);
      // The clear pockets next to the flights are guarded, not walk lanes.
      glassEdges.push([sx0,sz0,stX0-.02,sz0],[lanes.at(-1)[1]+.05,sz0,sx1,sz0]);
      for(const [ax,az,bx,bz] of glassEdges){
        poly(g,[[ax,.10,az],[bx,.10,bz],[bx,1.06,bz],[ax,1.06,az]],'#8fb4be55',4);
        rod(g,[ax,1.08,az],[bx,1.08,bz],.045,.036,['#b4bdb9','#83908f','#dbe0dc'],3);
        rod(g,[ax,.10,az],[bx,.10,bz],.038,.028,['#9ca5a2','#737f7e','#c4c9c5'],3);
        const len=Math.hypot(bx-ax,bz-az), posts=Math.max(2,Math.round(len/1.35));
        for(let i=0;i<=posts;i++){
          const t=i/posts, px=lerp(ax,bx,t), pz=lerp(az,bz,t);
          box(g,px-.026,.02,pz-.026,.052,1.06,.052,['#9ea7a5','#737f7e','#cfd4d0'],3);
          if(az===sz1&&bz===sz1&&i<posts){
            const a=Math.max(px+.04,east&&ax>scx?ax+wing+.06:ax);
            const b=Math.min(px+len/posts-.04,east&&bx<scx?bx-wing-.06:bx);
            railBand(a,b,az+(east?.016:-.016),east?1:-1);
          }
        }
      }
      // Both stair heads carry the photographed blue Line 1 platform board (photos 123, 404).
      const boardZ=sz0+(east?3.46:3.35), width=east?6.74:6.86;
      overheadSign(g,scx,2.73,boardZ,'đi Bến Xe Suối Tiên',.25,
        'for Suoi Tien Terminal',{top:low,span:width*.68,panel:'platforms',projectPanel:true,
          bg:'#064ca8',width,height:.55,yaw:0,frontOnly:true});
      g.sign(scx,2.73,boardZ,'\u00a0',.21,{bg:'#8d9396',width,height:.55,yaw:Math.PI,frontOnly:true,minPx:0});
      if(direction<0){
        const half=([x,y,z])=>[sx0+sx1-x,y,sz0+sz1-z];
        for(const face of g.out.faces.slice(first)){
          face.p=face.p.map(half);
          if(face.stepCenter){
            face.stepCenter=half(face.stepCenter);
            face.cpuAnchor=face.stepCenter;
            face.cpuBias=-.009;
          }
        }
        for(const sign of g.out.signs.slice(firstSign)){[sign.x,sign.y,sign.z]=half([sign.x,sign.y,sign.z]);sign.yaw+=Math.PI;}
      }
      if(east){
        // Carry both warning fields and the head sign through the descent.
        // The platform scene builds its own balcony and reverse rail.
        // #155 and Nikken #07 show a separate yellow strip above the
        // flight. Keep the blue platform board facing arriving B1 visitors.
        const signStart=faces.length,z=sz1+1.65;
        const trim=['#434f55','#364449','#6b787d'];
        for(const x of [scx-1.76,scx+1.76])box(g,x-.017,2.97,z,.034,low-2.97,.034,trim,3);
        box(g,scx-2.32,2.47,z-.044,4.64,.50,.12,trim,3);
        facade(g,scx-2.29,2.49,scx+2.29,2.95,z-.05,'#ffcf37',5,{cpuBias:-.025});
        g.sign(scx,2.72,z-.058,'Lối ra',.19,{secondary:'Exit',bg:'#ffcf37',color:'#292b24',
          secondaryColor:'#292b24',width:2.10,height:.44,yaw:0,frontOnly:true,
          projectPanel:true,minPx:1,depthBias:-.09});
        eastAssembly.faces.push(...faces.slice(signStart));
        eastAssembly.signs.push(g.out.signs.at(-1));
        eastAssembly.faces.push(...faces.slice(warningStart,warningEnd),...faces.slice(shaftEnd,bankEnd));
      }
      obstacles.push({minX:sx0-.16,maxX:sx1+.16,minZ:sz0-.16,maxZ:sz1+.16});
    }
    descent(stairPit);
    // West is an in-place look, not a second transition to the playable B2.
    descent(westPit);
    // The tight west approach is flanked by round clad columns in photo 123,
    // each carrying a vertical Line 1 station-diagram plaque facing the lotus hall.
    for(const [x,plat] of [[westPit.minX-.46,'1'],[westPit.maxX+.46,'2']]){
      const z=westPit.maxZ-3.98;
      standingColumn(x,z,.38,true);
      contact.push([x,z,.4,.43]);
      const pz=z+.398, pw=.52, y0=.92, y1=2.04;
      facade(g,x-pw/2,y0,x+pw/2,y1,pz,'#eef0ec',2,{depthBias:-.08});
      facade(g,x-pw/2,y1-.22,x+pw/2,y1,pz+.005,'#1555a3',2,{depthBias:-.12});
      // Vertical Line 1 schematic line + station dots inside the white body.
      facade(g,x-.13,y0+.08,x-.105,y1-.26,pz+.007,'#1d63b8',5,{depthBias:-.15});
      for(let k=0;k<9;k++){
        const sy=y0+.12+k*((y1-.38-y0)/.85/10);
        facade(g,x-.145,sy,x-.09,sy+.032,pz+.010,k===8?'#e6b83c':'#2c6ec0',5,{depthBias:-.18});
        facade(g,x-.05,sy+.008,x+.21-(k%3)*.04,sy+.022,pz+.010,'#5d6870',2,{depthBias:-.18});
      }
      g.sign(x,y1-.11,pz+.014,'L1 · '+plat,.09,{bg:'#1555a3',color:'#f6f8f4',
        secondary:'Suối Tiên',width:pw-.02,height:.20,yaw:Math.PI,frontOnly:true,maxPx:13,minPx:3});
    }
    // Matching pair of round columns on the far (west) edge of the short void (B1F grid 10; photo 123).
    for(const x of [westPit.minX-.38,westPit.maxX+.43]){
      const z=westPit.minZ-.35;
      standingColumn(x,z,.38,true);
      contact.push([x,z,.4,.43]);
    }
    const liftCanopyEnd=lift.maxZ+.80;
    // Recessed dark transverse service slots with round downlights across the
    // ceiling above the long east stair opening (photo 404; matches transit.js).
    {
      const cY=low-.048, start=liftCanopyEnd, pitch=(ceilingStart-start)/6;
      const {minX,maxX}=stairPit;
      // Continue the lift canopy up to the tiled ceiling at Gate 2.
      for(let i=0;i<6;i++){
        const z=start+i*pitch;
        for(let j=0;j<6;j++){
          const x=lerp(minX,maxX,j/6),end=lerp(minX,maxX,(j+1)/6);
          plate(g,x+.009,z+.009,end-.009,z+pitch-.009,cY+.012,
            (i+j)%2?'#d7d6cf':'#d2d1cb',2,{cpuLayer:-.53});
        }
        const mid=z+pitch*.5;
        plate(g,minX+.73,mid-.16,maxX-.73,mid+.16,cY,'#1d2226',6,{cpuLayer:-.52});
        for(const dx of [-3.65,-2.35,0,2.35,3.65]){
          puck(liftMidX+dx,mid,.128,cY-.008,'#899192',3);
          puck(liftMidX+dx,mid,.097,cY-.014,'#fffcf0',5);
        }
      }
    }
    // Continue the B2 platform round columns inside the long east opening straight up
    // to the B1 ceiling (photos 132, 404). Split at y=0 so b2Vista stays strictly <= 0.
    for(const [dx,z] of columns.rows){
      const x=liftMidX+dx,r=columns.radius, strips=24;
      const rim=(a,y)=>[x+r*Math.cos(a),y,z+r*Math.sin(a)];
      for(let j=0;j<strips;j++){
        const a=j*TAU/strips, b=(j+1)*TAU/strips;
        const sheen=.52+.38*Math.cos((a+b)*.5-.64);
        const tint=rgbMix('#a8b1b2','#d4dad8',sheen);
        poly(g,[rim(a,0),rim(b,0),rim(b,low-.003),rim(a,low-.003)],tint,3,{smoothRadial:[x,z]});
        if(j%2===0)poly(g,[rim(a,.01),rim(a+.016,.01),rim(a+.016,low-.012),rim(a,low-.012)],'#7f8b8c',3,{alpha:.32});
      }
    }
    {
      // A full, flush landing, not a narrow catwalk to a dangling lift.
      // The actual floor mesh ends at the rail; these inset joints and
      // finish panels just distinguish the approach in photo 132.
      const {minX:vx0,maxX:vx1,minZ:vz0,maxZ:vz1}=lift, c=liftMidX;
      // A photographed low service soffit frames this landing just off the
      // circular Toplight. It remains clear of the lotus center, and
      // keeps this local front view distinct from the large skylight hall.
      const canopy={minX:-10.82,maxX:liftApron.maxX-.12,minZ:ev2Entry.z-.14,maxZ:liftCanopyEnd}, ceiling=low-.055;
      const clearOfLotus=(x0,z0,x1,z1)=>{
        const dx=Math.max(x0-cx,0,cx-x1), dz=Math.max(z0-cz,0,cz-z1);
        return Math.hypot(dx,dz)>=R+.22;
      };
      for(let x=canopy.minX,j=0;x<canopy.maxX-.02;x+=1.37,j++){
        for(let z=canopy.minZ,i=0;z<canopy.maxZ-.02;z+=1.12,i++){
          const xx=Math.min(x+1.36,canopy.maxX), zz=Math.min(z+1.11,canopy.maxZ);
          if(!clearOfLotus(x,z,xx,zz))continue;
          plate(g,x,z,xx,zz,ceiling+.012,'#838f8d',2,{cpuLayer:-.57});
          plate(g,x+.007,z+.008,xx,zz,
            ceiling,['#ccd0c7','#d1d4cc','#c6cec7'][(j*7+i*3)%3],2,{cpuLayer:-.54});
        }
      }
      for(const x of [c-2.12,c+2.05])for(const z of [canopy.minZ+.54,canopy.maxZ-.75]){
        if(!clearOfLotus(x-.2,z-.2,x+.2,z+.2))continue;
        plate(g,x-.188,z-.15,x+.188,z+.15,ceiling-.009,'#becac5',3,{cpuLayer:-.52});
        plate(g,x-.147,z-.112,x+.147,z+.112,ceiling-.018,'#fbf6e8',5,{cpuLayer:-.51});
      }
      const stone=['#a3a6a1','#abaea8','#a5a6a2','#adafa9'];
      for(let x=liftApron.minX,j=0;x<liftApron.maxX-.01;x+=.72,j++){
        for(let z=liftApron.minZ,i=0;z<liftApron.maxZ-.01;z+=.68,i++){
          const a=x+.006,b=z+.006,d=Math.min(x+.713,liftApron.maxX),e=Math.min(z+.674,liftApron.maxZ);
          floorAccent([[a,.003,b],[a,.003,e],[d,.003,e],[d,.003,b]],
            stone[(i*7+j*3)%stone.length],1,{layer:-.96});
        }
      }
      const shaftStart=faces.length, shaftSigns=g.out.signs.length;
      const steel=['#a6afae','#859494','#c7cdca'];
      // The deeper front now extends under the curved lotus soffit.
      // Finish the frame below its lowest return and tie the blade to it.
      const liftTop=low-.26;
      // #132: a short flat soffit below the curved return. Its back edge
      // follows the shaft, independent of the long well and lotus radius.
      const lip=vz0-1.68,half=jamb+.48,depth=vz1+.06-lip;
      box(g,c-half,liftTop,lip,2*half,.032,depth,
        ['#97a39f','#a7b0ab','#bfc7c0','#87938f'],2,{cpuLayer:-.50});
      for(let i=0;i<4;i++)for(let j=0;j<4;j++){
        const x=c-half+i*half/2,z=lip+j*depth/4;
        plate(g,x+.006,z+.006,x+half/2-.006,z+depth/4-.006,liftTop-.003,
          (i+j)%2?'#d7d8cf':'#d4d6cd',2,{cpuLayer:-.49});
      }
      for(const side of [-1,1]){
        const x=c+side*1.72,z=lip+.59;
        for(const [radius,d,tone,mat] of [[.158,.01,'#83918f',3],[.125,.016,'#fffbed',5]]){
          puck(x,z,radius,liftTop-d,tone,mat);
          faces.at(-1).cpuLayer=-.48+d;
        }
      }
      box(g,c-jamb,liftTop-.06,vz0-.035,2*jamb,.06,.11,steel,3);
      // One grounded shaft, visible from above and below, with a light
      // frame and modest glass wings; rear panels never expose B1 door
      // trim through the shaft. No lift movement/controls are modeled.
      const fasciaBottom=-.80;
      const skins=[[vx0,vz0,vx0,vz1],[vx1,vz0,vx1,vz1],[vx0,vz1,vx1,vz1]];
      for(const [ax,az,bx,bz] of skins){
        poly(g,[[ax,.02,az],[bx,.02,bz],[bx,liftTop,bz],[ax,liftTop,az]],'#9bb8bb3c',4);
        // The rear pane stops at the steel band. A full-height pane would
        // tint the mural when Canvas sorts the low glass over the high sign.
        const top=az===vz1&&bz===vz1?fasciaBottom:-.025;
        poly(g,[[ax,platformY+.06,az],[bx,platformY+.06,bz],[bx,top,bz],[ax,top,az]],'#8ca9ae39',4,{layer:-3.84,b2Vista:true});
      }
      // Both doors face the short well. Leave a real opening in the
      // lower glazing for the recessed pair, including at the plinth.
      const opening=.55;
      for(const [l,r,h] of [[vx0,c-opening,.06],[c+opening,vx1,.06],[c-opening,c+opening,2.39]])
        facade(g,l,platformY+h,r,-.025,vz0,'#8ca9ae39',4,{layer:-3.84,b2Vista:true});
      for(const x of [vx0,vx1])for(const z of [vz0,vz1]){
        box(g,x-.033,.01,z-.036,.066,liftTop-.01,.072,steel,3);
        box(g,x-.034,platformY,z-.036,.068,-platformY,.072,steel,3,{layer:-3.83,b2Vista:true});
      }
      const plinth={layer:-3.82,b2Vista:true};
      for(const x of [vx0,vx1-.065])
        box(g,x,platformY+.001,vz0,.065,.115,vz1-vz0,steel,3,plinth);
      box(g,vx0+.065,platformY+.001,vz1-.065,vx1-vx0-.13,.115,.065,steel,3,plinth);
      const door={layer:-3.81,b2Vista:true};
      const lowerPanel=(a,y,b,top,d,color,mat=3)=>
        facade(g,c+a,platformY+y,c+b,platformY+top,vz0+d,color,mat,{...door,liftPanel:d});
      // #153: stainless returns and a shallow sill, with narrow lights
      // visible through the rear glass. Keep the original 1.02 leaf span.
      const tints=['#a5abaa','#b2b7b5','#c5c9c5','#bfc4c0','#aeb6b5','#949f9f'];
      const recess=.14;
      const lowerDisc=(x,y,r,d,color)=>poly(g,Array.from({length:16},(_,i)=>
        [c+x+r*Math.cos(i*TAU/16),platformY+y+r*Math.sin(i*TAU/16),vz0+d]),
        color,3,{...door,liftPanel:d});
      plate(g,c-opening,vz0-.11,c+opening,vz0+recess,platformY+.012,'#737e7e',3,door);
      for(const side of [-1,1]){
        const x=side*.26;
        lowerPanel(x-.25,.014,x+.25,2.29,recess,'#9ca9a9');
        const stripe=.50/tints.length;
        tints.forEach((tone,i)=>lowerPanel(x-.25+i*stripe,.092,x-.25+(i+1)*stripe,2.29,recess-.003,tone));
        for(const d of [recess-.006,recess+.006]){
          lowerPanel(x-.074,1.10,x+.074,1.88,d,'#263a41');
          lowerPanel(x-.25,.026,x+.25,.092,d,'#607173');
        }
        const post=side*opening;
        box(g,c+post-.04,platformY+.012,vz0-.012,.08,2.37,recess+.04,steel,3,door);
        box(g,side<0?vx0+.065:c+opening,platformY+.001,vz0,vx1-c-opening-.065,.115,.065,steel,3,plinth);
        for(const h of [.86,2.37,3.32]){
          box(g,side<0?vx0:vx1-.048,platformY+h,vz0,.048,.042,vz1-vz0,steel,3,door);
        }
        box(g,side<0?vx0:vx1-.045,platformY+.08,(vz0+vz1)/2,.045,-platformY-.08,.04,steel,3,door);
      }
      box(g,c-.59,platformY+2.29,vz0-.012,1.18,.10,recess+.04,steel,3,door);
      lowerPanel(-.012,.014,.012,2.29,recess,'#374547');
      // #153: a horizontal cap sets the visible height of the two sidelights
      // at about 1.55 door heights. The glass shaft continues to the slab.
      const cap=3.55,span=(vx1-vx0)/2;
      const transomStart=faces.length;
      for(const [l,r] of [[-span,-.59],[.59,span]]){
        lowerPanel(l,2.39,r,2.45,-.01,'#788789');
        // #153: light crosspieces behind the tinted glass end at the
        // white guides. Keep the upper panes and the shaft above clear.
        const a=Math.max(l,-span+.38),b=Math.min(r,span-.38);
        lowerPanel(a,2.45,b,2.72,.12,'#c9cec2');
        lowerPanel(a,2.68,b,2.72,.115,'#e4e7dd');
        lowerPanel(l,2.45,r,cap,-.008,'#637c7a4d',4);
        lowerPanel(l,cap-.05,r,cap,-.01,'#4f6162');
        lowerPanel(l,cap-.065,r,cap-.05,-.01,'#cbd4d0');
      }
      // Brushed steel header and reflected light above the recessed pair.
      lowerPanel(-.59,2.39,.59,2.72,-.009,'#657174');
      lowerPanel(-.59,2.72,.59,cap,-.009,'#a6adab');
      lowerPanel(-.59,2.72,.59,2.76,-.012,'#d7dbd6');
      lowerPanel(-.59,3.03,.59,3.11,-.012,'#c7cfcd');
      lowerPanel(-.59,3.06,.59,3.09,-.015,'#f0f3ec');
      lowerPanel(-.59,cap-.05,.59,cap,-.012,'#6b7879');
      for(const f of faces.slice(transomStart))f.liftAligned=true;
      // The exit panel is on the left wing, opposite the call station.
      lowerPanel(-1.14,1.11,-.68,1.81,-.026,'#f2cc42');
      lowerPanel(-1.038,1.52,-.782,1.78,-.031,'#f4f6ec');
      // Cabin pictogram and direction arrows share the sign's face.
      lowerPanel(-1.002,1.535,-.818,1.696,-.034,'#233137');
      lowerPanel(-.985,1.55,-.835,1.68,-.037,'#f4f6ec');
      for(const x of [-.95,-.87]){
        lowerDisc(x,1.64,.018,-.041,'#233137');
        lowerPanel(x-.019,1.56,x+.019,1.615,-.041,'#233137');
      }
      g.sign(c-.91,platformY+1.738,vz0-.043,'↑↓',.064,{bg:'#f4f6ec',color:'#242d31',
        width:.16,height:.078,yaw:0,frontOnly:true,projectPanel:true,b2Vista:true,layer:-3.79,minPx:1,depthBias:-.12});
      g.sign(c-.91,platformY+1.31,vz0-.033,'Lối ra',.106,{secondary:'Exit',
        bg:'#f2cc42',color:'#242d31',width:.46,height:.39,yaw:0,frontOnly:true,
        projectPanel:true,b2Vista:true,layer:-3.79,minPx:1,depthBias:-.12});
      lowerPanel(.69,.82,.87,1.61,-.021,'#bcc6c5');
      lowerPanel(.71,1.40,.85,1.58,-.027,'#202b30');
      g.sign(c+.78,platformY+1.49,vz0-.035,'B2',.072,{bg:'#202b30',color:'#ffc472',
        width:.13,height:.14,yaw:0,frontOnly:true,projectPanel:true,b2Vista:true,layer:-3.79,minPx:1,depthBias:-.12});
      for(const h of [.99,1.16,1.33]){
        lowerDisc(.78,h,.043,-.031,'#33454a');
        lowerDisc(.78,h,.031,-.035,'#e0e6e1');
        lowerDisc(.78,h,.022,-.039,'#849596');
      }
      // #153: two rows above the display and a separate blue/white
      // instruction card to its right. Small print is schematic.
      lowerPanel(.67,1.68,1.14,1.89,-.023,'#edf1ec');
      for(const x of [.74,.85,.96,1.07])for(const y of [1.74,1.84]){
        lowerDisc(x,y,.033,-.030,'#994e4a');
        lowerDisc(x,y,.023,-.034,'#edf1ec');
        lowerPanel(x-.025,y-.043,x+.025,y-.035,-.030,'#42555c');
      }
      lowerPanel(.90,1.30,1.12,1.61,-.024,'#eef3f5');
      for(const y of [1.32,1.41,1.50,1.58])
        lowerPanel(.91,y,1.11,y+.014,-.029,'#315381');
      for(const y of [1.37,1.46,1.545]){
        lowerDisc(.94,y,.018,-.030,'#244875');
        lowerPanel(.98,y-.009,1.08,y+.009,-.030,'#526b89');
      }
      // Oki #06: a dark inset and two pale squares at the B1 slab line.
      // Wrap the cheeks back to the rim, clear of the B2 sign and B1 door.
      const band={layer:-3.78,b2Vista:true}, fasciaZ=vz1+.042;
      box(g,vx0,fasciaBottom,vz1+.006,vx1-vx0,-.04-fasciaBottom,.036,steel,3,band);
      for(const x of [vx0,vx1-.035])
        box(g,x,fasciaBottom,stairPit.minZ,.035,-.04-fasciaBottom,vz1+.006-stairPit.minZ,steel,3,band);
      facade(g,c-.78,-.77,c+.78,-.07,fasciaZ+.006,'#263439',2,band);
      // #298: a landscape train illustration above the rear glass.
      g.sign(c,-.42,fasciaZ+.015,'Metro',.10,{...band,panel:'metro-mural',
        bg:'#244457',width:1.44,height:.58,yaw:Math.PI,frontOnly:true,
        projectPanel:true,depthBias:-.025});
      for(const side of [-1,1]){
        const x=c+side*1.99, z=stairPit.minZ+.012;
        facade(g,side<0?stairPit.minX:vx1,-.80,side<0?vx0:stairPit.maxX,-.002,z,'#919c9f',2,band);
        facade(g,x-.18,-.62,x+.18,-.26,z+.008,'#e5ebe1',3,band);
        for(const [r,d,tone] of [[.122,.014,'#879292'],[.083,.021,'#273336']]){
          poly(g,Array.from({length:18},(_,i)=>[x+r*Math.cos(i*TAU/18),
            -.44+r*Math.sin(i*TAU/18),z+d]),tone,3,{...band,cpuBias:-d});
        }
      }
      for(const y of [.12,2.39,3.48,liftTop-.06]){
        for(const z of [vz0+.016,vz1-.067])box(g,vx0,y,z,vx1-vx0,.053,.051,steel,3);
        for(const x of [vx0,vx1-.049])box(g,x,y,vz0+.067,.049,.053,vz1-vz0-.134,steel,3);
      }
      facade(g,c-.56,.02,c+.56,2.61,vz1-.095,'#a8b3b4',3);
      facade(g,c-.48,.24,c+.48,2.26,vz1-.078,'#929e9f',3);
      // Photo #132: the pair of leaves is about half as wide as it is
      // high. Keep the door dimensions independent of the wider sidelights.
      for(const side of [-1,1]){
        const edge=c+side*jamb;
        const a=side<0?edge:c+frame, b=side<0?c-frame:edge;
        facade(g,a,.067,b,liftTop,vz0-.006,'#849e9f40',4);
        facade(g,a,2.78,b,3.03,vz0-.014,'#b8c4c1',3);
        box(g,edge-.026,.01,vz0-.028,.052,liftTop-.01,.06,steel,3);
        box(g,a,.014,vz0-.026,b-a,.065,.048,steel,3);
        const outer=side<0?vx0:vx1;
        // The glass returns meet the ends of the two rail runs at the rim.
        poly(g,[[edge,.06,vz0],[outer,.06,stairPit.minZ],[outer,liftTop,stairPit.minZ],[edge,liftTop,vz0]],'#a4b6b650',4);
      }
      const leafStart=faces.length;
      facade(g,c-frame,.015,c+frame,2.51,vz0-.018,'#687375',3);
      // Layer the shallow details ahead of their own leaves in the Canvas
      // painter. The tall panels' average depth shifts when tilting up.
      for(const side of [-1,1]){
        const leaf=side<0?c-doorHalf:c+.012,band=(doorHalf-.012)/tints.length;
        tints.forEach((t,i)=>facade(g,leaf+i*band,.08,leaf+(i+1)*band,2.33,vz0-.033,t,3));
        const mid=c+side*.218;
        facade(g,mid-.076,1.12,mid+.076,1.88,vz0-.046,'#23353b',3,{cpuBias:-.12});
        facade(g,mid-.067,1.68,mid+.067,1.82,vz0-.050,'#516a75',4,{cpuBias:-.21});
      }
      facade(g,c-frame,2.36,c+frame,2.78,vz0-.027,'#bec4c1',3,{cpuBias:-.14});
      // Keep the inset, leaves and their vertical windows in the same
      // depth order when the passenger looks down at the B1 call pad.
      for(const f of faces.slice(leafStart))f.cpuAnchor=[c,1.18,f.p[0][2]];
      // #132: stainless steel continues up to the underside of the
      // frame, behind the blue blade. Leave the side glazing open.
      const headerZ=vz0-.027;
      for(const [y,top,tone] of [[2.78,2.84,'#909c9c'],[2.84,3.13,'#adb6b3'],
        [3.13,3.18,'#e2e5dc'],[3.18,3.25,'#cbd1ca'],[3.25,liftTop-.06,'#a6b0ad']])
        facade(g,c-frame,y,c+frame,top,headerZ,tone,3,{cpuAnchor:[c,3.25,headerZ]});
      // White vertical interior steel guide beams + call-button strip with glowing
      // red B1 floor indicator inside the glass wings of EV2 (photo 132).
      const beamWhite=['#c9d4d1','#a4b3b0','#dee4de'];
      for(const bx of [vx0+.26,vx1-.38]){
        box(g,bx,.02,vz0+.28,.12,liftTop-.02,.12,beamWhite,3);
        // The interior uprights sit behind the passenger controls. Short
        // sections keep the far ends out of the sign on a downward tilt.
        for(const [a,b] of [[.06,.8],[.8,2],[2,-platformY-.02]])
          box(g,bx,platformY+a,vz0+.28,.12,b-a,.12,beamWhite,3,{layer:-3.82,b2Vista:true,liftAligned:a>=.8});
      }
      box(g,vx0+.38,2.52,vz0+.28,vx1-vx0-.76,.14,.10,beamWhite,3);
      // #132: brushed rectangular plate fixed to the left glazed sidelight.
      for(const [i,tint] of ['#969996','#aaada8','#bdbfb9','#ced0c9','#b9bab4','#a6aaa7'].entries()){
        const x=c-1.19+i*.065;
        facade(g,x,.73,x+.065,1.67,vz0-.04,tint,3,{cpuBias:-.18});
      }
      // Static call station on the right sidelight. Keep the instruction
      // card beside the controls and the metal details in front of the glass.
      const callX=c+.765;
      facade(g,callX-.09,.84,callX+.09,1.72,vz0-.021,'#bcc2c0',3,{cpuBias:-.12});
      facade(g,callX-.07,1.44,callX+.07,1.68,vz0-.03,'#1c2226',6,{cpuBias:-.19});
      g.sign(callX,1.56,vz0-.04,'B1',.075,{bg:'#1c2226',color:'#ff844e',
        width:.13,height:.13,yaw:0,projectPanel:true,frontOnly:true,minPx:1,depthBias:-.25});
      for(const y of [1.29,1.10,.93]){
        for(const [r,d,tone] of [[.039,.033,'#485556'],[.03,.039,'#e2e6de'],[.021,.045,'#859293']]){
          poly(g,Array.from({length:16},(_,i)=>[callX+r*Math.cos(i*TAU/16),
            y+r*Math.sin(i*TAU/16),vz0-d]),tone,3,{cpuBias:-.2-d*2});
        }
      }
      g.sign(c+1.035,1.51,vz0-.036,'EV2',.082,{bg:'#eef3eb',color:'#173656',
        secondary:'Thang máy',width:.30,height:.21,yaw:0,projectPanel:true,frontOnly:true,minPx:2,depthBias:-.25});
      plate(g,c-.58,vz0-.38,c+.58,vz0-.009,.012,'#485253',3);
      // UTH #132: raised bars terminate at a separate dotted call pad.
      tactile([c+.89,.015,vz0-1.49],[c+.89,.015,vz0-.47]);
      plate(g,c+.60,vz0-.47,c+1.28,vz0-.24,.016,'#dfbd50',7,{layer:-.55});
      for(let i=0;i<6;i++)for(const z of [vz0-.412,vz0-.30]){
        const x=c+.665+i*.11;
        poly(g,Array.from({length:8},(_,k)=>[x+.027*Math.cos(k*TAU/8),.022,
          z+.027*Math.sin(k*TAU/8)]),'#ffe097',7,{layer:-.53});
      }
      // Blade perpendicular to the door, readable from either aisle.
      for(const z of [vz0-1.36,vz0-.22])box(g,c-.029,liftTop-.10,z,.058,.10,.058,steel,3);
      box(g,c-.035,2.88,vz0-1.47,.07,liftTop-.10-2.88,1.49,['#17386b','#14438e','#194983'],2);
      for(const side of [-1,1])g.sign(c+side*.042,3.29,vz0-.77,'EV2',.23,{
        bg:'#14438e',secondary:'Thang máy',width:1.36,height:.78,
        yaw:-side*Math.PI/2,frontOnly:true,projectPanel:true,depthBias:-.09});
      eastAssembly.faces.push(...faces.slice(shaftStart));
      eastAssembly.signs.push(...g.out.signs.slice(shaftSigns));
      obstacles.push({minX:c-jamb-.13,maxX:c+jamb+.13,minZ:vz0-.15,maxZ:stairPit.minZ});
    }
    // Real-world lotus skylight drum details (per photo 138 & metro_1.jpg):
    // single uniform row of white-rimmed circular HVAC jet nozzles + amber LED PIDS board facing Gate 1.
    for(let deg=0;deg<360;deg+=18){
      const a=deg*Math.PI/180, nr=R-.075, nx=cx+Math.sin(a)*nr, nz=cz+Math.cos(a)*nr, ny=low+.52;
      const tx=Math.cos(a), tz=-Math.sin(a), rOut=.155, rIn=.078;
      const ring=(rad,col,off)=>{
        const pts=[];
        for(let k=0;k<8;k++){
          const th=k*TAU/8, cu=Math.cos(th)*rad, cv=Math.sin(th)*rad;
          pts.push([nx-Math.sin(a)*off+tx*cu, ny+cv, nz-Math.cos(a)*off+tz*cu]);
        }
        poly(g,pts,col,2);
      };
      ring(rOut+.034,'#738087',.032);
      ring(rOut,'#f3f4ee',.05);
      ring(rIn+.025,'#9aa3a5',.068);
      ring(rIn,'#182932',.083);
    }
    // Split amber LED departure board mounted to the ceiling soffit at the north
    // rim of the skylight, centered on Gate 1 → clock axis (photo 138).
    {
      const pidsX=cx-R-.15, pidsY=2.88, pidsZ=cz-gateX;
      departures(pidsX,pidsY,pidsZ,Math.PI/2,3.45);
    }

    window.MetroStationB1Visual?.({g,poly,plate,box,facade,low,left,right,near,far,cz,R,boundaryZ,gateLineX:layout.gate1.x,
      gateFrame:quarterTurn,faceGate,infoBack:{x0:-6.42,x1:-4.12,z:boundaryZ+.39+1.1+.075}});

    // The ceiling is painted early in the painter-ordered fallback (cpuLayer)
    // so it cannot cover a hanging sign. Everything in the light well above
    // it must then be painted earlier still, or it would show through.
    for(const face of g.out.faces){
      if(face.cpuLayer!=null)continue;
      let top=-1e9,base=1e9,mx=0,mz=0;
      for(const q of face.p){top=Math.max(top,q[1]);base=Math.min(base,q[1]);mx+=q[0];mz+=q[2];}
      if(base>=low-.17&&top>low+.3&&Math.hypot(mx/face.p.length-cx,mz/face.p.length-cz)<R+1)face.cpuLayer=-.8;
      // Modules lying on the backing stay under the lower public-hall plates.
      else if(base>=low-.03&&top<=low+.001)face.cpuLayer=-.55;
    }
    return {
      scene:g.out, eastAssembly, floorY:0,
      bounds:{minX:-35,maxX:32,minZ:Math.min(near-mouths[0].dmax-exit1Span*skS-1,westBay.z-.5),maxZ:Math.max(far-.23,passage.maxZ)},
      walkRegions,canWalk,navPoints,exitStops,home,publicViews,
      // Used only as a simulated wayfinding cue; actual geometry stays untouched.
      exit1Inward:{mouthZ:near+2.6,turn:{x:exit1X,z:boundaryZ},clearZ:near+4.2},
      b1MapLandmarks:{lotus:layout.lotus,gates:layout.gate1,b2Stairs:{x:b2Entry.x,z:atApproach(stairPit,.6)}},
      layout,paidInterior,b1RouteAnchors,
      fare:{barrier,publicGate,paidGate,firstPaid,lotusStop,lookBack,b2Entry,b2Portal,b2Sight,westEntry,westLook,westSight,ev1Entry,ev2Entry,exitYaw:Math.PI},
      branchAt:p=>passage.branchAt(p)||mouths.find(m=>m.end?(q=>near-q.z>-exit1Apron&&q.x>=m.end.minX-.2&&q.x<=m.end.minX+exit1Span)(stairLocal(p)):!m.shared&&m.side*(p.x-m.wall)>.12&&p.z>=m.a&&p.z<=m.b)?.number||null,
      gateObservationArea:{minX:left,maxX:-paidEdgeX+3.01,minZ:gateZ-3.5,maxZ:gateZ+4.25},
      camera:home,
      // Reference poses do not move the walker, and are not recorded as directions.
      b1OverviewPose:{x:cx-8.24,y:1.64,z:5.32,yaw:1.24,pitch:.15,fov:1.07,horizontalFov:1.49,centerY:.49},
      b1BranchesPose:{x:left+.92,y:1.64,z:passage.center,yaw:-Math.PI/2,pitch:.015,fov:1.05,horizontalFov:1.62,centerY:.5},
      checkpoints:[
        {id:'gates',label:'Tới cổng soát vé',pose:publicGate},
        {id:'lotus',label:'Nhìn giếng trời',pose:lotusStop}
      ],
      obstacles
    };
  };
})();

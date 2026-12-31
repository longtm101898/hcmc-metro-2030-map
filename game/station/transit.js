/* A shared public atrium for the upper landing and the B2 island.
   Original illustrative geometry, matched to the opposite camera axes in
   Nikken/Oki completed views #06/#07, not an as-built station map. */
(() => {
  'use strict';
  const TAU=Math.PI*2;
  const {left:ISLAND_LEFT,right:ISLAND_RIGHT}=window.MetroStationB1Layout.island;
  const {bank}=window.MetroStationB1Layout.flights.east;
  const beamPosts=[bank.lanes.at(-1)[0]-.24,bank.fixed[1]+.24], postHalf=.04, postDepth=.075;
  // #155: the top chord sits above the sign, with daylight between ties.
  const beamTies=[-4.38,...beamPosts,4.38],chordY=2.84;
  const ISLAND_STONE=['#e1ddd3','#d2d0c6','#dbd6cb','#d9d5ca','#d1cfc5','#e2dfd4','#d8d6cc'];
  const stairPath=[1.64,2.05]; // clear of both columns and extinguishers
  const TACTILE_STONE='#d8b145', TACTILE_LIGHT='#e4be4e';
  const PSD_GLASS=['#43515a','#3e4c56'], PSD_FRAME='#cfd3ca', PSD_FASCIA='#183a98';

  const flightStart=16.9, platformStart=-10, serviceZ=-7.30;
  const carL=16.36, carGap=.24, carA=-6.35;
  // One longitudinal grid for the three cars, the screen doors and
  // queuing marks. Leave fixed glass at the couplers and both ends.
  const doorPitch=2.04;
  const cars=Array.from({length:3},(_,i)=>{
    const a=carA+i*(carL+carGap),b=a+carL;
    const bays=Array.from({length:8},(_,j)=>{
      const q=a+j*doorPitch,t=q+doorPitch;
      return {q,t,mid:(q+t)/2,door:j%2===1};
    });
    return {a,b,bays};
  });

  // Work in platform coordinates even under the B1 openings. The west
  // landing is outside the playable crop and has its own short strip.
  function platformPaving(g,ox,oy,oz,z0,z1,west=null){
    const {lift,flights}=window.MetroStationB1Layout;
    const dz=flightStart-flights.east.foot;
    const doorZ=lift.minZ+dz, liftZ=lift.maxZ+dz;
    const left=ISLAND_LEFT+.97, right=ISLAND_RIGHT-.91;
    const y=oy+.012;
    const inSlice=west!==null;
    function mark(mat){
      const f=g.out.faces.at(-1);
      f.mat=mat;
      if(inSlice)f.b2SlicePart='tactile';
      return f;
    }
    function floor(l,a,r,b,color,mat){
      g.xz(ox+l,oz+a,ox+r,oz+b,y,color);
      mark(mat);
    }
    // Each guide tile has three bars parallel to travel. Only warnings
    // use the stud shader and its Canvas counterpart.
    function strip(l,r,a,b,guideAxis=null){
      const across=guideAxis==='x'||(!guideAxis&&r-l>b-a);
      const length=across?r-l:b-a, width=across?b-a:r-l;
      const count=Math.ceil(length/.43), step=length/count;
      const point=(u,v,h)=>[ox+l+(across?u:v),y+h,oz+a+(across?v:u)];
      for(let i=0;i<count;i++){
        const u=i*step,t=u+step;
        floor(across?l+u:l,across?a:a+u,across?l+t:r,across?b:a+t,
          i%7===3?TACTILE_LIGHT:TACTILE_STONE,guideAxis?7:8);
        const anchor=point(u+step/2,width/2,0);
        function detail(points,stud=false){
          g.face(points,'#f2cf6c');
          Object.assign(mark(7),{cpuAnchor:anchor,cpuBias:-.008,gpuSkip:stud});
        }
        if(guideAxis){
          for(let j=1;j<=3;j++){
            const v=width*j/4;
            detail([point(u+.015,v-.013,.008),point(t-.015,v-.013,.008),
              point(t-.015,v+.013,.008),point(u+.015,v+.013,.008)]);
          }
        }else if(!inSlice){
          const cols=Math.round(width/.11), rows=Math.round(step/.11);
          for(let j=0;j<rows;j++)for(let k=0;k<cols;k++){
            const x=u+(j+.5)*step/rows,v=(k+.5)*width/cols,d=.022;
            detail([point(x-d,v,.008),point(x,v-d,.008),point(x+d,v,.008),point(x,v+d,.008)],true);
          }
        }
      }
    }

    // Split the horizontal guides at each enlarged decision field.
    // The approach ends flush with the field, with no overlapping tiles.
    const crossings=[];
    function junction(z,x,toRight=true){
      const l=x-.41,r=x+.41;
      strip(left,l,z,z+.45,'x');
      strip(l,r,z,z+(toRight ? .82 : .45));
      if(toRight)strip(r,right,z,z+.45,'x');
      crossings.push([z,z+.45]);
    }
    // #397–398: the guide ends at a T in front of the bins. The short
    // link to the call station is illustrative where the photos stop.
    const wall=serviceZ+.65, call=doorZ-2.10, callX=.79;
    junction(wall,callX);
    strip(.62,.96,wall+.82,call,'z');
    junction(call,callX,false);
    strip(.62,.96,call+.45,doorZ-.55,'z');
    strip(.45,1.13,doorZ-.55,doorZ-.17);
    // #07 and #298: the stair branch stops at the cross aisle. No
    // longitudinal guidance runs down the glass side of the shaft.
    const cross=liftZ+3.48;
    junction(cross,(stairPath[0]+stairPath[1])/2);
    strip(...stairPath,cross+.82,flightStart-.57,'z');
    strip(bank.fixed[0]+.10,bank.fixed[1]-.10,flightStart-.57,flightStart-.12);
    const end=flights.east.escalatorFoot+dz-bank.railReach-.08;
    strip(bank.lanes.at(-1)[0]+.10,bank.lanes[0][1]-.10,end-.45,end);
    if(inSlice)strip(...stairPath,west-1.2,west+1.1,'z');

    // #151–152: wide warning fields at the doors, red on the passenger
    // side between doors. Stop the paint where a guide crosses it.
    for(const side of [-1,1]){
      const edge=side<0?left:right;
      const at=d=>edge+side*d;
      const band=(a,b,width)=>strip(Math.min(edge,at(width)),Math.max(edge,at(width)),a,b);
      // The longer B1 crop must not change the tile pitch on B2.
      const narrow=side<0 ? .45 : .42;
      if(z0<platformStart)band(z0,platformStart,narrow);
      let start=Math.max(z0,platformStart);
      for(const {bays} of cars)for(const {door,q,t,mid} of bays){
        if(!door||t<=z0||q>=z1)continue;
        if(q>start)band(start,q,narrow);
        band(Math.max(q,z0),Math.min(t,z1),.75);
        let from=Math.max(start,q-1.54);
        const paint=to=>{
          if(to>from+.01)floor(Math.min(edge,at(-.15)),from,Math.max(edge,at(-.15)),to,'#b63836',7);
        };
        for(const [a,b] of crossings){
          if(b<=from||a>=q)continue;
          paint(a);
          from=b;
        }
        paint(q);
        for(const z of [mid-.34,mid+.34]){
          if(z-.12<z0||z+.12>z1)continue;
          const arrow=(d,h)=>[ox+at(-d),y,oz+z+h];
          g.face([arrow(.05,0),arrow(.23,-.115),arrow(.23,-.045),arrow(.38,-.045),
            arrow(.38,.045),arrow(.23,.045),arrow(.23,.115)],'#fffdf4');
          mark(7);
        }
        start=t;
      }
      if(start<z1)band(start,z1,narrow);
    }
  }

  // #297: low back-to-back seating runs down the middle of the island.
  // Share the seat ends with the collision footprint and both cameras.
  const benchStart=.40,benchEnd=2.96,benchHalf=.58;
  function seating(g,x,y,z){
    const steel=['#b9c3c2','#899696','#dce2e0'];
    const part=(dx,h,start,w,t,d,palette=steel)=>{
      const first=g.out.faces.length;
      g.box(x+dx,y+h,z+start,w,t,d,palette);
      for(const f of g.out.faces.slice(first))Object.assign(f,{mat:3,b2SlicePart:'seats'});
    };
    const length=benchEnd-benchStart;
    for(const end of [benchStart+.21,benchEnd-.29]){
      part(-.38,.01,end,.76,.07,.08);
      part(-.16,.08,end,.32,.32,.08);
    }
    // One steel back with exposed navy edges. A full-height inner wall
    // can otherwise paint over the visible side at a grazing angle.
    const pitch=length/4,navy=['#264670','#203759','#43658a'];
    for(let i=0;i<4;i++){
      const start=benchStart+i*pitch;
      part(-.045,.38,start,.09,.10,pitch,navy);
      part(-.10,.48,start,.20,.36,pitch-.016);
      part(-.045,.84,start,.09,.06,pitch,navy);
      for(const side of [-1,1])
        part(side<0?-benchHalf:.045,.40,start,benchHalf-.045,.075,pitch-.016);
    }
  }

  // Positions are authored in B1 coordinates. Only the playable platform
  // translates z. Share visible fixtures across the descent handoff.
  function platformFixtures(g,ox,oy,dz){
    const {columns:pillars,feet,beamZ:beam}=window.MetroStationB1Layout;
    const beamZ=beam+dz;
    const box=(x,y,z,w,h,d,colors,mat)=>{
      const start=g.out.faces.length;
      g.box(ox+x,oy+y,z,w,h,d,colors);
      for(let i=start;i<g.out.faces.length;i++)g.out.faces[i].mat=mat;
    };
    // Each extinguisher projects beyond the column's walk boundary.
    // Keep a local footprint so the rest of the aisle stays clear.
    const extinguisherBounds=[];
    for(const [x,row] of pillars.rows.filter(([,z])=>z<feet.east)){
      const z=row+dz,ex=x-Math.sign(x)*(pillars.radius+.16),half=.07,pad=half+.16;
      extinguisherBounds.push({minX:ex-pad,maxX:ex+pad,minZ:z-pad,maxZ:z+pad});
      box(ex-half,.012,z-half,2*half,.42,2*half,['#c2382f','#96281f','#d9584c'],3);
      box(ex-.025,.43,z-.025,.05,.10,.05,['#2c3133','#1f2325','#4a5153'],3);
    }

    // Photos #396/#399 and #297/#298 show a display in each direction.
    // Keep both faces close to the column and clear of the extinguishers.
    const displayBounds=[];
    for(const {side,near} of pillars.bays){
      const x=side*pillars.offset;
      const trim=['#233440','#16232a','#56656a'];
      for(const dir of [-1,1]){
        const z=near+dz+dir*(pillars.radius+.24);
        box(x-.37,.015,z-.17,.74,.10,.34,trim,3);
        box(x-.33,.11,z-.092,.66,1.62,.184,trim,3);
        // The artwork and label belong to one plane. Sort them with the
        // case even when looking up or down along the column.
        const cpuAnchor=[ox+x,oy+.92,z+dir*.10];
        const panel=(a,y,b,h,d,color)=>{
          g.xy(ox+x+a,oy+y,ox+x+b,oy+h,z+dir*d,color);
          Object.assign(g.out.faces.at(-1),{mat:5,cpuAnchor,cpuBias:.10-d,
            cpuVisible:view=>(view.z-z)*dir>.092});
        };
        panel(-.295,.34,.295,1.67,.10,'#65c3da');
        panel(-.26,.58,.26,1.33,.107,'#e1f3ee');
        g.sign(ox+x,oy+1.49,z+dir*.115,'Tuyến 1',.101,{bg:'#16749a',width:.585,height:.31,
          cpuAnchor,depthBias:-.02,color:'#f5ffff',secondary:'Mô phỏng',yaw:dir<0?0:Math.PI,frontOnly:true,projectPanel:true,minPx:1});
        panel(-.20,.70,-.17,1.23,.115,'#136787');
        for(let i=0;i<4;i++){
          const y=.70+i*.17;
          panel(-.22,y-.028,-.15,y+.028,.12,i===3?'#df932a':'#195c86');
          panel(-.10,y-.012,.16-(i%2)*.09,y+.012,.119,'#579399');
        }
        displayBounds.push({minX:x-.51,maxX:x+.51,minZ:z-.32,maxZ:z+.32});
      }
      const bx=side*3.80,bz=beamZ-2.25;
      for(const u of [.05,.43])box(bx+side*u,3.04,bz,.028,.44,.032,trim,3);
      box(bx-.64,2.58,bz-.045,1.28,.48,.10,trim,3);
      g.sign(ox+bx,oy+2.82,bz-.057,'Tuyến 1',.15,{width:1.21,height:.41,bg:'#171f26',color:'#ffcb67',
        secondary:'Mô phỏng',secondaryColor:'#fff1bc',yaw:0,frontOnly:true,minPx:2,projectPanel:true});
    }
    return {extinguisherBounds,displayBounds};
  }

  // One shared scenery-only Line 1 island visible through the two B1
  // openings, separate from the playable B2 space.
  window.MetroStationB2Slice = (g,{x:ox,y:oy,z:oz,minZ,maxZ,decks,columns,eastMinZ=Infinity})=>{
    const left=ISLAND_LEFT,right=ISLAND_RIGHT,z0=minZ-oz,z1=maxZ-oz,tile=.98;
    const mark=(material,part)=>Object.assign(g.out.faces.at(-1),{mat:material,b2SlicePart:part});
    const floor=(a,b,c,d,y,color,material,part)=>{
      g.xz(ox+a,oz+b,ox+c,oz+d,oy+y,color);mark(material,part);
    };
    const side=(a,b,c,d,x,color,material,part)=>{
      g.yz(oy+a,oz+b,oy+c,oz+d,ox+x,color);mark(material,part);
    };
    // Continue the visual crop beyond the stair foot, under the slab. A set-
    // back matte end panel keeps the edge of the simplified model invisible.
    // Keep the visual termination beyond the lit lower landing. A few
    // pale joints read as far cladding instead of a dark shaft wall.
    for(let x=left,i=0;x<right-.015;x+=1.55,i++){
      g.xy(ox+x,oy,ox+Math.min(x+1.535,right),oy+4.27,oz+z0,i%2?'#c4c9c6':'#bbc2bf');
      mark(2,'backdrop');
    }
    floor(left,z0,right,z1,-.013,'#9b9d96',1,'backing');
    for(let z=z0,i=0;z<z1-.02;z+=tile,i++){
      for(let x=left,j=0;x<right-.02;x+=tile,j++){
        floor(x+.005,z+.005,Math.min(x+tile,right)-.005,Math.min(z+tile,z1)-.005,0,
          ISLAND_STONE[(i*17+j*23+i*j*7)%ISLAND_STONE.length],1,'deck');
      }
    }
    const {lift,flights}=window.MetroStationB1Layout;
    const offset=flights.east.foot-flightStart;
    seating(g,ox,oy,lift.maxZ);
    platformPaving(g,ox,oy,offset,minZ-offset,maxZ-offset,decks[0]-offset);
    // Curved glazed shoulder bowing inward right beneath the B1 opening lip
    // ONLY along the long east opening (oz + end > eastMinZ - .5); the compact
    // west opening has straight vertical walls without curved side canopies (photos 123, 388, 404).
    const lipEdge=direction=>direction*4.02;
    const canopyPts=[[0,4.58],[-.56,4.34],[-.50,3.68],[1.78,3.24]];
    const canopyArc=(edge,dir,t,z,proud=0)=>{
      const u=1-t, w=[u*u*u,3*u*u*t,3*u*t*t,t*t*t];
      const o=w[0]*canopyPts[0][0]+w[1]*canopyPts[1][0]+w[2]*canopyPts[2][0]+w[3]*canopyPts[3][0];
      const h=w[0]*canopyPts[0][1]+w[1]*canopyPts[1][1]+w[2]*canopyPts[2][1]+w[3]*canopyPts[3][1];
      return [ox+edge+dir*(o-proud),oy+h,oz+z];
    };
    for(const [edge,direction] of [[left,-1],[right,1]]){
      const shoulderEdge=lipEdge(direction);
      for(let z=z0,i=0;z<z1-.02;z+=2.75,i++){
        const end=Math.min(z+2.75,z1),front=edge-direction*.018;
        side(.12,z,2.72,end,edge,PSD_GLASS[i%2],3,'doors');
        side(2.70,z,2.89,end,front,'#d7dbd1',3,'doors');
        side(2.93,z,3.19,end,front,PSD_FASCIA,2,'doors');
        if(oz+end>eastMinZ-.5){
          side(3.22,z,4.52,end,shoulderEdge+direction*.35,'#4f5d63',2,'doors');
          for(let j=0;j<6;j++){
            const a=j/6,b=(j+1)/6;
            const glass=j<2?'#c2d2d4b8':j<4?'#899ea4ad':'#6f848aa6';
            g.face([canopyArc(shoulderEdge,direction,a,z),canopyArc(shoulderEdge,direction,a,end),
              canopyArc(shoulderEdge,direction,b,end),canopyArc(shoulderEdge,direction,b,z)],glass);
            mark(9,'doors');
            g.face([canopyArc(shoulderEdge,direction,a,z+.015,.022),canopyArc(shoulderEdge,direction,a,z+.105,.022),
              canopyArc(shoulderEdge,direction,b,z+.105,.022),canopyArc(shoulderEdge,direction,b,z+.015,.022)],'#dce1dc');
            mark(3,'doors');
          }
          for(const [j,w,c] of [[.03,.045,'#dde2de'],[.48,.032,'#e5ece9a8'],[.92,.05,'#b8c6ca']]){
            g.face([canopyArc(shoulderEdge,direction,j,z,.025),canopyArc(shoulderEdge,direction,j,end,.025),
              canopyArc(shoulderEdge,direction,j+w,end,.025),canopyArc(shoulderEdge,direction,j+w,z,.025)],c);
            mark(3,'doors');
          }
        }else{
          side(3.20,z,4.62,end,front,'#879396',2,'doors');
        }
        side(1.11,z,1.165,end,front,PSD_FRAME,3,'doors');
        side(2.30,z,2.37,end,front,PSD_FRAME,3,'doors');
        for(const post of [z+.05,(z+end)/2,end-.085])
          side(.12,post,2.72,post+.035,front,'#aeb6ad',3,'doors');
      }
    }
    // The blue crossbar with small yellow ends is the most distinctive
    // depth cue in the architect's photograph. It is scenery, not live
    // directions; the position follows the illustrative stair foot.
    // Keep the complete west beam on the stair side of the column pair.
    const firstRow=oz+.4;
    for(const target of decks){
      const deck=target>eastMinZ?target:Math.max(target,firstRow+columns.radius+.14);
      const beamZ=deck-oz;
      for(const x of deck>eastMinZ?beamPosts:[-4.25,4.25]){
        g.box(ox+x-postHalf,oy,deck,2*postHalf,2.55,postDepth,['#274782','#17305a','#365b99']);
        for(const f of g.out.faces.slice(-6))Object.assign(f,{mat:2,b2SlicePart:'beam'});
      }
      const east=deck>eastMinZ;
      if(east){
        const first=g.out.faces.length;
        const navy=['#183879','#173589','#274988'];
        g.box(ox-4.42,oy+chordY,deck,8.84,.065,.095,navy);
        for(const x of beamTies)g.box(ox+x-.036,oy+2.62,deck,.072,chordY-2.62,.086,navy);
        for(const f of g.out.faces.slice(first))Object.assign(f,{mat:2,b2SlicePart:'beam'});
      }
      const panels=east?[[-4.42,-3.27,'#e5c04b'],[-3.27,3.27,PSD_FASCIA],[3.27,4.42,'#e5c04b']]:[[-4.42,4.42,PSD_FASCIA]];
      for(const [a,b,c] of panels){
        g.xy(ox+a,oy+2.10,ox+b,oy+2.62,oz+beamZ+.09,c);mark(2,'beam');
        g.xz(ox+a,oz+beamZ,ox+b,oz+beamZ+.09,oy+2.10,'#324467');mark(2,'beam');
      }
      // Readable platform legend on the blue crossbar as seen down the stairs (Nikken #06 / photo 388).
      g.sign(ox,oy+2.36,oz+beamZ+.115,'← 2   đi Bến Xe Suối Tiên   1 →',.26,{
        bg:PSD_FASCIA,color:'#f2f5f2',secondary:'for Suoi Tien Terminal',
        width:6.3,height:.50,yaw:Math.PI,frontOnly:true,minPx:2,maxPx:22,projectPanel:true,layer:-3.55,b2Vista:true
      });
      if(east)for(const side of [-1,1])g.sign(ox+side*3.84,oy+2.36,oz+beamZ+.115,'↑ Thang máy',.13,{
        bg:'#e5c04b',color:'#1c2224',secondary:'Elevator',
        width:1.10,height:.50,yaw:Math.PI,frontOnly:true,minPx:2,maxPx:14,projectPanel:true,layer:-3.55,b2Vista:true
      });
    }
    const start=g.out.faces.length,signStart=g.out.signs.length;
    platformFixtures(g,ox,oy,0);
    for(const sign of g.out.signs.slice(signStart))Object.assign(sign,{b2Vista:true,layer:-3.7});
    for(const f of g.out.faces.slice(start))f.b2SlicePart='fixture';
    const westRows=columns.bays.flatMap(({side})=>[firstRow,oz+9,oz+16.4].map(z=>[side*columns.offset,z]));
    for(const [x,row] of [...westRows,...columns.rows]){
      const r=columns.radius;
      const ring=(i,y)=>[ox+x+r*Math.cos(i*TAU/16),oy+y,row+r*Math.sin(i*TAU/16)];
      const tones=['#dce2df','#c4cbca','#a4abac','#bac6c4'];
      const stops=columns.bays.some(b=>b.near===row)?[.02,.92,1.74,2.8,-oy]:[.02,-oy];
      for(let j=1;j<stops.length;j++)for(let i=0;i<16;i++){
        const a=stops[j-1],b=stops[j];
        g.face([ring(i,a),ring(i+1,a),ring(i+1,b),ring(i,b)],tones[Math.floor(i/4)]);
        mark(3,'column');
      }
    }
  };

  window.MetroStationTransit = function MetroStationTransit({scene},{layout,eastAssembly}) {
    const g=scene('#9ca8aa','#778387');
    const set=(m,bias)=>{
      const f=g.out.faces[g.out.faces.length-1];
      f.mat=m;if(bias)f.depthBias=bias;
    };
    const face=(p,c,m=2,b=0,line)=>{g.face(p,c,line);set(m,b);};
    const xy=(a,b,c,d,z,col,m=2,bias=0,line)=>{g.xy(a,b,c,d,z,col,line);set(m,bias);};
    const yz=(a,b,c,d,x,col,m=2,bias=0,line)=>{g.yz(a,b,c,d,x,col,line);set(m,bias);};
    const xz=(a,b,c,d,y,col,m=2,bias=0,line)=>{g.xz(a,b,c,d,y,col,line);set(m,bias);};
    const box=(x,y,z,w,h,d,colors,m=2)=>{
      const first=g.out.faces.length;g.box(x,y,z,w,h,d,colors);
      for(let i=first;i<g.out.faces.length;i++)g.out.faces[i].mat=m;
    };
    const {sign}=g;
    function deckStructure(x,y,z,w,h,d,front,side,leftStart=z,rightStart=z){
      // The tile-and-grout surface above is the only deck top. Drawing a
      // second coplanar cap here competes with the tiles in WebKit's depth
      // buffer; keep the original four fascia faces and the underside.
      xy(x,y,x+w,y+h,z,front);
      xy(x,y,x+w,y+h,z+d,front);
      if(leftStart<z+d-.001)yz(y,leftStart,y+h,z+d,x,side);
      if(rightStart<z+d-.001)yz(y,rightStart,y+h,z+d,x+w,side);
      xz(x,z,x+w,z+d,y,side);
      // A CPU painter sorts a broad slab by mean depth; from above its
      // physically hidden underside must not paint over the visible tiles.
      g.out.faces.at(-1).cpuBelow=y;
    }
    const disk=(x,z,r,y,color,m)=>{
      const points=Array.from({length:14},(_,j)=>[x+r*Math.cos(j/14*TAU),y,z+r*Math.sin(j/14*TAU)]);
      face(points,color,m);
    };
    // A translation only: the same B1 mesh is seen from both directions.
    const {east,lift,flights,platformY,columns:pillars}=layout;
    const L=ISLAND_LEFT,R=ISLAND_RIGHT,z0=platformStart,z1=44,upper=-platformY,ceil=upper+4.06;
    const dz=flightStart-flights.east.foot;
    const escalatorStart=flights.east.escalatorFoot+dz;
    const flightEnd=flights.east.head+dz, center=(east.minX+east.maxX)/2;
    const shaftL=lift.minX-center,shaftR=lift.maxX-center;
    const shaftFront=lift.minZ+dz,liftZ=lift.maxZ+dz;
    const rim=east.minZ+dz, halfWidth=(east.maxX-east.minX)/2;
    g.out.light={room:2,height:ceil,pitch:3.1,offset:2.7,phase:1.7};
    // The B1 opening, lower island and cutaway use the same grid.
    const columns=pillars.bays.flatMap(({side})=>
      [flightEnd+2.75,rim-5,-4].map(z=>[side*pillars.offset,z,pillars.radius]));
    for(const [x,z] of pillars.rows)columns.push([x,z+dz,pillars.radius]);
    g.out.contact=columns.map(([x,z,r])=>[x,z,r,.38]).concat([
      [-1.10,18.1,1.38,.14],[.8,23.2,1.16,.14],...beamPosts.map(x=>[x,layout.beamZ+dz,.18,.12])
    ]);

    // Multi-bay ceramic/granite floor with fine individual joints and a low
    // reflection. Its dark recessed track beds sit physically behind the doors.
    const stones=ISLAND_STONE;
    const floor=(l,r,start,end,y,step=.78)=>{
      for(let z=start,i=0;z<end-.015;z+=step,i++){
        for(let x=l,j=0;x<r-.015;x+=step,j++){
          const dx=Math.min(r,x+step),dz=Math.min(end,z+step);
          const gap=.005;
          xz(x+gap,z+gap,dx-gap,dz-gap,y,stones[(i*17+j*23+i*j*7)%stones.length],1,0);
          // Keep platform floor tiles behind the shorter tactile strips.
          g.out.faces.at(-1).cpuLayer=-1;
        }
      }
      xz(l,start,r,end,y-.013,'#9b9d96',1);
      // Broad backing paints underneath all detailed faces in the CPU
      // fallback. Otherwise averaged polygon depth can cover distant tiles.
      g.out.faces.at(-1).cpuLayer=-2;
    };
    floor(L,R,z0,z1,0);
    seating(g,0,0,liftZ);
    // Canvas sorts by layer first. The entire track bed (including its
    // backing, rails and ties) is below the solid platform, even edge-on.
    const trackStart=g.out.faces.length;
    floor(L-3,L-.19,z0,z1,-.91,1.7);
    floor(R+.20,R+3,z0,z1,-.91,1.7);
    for(const x of [L-.70,L-2.04,R+.70,R+2.04]){
      box(x,-.78,z0,.08,.105,z1-z0,['#767b7d','#45484a','#b4b6b5'],3);
    }
    for(let z=z0;z<z1-.4;z+=.81){
      for(const x of [L-2.42,R+.35]){
        box(x,-.905,z,2.13,.082,.310,['#4b4e4d','#626564','#6f716f'],2);
      }
    }

    for(const f of g.out.faces.slice(trackStart))f.cpuLayer=(f.cpuLayer||0)-3;

    platformPaving(g,0,0,0,z0,z1);

    // The two galleries are open above the door fascias: upper floor slab,
    // balcony rails, structural glazing and recessed public circulation beyond.
    for(const side of [-1,1]){
      const edge=side*halfWidth;
      const outer=side<0?L-2.66:R+2.64;
      const [a,b]=[Math.min(edge,outer),Math.max(edge,outer)];
      floor(a,b,z0,z1,upper,.93);
      const slabX=side<0?outer:edge;
      deckStructure(slabX,upper-.36,z0,b-a,.36,z1-z0,'#bbc2c0','#c3c6bf');
      yz(upper-.25,z0,upper-.085,z1,edge-side*.011,'#879395',3);
      yz(upper+.974,z0,upper+1.015,z1,edge-side*.013,'#d5d9d3',3);
      yz(upper+.056,z0,upper+.087,z1,edge-side*.014,'#b7c0ba',3);
      for(let z=z0;z<z1-.15;z+=1.64){
        const t=Math.min(z+1.625,z1);
        yz(upper+.105,z+.035,upper+.960,t-.028,edge,'#b5c7c322',4);
        yz(upper+.12,z+.04,upper+.16,t-.03,edge-side*.004,'#dfe9e33a',4);
        yz(upper+.05,z+.012,upper+1.012,z+.050,edge-side*.018,'#9ba7a4',3);
        yz(upper+.5,z+.08,upper+.54,t-.045,edge-side*.007,'#d9e7e71b',4);
      }
      // A rail in front of an actual gallery floor, with a separate shallow
      // return at the back wall. A visitor looking down either side can see
      // around the stand-off columns; no extra doorway or walkable route.
      const backReturn=outer-side*.31;
      for(let z=z0,bayIndex=0;z<z1;z+=2.26,bayIndex++){
        const t=Math.min(z+2.26,z1);
        const bay=z+.20, far=Math.min(t-.12,z+2.12);
        const returning=bayIndex%3===1;
        yz(upper,z,ceil,t,outer,'#9faeb0',2);
        if(far>bay+.10){
          yz(upper+.49,bay,ceil-.54,far,outer-side*.016,
            returning?'#bac5c4':'#c7d1ce',2,0,'#919e9e43');
          if(returning){
            xy(Math.min(outer,backReturn),upper+.20,Math.max(outer,backReturn),ceil-.37,bay,'#8f9d9e',2);
            xy(Math.min(outer,backReturn),upper+.20,Math.max(outer,backReturn),ceil-.37,far,'#b8c0bd',2);
            yz(upper+.17,bay,upper+.28,far,backReturn,'#929f9e',3);
            xz(Math.min(outer,backReturn),bay,Math.max(outer,backReturn),far,upper+.168,'#a8b5b0',2);
          }
        }
        yz(upper+.08,z,upper+.21,t,outer-side*.028,'#99a6a4',3);
        yz(ceil-.36,z,ceil-.28,t,backReturn,'#aebdbb',3);
        yz(3.315,z,3.55,t,edge+side*.26,'#a9aaa3',2);
        yz(3.58,z,upper-.38,t,edge+side*.91,'#606f70',2);
        const mid=(a+b)*.5;
        xz(a+.14,z+.08,b-.14,z+.118,ceil-.034,'#aeb9b0',3);
        disk(mid-side*.23,z+.63,.185,ceil-.015,'#a6aaa7',3);
        disk(mid-side*.23,z+.63,.132,ceil-.022,'#fffaf1',5);
        yz(3.32,z,3.39,t,edge+side*.194,'#6b7680',4);
        yz(4.04,z,4.095,t,edge+side*.156,'#c1cfca',3);
      }
      const galleryColumns=side<0?[-2.6,10.50,23.55,36.60]:[2.1,15.15,28.20,41.25];
      for(const z of galleryColumns){
        const x=edge+side*1.26,r=.242;
        const p=(a,y)=>[x+r*Math.cos(a),y,z+r*Math.sin(a)];
        for(let j=0;j<24;j++){
          const a=j/24*TAU,b=(j+1)/24*TAU;
          face([p(a,upper+.009),p(b,upper+.009),p(b,ceil-.018),p(a,ceil-.018)],'#b8c3c2',3);
          g.out.faces.at(-1).smoothRadial=[x,z];
        }
      }
      // In the two opposing finished-station photos, the glazed shoulder
      // bows into the void below the railing, in front of the deck face.
      // The gallery deck, curved shell and PSD line remain separate layers.
      // Fractional offsets are authored here, not as-built dimensions.
      const shoulder=[
        [.075,upper-.071],[-.43,upper-.085],
        [-.44,upper-1.086],[.097,upper-1.244],
      ];
      const arc=(t,z,proud=0)=>{
        const u=1-t, weights=[u*u*u,3*u*u*t,3*u*t*t,t*t*t];
        const o=weights[0]*shoulder[0][0]+weights[1]*shoulder[1][0]+weights[2]*shoulder[2][0]+weights[3]*shoulder[3][0];
        const h=weights[0]*shoulder[0][1]+weights[1]*shoulder[1][1]+weights[2]*shoulder[2][1]+weights[3]*shoulder[3][1];
        return [edge+side*(o-proud),h,z];
      };
      for(let z=z0;z<z1-.10;z+=2.29){
        const t=Math.min(z+2.29,z1);
        // Outer side of the glazing has enough room to read as a volume.
        yz(upper-1.222,z,upper-.31,t,edge+side*.29,'#566167',2);
        for(let j=0;j<10;j++){
          const a=j/10,b=(j+1)/10;
          const glass=j<2?'#abbabdad':j<6?'#6c7f85a3':'#65787da9';
          face([arc(a,z),arc(a,t),arc(b,t),arc(b,z)],glass,9);
          face([arc(a,z+.015,.020),arc(a,z+.091,.020),arc(b,z+.091,.020),arc(b,z+.015,.020)],'#d3d9d4',3);
          face([arc(a,z+.094,.021),arc(a,z+.109,.021),arc(b,z+.109,.021),arc(b,z+.094,.021)],'#6b797eb5',3);
        }
        for(const [j,w,c] of [[.024,.035,'#cad0cd'],[.72,.019,'#d1d9d698'],[.96,.039,'#aebbbf']]){
          face([arc(j,z,.023),arc(j,t,.023),arc(j+w,t,.023),arc(j+w,z,.023)],c,3);
        }
      }
    }

    // Suspended black recessed channels and round luminaires are consistent
    // in both cameras. The outer ceiling panes retain actual scale through joints.
    xz(L-2.66,z0,R+2.67,z1,ceil+.085,'#8d9090',2);
    g.out.faces.at(-1).cpuLayer=-2;
    const roofStart=g.out.faces.length;
    for(let z=z0,i=0;z<z1-.01;z+=1.55,i++){
      const end=Math.min(z+1.55,z1);
      const recess=(i%2===1), slotA=z+.51, slotB=Math.min(end,z+1.13);
      for(let x=L-2.66,j=0;x<R+2.62;x+=1.72,j++){
        const right=Math.min(R+2.63,x+1.72);
        const chunk=(a,b,c,d)=>{
          if(c-a<.02||d-b<.02)return;
          xz(a+.007,b+.007,c-.007,d-.007,ceil,stones[(j+i*3)%stones.length],2);
        };
        if(!recess||slotB-slotA<.07||right < -4.39||x>4.28){chunk(x,z,right,end);continue;}
        chunk(x,z,right,slotA);chunk(x,slotB,right,end);
        chunk(x,slotA,Math.min(right,-4.39),slotB);
        chunk(Math.max(4.28,x),slotA,right,slotB);
      }
      if(!recess||slotB-slotA<.07)continue;
      xz(-4.40,slotA,4.29,slotB,ceil+.028,'#14161b',6);
      for(const x of [-3.05,-.13,2.77]){
        const cz=(slotA+slotB)*.5;
        disk(x,cz,.198,ceil+.014,'#bfc6c3',3);
        disk(x,cz,.149,ceil+.009,'#fffcf0',5);
      }
    }

    // Paint the high roof before the ceiling under the B1 slab.
    for(const f of g.out.faces.slice(roofStart))f.cpuLayer=-.96;
    g.out.platformLift={islandMinX:L,islandMaxX:R,shaftMinX:shaftL,shaftMaxX:shaftR,
      shaftMinZ:shaftFront,shaftMaxZ:liftZ,flightFootZ:flightStart,escalatorFootZ:escalatorStart};
    xy(L,0,R,ceil-.035,z0,'#aebbb9',2);
    g.out.faces.at(-1).cpuLayer=-.95;
    // #397–398, facing away from EV2. This service bay is scenery beyond
    // the walk boundary. Both side aisles and the tactile strip stay clear.
    const underside=upper-.36;
    function serviceBay(z){
      const start=g.out.faces.length;
      const l=-2.28,r=1.50;
      const panel=(a,b,y,h,offset,fill,mat=2)=>{
        xy(a,y,b,y+h,z+offset,fill,mat);
        // Thin decals stay with the vertical panel they belong to.
        const f=g.out.faces.at(-1);
        f.cpuAnchor=[(l+r)/2,1.50,z];
        f.cpuBias=-offset;
      };
      for(const x of [l,r])yz(0,z0,underside,z,x,'#9fa6a4',2);
      panel(l,r,0,underside,0,'#848e8e');
      for(let i=0;i<6;i++){
        const a=l+(r-l)*i/6;
        panel(a+.005,a+(r-l)/6-.005,.08,underside-.08,.005,i%2?'#cbd0cb':'#ced3ce');
      }
      // Flush double doors with metal jambs, handles and safety plaques.
      panel(l+.07,l+1.45,0,2.46,.014,'#788588',3);
      for(const x of [l+.11,l+.76]){
        panel(x,x+.64,.018,2.39,.024,'#d9ddd6');
        panel(x+.23,x+.41,1.88,.132,.032,'#994549');
        panel(x+.15,x+.49,1.48,.25,.032,'#edece4');
        for(let j=0;j<3;j++)panel(x+.19,x+.44,1.54+j*.058,.017,.038,'#737e7f');
      }
      for(const x of [l+.70,l+.80])panel(x,x+.025,.88,.22,.042,'#545d60',3);
      panel(.81,1.43,.08,1.96,.018,'#82383b');
      panel(.84,1.40,.12,1.87,.027,'#b73d40');
      panel(.89,.93,1.1,.17,.036,'#ccd2ce',3);
      panel(1.02,1.24,1.78,.073,.036,'#f4e8d7');
      for(const x of [-.32,.035,.39]){
        panel(x,x+.28,1.41,.35,.014,'#e9ece6');
        panel(x,x+.28,1.68,.08,.022,x>.3?'#ad5445':'#345f83');
        for(let j=0;j<3;j++)panel(x+.035,x+.24,1.48+j*.052,.015,.024,'#83908f');
      }
      for(const f of g.out.faces.slice(start))f.cpuLayer=-.92;
      // #398: the white AED cabinet stands between the bins and the
      // double doors. Keep the plaques and the face on the same depth key.
      const aed=-.55, front=z+.34;
      box(aed-.17,0,z+.04,.34,1.66,.30,['#eef1ec','#a1aca9','#d8dedb'],3);
      const badge=(x,y,w,h,d,color)=>{
        xy(aed+x,y,aed+x+w,y+h,front+d,color,3);
        Object.assign(g.out.faces.at(-1),{cpuAnchor:[aed,.83,front],cpuBias:-d});
      };
      badge(-.14,1.16,.28,.36,.006,'#244e51');
      badge(-.11,1.20,.22,.26,.012,'#95ba51');
      badge(-.025,1.24,.05,.18,.018,'#f5faf3');
      badge(-.085,1.30,.17,.055,.019,'#f5faf3');
      badge(-.14,.51,.022,.16,.006,'#657572');
      sign(aed,1.81,front+.01,'AED',.125,{width:.35,height:.20,yaw:Math.PI,
        bg:'#f5f6ed',color:'#a93439',frontOnly:true,projectPanel:true,minPx:1});
      const steel=['#96a19e','#818d8b','#aeb6ab'],lid=['#39444a','#323d41','#555f5e'];
      for(const x of [-.085,.36,.805]){
        const yellow=x===.36,h=yellow ? .87 : .61,w=yellow ? .42 : .38;
        box(x-w/2,.02,z+.09,w,h,.40,yellow?['#dfad32','#c28b26','#f1c63f']:steel,3);
        box(x-w/2-.012,h+.02,z+.078,w+.024,.075,.424,lid,3);
        xy(x-.105,h-.125,x+.105,h-.03,z+.496,'#454d4d',3);
        g.out.faces.at(-1).cpuAnchor=[x,h/2+.02,z+.50];
      }
    }
    serviceBay(serviceZ);

    // B1 aperture masks and painter layers are specific to a camera above
    // the slab. Copy only geometry and material into the walkable island.
    const {lead,risers,run,landing,landingIndex}=flights.east;
    const landingZ=flightEnd-lead-landingIndex*run;
    const landingY=upper*(1-(landingIndex+1)/risers);
    const aboveStair=({y,z})=>{
      const distance=landingZ-z;
      const slopeRun=distance-Math.max(0,Math.min(distance,landing));
      return y>=Math.min(upper,landingY-slopeRun*upper/(risers*run));
    };
    const apronVisible=view=>view.y>=upper||view.z>rim;
    const toPlatform=([x,y,z])=>[x-center,y+upper,z+dz];
    const leafY=1.18,callAnchor=[.78,1.49];
    // The near slab has a notch at the lift. Use the same outline for
    // the shaft and the slab edges so Canvas clips only the hidden parts.
    const liftCeiling=[[-halfWidth,z0],[halfWidth,z0],[halfWidth,rim],
      [shaftR,rim],[shaftR,shaftFront],[shaftL,shaftFront],[shaftL,rim],[-halfWidth,rim]]
      .map(([x,z])=>[x,underside,z]);
    for(const {p,fill,mat,alpha,tread,riser,nosing,liftPanel,liftAligned,liftBacking,stepCenter,cpuAnchor} of eastAssembly.faces){
      face(p.map(toPlatform),fill,mat);
      const copy=g.out.faces.at(-1);
      if(alpha!=null)copy.alpha=alpha;
      // The B1 apron is hidden from below, but the solid back of the
      // shaft remains visible through the notch, in front of the lights.
      if(!liftBacking&&copy.p.every(v=>v[1]>=upper&&v[2]<liftZ+.1))
        copy.cpuVisible=apronVisible;
      // The closed stair has one-sided treads and risers. A negative
      // nosing bias otherwise pulls their stripes through the soffit.
      if(tread||nosing)copy.cpuVisible=view=>view.y>=copy.p[0][1]&&aboveStair(view);
      if(riser)copy.cpuVisible=view=>view.z<=copy.p[0][2];
      if(nosing)copy.cpuBias=-.10;
      if(cpuAnchor)copy.cpuAnchor=toPlatform(cpuAnchor);
      if(stepCenter){
        // The yellow strip and grooves belong just above their own tread.
        copy.cpuBias=-.009;
        copy.cpuVisible=view=>view.y>=copy.cpuAnchor[1];
      }
      if(liftAligned&&copy.p[0][1]!==copy.p[2][1]){
        // Sort the transom and vertical guide faces at the same height as
        // the leaves. Pitch must not pull the frame through the near post.
        const [a,,b]=copy.p;
        // Anchor each sidelight inside the outer half of its guide
        // (|x| = .92 to 1.04) so grazing views keep glass over steel.
        const sidePane=liftPanel!=null&&a[0]*b[0]>0;
        const x=sidePane?Math.sign(a[0])*1.02:(a[0]+b[0])/2;
        copy.cpuAnchor=[x,leafY,(a[2]+b[2])/2];
      }else if(liftPanel!=null){
        // Local groups keep the button label and exit pictogram attached
        // to their own panels in oblique views, independent of the leaves.
        const xs=copy.p.map(v=>v[0]);
        const anchor=Math.min(...xs)>.62?callAnchor:Math.max(...xs)<-.62?[-.91,1.46]:[0,leafY];
        copy.cpuAnchor=[...anchor,shaftFront+liftPanel];
      }
    }
    for(const {x,y,z,layer,b2Vista,...style} of eastAssembly.signs){
      const sign={...style,x:x-center,y:y+upper,z:z+dz};
      if(y>=0&&z<=lift.maxZ)sign.cpuVisible=apronVisible;
      // The card sits to the right of its sorting anchor. From the left
      // aisle its own backing would otherwise paint over the pictograms.
      if(y<0&&sign.panel==='lift-instructions')sign.cpuAnchor=[...callAnchor,sign.z];
      g.out.signs.push(sign);
    }
    // Carry the B1 slab up to the door, then only along the two wings.
    for(const [a,b,end] of [[-halfWidth,shaftL,rim],[shaftL,shaftR,shaftFront],[shaftR,halfWidth,rim]]){
      floor(a,b,z0,end,upper,.93);
      deckStructure(a,underside,z0,b-a,.36,end-z0,'#bbc2c0','#c3c6bf',
        a===shaftR?shaftFront:end,b===shaftL?shaftFront:end);
      // Local ceiling in photos #153 and #397. Clip each panel to the
      // three slab edges, including the recessed opening over the doors.
      g.out.faces.at(-1).cpuLayer=-.84;
      const ceiling=(l,u,r,v,drop,tint,mat,layer)=>{
        xz(l,u,r,v,underside-drop,tint,mat);
        Object.assign(g.out.faces.at(-1),{cpuBelow:underside,cpuLayer:layer});
      };
      for(let z=z0,i=0;z<end-.02;z+=1.25,i++){
        const back=Math.min(z+1.25,end);
        for(let j=0;j<2;j++){
          const x=a+(b-a)*j/2;
          ceiling(x+.007,z+.007,x+(b-a)/2-.007,back-.007,.012,
            (i+j)%2?'#d2d3cc':'#dadbd3',2,-.83);
        }
        if(i%2||back-z<.96)continue;
        ceiling(a,z+.49,b,z+.75,.022,'#252b2f',6,-.82);
        const x=(a+b)/2;
        ceiling(x-.46,z+.518,x+.46,z+.722,.032,'#fffbe8',5,-.81);
      }
    }
    for(const [a,b] of [[-halfWidth,shaftL],[shaftR,halfWidth]]){
      xy(a,upper+.105,b,upper+.96,rim,'#b5c7c330',4);
      xy(a,upper+.974,b,upper+1.015,rim,'#d5d9d3',3);
      for(let x=a;x<b-.2;x+=1.64)xy(x,upper+.05,x+.04,upper+1.012,rim,'#9ba7a4',3);
    }
    // Hitachi's passenger-facing blue/white livery and three cars. This
    // stationary set has no timing, machinery or operational behavior.
    // The scene compresses length along the rails; real set length 61.5 m
    // is reference context, not a claim that these are as-built coordinates.
    const carTrack=R+1.36, carHalf=.93;
    const photoBay=cars[0].bays.at(-1);
    const screens=[];
    let start=z0;
    for(const {bays} of cars)for(const bay of bays){
      if(!bay.door)continue;
      screens.push({q:start,t:bay.q,mid:(start+bay.q)/2,door:false},bay);
      start=bay.t;
    }
    screens.push({q:start,t:z1,mid:(start+z1)/2,door:false});
    const carBlue='#1260a7', carLight='#e3e9e7', carGlass='#2e4d60';
    const carSide=carTrack-carHalf;
    function carSideBand(x,y0,y1,a,b,col,mat){yz(y0,a,y1,b,x,col,mat);}
    function trainNose(z,s){
      const end=z+s*.43;
      const point=(dx,y,t)=>[carTrack+dx,y,z+(end-z)*t];
      // Rounded, slightly raked nose; construct from broad planes rather
      // than texture decals or high-density circles.
      face([point(-carHalf,-.43,0),point(-.77,-.43,1),point(-.77,1.39,1),point(-carHalf,1.57,0)],carLight,3);
      face([point(carHalf,-.43,0),point(.77,-.43,1),point(.77,1.39,1),point(carHalf,1.57,0)],carLight,3);
      face([point(-.77,1.39,1),point(.77,1.39,1),point(.64,1.78,.20),point(-.64,1.78,.20)],carLight,3);
      xy(carTrack-.77,-.43,carTrack+.77,1.39,end,carLight,3);
      const fz=end+s*.008;
      xy(carTrack-.66,.49,carTrack+.66,1.26,fz,carBlue,3);
      face([[carTrack-.63,.75,fz+s*.006],[carTrack+.63,.75,fz+s*.006],[carTrack+.51,1.22,fz+s*.006],[carTrack-.51,1.22,fz+s*.006]],'#243e50',3);
      xy(carTrack-.62,.33,carTrack-.44,.40,fz+s*.011,'#f7f0d7',5);
      xy(carTrack+.44,.33,carTrack+.62,.40,fz+s*.011,'#f7f0d7',5);
    }
    const trainStart=g.out.faces.length;
    for(const [i,{a,b,bays}] of cars.entries()){
      // Window and door faces are short repeated strips for stable Canvas
      // painter ordering; WebGL places them in one cached solid mesh.
      xz(carSide,a,carTrack+carHalf,b,-.44,'#333e45',3);
      xz(carSide,a,carTrack+carHalf,b,1.65,'#c2ccc9',3);
      xz(carTrack-.73,a,carTrack+.73,b,1.78,carLight,3);
      for(const side of [-1,1]){
        const x=carTrack+side*carHalf;
        face([[x,1.65,a],[carTrack+side*.73,1.78,a],[carTrack+side*.73,1.78,b],[x,1.65,b]],'#d2dcda',3);
        carSideBand(x,-.44,1.65,bays.at(-1).t,b,carLight,3);
        for(const {q,t,door,mid} of bays){
          const first=g.out.faces.length;
          carSideBand(x,-.44,1.65,q,t,carLight,3);
          carSideBand(x+side*.004,-.28,.07,q,t,'#556975',3);
          carSideBand(x+side*.005,.13,.49,q,t,carBlue,3);
          carSideBand(x+side*.004,1.47,1.55,q,t,'#1f74b0',3);
          if(door){
            carSideBand(x+side*.011,.04,1.418,q+.37,t-.35,'#9eafb3',3);
            carSideBand(x+side*.014,.53,1.292,q+.46,t-.44,carGlass,3);
            carSideBand(x+side*.017,.12,1.418,mid-.016,mid+.016,'#3c5260',3);
          }else{
            carSideBand(x+side*.011,.57,1.347,q+.17,t-.19,'#96aab2',3);
            carSideBand(x+side*.014,.629,1.294,q+.23,t-.25,carGlass,3);
            carSideBand(x+side*.017,1.159,1.204,q+.24,t-.26,'#b2c8c635',4);
          }
          // At grazing angles a pane's centroid can be farther away than
          // the body underneath. Keep the facing bay in paint order and
          // ahead of the opposite car wall, even when looking along it.
          if(side<0){
            const anchor=[x,.60,mid];
            for(let j=first;j<g.out.faces.length;j++){
              g.out.faces[j].cpuAnchor=anchor;
              g.out.faces[j].cpuLayer=-2.4;
            }
          }
        }
      }
      if(i===0)trainNose(a,-1);else xy(carTrack-.80,-.33,carTrack+.80,1.62,a,'#46545b',3);
      if(i===2)trainNose(b,1);else{
        xy(carTrack-.80,-.33,carTrack+.80,1.62,b,'#46545b',3);
        box(carTrack-.68,-.23,b,.1+1.26,1.69,carGap,['#263138','#37454b','#4b585d'],3);
      }
    }

    // Even the nearest car end is beyond the glazing in every playable
    // view. Sort its faces together between the track and the platform.
    for(const f of g.out.faces.slice(trainStart))f.cpuLayer??=-2.5;

    // Frosted platform doors with measured-sense depth, repeating slim bright
    // frames and subdued interior beyond. Nothing is inferred about hardware.
    for(const side of [-1,1]){
      const ex=side<0?L:R;
      const at=o=>ex+side*o;
      for(const [k,bay] of screens.entries()){
        const {q:z,t,mid,door}=bay;
        const stationName=door&&k%4===3;
        const recess=g.out.faces.length;
        yz(.12,z,2.71,t,at(1.87),'#1e282d',2);
        yz(.225,z+.15,1.045,t-.105,at(1.75),'#435153',3);
        yz(1.22,z+.11,1.37,t-.10,at(1.73),'#293e63',3);
        // The wall behind the train must not mask it in the CPU painter.
        for(const f of g.out.faces.slice(recess))f.cpuLayer=-2.75;
        // Retain the dark falloff and full door frames; the train-side
        // glazing lets the blue waist stripe read as an object behind it.
        const trainBay=side>0&&t>carA&&z<cars.at(-1).b;
        yz(.23,z+.11,2.46,t-.09,at(.054),trainBay?'#52687971':k%2?'#3e4c56bc':'#43515abe',10);
        yz(.075,z,.22,t,at(.023),'#565a57',3);
        yz(2.48,z,2.745,t,at(.008),'#252b2c',3);
        yz(2.298,z+.10,2.37,t-.10,at(.047),'#cfd3ca',3);
        yz(1.11,z+.10,1.165,t-.098,at(.045),'#cfd1c5',3);
        yz(1.33,z+.066,1.43,t-.056,at(.045),'#aab9b017',4);
        for(const j of door?[z+.025,z+.36,mid-.033,t-.36]:[z+.025,t-.09]){
          yz(.12,j,2.645,j+.046,at(.033),j===mid-.033?'#929d9e':'#aeb6ada8',3);
          yz(.12,j+.052,2.645,j+.067,at(.037),'#20272a',6);
        }
        if(door)for(const q of [mid-.15,mid+.08]){
          yz(1.44,q,1.55,q+.056,at(.006),'#e2dfce',5);
          yz(1.49,q+.009,1.533,q+.043,at(.003),'#35434b',5);
        }
        yz(2.74,z,2.88,t,at(-.004),'#b9c2bc',3);
        yz(2.89,z,3.258,t,at(-.026),stationName?PSD_FASCIA:'#e1e1d7',2);
        if(stationName){
          if(side===1 && bay===photoBay){
            // A single readable plaque on the front of the gallery fascia
            // in the B2 side viewpoint; keep the other bays unaccented.
            const plaqueWidth=t-z, plaqueY=3.075;
            const lo=mid-plaqueWidth/2,hi=mid+plaqueWidth/2;
            box(at(-.24),plaqueY-.21,lo,.045,.42,hi-lo,['#203d85','#263a66','#465d8e'],3);
            sign(at(-.255),plaqueY,mid,'Bến Thành',.196,{width:plaqueWidth,height:.42,projectPanel:true,depthBias:-.1,minPx:2,bg:'#203d85',secondary:'Ben Thanh',yaw:Math.PI/2,frontOnly:true});
          }else{
            sign(at(-.05),3.062,mid,'Bến Thành',.130,{width:(t-z)*.94,height:.344,bg:'#223e9c',secondary:'Ben Thanh',yaw:side*Math.PI/2});
          }
          yz(2.903,z+.045,2.928,t-.044,at(-.059),'#406cc6',5);
        }else{
          yz(3.025,z+.08,3.105,t-.080,at(-.052),'#e9e9e1',2);
          yz(3.050,z+.104,3.059,t-.104,at(-.062),'#87a2bc',5);
          for(let q=z+.17;q<t-.13;q+=.135)yz(3.044,q,3.066,q+.011,at(-.065),'#486ca5',5);
        }
        if(side>0&&!door&&k%4===0&&t-z>1.5){
          // Schematic header line, not a route map that can be used at the station.
          const lineZ=mid-(t-z)*.36,lineEnd=mid+(t-z)*.36;
          yz(3.020,lineZ-.045,3.202,lineEnd+.045,at(-.084),'#e6ece7',5);
          yz(3.096,lineZ,3.121,lineEnd,at(-.087),'#1a62a5',5);
          for(let i=0;i<7;i++){
            const q=lineZ+(lineEnd-lineZ)*i/6;
            yz(3.072,q-.012,3.145,q+.012,at(-.092),i===0?'#e9ae48':'#40638b',5);
          }
        }
        yz(3.262,z,3.313,t,at(-.012),'#b6c2b8',3);
      }
    }

    // Round ribbed aluminum columns: panel grooves are expressed geometrically
    // here, with a polished foot and a midpoint belt seam.
    function cylinder(x,z,r,h){
      const shades=['#d3d8d4','#d9ddd8','#e0e3dd','#e3e6df','#d9ddd8','#cfd5d1','#c4cbc8','#bec6c4','#cad0cc'];
      const segments=42;
      // The painter sorts by mean depth. Split any upright near the
      // crossbar so their ceiling ends cannot pull the base over the text.
      const split=Math.abs(z-(layout.beamZ+dz))<1.6;
      // At grid 18 a downward view can project the upper half of a
      // column over the nearer steps. Keep its depth local to each band.
      // A tall face centred above the viewer can hide a nearer display
      // on a downward look. Bound the depth error at the display bays.
      const displayBay=pillars.bays.some(b=>Math.abs(z-b.near-dz)<.001);
      let heights=[.091,h];
      if(displayBay)heights=[.091,.92,1.74,2.8,4.35,6.5,h];
      else if(z>flightStart&&z<flightEnd)heights=[.091,.55,1,1.5,2,2.6,3.2,4,5,6.5,h];
      else if(split)heights=[.091,3.2,h];
      for(let j=0;j<segments;j++){
        const a=j/segments*TAU,b=(j+1)/segments*TAU,m=(a+b)/2;
        const ring=(rho,t,y)=>[x+rho*Math.cos(t),y,z+rho*Math.sin(t)];
        const tint=shades[Math.min(shades.length-1,Math.floor((Math.sin(m+1.75)+1)*4.0))];
        for(let k=1;k<heights.length;k++){
          const low=heights[k-1],high=heights[k];
          face([ring(r,a,low),ring(r,b,low),ring(r,b,high),ring(r,a,high)],tint,3);
          g.out.faces.at(-1).smoothRadial=[x,z];
          if(j%2===0)face([ring(r+.001,a,low),ring(r+.001,a+.017,low),
            ring(r+.001,a+.017,high),ring(r+.001,a,high)],'#67767541',3);
        }
        face([ring(r+.021,a,.008),ring(r+.021,b,.008),ring(r+.021,b,.091),ring(r+.021,a,.091)],
          j%4===1?'#c7d0c7':'#a5b1ab',3);
        const belt=h*.50;
        face([ring(r+.003,a,belt),ring(r+.003,b,belt),ring(r+.003,b,belt+.022),
          ring(r+.003,a,belt+.022)],'#a1a9a2',3);
      }
    }
    for(const [x,z,r] of columns)cylinder(x,z,r,ceil-.026);
    // The far columns and balustrades also project onto the ceiling when
    // looking up from the lift. The roof and floor already paint behind it.
    for(const f of g.out.faces){
      if((f.cpuLayer??f.layer??0)>=0&&f.p.some(([,y,z])=>y>underside&&z<flightStart))
        f.cpuOccluder=liftCeiling;
    }
    const {extinguisherBounds,displayBounds}=platformFixtures(g,0,0,dz);

    // Approach deck stands over the lower island, correctly open on the
    // near side so descent looks into space rather than at a painted wall.
    floor(-halfWidth,halfWidth,flightEnd,z1,upper,.82);
    deckStructure(-halfWidth,upper-.27,flightEnd,2*halfWidth,.27,z1-flightEnd,'#b3beb9','#9da8a3');
    const [stairL,stairR]=bank.fixed, rampL=bank.lanes.at(-1)[0], rampR=bank.lanes[0][1];
    for(const [l,r] of [[-halfWidth,rampL-.05],[stairR+.02,halfWidth]]){
      xy(l,upper+.11,r,upper+1.02,flightEnd+.018,'#8dabb455',4);
      xy(l,upper+.99,r,upper+1.04,flightEnd-.001,'#b9c5c2',3);
      xy(l,upper+.08,r,upper+.14,flightEnd-.014,'#bbc5be',3);
      for(let x=l;x<r;x+=.57)box(x,upper+.03,flightEnd-.016,.043,1.044,.058,['#8c9d9b','#7c8e8b','#d5dcd4'],3);
    }
    // Posts sit inboard, beside the two outer handrails (#06 and #07).
    function signBeam(z,y){
      for(const x of beamPosts)box(x-postHalf,0,z,2*postHalf,y-.245,postDepth,['#173870','#142c56','#495e86'],3);
      const navy=['#234b96','#163165','#45619e'];
      box(-4.42,chordY,z,8.84,.065,.095,navy,2);
      for(const x of beamTies)box(x-.036,y+.245,z,.072,chordY-y-.245,.086,navy,2);
    }
    const beamZ=layout.beamZ+dz,beamY=2.36,frontZ=beamZ-.026,backZ=beamZ+.119;
    signBeam(beamZ,beamY);
    const postBounds=beamPosts.map(x=>({minX:x-postHalf-.16,maxX:x+postHalf+.16,
      minZ:beamZ-.16,maxZ:beamZ+postDepth+.16}));
    function waymark(x,z,vn,en,w,yaw=0,size=.166,more={}){sign(x,beamY,z,vn,size,{width:w,height:.418,
      bg:'#ffcf37',color:'#282a26',secondary:en,secondaryColor:'#252925',yaw,frontOnly:true,minPx:1,projectPanel:true,depthBias:-.16,...more});}
    box(-4.42,beamY-.245,beamZ,8.84,.49,.095,['#183879','#173589','#274988'],2);
    sign(0,beamY,frontZ,'↑  Lối ra',.24,{height:.458,width:4.48,bg:'#ffcf37',color:'#282a26',secondary:'Exit',secondaryColor:'#252925',yaw:0,frontOnly:true,projectPanel:true,minPx:1,depthBias:-.15});
    sign(0,beamY,backZ,'← 2    đi Bến Xe Suối Tiên    1 →',.26,{width:6.54,height:.50,projectPanel:true,depthBias:-.24,bg:'#183a98',color:'#f1f4f1',secondary:'for Suoi Tien Terminal',yaw:Math.PI,frontOnly:true,minPx:2});
    for(const side of [-1,1])waymark(side*3.84,backZ,'↑ Thang máy','Elevator',1.14,Math.PI,.13,{height:.50,minPx:2,projectPanel:true,depthBias:-.24});
    // Public labels at both regular platform edges; no imported logos or maps.
    const pose=(x,y,z,yaw,pitch,fov,horizontalFov,centerY=.50)=>({x,y,z,yaw,pitch,fov,horizontalFov,centerY});
    const bottom=pose(.26,1.63,escalatorStart-1.25,Math.PI,-.015,.94,1.28);
    const gallery=pose(.75,upper+1.60,flightEnd+2.80,Math.PI,-.105,.90,1.32,.44);
    const upperHead=pose(1.06,upper+1.64,flightEnd+.67,Math.PI,-.42,1.18,1.45,.48);
    // Follow each run and the flat landing without interpolating through
    // it. The two floors use exactly the same riser count and profile.
    const stepPose=(z,y,pitch)=>pose(1.06,y+1.62,z,Math.PI,pitch,1.12,1.38,.48);
    const descent=[
      stepPose(flightEnd+.32,upper,-.44),
      stepPose(flightEnd-lead,upper,-.46),
      stepPose(landingZ,landingY,-.38),
      stepPose(landingZ-landing,landingY,-.33),
      stepPose(flightStart,0,-.09),
      stepPose(flightStart-.65,0,-.045),
      bottom,
    ];
    const platformPhoto=pose(.06,1.63,liftZ+3.84,-.009,.095,.98,1.26,.505);
    const platformSide=pose(1.35,1.63,photoBay.mid,Math.PI/2,.02,1.13,1.38,.50);
    // Photo inspection pose only; not a route or a surveyed relative
    // position. Both levels, guards and door rows use this same atrium.
    const lookout=pose(5.95,upper+1.53,rim+1.65,-.78,-.39,1.03,1.48,.465);


    return {
      scene:g.out,upper,descent,lookout,
      approach:{
        floorY:upper,scene:g.out,camera:gallery,
        bounds:{minX:-3.75,maxX:3.75,minZ:flightEnd+.50,maxZ:41.6},
        obstacles:columns.filter(([,z])=>z>flightEnd).map(([x,z,r])=>({minX:x-r-.15,maxX:x+r+.15,minZ:z-r-.15,maxZ:z+r+.15})),
        checkpoints:[{id:'stairs',label:'Tới đầu thang bộ',pose:upperHead}],
        photoPose:upperHead,
        desc:'Từ lối xuống, bạn đã nhìn thấy cả hai mép ke B2. Thang bộ nằm cạnh hai thang cuốn.',
      },
      platform:{
        floorY:0,scene:g.out,camera:bottom,
        bounds:{minX:L+.98,maxX:R-.94,minZ:shaftFront-3,maxZ:flightStart+5.4},
        obstacles:[...postBounds,...displayBounds,...extinguisherBounds,
          {minX:rampL-.22,maxX:rampR+.22,minZ:escalatorStart-bank.railReach-.16,maxZ:flightEnd},
          {minX:stairL-.20,maxX:stairR+.20,minZ:flightStart-.22,maxZ:flightEnd},
          {minX:-benchHalf-.16,maxX:benchHalf+.16,minZ:liftZ+.18,maxZ:liftZ+benchEnd+.16},
          {minX:shaftL-.2,maxX:shaftR+.2,minZ:shaftFront-.45,maxZ:liftZ+.2},...columns.map(([x,z,r])=>({minX:x-r-.16,maxX:x+r+.16,minZ:z-r-.16,maxZ:z+r+.16}))],
        checkpoints:[
          {id:'station-sign',label:'Nhìn lại cụm thang từ ke ga',pose:platformPhoto},
          {id:'screen-doors',label:'Xem cửa chắn ke ga',pose:platformSide},
        ],
        photoPose:platformPhoto,
        desc:'Bạn đang ở giữa hai dãy cửa chắn ke ga. Đoàn tàu Tuyến 1 đỗ trong cảnh minh họa; bảng mô phỏng không báo giờ thật.',
      },
    };
  };
})();

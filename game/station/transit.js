/* A shared public atrium for the upper landing and the B2 island.
   Original illustrative geometry, matched to the opposite camera axes in
   Nikken/Oki completed views #06/#07, not an as-built station map. */
(() => {
  'use strict';
  const TAU=Math.PI*2;
  const ISLAND_LEFT=-6.3, ISLAND_RIGHT=6.15;
  const ISLAND_STONE=['#e1ddd3','#d2d0c6','#dbd6cb','#d9d5ca','#d1cfc5','#e2dfd4','#d8d6cc'];
  const TACTILE_STONE='#d8b145', TACTILE_LIGHT='#e4be4e';
  const PSD_GLASS=['#43515a','#3e4c56'], PSD_FRAME='#cfd3ca', PSD_FASCIA='#183a98';

  // One shared scenery-only Line 1 island visible through the two B1
  // openings, separate from the playable B2 space.
  window.MetroStationB2Slice = (g,{x:ox,y:oy,z:oz,minZ,maxZ,decks,liftBayColumnZ,eastMinZ=Infinity})=>{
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
    // Scenic crop: the existing platform's door/stone palette and tactile
    // cue at the stair landing; no added operating signs, train, lift or path.
    for(const [a,b,start,end] of [
      [left+.52,left+.97,z0,z1],[right-.91,right-.49,z0,z1],
      ...decks.map(z=>[2.67,3.08,z-oz-1.2,z-oz+4.9]),
    ]){
      for(let z=start,i=0;z<end-.012;z+=.43,i++){
        floor(a,z,b,Math.min(z+.43,end),.016,i%7===3?TACTILE_LIGHT:TACTILE_STONE,8,'tactile');
      }
    }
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
    for(const deck of decks){
      const beamZ=deck-oz;
      for(const x of [-4.25,4.25]){
        g.box(ox+x-.043,oy,oz+beamZ,.086,2.55,.11,['#274782','#17305a','#365b99']);
        for(const f of g.out.faces.slice(-6))Object.assign(f,{mat:2,b2SlicePart:'beam'});
      }
      for(const [a,b,c] of [[-4.42,-3.27,'#e5c04b'],[-3.27,3.27,PSD_FASCIA],[3.27,4.42,'#e5c04b']]){
        g.xy(ox+a,oy+2.10,ox+b,oy+2.62,oz+beamZ+.09,c);mark(2,'beam');
        g.xz(ox+a,oz+beamZ,ox+b,oz+beamZ+.09,oy+2.10,'#324467');mark(2,'beam');
      }
      // Readable platform legend on the blue crossbar as seen down the stairs (Nikken #06 / photo 388).
      g.sign(ox,oy+2.36,oz+beamZ+.115,'← 2   đi Bến Xe Suối Tiên   1 →',.26,{
        bg:PSD_FASCIA,color:'#f2f5f2',secondary:'for Suoi Tien Terminal',
        width:6.3,height:.50,yaw:Math.PI,frontOnly:true,minPx:2,maxPx:22,layer:-3.9,b2Vista:true
      });
      if(deck>eastMinZ-.5){
        for(const tx of [-3.84,3.84]){
          g.sign(ox+tx,oy+2.36,oz+beamZ+.115,'↑ Thang máy',.13,{
            bg:'#e5c04b',color:'#1c2224',secondary:'Elevator',
            width:1.10,height:.50,yaw:Math.PI,frontOnly:true,minPx:2,maxPx:14,layer:-3.9,b2Vista:true
          });
        }
      }
    }
    for(const z of [.4,9.0,16.4,liftBayColumnZ-oz,31.35])for(const x of [-3.75,3.70]){
      const r=.43;
      const ring=(i,y)=>[ox+x+r*Math.cos(i*TAU/16),oy+y,oz+z+r*Math.sin(i*TAU/16)];
      const tones=['#dce2df','#c4cbca','#a4abac','#bac6c4'];
      for(let i=0;i<16;i++){
        g.face([ring(i,.02),ring(i+1,.02),ring(i+1,4.67),ring(i,4.67)],tones[Math.floor(i/4)]);
        mark(3,'column');
      }
    }
  };

  window.MetroStationTransit = function MetroStationTransit({scene}) {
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
    function deckStructure(x,y,z,w,h,d,front,side){
      // The tile-and-grout surface above is the only deck top. Drawing a
      // second coplanar cap here competes with the tiles in WebKit's depth
      // buffer; keep the original four fascia faces and the underside.
      xy(x,y,x+w,y+h,z,front);
      xy(x,y,x+w,y+h,z+d,front);
      yz(y,z,y+h,z+d,x,side);
      yz(y,z,y+h,z+d,x+w,side);
      xz(x,z,x+w,z+d,y,side);
      // A CPU painter sorts a broad slab by mean depth; from above its
      // physically hidden underside must not paint over the visible tiles.
      g.out.faces.at(-1).cpuBelow=y;
    }
    const disk=(x,z,r,y,color,m)=>{
      const points=Array.from({length:14},(_,j)=>[x+r*Math.cos(j/14*TAU),y,z+r*Math.sin(j/14*TAU)]);
      face(points,color,m);
    };
    const L=ISLAND_LEFT,R=ISLAND_RIGHT,z0=-10,z1=43,upper=4.67,ceil=8.85;
    const flightStart=16.9,flightEnd=32.65;
    g.out.light={room:2,height:ceil,pitch:3.1,offset:2.7,phase:1.7};
    // Two regular rows flank the stair bank and the lift, as in the public
    // photo looking down from the B1 stair head. Spacing is illustrative.
    const columns=[34.5,26,17.5,9,.5].flatMap(z=>[[-3.75,z,.46],[3.70,z,.46]]);
    g.out.contact=columns.map(([x,z,r])=>[x,z,r,.38]).concat([
      [-1.10,18.1,1.38,.14],[.8,23.2,1.16,.14],[-4.7,10,.51,.07],[5.77,14.2,.50,.12]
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
        }
      }
      xz(l,start,r,end,y-.013,'#9b9d96',1);
      // Broad backing paints underneath all detailed faces in the CPU
      // fallback. Otherwise averaged polygon depth can cover distant tiles.
      g.out.faces.at(-1).cpuLayer=-2;
    };
    floor(L,R,z0,z1,0);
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

    function tactile(l,r,a,b,across=false){
      const step=.43;
      for(let u=a,i=0;u<b-.01;u+=step,i++){
        const end=Math.min(b,u+step);
        xz(across?u:l,across?l:u,across?end:r,across?r:end,.012,
           i%7===3?TACTILE_LIGHT:TACTILE_STONE,8);
        for(const t of [.11,.235,.36]){
          if(u+t>=end-.035)continue;
          for(let j=1;j<5;j++){
            const v=l+(r-l)*j/5;
            const x=across?u+t:v,z=across?v:u+t;
            const d=.022;
            face([[x-d,.020,z],[x,.020,z-d],[x+d,.020,z],[x,.020,z+d]],'#f2cf6c',7);
          g.out.faces.at(-1).gpuSkip=true; // low-cost physical dots for the basic Canvas projection
          }
        }
      }
    }
    tactile(L+.52,L+.97,z0,z1);
    tactile(R-.91,R-.49,z0,z1);
    tactile(6.30,6.75,L+.92,3.08,true);
    tactile(2.67,3.08,.04,flightStart-.6);
    for(const x of [L+.36,R-.42])xz(x,z0,x+.034,z1,.014,'#ab4b37',7);

    // The two galleries are open above the door fascias: upper floor slab,
    // balcony rails, structural glazing and recessed public circulation beyond.
    for(const side of [-1,1]){
      const edge=side<0?L+.37:R-.37;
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
        yz(2.98,z,3.55,t,edge+side*.26,'#a9aaa3',2);
        yz(3.58,z,upper-.38,t,edge+side*.91,'#606f70',2);
        const mid=(a+b)*.5;
        xz(a+.14,z+.08,b-.14,z+.118,ceil-.034,'#aeb9b0',3);
        disk(mid-side*.23,z+.63,.185,ceil-.015,'#a6aaa7',3);
        disk(mid-side*.23,z+.63,.132,ceil-.022,'#fffaf1',5);
        yz(3.07,z,3.23,t,edge+side*.194,'#6b7680',4);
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
        [.075,upper-.071],[-.787,upper-.085],
        [-.853,upper-1.086],[.097,upper-1.244],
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

    // The photographed end view shows a glazed lift framed by the wall
    // returns, not a graphic on a single flat surface. Its shallow recess
    // stays behind the public camera limit. No new doors or movement route.
    const liftShift=7, liftZ=z0+1.32, shaftBack=z0+.12, shaftL=-1.76, shaftR=1.79;
    const shaftTop=upper*1.55;
    // Shared visual relationship with the B1 scenic inset: separate lift,
    // two bypass aisles and a column bay before the east stair. The guide
    // still uses its original staged approach and checkpoints.
    g.out.platformLift={islandMinX:L,islandMaxX:R,shaftMinX:shaftL,shaftMaxX:shaftR,
      shaftMaxZ:liftZ+liftShift,flightFootZ:flightStart,columnRows:[...new Set(columns.map(([,z])=>z))]};
    xy(-6.08,.05,6.05,ceil-.035,z0,'#aebbb9',2);
    for(const [l,r] of [[-5.99,shaftL],[shaftR,5.94]]){
      xy(l,upper-.88,r,upper-.15,z0+.38,'#879396',2);
      xy(l,upper-.20,r,upper-.13,z0+.40,'#c1cac7',3);
      xy(l,upper+.04,r,upper+1.94,z0+.19,'#a4b7b88c',4);
      xz(l,z0+.17,r,z0+.39,upper-.89,'#78898c',2);
      for(const x of [l+.09,(l+r)*.5,r-.12]){
        xy(x,upper+.03,x+.058,upper+1.96,z0+.235,'#aabbb9',3);
      }
    }
    const liftFirst=g.out.faces.length,liftSign=g.out.signs.length;
    xy(shaftL,.025,shaftR,shaftTop,shaftBack,'#3e4a4e',2);
    for(const side of [-1,1]){
      const x=side<0?shaftL:shaftR;
      yz(.032,shaftBack,shaftTop,liftZ+.024,x,'#5a6e70',3);
      yz(.22,shaftBack+.19,shaftTop-.21,liftZ-.13,x+side*-.018,'#213d4260',4);
      xz(x-.048,shaftBack,x+.048,liftZ+.12,shaftTop,'#a1afb0',3);
      box(x-.048,.029,liftZ-.038,.096,shaftTop-.03,.153,['#c3cdc8','#8d9e9d','#c7d3cf'],3);
    }
    xy(shaftL+.08,upper-.09,shaftR-.08,upper+.08,liftZ-.21,'#768a899e',4);
    for(const [l,r] of [[-1.63,-.73],[-.71,.71],[.73,1.66]]){
      xy(l,.14,r,shaftTop-.13,liftZ+.028,'#7b9b9b5c',4);
    }
    for(const x of [-1.10,0,1.12]){
      box(x-.025,.06,liftZ-.020,.050,shaftTop-.08,.127,['#abbab8','#6e8787','#c8d3cf'],3);
    }
    for(const y of [.12,2.25,upper,upper+.23,shaftTop-.10]){
      xy(shaftL+.01,y,shaftR-.01,y+.052,liftZ+.111,'#96a5a4',3);
    }
    // This existing door remains scenery, distinct from the upper glazing.
    for(const x of [-1.22,.08]){
      xy(x,.071,x+1.15,2.245,liftZ+.116,'#25404471',4);
      xy(x+.053,.102,x+1.096,2.209,liftZ+.133,'#76909259',4);
      xy(x+.024,.08,x+.059,2.233,liftZ+.147,'#aabbb8',3);
    }
    // Passenger-visible lift fascia, not a navigable lift or inferred shaft.
    // Original icon and bilingual legend replace the two blank yellow tabs.
    const liftBoardZ=liftZ+.21;
    box(-1.68,2.50,liftZ+.15,3.36,.58,.052,['#27364a','#33465a','#4f6068'],2);
    sign(.18,2.79,liftBoardZ,'Thang máy',.24,{width:2.58,height:.55,bg:'#f2cc5e',
      color:'#232b2e',secondary:'Elevator',yaw:Math.PI,frontOnly:true,minPx:3.4});
    xy(-1.05,2.535,-.61,3.045,liftBoardZ+.002,'#343e46',5);
    // Use simple polygons so the icon doesn't depend on an emoji font.
    xy(-.986,2.636,-.683,2.919,liftBoardZ+.006,'#ffda70',5);
    xy(-.963,2.656,-.706,2.897,liftBoardZ+.010,'#343e46',5);
    xy(-.847,2.667,-.823,2.809,liftBoardZ+.014,'#ffda70',5);
    face([[-.941,2.782,liftBoardZ+.015],[-.887,2.833,liftBoardZ+.015],[-.834,2.782,liftBoardZ+.015]],'#ffda70',5);
    face([[-.835,2.753,liftBoardZ+.015],[-.78,2.701,liftBoardZ+.015],[-.727,2.753,liftBoardZ+.015]],'#ffda70',5);

    // The lift stands free in the island, in line with the stair bank, with a
    // B1 bridge crossing the void behind it (public photo from the stair head).
    for(const f of g.out.faces.slice(liftFirst))f.p=f.p.map(([x,y,z])=>[x,y,z+liftShift]);
    for(const sg of g.out.signs.slice(liftSign))sg.z+=liftShift;
    {
      const front=shaftBack+liftShift,back=front-2.7,l=L+.37,r=R-.37;
      floor(l,r,back,front,upper,.93);
      deckStructure(l,upper-.36,back,r-l,.36,front-back,'#bbc2c0','#c3c6bf');
      for(const [z,gaps] of [[front,[[l,shaftL],[shaftR,r]]],[back,[[l,r]]]]){
        for(const [a,b] of gaps){
          xy(a,upper+.105,b,upper+.96,z,'#b5c7c330',4);
          xy(a,upper+.974,b,upper+1.015,z,'#d5d9d3',3);
          xy(a,upper+.056,b,upper+.087,z,'#b7c0ba',3);
          for(let x=a;x<b-.2;x+=1.64)xy(x,upper+.05,x+.04,upper+1.012,z,'#9ba7a4',3);
        }
      }
    }
    // Hitachi's passenger-facing blue/white livery and three cars. This
    // stationary set has no timing, machinery or operational behavior.
    // The scene compresses length along the rails; real set length 61.5 m
    // is reference context, not a claim that these are as-built coordinates.
    const carTrack=R+1.36, carHalf=.93, carL=16.36, carGap=.24, carA=-8.25;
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
    for(let i=0;i<3;i++){
      const a=carA+i*(carL+carGap),b=a+carL;
      // Window and door faces are short repeated strips for stable Canvas
      // painter ordering; WebGL places them in one cached solid mesh.
      xz(carSide,a,carTrack+carHalf,b,-.44,'#333e45',3);
      xz(carSide,a,carTrack+carHalf,b,1.65,'#c2ccc9',3);
      xz(carTrack-.73,a,carTrack+.73,b,1.78,carLight,3);
      for(const side of [-1,1]){
        const x=carTrack+side*carHalf;
        face([[x,1.65,a],[carTrack+side*.73,1.78,a],[carTrack+side*.73,1.78,b],[x,1.65,b]],'#d2dcda',3);
        for(let q=a;q<b-.01;q+=2.04){
          const t=Math.min(q+2.04,b);
          carSideBand(x,-.44,1.65,q,t,carLight,3);
          carSideBand(x+side*.004,-.28,.07,q,t,'#556975',3);
          carSideBand(x+side*.005,.13,.49,q,t,carBlue,3);
          carSideBand(x+side*.004,1.47,1.55,q,t,'#1f74b0',3);
          if(t-q<.73)continue;
          const door=Math.round((q-a)/2.04)%2===1;
          if(door){
            carSideBand(x+side*.011,.04,1.418,q+.37,t-.35,'#9eafb3',3);
            carSideBand(x+side*.014,.53,1.292,q+.46,t-.44,carGlass,3);
            carSideBand(x+side*.017,.12,1.418,(q+t)*.5-.016,(q+t)*.5+.015,'#3c5260',3);
          }else{
            carSideBand(x+side*.011,.57,1.347,q+.17,t-.19,'#96aab2',3);
            carSideBand(x+side*.014,.629,1.294,q+.23,t-.25,carGlass,3);
            carSideBand(x+side*.017,1.159,1.204,q+.24,t-.26,'#b2c8c635',4);
          }
        }
      }
      if(i===0)trainNose(a,-1);else xy(carTrack-.80,-.33,carTrack+.80,1.62,a,'#46545b',3);
      if(i===2)trainNose(b,1);else{
        xy(carTrack-.80,-.33,carTrack+.80,1.62,b,'#46545b',3);
        box(carTrack-.68,-.23,b,.1+1.26,1.69,carGap,['#263138','#37454b','#4b585d'],3);
      }
    }

    // Frosted platform doors with measured-sense depth, repeating slim bright
    // frames and subdued interior beyond. Nothing is inferred about hardware.
    const panelZ=2.75;
    for(const side of [-1,1]){
      const ex=side<0?L:R;
      const at=o=>ex+side*o;
      for(let z=z0,k=0;z<z1-.21;z+=panelZ,k++){
        const t=Math.min(z+panelZ,z1), mid=(z+t)*.5;
        yz(.12,z,2.71,t,at(1.87),'#1e282d',2);
        yz(.225,z+.15,1.045,t-.105,at(1.75),'#435153',3);
        yz(1.22,z+.11,1.37,t-.10,at(1.73),'#293e63',3);
        // Retain the dark falloff and full door frames; the train-side
        // glazing lets the blue waist stripe read as an object behind it.
        const trainBay=side>0&&t>carA&&z<carA+3*carL+2*carGap;
        yz(.23,z+.11,2.46,t-.09,at(.054),trainBay?'#52687971':k%2?'#3e4c56bc':'#43515abe',10);
        yz(.075,z,.22,t,at(.023),'#565a57',3);
        yz(2.48,z,2.745,t,at(.008),'#252b2c',3);
        yz(2.298,z+.10,2.37,t-.10,at(.047),'#cfd3ca',3);
        yz(1.11,z+.10,1.165,t-.098,at(.045),'#cfd1c5',3);
        yz(1.33,z+.066,1.43,t-.056,at(.045),'#aab9b017',4);
        for(const j of [z+.025,z+.36,mid,t-.24]){
          yz(.12,j,2.645,j+.046,at(.033),j===mid?'#929d9e':'#aeb6ada8',3);
          yz(.12,j+.052,2.645,j+.067,at(.037),'#20272a',6);
        }
        for(const q of [mid-.15,mid+.08]){
          yz(1.44,q,1.55,q+.056,at(.006),'#e2dfce',5);
          yz(1.49,q+.009,1.533,q+.043,at(.003),'#35434b',5);
        }
        yz(2.74,z,2.88,t,at(-.004),'#b9c2bc',3);
        yz(2.89,z,3.258,t,at(-.026),k%3===1?PSD_FASCIA:'#e1e1d7',2);
        if(k%3===1){
          if(side===1 && k===7){
            // A single readable plaque on the front of the gallery fascia
            // in the B2 side viewpoint; keep the other bays unaccented.
            const plaqueWidth=2.39, plaqueY=3.105;
            const lo=mid-plaqueWidth/2,hi=mid+plaqueWidth/2;
            box(at(-.24),plaqueY-.21,lo,.045,.42,hi-lo,['#203d85','#263a66','#465d8e'],3);
            sign(at(-.255),plaqueY,mid,'Bến Thành',.206,{width:plaqueWidth,height:.42,bg:'#203d85',secondary:'Ben Thanh',yaw:Math.PI/2,frontOnly:true});
          }else{
            sign(at(-.05),3.062,mid,'Bến Thành',.130,{width:(t-z)*.94,height:.344,bg:'#223e9c',secondary:'Ben Thanh',yaw:side*Math.PI/2});
          }
          yz(2.903,z+.045,2.928,t-.044,at(-.059),'#406cc6',5);
        }else{
          yz(3.025,z+.08,3.105,t-.080,at(-.052),'#e9e9e1',2);
          yz(3.050,z+.104,3.059,t-.104,at(-.062),'#87a2bc',5);
          for(let q=z+.17;q<t-.13;q+=.135)yz(3.044,q,3.066,q+.011,at(-.065),'#486ca5',5);
        }
        if(side>0&&[4,8,12].includes(k)){
          // Schematic header line, not a route map that can be used at the station.
          const lineZ=mid-(t-z)*.36,lineEnd=mid+(t-z)*.36;
          yz(3.020,lineZ-.045,3.202,lineEnd+.045,at(-.084),'#e6ece7',5);
          yz(3.096,lineZ,3.121,lineEnd,at(-.087),'#1a62a5',5);
          for(let i=0;i<7;i++){
            const q=lineZ+(lineEnd-lineZ)*i/6;
            yz(3.072,q-.012,3.145,q+.012,at(-.092),i===0?'#e9ae48':'#40638b',5);
          }
        }
        if(trainBay&&k%2===0&&z>-.4&&z<21){
          // Separate original queue chevrons sit inboard of the tactile strip.
          for(const q of [mid-.26,mid+.26]){
            const x=ex-.99,y=.017;
            face([[x,y,q],[x-.29,y,q-.105],[x-.29,y,q-.042],[x-.17,y,q],
                  [x-.29,y,q+.042],[x-.29,y,q+.105]],'#2f718e',7);
            xz(x-.55,q-.046,x-.405,q+.046,y,'#d1a245',7);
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
      for(let j=0;j<segments;j++){
        const a=j/segments*TAU,b=(j+1)/segments*TAU,m=(a+b)/2;
        const ring=(rho,t,y)=>[x+rho*Math.cos(t),y,z+rho*Math.sin(t)];
        const tint=shades[Math.min(shades.length-1,Math.floor((Math.sin(m+1.75)+1)*4.0))];
        face([ring(r,a,.091),ring(r,b,.091),ring(r,b,h),ring(r,a,h)],tint,3);
        g.out.faces.at(-1).smoothRadial=[x,z];
        if(j%2===0)face([ring(r+.001,a,.097),ring(r+.001,a+.017,.097),
          ring(r+.001,a+.017,h-.018),ring(r+.001,a,h-.018)],'#67767541',3);
        face([ring(r+.021,a,.008),ring(r+.021,b,.008),ring(r+.021,b,.091),ring(r+.021,a,.091)],
          j%4===1?'#c7d0c7':'#a5b1ab',3);
        const belt=h*.50;
        face([ring(r+.003,a,belt),ring(r+.003,b,belt),ring(r+.003,b,belt+.022),
          ring(r+.003,a,belt+.022)],'#a1a9a2',3);
      }
    }
    for(const [x,z,r] of columns)cylinder(x,z,r,ceil-.026);
    // Red extinguishers stand at the foot of the columns nearest the stair foot.
    for(const [x,z,r] of columns.filter(([,z])=>z>5&&z<20)){
      const ex=x-Math.sign(x)*(r+.16);
      box(ex-.07,.012,z-.07,.14,.42,.14,['#c2382f','#96281f','#d9584c'],3);
      box(ex-.025,.43,z-.025,.05,.10,.05,['#2c3133','#1f2325','#4a5153'],3);
    }

    // Recess at the shared staircase centre: B2 looks up, landing camera looks
    // down this same set of flight meshes. Escalators lie at world x < 0,
    // appearing on the image right from upstairs looking in the –z direction.
    const flight = [
      {l:-2.16,r:-1.17,moving:true},
      {l:-1.02,r:-.045,moving:true},
      {l:.16,r:2.11,moving:false}
    ];
    const count=36,length=flightEnd-flightStart,dv=upper/count,ds=length/count;
    for(const {l,r,moving} of flight){
      for(let i=0;i<count;i++){
        const a=flightStart+i*ds,b=a+ds,y=(i+1)*dv;
        const t=moving?'#2f3739':i%5===0?'#a49f96':'#969992';
        xy(l,Math.max(0,y-dv),r,y,a,moving?'#303638':'#6e7672',moving?6:1);
        xz(l,a,r,b,y,t,moving?6:1);
        xz(l+.017,a+.013,r-.017,a+.043,y+.004,moving?'#dfbc45':'#c1c0b7',moving?7:1);
        if(moving){
          for(let j=0;j<7;j++)xz(l+.04,a+.067+j*.046,r-.042,a+.076+j*.046,y+.003,'#a3aca846',3);
        }
      }
      const zA=flightStart-.67,zB=flightEnd+.46,low=.17,high=upper+.12;
      for(const x of [l-.066,r+.066]){
        if(moving){
          face([[x,low,zA],[x,high,zB],[x,high+.83,zB],[x,low+.83,zA]],'#b3c0bd46',4);
          face([[x-.057,low+.87,zA],[x+.057,low+.87,zA],[x+.057,high+.87,zB],[x-.057,high+.87,zB]],'#262a2c',6);
          face([[x-.046,low+.848,zA],[x+.046,low+.848,zA],[x+.046,high+.848,zB],[x-.046,high+.848,zB]],'#d1d5cf',3);
          face([[x,low-.09,zA],[x,high-.07,zB],[x,high+.08,zB],[x,low+.08,zA]],'#a3adad',3);
          // Turnover noses bring the rubber/glass handrail down to the
          // platform without an abrupt exposed end. Geometry is illustrative.
          for(const [base,floor,side] of [[zA,0,-1],[zB,upper,1]]){
            const u=(angle,delta=0)=>[base+side*(.54+delta)*Math.sin(angle),floor+.19+(.84+delta)*Math.cos(angle)];
            for(let j=0;j<10;j++){
              const a=j/10*1.55,b=(j+1)/10*1.55;
              const [za,ya]=u(a),[zb,yb]=u(b);
              const [zc,yc]=u(a,-.063),[zd,yd]=u(b,-.063);
              face([[x-.061,ya,za],[x+.061,ya,za],[x+.061,yb,zb],[x-.061,yb,zb]],'#212529',6);
              const edge=x+(x<l?-.066:.066);
              face([[edge,ya-.019,za],[edge,yb-.019,zb],[edge,yd,zd],[edge,yc,zc]],'#9aa9aa',3);
              const near=x+(x<l ? .066 : -.066);
              face([[near,ya-.02,za],[near,yb-.02,zb],[near,floor+.11,zb],[near,floor+.11,za]],j%2?'#72928f4a':'#8099924a',4);
              face([[edge,ya*.14+.86*floor,za],[edge,yb*.14+.86*floor,zb],
                [edge,floor+.027,zb],[edge,floor+.027,za]],'#626e70',3);
            }
            const d=side===1?base:base-.56;
            box(x-.079,floor+.012,d,.158,.095,.56,['#535d61','#374247','#8c9a98'],3);
            // Brushed landing tread and ribbed threshold beneath the nose.
            xz(l-.055,d,r+.055,d+.54,floor+.008,'#8a9696',3);
            for(let k=1;k<7;k++)xz(l-.03,d+k*.073,r+.03,d+k*.073+.009,floor+.009,'#a8b2ad',3);
          }
        }else{
          for(const h of [.47,.70,.91]){
            face([[x-.026,low+h,zA],[x+.026,low+h,zA],[x+.026,high+h,zB],[x-.026,high+h,zB]],'#c2cac4',3);
          }
          for(let i=0;i<=7;i++){
            const u=i/7,y=(high-low)*u+low,z=zA+(zB-zA)*u;
            box(x-.021,y-.018,z,.042,.955,.047,['#bcc6bf','#7e8c89','#e1e5dc'],3);
          }
        }
      }
      xz(l,flightEnd,r,flightEnd+.72,upper+.002,moving?'#7e8886':'#aeb2a8',moving?3:1);
    }
    // Approach deck stands over the lower island, correctly open on the
    // near side so descent looks into space rather than at a painted wall.
    floor(-4.5,4.5,flightEnd+.03,z1,upper,.82);
    deckStructure(-4.5,upper-.27,flightEnd+.05,9,.27,z1-flightEnd-.05,'#b3beb9','#9da8a3');
    for(const [l,r] of [[-4.49,-2.28],[2.27,4.49]]){
      xy(l,upper+.11,r,upper+1.02,flightEnd+.018,'#8dabb455',4);
      xy(l,upper+.99,r,upper+1.04,flightEnd-.001,'#b9c5c2',3);
      xy(l,upper+.08,r,upper+.14,flightEnd-.014,'#bbc5be',3);
      for(let x=l;x<r;x+=.57)box(x,upper+.03,flightEnd-.016,.043,1.044,.058,['#8c9d9b','#7c8e8b','#d5dcd4'],3);
    }
    xz(-3.98,flightEnd+.94,3.98,flightEnd+1.20,upper+.012,'#d8b154',7);

    // Blue overhead beam and separate, realistic-scale yellow wayfinding ends.
    function signBeam(z,y){
      for(const x of [-4.18,4.16])box(x-.04,.014,z,.075,y+.072,.075,['#173870','#142c56','#495e86'],3);
      box(-4.18,y+.14,z,8.42,.16,.095,['#234b96','#163165','#45619e'],2);
    }
    const beamZ=15.71,beamY=2.88,frontZ=beamZ-.026,backZ=beamZ+.119;
    signBeam(beamZ,beamY);
    // On the upper lookout the old x=-3.50 end plaque overlapped the
    // column centred at (-3.71,16.25). Tighten the legend, not the columns.
    function waymark(x,z,vn,en,w,yaw=0,size=.166,more={}){sign(x,beamY,z,vn,size,{width:w,height:.418,
      bg:'#ffcf37',color:'#282a26',secondary:en,secondaryColor:'#252925',yaw,frontOnly:true,...more});}
    sign(0,beamY,frontZ,'↑  Lối ra',.24,{height:.458,width:2.62,bg:'#ffcf37',color:'#282a26',secondary:'Exit',secondaryColor:'#252925',yaw:0,frontOnly:true});
    waymark(-2.49,frontZ,'Thang cuốn →','Escalator',1.45);
    waymark(2.31,frontZ,'← Lối lên','Concourse',1.31);
    // Legend of the installed board at the stair foot: platform numbers at both
    // ends of the blue panel, one yellow lift tab at the escalator end.
    sign(.80,beamY,backZ,'← 2    đi Bến Xe Suối Tiên    1 →',.30,{width:5.9,height:.66,bg:'#204b99',color:'#f1f4f1',secondary:'for Suoi Tien Terminal',yaw:Math.PI,frontOnly:true,minPx:2});
    // Read from the stair head, about 18 units away: both are oversized and
    // stay drawn in the Canvas view on a phone-width screen.
    waymark(-2.92,backZ,'↑ Thang máy','Elevator',1.45,Math.PI,.25,{height:.66,minPx:2});
    // Passenger-information display is intentionally timeless and labelled.
    for(const x of [3.14,3.97])box(x,beamY+.011,beamZ+.020,.028,.15,.032,['#4d5559','#596265','#666b6a'],3);
    box(3.02,beamY-.39,beamZ-.028,1.12,.42,.077,['#263133','#353e42','#424e51'],3);
    sign(3.58,beamY-.18,beamZ-.042,'Tuyến 1',.142,{width:1.10,height:.37,bg:'#2b3033',
      color:'#ffcb67',secondary:'Mô phỏng',secondaryColor:'#fff1bc',yaw:0,frontOnly:true,minPx:4});
    // Public labels at both regular platform edges; no imported logos or maps.
    const pose=(x,y,z,yaw,pitch,fov,horizontalFov,centerY=.50)=>({x,y,z,yaw,pitch,fov,horizontalFov,centerY});
    const bottom=pose(.26,1.63,14.88,Math.PI,-.015,.94,1.28);
    const gallery=pose(.75,upper+1.60,35.45,Math.PI,-.105,.90,1.32,.44);
    const upperHead=pose(.90,upper+1.58,33.32,Math.PI,-.15,.90,1.30,.437);
    // Descend the granite stair at right on the platform-facing reverse shot.
    // Eyes follow an authored sequence, not switches to a second corridor.
    const descent=[
      pose(1.06,upper+1.55,32.58,Math.PI,-.046,.89,1.26,.46),
      pose(1.06,4.93,28.25,Math.PI,-.16,.92,1.27,.47),
      pose(1.06,3.60,23.79,Math.PI,-.12,.94,1.26,.48),
      pose(1.06,2.30,19.39,Math.PI,-.06,.94,1.27,.49),
      pose(1.06,1.63,16.28,Math.PI,-.015,.95,1.28,.50),
      bottom,
    ];
    const platformPhoto=pose(.06,1.63,.76,-.009,.161,.93,1.30,.505);
    const platformSide=pose(2.86,1.63,5.82,1.04,-.028,1.01,1.26,.51);
    // Photo inspection pose only; not a route or a surveyed relative
    // position. Both levels, guards and door rows use this same atrium.
    const lookout=pose(6.30,upper+1.53,10.2,-.78,-.39,1.03,1.48,.465);


    return {
      scene:g.out,upper,descent,lookout,
      approach:{
        floorY:upper,scene:g.out,camera:gallery,
        bounds:{minX:-3.75,maxX:3.75,minZ:33.15,maxZ:41.6},
        obstacles:columns.filter(([,z])=>z>=33).map(([x,z,r])=>({minX:x-r-.15,maxX:x+r+.15,minZ:z-r-.15,maxZ:z+r+.15})),
        checkpoints:[{id:'stairs',label:'Tới đầu thang bộ',pose:upperHead}],
        photoPose:upperHead,
        desc:'Từ lối xuống, bạn đã nhìn thấy cả hai mép ke B2. Thang bộ nằm cạnh hai thang cuốn.',
      },
      platform:{
        floorY:0,scene:g.out,camera:bottom,
        bounds:{minX:-4.74,maxX:4.60,minZ:-5.4,maxZ:22.3},
        obstacles:[{minX:-2.43,maxX:2.40,minZ:16.46,maxZ:22.35},
          {minX:shaftL-.2,maxX:shaftR+.2,minZ:shaftBack+liftShift-.2,maxZ:liftZ+liftShift+.45},...columns.map(([x,z,r])=>({minX:x-r-.16,maxX:x+r+.16,minZ:z-r-.16,maxZ:z+r+.16}))],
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

/* Original, approximate public B1 landing fragments. Reference photographs
   inform forms and materials; no reused images, surveyed paths, or operating
   state. Flat surface markings decorate the walkable floor; solid geometry does not alter the walk boundaries. */
(() => {
  'use strict';
  window.MetroStationBranchMesh = (g, branch) => {
    const {side,a,b,dmax,H,wall}=branch, number=Number(branch.number), w=(b-a)/2;
    if (![1,2,3,6].includes(number) || ![side,a,b,dmax,H,wall].every(Number.isFinite) || Math.abs(side)!==1 || w<.85 || dmax<3.15 || H<2.7) return;
    const start=dmax-2.8, end=dmax-.064;
    // Local horizontal axis follows the screen-right of an approaching walker.
    const P=([t,y,d])=>[wall+side*d,y,a+w-side*t];
    const face=(ps,fill,mat=2)=>{
      g.face(ps.map(P),fill); Object.assign(g.out.faces.at(-1),{mat});
    };
    const across=(l,r,y,Y,d,c,m)=>face([[l,y,d],[r,y,d],[r,Y,d],[l,Y,d]],c,m);
    const flat=(l,r,d,D,y,c,m)=>face([[l,y,d],[r,y,d],[r,y,D],[l,y,D]],c,m);
    const along=(t,d,D,y,Y,c,m)=>face([[t,y,d],[t,y,D],[t,Y,D],[t,Y,d]],c,m);
    function beam(a,b,tint,shine='#aeb8b5',r=.035){
      const A=[a[0]-r,a[1]+r,a[2]], B=[b[0]-r,b[1]+r,b[2]];
      const C=[b[0]+r,b[1]+r,b[2]], D=[a[0]+r,a[1]+r,a[2]];
      face([A,B,C,D],shine,3);
      face([A,B,[B[0],B[1]-r*2,B[2]],[A[0],A[1]-r*2,A[2]]],tint,3);
      face([C,D,[D[0],D[1]-r*2,D[2]],[C[0],C[1]-r*2,C[2]]],tint,3);
    }
    function overhead(t,y,d,label,sub,width){
      const l=t-width/2-.08,r=t+width/2+.08;
      across(l,r,y-.216,y+.216,d,'#323d3b',3);
      across(l+.018,r-.018,y-.196,y+.196,d-.012,'#edcf40',5);
      for(const t of [l+.14,r-.14]) across(t-.009,t+.009,y+.21,H-.07,d+.014,'#545e5d',3);
      const [x,Y,z]=P([t,y,d-.022]);
      g.sign(x,Y,z,label,.215,{width,height:.375,color:'#182120',frontOnly:true,yaw:side*Math.PI/2,secondary:sub,maxPx:19,minPx:5});
    }
    function tiledEnd(subtle=false){
      const l=-w+.08,r=w-.08,y=.023;
      across(l,r,y,H-.032,end,subtle?'#8b9693':'#707d79');
      for(let j=0,yl=.13;yl<H-.16;yl+=.52,j++){
        for(let t=l;t<r-.11;t+=.75){
          const R=Math.min(r,t+.741),Y=Math.min(yl+.51,H-.061);
          across(t+.006,R,yl,Y,end-.008,(j+Math.round((t-l)/.75))%3?'#a6afac':'#a2aba8');
        }
      }
      across(l,r,.016,.132,end-.012,'#77847f',3);
    }
    function tactileGuide(t,d,D,half=.17){
      // Directional ribs run parallel to the observed approach. Geometry
      // stays visible in basic Canvas mode as well as native lighting.
      flat(t-half,t+half,d,D,.010,'#c5a04b',7);
      for(let j=-2;j<=2;j++){
        const u=t+j*half*.36;
        flat(u-.016,u+.016,d+.005,D-.005,.017,'#e0bc63',7);
        flat(u+.013,u+.021,d+.005,D-.005,.016,'#a98949',2);
      }
    }
    function warningPad(l,r,d,D){
      // Truncated-dome warning under the tread edge, not more guide ribs.
      flat(l,r,d,D,.010,'#d7af57',7);
      const step=.136, rad=.029;
      for(let t=l+step*.53;t<r-step*.37;t+=step)
        for(let z=d+.058;z<D-.039;z+=.111){
          face(Array.from({length:7},(_,i)=>[t+rad*Math.cos(i/7*Math.PI*2),.015,z+rad*Math.sin(i/7*Math.PI*2)]),'#edd288',2);
        }
    }
    function combPlate(l,r,d,D){
      flat(l,r,d,D,.025,'#aab6b4',3);
      for(let t=l+.022;t<r-.015;t+=.042)
        flat(t,t+.013,d+.011,D-.013,.027,'#637572',3);
      flat(l,r,d,d+.022,.030,'#d5d9d0',3);
      flat(l,r,D-.018,D,.030,'#bbc5bf',3);
    }
    function polishedStart(t,d,D,rise,side){
      // Bright metallic waist and curved newel casing at the foot; the
      // black grip itself is kept distinct from these reflective cheeks.
      const foot=d-.230;
      for(let i=0;i<12;i++){
        const f=i/12,F=(i+1)/12;
        const point=(v,offset,y)=>[t+side*offset,y,foot+.42*Math.sin(v*Math.PI/2)];
        const y=(v)=>.08+.64*(1-Math.cos(v*Math.PI/2));
        face([point(f,.042,y(f)*.12),point(F,.042,y(F)*.12),point(F,.040,y(F)),point(f,.040,y(f))],i%3===0?'#d8dfd8':'#a5b3b0',3);
        face([point(f,-.034,y(f)),point(F,-.034,y(F)),point(F,.061,y(F)),point(f,.061,y(f))],'#272e30',6);
        face([point(f,.069,y(f)-.026),point(F,.069,y(F)-.026),point(F,.068,y(F)-.071),point(f,.068,y(f)-.071)],'#d5ded7',3);
        if(i>2)face([point(f,-.046,y(f)-.036),point(F,-.046,y(F)-.036),point(F,-.046,y(F)-.057),point(f,-.046,y(f)-.057)],'#e1e8df',3);
      }
      face([[t+side*.046,.20,foot],[t+side*.046,.21+rise,D],[t+side*.045,.42+rise,D],[t+side*.045,.40,d]],'#c0ccc7',3);
      beam([t+side*.061,.403,d],[t+side*.061,.414+rise,D],'#7d8c89','#d3dcd3',.026);
      // Narrow silver reflection line within the dark cheek, rather
      // than painting the whole side white or adding a fictitious rail.
      face([[t-side*.054,.401,d],[t-side*.054,.409+rise,D],[t-side*.054,.449+rise,D],[t-side*.054,.445,d]],'#dbe2da',3);
    }
    function upperCut(l,r,D,rise,{edge=1}={}){
      // A short, entirely scenic landing, with an offset return and indirect
      // daylight on its floor/soffit. The terminal wall remains opaque
      // behind it. Neither this landing nor the implied continuation is walkable.
      const d=end-.026,y=.02+rise,top=H-.10,span=r-l;
      const corner=edge>0?r-span*.29:l+span*.29;
      const [nearSide,farSide]=edge>0?[l,corner]:[corner,r];
      const [brightL,brightR]=edge>0?[corner,r]:[l,corner];
      const faceDepth=D+(d-D)*.53;
      flat(l,r,D,d,y,'#b0b8ad',2);
      flat(brightL,brightR,faceDepth,d,y+.004,'#ced4c5',12);
      flat(brightL,brightR,d-.10,d,y+.007,'#d3dfd4',12);
      across(nearSide,farSide,y,top,faceDepth,'#abb5aa',2);
      across(nearSide+.02,farSide-.02,y+.045,top-.04,faceDepth-.007,'#b2bcb1',2);
      along(corner,faceDepth,d,y,top,'#a5b3a8',2);
      // The far patch is a wall catching light from above, not a
      // self-emissive doorway and not a sightline to the surface.
      const colors=['#b4c1b5','#c2cdc1','#cedacf','#dde6dc'];
      for(let i=0;i<colors.length;i++){
        const Y=y+(top-y)*i/colors.length;
        across(brightL,brightR,Y,y+(top-y)*(i+1)/colors.length,d,colors[i],12);
      }
      flat(l,r,faceDepth,d,top,'#c9d2c6',12);
      flat(brightL,brightR,d-.115,d,top-.005,'#e2e7dc',5);
      across(l,r,top,top+.05,faceDepth-.01,'#c0c8bc',3);
      // Small bounced highlight spills onto the landing, not the treads.
      flat(brightL,brightR,D+.04,faceDepth,y+.008,'#b8c8bc',2);
    }
    function liftReference(){
      // HURC confirms a lift at Exit 1. This is a shallow illustrated
      // amenity reference against the side cladding, not a lift shaft,
      // accessible route model, or statement of its true door location.
      const t=-w+.044,d=start+.94,D=d+1.12;
      along(t,d,D,.032,2.292,'#9eaeac',3);
      along(t+.008,d+.060,D-.06,.039,2.19,'#536466',3);
      for(const [lo,hi] of [[d+.09,d+.55],[d+.567,D-.09]]){
        along(t+.013,lo,hi,.050,2.155,'#acbab9',3);
        along(t+.018,lo+.073,Math.min(lo+.122,hi),.06,2.13,'#c6d0cc',3);
      }
      along(t+.018,d+.503,d+.620,2.193,2.252,'#263535',6);
      along(t+.021,d-.18,d-.105,1.01,1.18,'#738788',3);
      along(t+.028,d-.162,d-.125,1.088,1.117,'#e6e0af',5);
      along(t-.004,d-.215,D+.145,2.36,2.70,'#123458',3);
      const [x,Y,z]=P([t+.015,2.53,(d+D)/2-.028]);
      g.sign(x,Y,z,'Thang máy',.15,{width:1.30,height:.26,color:'#f8f4e9',
        yaw:Math.PI,frontOnly:true,secondary:'Elevator · Minh họa',maxPx:15,minPx:2});
    }
    function stairs(l,r,d,D,n,rise,escalator=false){
      const run=(D-d)/n, h=rise/n, base=.02;
      for(let i=0;i<n;i++){
        const z=d+i*run,y=base+i*h;
        across(l,r,y,y+h,z,escalator?'#202629':'#777d79',escalator?6:14);
        flat(l,r,z,z+run,y+h,escalator?'#293034':i%3?'#a2a39a':'#a9aaa2',escalator?6:14);
        flat(l+.028,r-.028,z+.008,z+(escalator?.043:.029),y+h+.004,escalator?'#e4c23d':'#4f5652',escalator?5:2);
        if(!escalator){
          // A slim visible continuous nosing edge keeps each fixed tread
          // legible against the aggregate even at phone width.
          across(l+.026,r-.026,y+h-.031,y+h-.006,z-.004,'#4d5350',2);
        }
        if(escalator){
          across(l+.028,r-.028,y+h-.021,y+h-.004,z-.005,'#cbab38',7);
          for(let f=1;f<14;f++){
            const x=l+(r-l)*f/14;
            flat(x-.007,x+.007,z+.047,z+run-.01,y+h+.005,'#161d21',6);
          }
        }
      }
      for (const t of [l,r]){
        const shoulder=escalator?.72:.84, y0=base+shoulder,y1=base+rise+shoulder;
        if(escalator){
          face([[t,base+.1,d],[t,base+rise+.052,D],[t,y1,D],[t,y0,d]],'#9eaaa952',4);
          beam([t,y0,d],[t,y1,D],'#151d20','#253136',.051);
        } else {
          beam([t,y0,d],[t,y1,D],'#65716f','#bfc8c4',.029);
        }
        for(let i=0;i<=3;i++){
          const k=i/3,z=d+(D-d)*k;
          along(t,z-.02,z+.02,base+rise*k,y0+rise*k,escalator?'#6d807d':'#7d8d87',3);
        }
      }
    }
    function plaque(t,y,d,n,wide=.59){
      const l=t-wide/2,r=t+wide/2;
      across(l-.018,r+.018,y-.48,y+.48,d,'#777b64',3);
      across(l,r,y-.462,y+.466,d-.013,'#e7c844',5);
      // Observed hierarchy: large local numeral at right, short VN/EN
      // at left. Do not reproduce destination lists from the original photo.
      for(const [u,dy,label,size,width,height] of [
        [t-wide*.174,.248,'Lối ra',.106,wide*.57,.108],
        [t-wide*.174,.142,'Exit',.092,wide*.56,.093],
        [t+wide*.265,.189,String(n),.232,wide*.325,.254],
      ]){
        const [x,Y,z]=P([u,y+dy,d-.020]);
        g.sign(x,Y,z,label,size,{width,height,color:'#28251b',
          frontOnly:true,yaw:side*Math.PI/2,maxPx:22,minPx:3});
      }
    }
    function pier(t,d,r,h){
      const ring=(q,k,y)=>[t+q*Math.cos(k),y,d+q*Math.sin(k)];
      for(let i=0;i<26;i++){
        const f=i*Math.PI/13,F=(i+1)*Math.PI/13;
        const colors=['#b0b7b3','#bec3bd','#c5cac4','#cdd0c9','#c4c9c3','#bac0bb','#aab1ad'];
        face([ring(r,f,.015),ring(r,F,.015),ring(r,F,h),ring(r,f,h)],colors[Math.round((Math.cos(f+.25)+1)*3)],3);
      }
    }
    function bins(t,d){
      const R=.137,h=.54, ring=(r,i,y)=>[t+r*Math.cos(i*Math.PI/7),y,d+r*Math.sin(i*Math.PI/7)];
      for(let i=0;i<14;i++){
        const tone=['#969e99','#c1c8c2','#a9b3ad','#798582'][Math.round((Math.cos(i*Math.PI/7)+1)*1.5)];
        face([ring(R,i,.01),ring(R,i+1,.01),ring(R,i+1,h),ring(R,i,h)],tone,3);
      }
      face(Array.from({length:14},(_,i)=>ring(R,i,h+.006)),'#c6cac0',3);
      flat(t-.062,t+.062,d-.045,d+.045,h+.009,'#66736c',6);
    }
    const h=H-.07;
    if(number===1){
      const d=start+.37,D=end-.51,rise=Math.min(1.24,h-1.8);
      const stairL=-Math.min(w-.24,2.16),stairR=.18,escL=.37,escR=Math.min(w-.23,1.63);
      tiledEnd();
      warningPad(stairL+.035,stairR-.038,d-.31,d-.07);
      warningPad(escL-.022,escR+.027,d-.51,d-.295);
      stairs(stairL,stairR,d,D,8,rise);
      stairs(escL,escR,d+.027,D,10,rise,true);
      upperCut(stairL,escR,D,rise);
      liftReference();
      // Broad granite fixed flight, one visibly slimmer escalator with
      // polished body and dark handrails; only the local mouth is modeled.
      pier(-2.02,start+.26,.26,H-.004);
      // The badge and blade sit beside, not over, the stair mouth.
      const badge=-Math.min(w-.46,2.77), signD=start-.018;
      across(badge-.055,badge+.055,.025,1.28,signD+.018,'#909d97',3);
      along(badge+.054,signD+.017,signD+.105,.025,1.28,'#657773',3);
      flat(badge-.16,badge+.16,signD-.06,signD+.17,.034,'#8e9b95',3);
      plaque(badge,1.70,signD,1,.57);
      overhead(-.31,Math.min(h-.26,2.68),start+.38,'Lối ra 1','Exit 1',2.14);
      combPlate(escL+.012,escR-.012,d-.29,d+.018);
      polishedStart(escL-.025,d+.027,D,rise,-1);
      polishedStart(escR+.025,d+.027,D,rise,1);
    } else if(number===2){
      const throat=Math.min(w-.14,1.23),d=start+.95,D=end-.37;
      tiledEnd(true);
      tactileGuide(-.57,Math.max(.25,start-4.53),d-.30,.162);
      warningPad(-throat+.02,throat-.02,d-.305,d-.014);
      stairs(-throat,throat,d,D,7,1.03);
      upperCut(-throat,throat,D,1.03,{edge:-1});
      plaque(-w+.34,1.68,start+.11,2,.51);
      overhead(.55,Math.min(h-.20,2.54),start+.40,'Lối ra 2','Exit 2',1.42);
      // The wall has framed panels in the actual photo. These neutral
      // motifs are original simplified artwork, never source imagery.
      for(const z of [start-2.30,start-.84,start+.53]){
        along(w-.020,z,z+1.04,1.02,1.81,'#8f9b95',3);
        along(w-.027,z+.025,z+1.015,1.054,1.776,'#d9ddd1',5);
        face([[w-.032,1.12,z+.08],[w-.032,1.47,z+.37],[w-.032,1.15,z+.94],[w-.032,1.09,z+.94]],'#7f9291',4);
        face([[w-.036,1.25,z+.13],[w-.036,1.63,z+.66],[w-.036,1.19,z+.91],[w-.036,1.17,z+.82]],'#929ea5',3);
      }
    } else if(number===3){
      tiledEnd(true);
      // Local elbow, right-sided flutes, separate sign and low bins. No
      // implied stair or direction continuing behind the photographed corner.
      const l=Math.max(.88,w-.66),r=w-.095,front=end-.185;
      across(l,r,.033,h-.22,front,'#a4adaa',3);
      for(let t=l;t<r-.015;t+=.041)across(t,t+.013,.18,h-.28,front-.012,'#697876',3);
      across(l-.07,l+.035,.03,h-.22,front-.021,'#c8ceca',3);
      plaque(Math.min(.56,l-.40),1.63,end-.20,3,.67);
      overhead(-.53,Math.min(h-.20,2.64),end-.64,'Lối ra 3','Exit 3',1.39);
      for(let i=0;i<3;i++)bins(-w+.31+i*.31,end-.32);
    } else if(number===6){
      const w2=Math.min(w-.20,1.04),l=-w2+.29,r=w2+.34;
      const d=start+.31,D=end-.425,rise=Math.min(1.48,h-1.79);
      tiledEnd();
      const litSide=l-.08,otherSide=r+.08;
      for(const t of [litSide,otherSide]){
        along(t,d-.063,end,.024,H,'#c1c5bd');
        for(let y=.27;y<H-.18;y+=.47)along(t+(t<0?.007:-.007),d+.006,end,y,y+.009,'#a2aba1',3);
        across(t-.018,t+.018,.024,H,d-.067,'#b0b9ac',3);
      }
      // Close the narrow scenic recess behind the sign. A slim warm
      // luminaire, stone backing and floor bounce replace the unlit void.
      across(-w+.025,litSide-.01,.023,H,end-.085,'#b9c0b5',2);
      along(litSide-.012,d+.13,end-.093,.12,H-.025,'#c5cbc0',12);
      flat(-w+.055,litSide-.060,d+.14,end-.10,H-.017,'#d8dbd0',12);
      flat(-w+.16,litSide-.17,d+.36,end-.33,H-.025,'#eee8d8',5);
      flat(-w+.10,litSide-.044,d+.57,end-.105,.008,'#babfb1',2);
      warningPad(l+.017,r-.017,d-.30,d-.012);
      stairs(l,r,d,D,10,rise);
      upperCut(l,r,D,rise);
      plaque(-w+.41,1.50,start+.085,6,.69);
      // Project the complete front of the lightbox ahead of the stair's
      // tiled return, so neither the wall nor its own trim can cut the 6.
      const t=-.97,y=Math.min(h-.46,2.57),q=start+.108,span=.66;
      across(t-span/2,t+span/2,y-.33,y+.33,q,'#4e5656',3);
      across(t-span/2+.020,t+span/2-.018,y-.305,y+.305,q-.018,'#f0d047',5);
      along(t+span/2,q,q+.21,y-.33,y+.33,'#626c6a',3);
      flat(t-span/2,t+span/2,q,q+.21,y-.329,'#545f5d',3);
      for(const [dy,label,size,maxPx,height] of [[.200,'Lối ra',.117,15,.12],[.095,'Exit',.101,13,.11],[-.125,'6',.30,33,.36]]){
        const [x,Y,z]=P([t,y+dy,q-.025]);
        g.sign(x,Y,z,label,size,{width:.58,height,color:'#222523',yaw:side*Math.PI/2,
          frontOnly:true,maxPx,minPx:3});
      }
    }
  };
})();

/* Original, approximate public B1 landing fragments. Reference photographs
   inform forms and materials; no reused images, surveyed paths, or operating
   state. Flat surface markings decorate the walkable floor; solid geometry does not alter the walk boundaries. */
(() => {
  'use strict';
  // A single enclosure supports both legends. One-way signs still have
  // a solid back when approached from the other side.
  function lightbox(g,x,y,z,yaw,width,height,H,front,back){
    const c=Math.cos(yaw),s=Math.sin(yaw),w=width/2+.018,h=height/2+.018;
    const pos=(u,v,d)=>[x+u*c+d*s,y+v,z-u*s+d*c];
    const face=(points,fill)=>{
      g.face(points,fill);
      Object.assign(g.out.faces.at(-1),{mat:3,cpuAnchor:[x,y,z]});
    };
    for(const side of [-1,1]){
      const t=w*side,d=side*.054,u=t*.72;
      face([pos(t,-h,d),pos(t,-h,-d),pos(t,h,-d),pos(t,h,d)],'#343e3d');
      face([pos(-w,-h,d),pos(w,-h,d),pos(w,h,d),pos(-w,h,d)],'#414c4b');
      face([pos(-w,h*side,d),pos(w,h*side,d),pos(w,h*side,-d),pos(-w,h*side,-d)],'#384241');
      for(const [a,b] of [[.013,0],[0,.013]])
        face([pos(u-a,h,-b),pos(u+a,h,b),pos(u+a,H-y,b),pos(u-a,H-y,-b)],'#50585a');
      const legend=side<0?front:back;
      if(legend)g.sign(...pos(0,0,d*1.12),legend.text,height*.42,{
        width,height,color:'#202322',bg:'#ffda32',frontOnly:true,projectPanel:true,
        minPx:2,depthBias:-.1,yaw:yaw+(side>0?Math.PI:0),...legend});
    }
  }

  // Match the directory pier and the adjoining walls above the skirting.
  const courses=10;
  window.MetroStationLightbox=lightbox;
  window.MetroStationEastPassage=(g,passage,low)=>{
    const {at,half,depth,elbow,radius,bendEnd,linkHalf,axisD,two,three}=passage;
    const H=3.28,base=passage.bendStart,outer=elbow+radius,inner=elbow-radius;
    const vertex=point=>([t,y,d])=>{const p=point(t,d);return [p.x,y,p.z];};
    // Short panels limit painter-order errors at the turns in Canvas 2D.
    function shell(point,ceiling=()=>H,finished=false){
      const P=vertex(point);
      const face=(ps,color,mat=2,bias=0)=>{
        g.face(ps.map(P),color);
        Object.assign(g.out.faces.at(-1),{mat,cpuBias:bias,cpuLayer:mat===1?-1:0});
      };
      function wall(t,d,u,b){
        const tiled=point===two.point;
        const rows=tiled?courses:5;
        const count=Math.ceil(Math.hypot(u-t,b-d)/(tiled ? .41 : .74));
        for(let i=0;i<count;i++){
          const x=t+(u-t)*i/count,z=d+(b-d)*i/count;
          const X=t+(u-t)*(i+1)/count,Z=d+(b-d)*(i+1)/count;
          if(ceiling(z)>H||ceiling(Z)>H)
            face([[x,H,z],[X,H,Z],[X,ceiling(Z),Z],[x,ceiling(z),z]],'#dedbd3');
          const panel=(a,h,c)=>face([[x,a,z],[X,a,Z],[X,h,Z],[x,h,z]],c);
          panel(0,.12,'#868b87');
          if(tiled&&t===u&&z>=4.25){
            for(let k=0;k<6;k++){
              const f=(k+.4)/6,y=.025+.023*((i+k*3)%4);
              const chip=(q,h)=>[x+(X-x)*q-Math.sign(x)*.003,h,z+(Z-z)*q];
              face([chip(f,y),chip(f+.04,y),chip(f+.04,y+.017),chip(f,y+.017)],
                k%2?'#b3b2ac':'#6d726e',2,-.15);
            }
          }
          for(let j=0;j<rows;j++){
            const y=.12+(H-.12)*j/rows;
            const color=['#dedbd3','#dbd8d1','#dfdcd5','#d8d7d0'][(i+3*j)%4];
            const top=y+(H-.12)/rows;
            // Adjacent strips, without coplanar grout overlays.
            const U=x+(X-x)*.009,V=z+(Z-z)*.009;
            panel(y,y+.006,'#c4c2ba');
            face([[x,y+.006,z],[U,y+.006,V],[U,top,V],[x,top,z]],'#c4c2ba');
            face([[U,y+.006,V],[X,y+.006,Z],[X,top,Z],[U,top,V]],color);
          }
        }
      }
      const deck=(l,r,a,b)=>{
        for(let z=a,i=0;z<b-.001;z+=.94,i++){
          const Z=Math.min(z+.94,b);
          for(let x=l,j=0;x<r-.001;x+=1.03,j++){
            const X=Math.min(x+1.03,r);
            face([[x,0,z],[X,0,z],[X,0,Z],[x,0,Z]],['#b3b1a9','#b9b6ae','#b6b4ac'][(i+j)%3],1);
          }
          face([[l,ceiling(z),z],[r,ceiling(z),z],[r,ceiling(Z),Z],[l,ceiling(Z),Z]],i%2?'#e4e1db':'#e8e6df',12);
          if(finished&&ceiling(Z)===H){
            for(let q=z+.12;q<Z-.016;q+=.155)
              face([[l,H-.006,q],[r,H-.006,q],[r,H-.006,q+.012],[l,H-.006,q+.012]],'#d0cfc9',12,-.48);
          }
          const mid=(l+r)/2,lights=r-l<2.1?[mid]:[mid-.86,mid+.86];
          if(i%2===0&&Z-z>.55)for(const t of lights){
            const ring=rad=>Array.from({length:12},(_,k)=>[t+rad*Math.cos(k*Math.PI/6),ceiling(z+.39+rad*Math.sin(k*Math.PI/6))-.015,z+.39+rad*Math.sin(k*Math.PI/6)]);
            face(ring(.132),'#989992',3,-.2);
            face(ring(.108).map(([x,y,d])=>[x,y-.008,d]),'#fffef5',5,-.24);
          }
        }
      };
      return {wall,deck,face};
    }
    const {wall,deck,face}=shell(at);
    deck(-half,half,0,3.4);
    // Clip the landing to the oblique arm, with no overlapping floor planes.
    for(const y of [0,H])face([[-half,y,3.4],[half,y,3.4],[half,y,depth],[-.2,y,depth]],
      y?'#e5e3dd':'#b7b5ad',y?12:1);
    const near=axisD-linkHalf,far=axisD+linkHalf;
    // Subdivide the ceiling along the viewing axis of the connector too.
    shell((d,t)=>at(t,d)).deck(near,far,half,inner);
    deck(inner,outer,base,bendEnd);
    wall(-half,0,-half,3.4);
    wall(half,0,half,near);
    wall(half,far,half,depth);
    wall(-.2,depth,half,depth);
    wall(half,near,inner,near);
    wall(half,far,inner,far);
    wall(inner,base,inner,near);
    const throat=three.approach.width/2;
    wall(inner,far,elbow-throat,far);
    wall(elbow+throat,far,outer,far);
    deck(elbow-throat,elbow+throat,bendEnd,passage.threeOrigin);
    for(const t of [elbow-throat,elbow+throat])wall(t,bendEnd,t,passage.threeOrigin);
    wall(inner,base,outer,base);
    wall(outer,base,outer,bendEnd);
    face([[-half,H,0],[half,H,0],[half,low,0],[-half,low,0]],'#d4d2ca');
    const returning=(text,secondary)=>({text,secondary,bg:'#25484b',color:'#fff'});
    function board(t,d,y,yaw,width,front,back,height=.49){
      const {x,z}=at(t,d);
      lightbox(g,x,y,z,yaw,width,height,H,front,back);
    }
    // Join the tactile ribs to the same points as the inclined run.
    const door=at(0,0);
    for(const [offset,r,tone] of [[0,.17,'#c5a04b'],...[-2,-1,0,1,2].map(i=>[i*.061,.016,'#e0bc63'])]){
      const edge=(q,y)=>{
        const end=two.point(two.landing.guide+q,0);
        return [[end.z-door.z,y,door.x-end.x],[-.62+q,y,3.715+.5*q],[-.62+q,y,0]];
      };
      const y=r>.1?.011:.017;
      const l=edge(offset-r,y),h=edge(offset+r,y);
      for(let i=0;i<2;i++)face([l[i],h[i],h[i+1],l[i+1]],tone,7,r>.1?0:-.04);
    }
    const north=-Math.PI/2;
    board(0,.09,2.81,north,3.72,{text:'Lối ra 2, 3',secondary:'Exits 2, 3'},
      returning('Sảnh ngoài B1','Cổng soát vé 2'));
    board(-1.05,4.08,2.63,north,2.02,{text:'↖  Lối ra 2',secondary:'Lê Lai · Trương Định'});
    board(1.05,4.08,2.63,north,2.02,{text:'Lối ra 3  →',secondary:'Chợ Bến Thành'});
    board(elbow,bendEnd-.22,2.65,north,1.30,{text:'↑  Lối ra 3',secondary:'Exit 3'},
      returning('Sảnh B1  →','Lối ra 2'));
    // Keep the whole legend in frame until the walker clears the jamb.
    board(half+2.6,axisD,2.66,Math.PI,1.32,returning('Sảnh B1','Cổng 2'),
      {text:'Lối ra 3',secondary:'Exit 3'});
    // Looking along +t, the turn into the final arm is on the left.
    board(elbow+radius-.09,axisD,2.31,0,1.34,{text:'←  Lối ra 3',secondary:'Exit 3'},null,.4);
    for(const arm of [two,three]){
      const {point,length,number,landing}=arm,{left,right}=landing;
      // Keep the headroom of the lower passage up the entire scenic flight.
      const {flight}=arm,lead=.45;
      const ramp=(d,a,b)=>Math.max(0,Math.min(1,(d+lead-a)/(b-a)));
      const ceiling=d=>flight?H+flight.rise/2*(
        ramp(d,flight.foot,flight.landingStart)+ramp(d,flight.landingEnd,flight.top)):H;
      const wing=shell(point,ceiling,true);
      // Both surfaces break at the same depths to seal the sloping edges.
      const {end,width:runWidth}=arm.approach,halfRun=runWidth/2;
      wing.deck(-halfRun,halfRun,0,end);
      for(const side of [-1,1]){
        const outer=side<0?left:right,edge=side*halfRun;
        // The Exit 2 diagonal at the shared hall remains four units long.
        if(number===2)wing.wall(side*2,0,edge,0);
        wing.wall(edge,0,edge,end);
        if(edge!==outer)wing.wall(edge,end,outer,end);
      }
      const cuts=flight?[end,flight.foot-lead,flight.landingStart-lead,
        flight.landingEnd-lead,flight.top-lead,length]:[end,landing.posterDepth];
      for(let i=1;i<cuts.length;i++){
        const a=cuts[i-1],b=cuts[i];
        wing.deck(left,right,a,b);
        for(const t of [left,right])wing.wall(t,a,t,b);
      }
      const rear=g.out.faces.length;
      if(flight)wing.wall(left,length,right,length);
      else{
        // The tiled poster closes the left side. Resume the narrow run
        // behind the directory, keeping the continuation scenery only.
        const {posterDepth,reveal}=landing,farEdge=reveal+runWidth;
        wing.wall(farEdge,posterDepth,right,posterDepth);
        wing.deck(reveal,farEdge,posterDepth,length);
        for(const t of [reveal,farEdge])wing.wall(t,posterDepth,t,length);
        wing.wall(reveal,length,farEdge,length);
      }
      // The fixed stair's terminal tiles sit behind every landing panel.
      // Pitch can otherwise sort a low tile ahead of a tall green face.
      if(flight)for(const f of g.out.faces.slice(rear))f.cpuBias=1.15;
      window.MetroStationBranchMesh(g,{number,side:-1,a:left,b:right,landing,H,dmax:length,
        approach:arm.approach,flight,landingHeight:ceiling(length),project:vertex(point),signYaw:arm.signYaw});
    }
  };
  window.MetroStationBranchMesh = (g, branch) => {
    const {side,a,b,dmax,H,wall=0}=branch, number=Number(branch.number), w=(b-a)/2;
    if (![1,2,3,6].includes(number) || ![side,a,b,dmax,H,wall].every(Number.isFinite) || Math.abs(side)!==1 || w<.85 || dmax<3.15 || H<2.7) return;
    const start=dmax-2.8, end=dmax-.064;
    // Local horizontal axis follows the screen-right of an approaching walker.
    const P=branch.project||(([t,y,d])=>[wall+side*d,y,a+w-side*t]);
    const yaw=branch.signYaw??side*Math.PI/2;
    const face=(ps,fill,mat=2)=>{
      g.face(ps.map(P),fill); Object.assign(g.out.faces.at(-1),{mat});
    };
    const across=(l,r,y,Y,d,c,m)=>face([[l,y,d],[r,y,d],[r,Y,d],[l,Y,d]],c,m);
    const flat=(l,r,d,D,y,c,m)=>face([[l,y,d],[r,y,d],[r,y,D],[l,y,D]],c,m);
    const along=(t,d,D,y,Y,c,m)=>face([[t,y,d],[t,y,D],[t,Y,D],[t,Y,d]],c,m);
    function beam(a,b,tint,shine='#aeb8b5',r=.035){
      const A=[a[0]-r,a[1]+r,a[2]], B=[b[0]-r,b[1]+r,b[2]];
      const C=[b[0]+r,b[1]+r,b[2]], D=[a[0]+r,a[1]+r,a[2]];
      if(number===2)face([A,B,C,D].map(([x,y,z])=>[x,y-r*2,z]),tint,3);
      face([A,B,C,D],shine,3);
      face([A,B,[B[0],B[1]-r*2,B[2]],[A[0],A[1]-r*2,A[2]]],tint,3);
      face([C,D,[D[0],D[1]-r*2,D[2]],[C[0],C[1]-r*2,C[2]]],tint,3);
    }
    function overhead(t,y,d,label,sub,width){
      const l=t-width/2-.08,r=t+width/2+.08;
      if(branch.project){
        for(const [radius,a,c] of [[.45,.016,'#f0e6c4'],[.30,.022,'#f6e3a2'],[.16,.028,'#ffe67c']])
          flat(l,r,d-radius,d+radius,H-a,c,12);
        lightbox(g,...P([t,y,d]),yaw,width,.436,H,{text:label,secondary:sub,panel:'exit-arrow',number});
        return;
      }
      across(l,r,y-.216,y+.216,d,'#323d3b',3);
      across(l+.018,r-.018,y-.196,y+.196,d-.012,'#edcf40',5);
      for(const t of [l+.14,r-.14]) across(t-.009,t+.009,y+.21,H-.07,d+.014,'#545e5d',3);
      const [x,Y,z]=P([t,y,d-.022]);
      g.sign(x,Y,z,label,.165,{width,height:.375,color:'#182120',frontOnly:true,yaw,secondary:sub,maxPx:19,minPx:4});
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
      const d=end-.026,y=.02+rise,top=(branch.landingHeight??H)-.10,span=r-l;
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
      const colors=number===2?Array.from({length:28},(_,i)=>{
        const f=i/27;
        return '#'+[181+44*f,194+39*f,183+40*f].map(c=>Math.round(c).toString(16)).join('');
      }):['#b4c1b5','#c2cdc1','#cedacf','#dde6dc'];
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
    function stairs(l,r,d,D,n,rise,escalator=false,midRail=false,base=.02){
      const run=(D-d)/n, h=rise/n;
      for(let i=0;i<n;i++){
        const z=d+i*run,y=base+i*h;
        across(l,r,y,y+h,z,escalator?'#202629':'#777d79',escalator?6:14);
        flat(l,r,z,z+run,y+h,escalator?'#293034':i%3?'#a2a39a':'#a9aaa2',escalator?6:14);
        flat(l+.028,r-.028,z+.008,z+(escalator?.043:.029),y+h+.004,escalator?'#e4c23d':'#4f5652',escalator?5:2);
        if(number===2){
          // Close each tread down to the floor. Short faces keep the
          // exposed flank ordered with its riser in the Canvas painter.
          for(const t of [l,r])along(t,z,z+run,0,y+h,'#999c94',3);
        }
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
      for (const t of midRail?[l,(l+r)/2,r]:[l,r]){
        const shoulder=escalator?.72:.84, y0=base+shoulder,y1=base+rise+shoulder;
        if(escalator){
          face([[t,base+.1,d],[t,base+rise+.052,D],[t,y1,D],[t,y0,d]],'#9eaaa952',4);
          beam([t,y0,d],[t,y1,D],'#151d20','#253136',.051);
        } else {
          // Match the tread intervals rather than sorting a whole handrail
          // at its midpoint behind the nearest wall panels in Canvas.
          const parts=number===2?n:1;
          const grip=i=>[t,y0+rise*i/parts,d+(D-d)*i/parts];
          for(let i=0;i<parts;i++){
            const end=i+1<parts?i+1.035:parts;
            beam(grip(i),grip(end),'#65716f',number===2?'#727f7c':'#bfc8c4',.029);
          }
        }
        for(let i=0;i<=3;i++){
          const k=i/3,z=d+(D-d)*k;
          along(t,z-.02,z+.02,base+rise*k,y0+rise*k,escalator?'#6d807d':'#7d8d87',3);
        }
      }
    }
    function directory(t,y,d,streets){
      const [x,Y,z]=P([t,y,d]);
      g.sign(x,Y,z,'Lối ra '+number,.14,{panel:'directory',streets,number,
        width:.68,height:1.27,bg:'#f2cd35',border:'#ae9434',color:'#252318',
        frontOnly:true,projectPanel:true,yaw,minPx:2,maxPx:24,depthBias:-.12});
    }
    // Original miniature landscapes. Keep each frame and its artwork
    // together in the Canvas painter even when looking along the wall.
    function landscape(place,i){
      const anchor=P(place(.5,1.55,.04));
      let offset=.032;
      function paint(color,points){
        offset+=.0015;
        face(points.map(([u,v])=>place(u,1.05+v,offset)),color,2);
        Object.assign(g.out.faces.at(-1),{cpuAnchor:anchor,cpuBias:-1.14});
      }
      const rect=(x,y,r,h,c)=>paint(c,[[x,y],[r,y],[r,h],[x,h]]);
      rect(0,0,1,1,'#606764');
      rect(.012,.015,.988,.985,'#eef1e9');
      rect(.034,.052,.966,.95,['#8ec9df','#b8cddd','#a5c5d2'][i]);
      paint('#ffedb5',Array.from({length:18},(_,k)=>[.74+.091*Math.cos(k*Math.PI/9),.76+.123*Math.sin(k*Math.PI/9)]));
      for(let j=0;j<7;j++){
        const x=.05+j*.129;
        rect(x,.31,x+.108,.43+((j+2*i)*3%7)*.058,j%2?'#667f91':'#789bad');
      }
      rect(.034,.05,.966,.39,i===1?'#739a83':'#599599');
      if(number===3){
        paint('#dfd8bb',[[.3,.05],[.79,.05],[.5,.44],[.46,.44]]);
        for(let j=0;j<10;j++){
          const x=.14+(j%5)*.054+(j<5?0:.47),y=.37+.083*Math.sin(j*5);
          rect(x-.009,.17,x+.009,y,'#5a5740');
          paint(['#4b8054','#79a543','#356b48'][j%3],Array.from({length:12},
            (_,k)=>[x+.102*Math.cos(k*Math.PI/6),y+.17*Math.sin(k*Math.PI/6)]));
        }
        return;
      }
      if(i===0){
        // A train on a viaduct, with a pale nose and a wraparound windshield.
        paint('#dedfd3',[[.07,.1],[.54,.1],[.92,.37],[.92,.46],[.08,.46]]);
        paint('#c7d4d7',[[.12,.23],[.53,.23],[.9,.43],[.9,.54],[.49,.79],[.18,.79],[.12,.68]]);
        paint('#255268',[[.15,.45],[.49,.45],[.49,.72],[.2,.72],[.15,.66]]);
        rect(.14,.32,.51,.41,'#2898b0');
        for(let j=0;j<5;j++){
          const x=.54+j*.07;
          rect(x,.46,x+.044,.68-j*.038,'#37667a');
        }
        return;
      }
      // Two rail perspectives: outbound tracks, then an elevated train.
      const vanishing=i===1?.61:.33;
      const track=(u,v)=>[vanishing+(u-vanishing)*(1-v),.055+.43*v];
      const strip=(a,b,c,d,fill)=>paint(fill,[track(a,c),track(b,c),track(b,d),track(a,d)]);
      strip(.04,.96,0,1,'#d3d5c9');
      strip(.11,.89,0,1,'#69777c');
      for(let k=0;k<9;k++){
        const v=1-.92*Math.pow(.77,k);
        strip(.13,.87,v,v+.05*(1-v),'#a5afad');
      }
      for(const u of [.18,.39,.61,.82])strip(u,u+.026,0,1,'#e2dfcb');
      if(i===2){
        paint('#dbe2df',[[.35,.42],[.66,.23],[.88,.23],[.88,.57],[.66,.57],[.35,.50]]);
        paint('#315468',[[.35,.46],[.66,.38],[.66,.51],[.35,.49]]);
        rect(.69,.37,.85,.52,'#274c62');
        rect(.66,.28,.88,.34,'#298899');
        for(const x of [.68,.82])rect(x,.29,x+.04,.32,'#ffefba');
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
          frontOnly:true,yaw,maxPx:22,minPx:3});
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
      // Labels face out from the side wall.
      along(t+R+.003,d-.07,d+.07,.19,.36,'#e0e4df',2);
      along(t+R+.008,d-.046,d+.046,.216,.234,'#527076',2);
      const x=t+R+.01;
      face([[x,.275,d-.043],[x,.334,d],[x,.275,d+.043]],'#326579',2);
    }
    // Both photographed directories span roughly four tile courses.
    function tiledReturn(l,r,d,color){
      // Continue the corridor tile courses across the short face. Keep
      // the grout on the backing plane in the Canvas depth queue.
      const first=g.out.faces.length;
      across(l,r,0,H,d,color);
      const cols=Math.ceil((r-l)/.68);
      for(let i=1;i<courses;i++){
        const y=.12+(H-.12)*i/courses;
        across(l,r,y,y+.008,d-.005,'#aaa9a2');
      }
      for(let i=1;i<cols;i++){
        const x=l+(r-l)*i/cols;
        across(x,x+.008,.12,H,d-.006,'#aaa9a2');
      }
      across(l,r,0,.12,d-.007,'#868b87');
      const anchor=P([(l+r)/2,H/2,d]);
      for(const f of g.out.faces.slice(first))f.cpuAnchor=anchor;
      return anchor;
    }
    if(branch.project){
      // A short drop bracket outside the lightbox and a closed camera
      // housing pitched down toward the approach (Exit 2 and 3 photos).
      const t=number===2?b-.15:.48,d=number===2?6.75:7.25;
      beam([t,H-.035,d],[t,H-.23,d+.075],'#757d7b','#bec1bb',.029);
      const pitch=.42,pan=number===2?.46:.65;
      const c=Math.cos(pitch),s=Math.sin(pitch),u=Math.cos(pan),v=Math.sin(pan);
      const mount=(x,y,z)=>[t+x*u+(z*c-y*s)*v,H-.27+y*c+z*s,d-x*v+(z*c-y*s)*u];
      const rim=z=>[[-.103,-.077],[.103,-.077],[.103,.077],[-.103,.077]].map(([x,y])=>mount(x,y,z));
      const front=rim(-.175),back=rim(.13);
      face(back,'#a5aaa7',3);
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        face([front[i],front[j],back[j],back[i]],['#b2b6b0','#dddcd3','#f4f3e9','#c6ccc7'][i],3);
      }
      face(front,'#efeee4',3);
      for(const [radius,z,color] of [[.062,-.18,'#777e79'],[.048,-.186,'#253239'],[.025,-.192,'#506570']]){
        face(Array.from({length:16},(_,i)=>mount(radius*Math.cos(i*Math.PI/8),radius*Math.sin(i*Math.PI/8),z)),color,3);
      }
    }
    const h=H-.07;
    if(number===1){
      const d=start+.37,D=end-.51,rise=Math.min(1.24,h-1.8);
      // The fixed flight is about two and a half escalator widths (photo 95, Tuổi Trẻ 11/2026).
      const escR=w-.15,escL=escR-1.26,stairR=escL-.19,stairL=-w+.06;
      tiledEnd();
      warningPad(stairL+.035,stairR-.038,d-.31,d-.07);
      warningPad(escL-.022,escR+.027,d-.51,d-.295);
      // The fixed flight has a handrail down its middle (photo 95, Tuổi Trẻ 11/2026).
      stairs(stairL,stairR,d,D,8,rise,false,true);
      stairs(escL,escR,d+.027,D,10,rise,true);
      upperCut(stairL,escR,D,rise);
      // Broad granite fixed flight, one visibly slimmer escalator with
      // polished body and dark handrails. The foot stands at the hall edge with
      // no pier or number plaque in front of it (photos 95, 245).
      // The board hangs over the escalator and the right of the flight (photos 245, 95).
      overhead(escR-1.85,Math.min(h-.26,2.68),start+.38,'↑ Lối ra 1','Exit 1',3.50);
      // Low stone cheek on the open bay side of the flight (photos 245, 95).
      face([[stairL-.03,.02,d-.25],[stairL-.03,.02,end],[stairL-.03,rise+.30,end],[stairL-.03,rise+.30,D],[stairL-.03,.30,d],[stairL-.03,.30,d-.25]],'#b9b7ae',2);
      combPlate(escL+.012,escR-.012,d-.29,d+.018);
      polishedStart(escL-.025,d+.027,D,rise,-1);
      polishedStart(escR+.025,d+.027,D,rise,1);
    } else if(number===2){
      // The long tiled run and offset flight are visible together in the
      // Tuổi Trẻ landing photo. Only the floor before the warning pad is public.
      const {foot,top,rise,stepsPerFlight,landingStart,landingEnd}=branch.flight;
      tactileGuide(branch.landing.guide,0,foot-.31);
      warningPad(-1.45,1.10,foot-.32,foot-.014);
      const midY=.02+rise/2;
      stairs(-1.45,1.10,foot,landingStart,stepsPerFlight,rise/2);
      flat(-1.45,1.10,landingStart,landingEnd,midY,'#b5b6ae',14);
      for(const t of [-1.45,1.10]){
        along(t,landingStart,landingEnd,0,midY,'#999c94',3);
        beam([t,midY+.84,landingStart],[t,midY+.84,landingEnd],'#65716f','#727f7c',.029);
      }
      stairs(-1.45,1.10,landingEnd,top,stepsPerFlight,rise/2,false,false,midY);
      upperCut(-1.45,1.10,top,rise,{edge:-1});
      // Tiled return carrying the yellow directory.
      const {pierDepth:pier,pierEdge,pierBack}=branch.landing;
      // Keep both edges of the directory inside the approach sight lines.
      const pierLeft=-branch.approach.width/2;
      const pierAnchor=tiledReturn(pierLeft,pierEdge,pier,'#cccac3');
      across(pierLeft,pierEdge,0,H,pierBack,'#c6c6c0');
      along(pierEdge,pier,pierBack,0,.12,'#868b87');
      for(let i=0;i<courses;i++){
        const y=.12+(H-.12)*i/courses;
        along(pierEdge,pier,pierBack,y,y+.008,'#aaa9a2');
        along(pierEdge,pier,pierBack,y+.008,y+(H-.12)/courses,'#b8b9b3');
      }
      // Only the pale inset and its rim are visible below the directory.
      const hatch=g.out.faces.length;
      across(pierLeft+.03,pierLeft+.35,.17,.49,pier-.012,'#828681',3);
      across(pierLeft+.045,pierLeft+.335,.185,.475,pier-.018,'#ecece5');
      for(const f of g.out.faces.slice(hatch))f.cpuAnchor=pierAnchor;
      directory((pierLeft+pierEdge)/2,1.59,pier-.025,[
        ['Đ. Lê Lai','Le Lai Street'],['Đ. Trương Định','Truong Dinh Street'],
        ['Đ. Phạm Hồng Thái','Pham Hong Thai Street']]);
      overhead(.22,2.87,pier+.46,'↑  Lối ra 2','Exit 2',1.32);
      // Flush wall details from the landing photograph. Keep each inset
      // with its frame when viewed almost parallel to the wall in Canvas.
      function inset(d,width,y,height,fill){
        const start=g.out.faces.length;
        along(b-.012,d,d+width,y,y+height,'#838984',3);
        along(b-.021,d+.025,d+width-.025,y+.025,y+height-.025,fill);
        along(b-.03,d+.073,d+.108,y+height*.41,y+height*.59,'#626760',3);
        for(const f of g.out.faces.slice(start))
          Object.assign(f,{cpuAnchor:P([b,y+height/2,d+width/2]),cpuBias:-.49});
      }
      // Recessed red cabinet between the last print and the stairs.
      const cabinet=foot+.12,details=g.out.faces.length;
      inset(cabinet,.6,.32,1.35,'#bb3933');
      const detail=(d,y,width,height,tone,depth=.035)=>
        along(b-depth,cabinet+d,cabinet+d+width,y,y+height,tone,3);
      detail(.08,.39,.45,.74,'#922d2d');
      detail(.093,.405,.424,.708,'#c64139',.04);
      detail(.15,1.20,.31,.32,'#852929');
      detail(.18,1.23,.25,.26,'#d95849',.04);
      detail(.21,1.29,.055,.13,'#f8e7bc',.045);
      detail(.315,1.30,.083,.092,'#692121',.045);
      detail(.335,1.325,.043,.042,'#ffbd76',.05);
      // Two separate red notices. No operating instructions are inferred.
      for(const y of [1.23,1.66]){
        detail(.635,y,.102,.37,'#eee3d0',.012);
        detail(.644,y+.01,.084,.35,'#d04c33',.017);
      }
      const anchor=P([b,1,cabinet+.3]);
      for(const f of g.out.faces.slice(details))Object.assign(f,{cpuAnchor:anchor,cpuBias:-.49});
      for(const d of [foot-2.65,foot-1.15])inset(d,.42,.15,.38,'#e9e9df');
      for(const [i,z] of [foot-4.45,foot-2.95,foot-1.45].entries())
        landscape((x,y,offset)=>[b-offset,y,z+1.18*(1-x)],i);
    } else if(number===3){
      // The right-hand pier hides the continuation. No visible stairs
      // are inferred from the terminal photo.
      const front=7.55,corner=.02;
      along(corner,front,8.65,0,H,'#afb3af');
      across(corner,b,0,H,8.65,'#afb3af');
      // Offset returns leave the onward corridor behind the pier.
      // Keep the artwork, bins and directory at the photographed landing.
      const {reveal,posterDepth:posterWall}=branch.landing;
      tiledReturn(a,reveal,posterWall,'#d8d7d0');
      // Sort only the directory's backing and grout with its decal.
      // The corner, metal trim and other occluders keep their own depths.
      const backing=g.out.faces.length;
      const trimStart=.94,slats=1.20;
      across(corner,trimStart,0,H,front,'#cccac2');
      for(let i=1;i<courses;i++){
        const y=i*H/courses;
        across(corner,trimStart,y,y+.012,front-.008,'#8e928e');
      }
      across(.57,.582,0,H,front-.011,'#94968e');
      const anchor=P([.51,1.59,front-.034]);
      for(const f of g.out.faces.slice(backing))f.cpuAnchor=anchor;
      const trim=g.out.faces.length;
      across(slats,b,0,H,front-.025,'#797f7c',3);
      for(let t=slats+.018;t<b-.021;t+=.044)across(t,t+.021,.05,H-.04,front-.045,'#b1b6b3',3);
      // The stainless strip occupies about 40% of the directory width.
      const steel=['#737c7e','#aeb8b7','#d8dfdc','#e8eae3','#c0c8c6','#808889'];
      const band=(slats-trimStart)/steel.length;
      for(const [i,tint] of steel.entries())
        across(trimStart+i*band,trimStart+(i+1)*band,0,H,front-.056,tint,3);
      for(const f of g.out.faces.slice(trim))Object.assign(f,{cpuAnchor:P([slats,1.6,front]),cpuBias:-.29});
      directory(.51,1.59,front-.034,[
        ['Chợ Bến Thành','Ben Thanh Market'],['Đ. Phan Chu Trinh','Phan Chu Trinh Street'],
        ['Đ. Lê Thánh Tôn','Le Thanh Ton Street']]);
      overhead(-.41,2.87,front-.22,'↑  Lối ra 3','Exit 3',1.08);
      // Align the row with the left return below the prohibition plaque.
      for(let i=0;i<3;i++)bins(a+.21,8.12+i*.32);
      landscape((x,y,offset)=>[a+.03+(reveal-a-.06)*x,.92+(y-1.05)*1.47,posterWall-offset],2);
      // The left return follows the skewed corridor, not the end wall.
      const plaque=P([a+.032,1.605,9.185]),endPoint=P([a+.032,1.605,9.35]);
      g.sign(...plaque,'CẤM SCOOTER',.04,{panel:'scooter',width:.33,height:.49,
        yaw:Math.atan2(plaque[2]-endPoint[2],endPoint[0]-plaque[0]),
        color:'#262e32',bg:'#faf9ef',frontOnly:true,projectPanel:true,depthBias:-.51});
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
        g.sign(x,Y,z,label,size,{width:.58,height,color:'#222523',yaw,
          frontOnly:true,maxPx,minPx:3});
      }
    }
  };
})();

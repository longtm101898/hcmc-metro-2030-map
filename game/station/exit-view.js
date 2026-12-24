/* Separate public exit vistas informed by dated Tuoi Tre and Highsto photos.
   These views do not define a walking route or current status. */
(() => {
  'use strict';
  window.MetroStationExit = ({scene},variant,b1) => {
    // Orbit an independent camera around the same landing the walker sees.
    if(variant==='2'||variant==='3'){
      return {scene:b1.scene,camera:{...b1.exitStops[variant]}};
    }
    const g=scene('#a8b0af','#687075');
    const face=(p,t,m=2)=>{g.face(p,t);g.out.faces.at(-1).mat=m;};
    const xy=(x,y,u,v,z,t,m=2)=>face([[x,y,z],[u,y,z],[u,v,z],[x,v,z]],t,m);
    const yz=(y,z,v,w,x,t,m=2)=>face([[x,y,z],[x,y,w],[x,v,w],[x,v,z]],t,m);
    const xz=(x,z,u,w,y,t,m=2)=>face([[x,y,z],[u,y,z],[u,y,w],[x,y,w]],t,m);
    const box=(x,y,z,w,h,d,col,m=2)=>{
      const n=g.out.faces.length;g.box(x,y,z,w,h,d,col);
      for(let i=n;i<g.out.faces.length;i++)g.out.faces[i].mat=m;
    };
    function tilePad(l,r,a,b){
      xz(l,a,r,b,.014,'#d9b563',7);
      for(let x=l+.061;x<r-.045;x+=.145)
        for(let z=a+.056;z<b-.039;z+=.118)
          face(Array.from({length:7},(_,i)=>[x+.029*Math.cos(i/7*Math.PI*2),.019,z+.029*Math.sin(i/7*Math.PI*2)]),'#eed08b',2);
    }
    if(variant==='6'){
      const low=3.28,l=-3.60,r=3.57,end=6.99;
      const tile=['#b4b7b0','#bfc1bb','#c2c2b9','#b9bcb5','#c1c4ba'];
      g.out.light={room:2,height:low,pitch:2.34,offset:1.87,phase:.28};
      for(let z=-6.5,i=0;z<end;z+=.76,i++)for(let x=l,j=0;x<r;x+=.75,j++){
        xz(x+.004,z+.006,Math.min(r,x+.745),Math.min(end,z+.751),0,tile[(i*3+j*4)%tile.length],1);
      }
      xz(l,-6.5,r,end,-.014,'#858e87',1);g.out.faces.at(-1).cpuLayer=-2;
      function panelWall(x0,x1,z,height=low){
        for(let y=0,i=0;y<height;y+=.58,i++)for(let x=x0,j=0;x<x1;x+=.74,j++){
          xy(x+.007,y+.005,Math.min(x1,x+.735),Math.min(height,y+.574),z,tile[(i*3+j*2)%tile.length]);
        }
      }
      function sideWall(x,z0,z1,height=low){
        for(let y=0,i=0;y<height;y+=.58,i++)for(let z=z0,j=0;z<z1;z+=.74,j++)
          yz(y+.005,z+.007,Math.min(height,y+.574),Math.min(z1,z+.735),x,tile[(i*3+j)%tile.length]);
      }
      for(let x=l;x<r;x+=1.32)for(let z=-6.5,i=0;z<.87;z+=1.17,i++){
        xz(x+.009,z+.011,Math.min(r,x+1.305),Math.min(.87,z+1.154),low,i%3?'#d2d4ca':'#c7c9c0');
      }
      xz(-2.83,-3.78,-2.06,-3.14,low-.021,'#fffdf1',5);
      xz(1.46,-1.38,2.09,-.73,low-.02,'#fffdf1',5);
      const gray=['#aeb9b6','#6d7b7d','#c9cfcb'], yellow='#f5cf20';
      const plaque=(x0,y0,x1,y1,z,n,lines)=>{
        const center=(x0+x1)/2;
        xy(x0-.035,y0-.015,x1+.035,y1+.015,z+.018,'#9e811d',3);
        xy(x0,y0,x1,y1,z,yellow,5);
        const tx=(txt,y,size)=>g.sign(center,y,z-.012,txt,size,
          {width:x1-x0-.08,height:size*1.09,maxPx:25,minPx:3,color:'#262614',depthBias:-.06,frontOnly:true,yaw:0});
        tx('Lối ra '+n,y1-.26,.24);
        for(let i=0;i<lines.length;i++)tx(lines[i],y1-.72-i*.26,.118);
      };
      // Highsto's dated visit: lightbox at the left jamb; one gray
      // staircase ascends along the right tiled wall; don't model the fork ahead.
      const stairL=-.05,stairR=2.77,start=1.04,n=17,run=.308,h=.169;
      panelWall(l,stairL,.63);sideWall(stairL,.63,end,5.42);
      sideWall(stairR,.63,end,5.42);panelWall(r-.63,r,.79);
      panelWall(stairL,stairR,end,5.55);
      sideWall(l,-6.5,.63);sideWall(r,-6.5,.8);
      tilePad(stairL+.025,stairR-.022,start-.38,start-.026);
      for(let i=0;i<n;i++){
        const z=start+i*run,y=i*h;
        xy(stairL,y,stairR,y+h,z,i%3?'#828783':'#8b908a',1);
        xz(stairL,z,stairR,z+run,y+h,i%2?'#b4b7ad':'#bbbbb1',1);
        xz(stairL+.026,z+.006,stairR-.026,z+.033,y+h+.004,'#535a56',6);
      }
      for(const x of [stairL+.081,stairR-.084]){
        const z1=start+run*(n-.07);
        face([[x-.029,.95,start],[x+.029,.95,start],[x+.029,.95+n*h,z1],[x-.029,.95+n*h,z1]],'#d9e1db',3);
        face([[x-.023,.917,start],[x+.023,.917,start],[x+.023,.917+n*h,z1],[x-.023,.917+n*h,z1]],'#9ba8a3',3);
        for(let j=2;j<n;j+=3)box(x-.032,.75+j*h,start+j*run,.062,.18,.074,gray,3);
      }
      box(-.24,.015,.44,.22,low+.46,.285,gray,3);
      plaque(-1.46,.57,-.30,2.11,.605,'6',['Lê Lai','Lê Lợi','Huỳnh Thúc Kháng']);
      // A projecting near-square box in the photo, separate from the tall
      // plaque: VN and English above a large 6. Not an overhead route arrow.
      const s6=-.34,y6=2.69,z6=.272,w6=.69;
      box(s6-w6/2,y6-.34,z6,w6,.68,.185,['#4d5654','#333c3c','#747a73'],3);
      xy(s6-w6/2+.019,y6-.320,s6+w6/2-.019,y6+.321,z6-.012,'#f2cc38',5);
      for(const [dy,txt,size,h] of [[.203,'Lối ra',.125,.132],[.092,'Exit',.110,.12],[-.127,'6',.30,.37]])
        g.sign(s6,y6+dy,z6-.023,txt,size,{width:.61,height:h,color:'#24251a',yaw:0,frontOnly:true,maxPx:35,minPx:3});
      return {scene:g.out,camera:{x:-.22,y:1.68,z:-4.75,yaw:.11,pitch:-.015,fov:.86,horizontalFov:1.19,centerY:.53}};
    }
    // Exit 1, independently staged. The real photo has a silver stair
    // flight on the left and dark escalator treads with yellow nosing on
    // the right, under a long yellow sign. The elevator is reported by
    // the operator but is outside this locally verified reconstruction.
    const H=3.53, start=-.13, end=5.94, rise=3.16;
    g.out.light={room:2,height:H,pitch:2.44,offset:1.87,phase:.31};
    g.out.contact=[[-2.50,-3.22,.63,.26],[-1.72,.63,1.7,.17],[1.4,.45,1.12,.20]];
    const floor=['#c8c4bc','#d4d0c7','#d0cdc6','#c5c2bb','#cdc8bf'];
    for(let z=-10,i=0;z<end+2;z+=.86,i++)for(let x=-6.1,j=0;x<6.0;x+=.86,j++){
      xz(x+.007,z+.007,Math.min(6.1,x+.854),Math.min(end+2,z+.854),0,floor[(i*5+j*3+i*j)%floor.length],1);
    }
    xz(-6.13,-10,6.13,end+2,-.012,'#8b8c88',1);
    g.out.faces.at(-1).cpuLayer=-2;
    for(const side of [-1,1])for(let z=-9.5;z<end+2;z+=1.53){
      const last=Math.min(end+2,z+1.53), x=side*6.1;
      yz(.06,z,1.76,last,x,'#b6bdb9');
      yz(1.774,z,3.47,last,x,'#bfc8c4');
      yz(.01,z,.056,last,x-side*.012,'#7b8580',3);
    }
    for(let x=-6.05;x<6.05;x+=1.32)for(let z=-9.48,i=0;z<end+1;z+=1.35,i++){
      const x2=Math.min(6.08,x+1.31),z2=Math.min(end+1,z+1.34);
      if(z>1.20&&x<3.08&&x2>-3.95)continue; // only the photographed open stair head
      const lit= z>-3.6&&z<1.6&&x>-3.3&&x<2.78;
      xz(x,z,x2,z2,H,i%4===0?'#c9ccc1':'#c3c9c3');
      if(lit)xz(x+.015,z+.018,x2-.015,z2-.018,H-.006,i%3===0?'#dac987':'#c7c2a1');
      if(i%2===0&&(x<-3.1||x>2.2)){
        xz(x+.17,z+.23,Math.min(x2-.12,x+.75),z+.76,H-.018,'#fffbeb',5);
      }
    }
    // Rear plane is the limit of the visible landing, not a playable doorway.
    xy(-6.1,.01,6.1,5.45,end+1.40,'#b5b9b5');
    for(const [l,r] of [[-6.09,-3.63],[2.89,6.10]]){
      for(let i=0;i<6;i++){
        const y=.115+i*.55;
        xy(l,y,r,y+.539,.69,i%2?'#b9bdb4':'#c3c5bd',1);
      }
      xz(l,.68,r,1.09,H-.068,'#bfc6c1');
    }

    const ramp=(z)=>rise*(z-start)/(end-start);
    function rails(x,thick,metal){
      const a=start-.51, b=end+.18, lo=.91, hi=rise+.91;
      const w=thick/2;
      face([[x-w,lo,a],[x+w,lo,a],[x+w,hi,b],[x-w,hi,b]],metal,3);
      face([[x+w,lo-.08,a],[x+w,lo,a],[x+w,hi,b],[x+w,hi-.08,b]],'#839294',3);
      face([[x-w,lo-.08,a],[x-w,hi-.08,b],[x-w,hi,b],[x-w,lo,a]],'#a8b2b1',3);
    }
    const l=-3.38,r=.35,e0=.78,e1=2.63;
    function escalatorRail(x,side){
      // Broad brushed lower return and glass above, set into a black
      // rounded handrail over the ascending run and comb plate.
      const shape=[[-.87,.28],[-.77,.43],[-.61,.60],[-.40,.76],[-.12,.88],
        [0,.91],[.22,1.013],[1.70,1.78],[3.20,2.55],[4.72,3.33],[6.00,4.03],[6.24,4.02]];
      const point=(t,k,y)=>[x+k,y,start+t];
      for(let i=0;i<shape.length-1;i++){
        const [z0,y0]=shape[i], [z1,y1]=shape[i+1];
        const lo0=Math.max(.05,y0-.79),lo1=Math.max(.05,y1-.79);
        const back=x+side*.070,foot=x+side*.116;
        face([[back,lo0,start+z0],[back,lo1,start+z1],[x,y1-.10,start+z1],[x,y0-.10,start+z0]],'#a8c5ce89',4);
        face([[x,lo0,start+z0],[x,lo1,start+z1],[foot,lo1+.132,start+z1],[foot,lo0+.132,start+z0]],'#a7b3b0',3);
        face([[x,lo0+.002,start+z0],[x,lo1+.002,start+z1],[x,lo1+.075,start+z1],[x,lo0+.075,start+z0]],'#667473',3);
        const bands=[[-.071,-.040,'#263131'],[-.040,.033,'#384847'],[.033,.071,'#222b2c']];
        for(const [a,b,c] of bands)face([
          point(z0,a,y0),point(z0,b,y0+.016),point(z1,b,y1+.016),point(z1,a,y1)
        ],c,6);
        face([point(z0,-.072,y0-.093),point(z1,-.072,y1-.093),point(z1,-.072,y1),point(z0,-.072,y0)],'#263a3d',6);
        face([point(z0,.071,y0-.092),point(z0,.071,y0),point(z1,.071,y1),point(z1,.071,y1-.092)],'#111a1c',6);
      }
      box(x-.099,.024,start-.910,.198,.175,.57,['#283939','#5c7474','#798786'],3);
      const zz=start-.912;
      xy(x-.042,.072,x+.041,.12,zz,'#8bca9e',5);
    }
    for(const [a,b,moving] of [[l,r,false],[e0,e1,true]]){
      const steps=23,dz=(end-start)/steps,h=rise/steps;
      for(let i=0;i<steps;i++){
        const z=start+i*dz,front=z+dz,y=(i+1)*h;
        xy(a,i*h,b,y,z,moving?'#222c2d':'#767b73',moving?11:14);
        xz(a,z,b,front,y,moving?'#354342':i%2?'#a4a49a':'#adada1',moving?11:14);
        xz(a+.024,z+.005,b-.024,z+(moving?.052:.028),y+.004,moving?'#f6cc4c':'#535b58',moving?12:1);
        if(moving){
          for(const xx of [a+.031,b-.073])xz(xx,z+.062,xx+.044,front-.012,y+.004,'#d5b744',12);
        }
      }
      if(!moving){
        for(const x of [a-.035,b+.039]){
          rails(x,.063,'#e0e4dd');
          for(let i=0;i<=7;i++){
            const z=start+(end-start)*i/7;
            box(x-.023,ramp(z)+.035,z,.046,.86,.050,['#a3aaa4','#747e7d','#d9ddd4'],3);
          }
        }
      }else{
        escalatorRail(a-.053,-1);
        escalatorRail(b+.053,1);
        // Distinct stationary comb and silver landing, rather than a
        // textured black ramp. Only the treads/driving noses animate.
        xz(a-.047,start-.88,b+.043,start-.062,.012,'#85918c',3);
        for(let i=1;i<13;i++){
          const u=a+i*(b-a)/13;
          xz(u,start-.82,u+.012,start-.18,.016,'#c1c9c3',3);
        }
        xz(a-.024,start-.178,b+.020,start-.018,.023,'#e5bc4a',5);
        for(let i=1;i<39;i++){
          const u=a+i*(b-a)/39;
          xz(u,start-.193,u+.013,start-.027,.026,'#9d8334',6);
        }
        // Cover the return end without inferring any subsequent landing.
        xz(a-.023,end,b+.024,end+.36,rise+.166,'#8f9890',3);
      }
      for(let p=a;p<b-.04;p+=.24)xz(p,start-.84,Math.min(b,p+.231),start-.59,.017,'#d6b75b',8);
    }
    box(.38,.007,start-.35,.33,.32,.55,['#a6aaa2','#949c92','#bec1b7'],1);
    // Recognizable near cylindrical support with its separate yellow plate.
    const cx=-2.53,cz=-3.20,rho=.60,arc=(a,y)=>[cx+rho*Math.cos(a),y,cz+rho*Math.sin(a)];
    for(let i=0;i<36;i++){
      const a=i*Math.PI/18,b=(i+1)*Math.PI/18;
      face([arc(a,.007),arc(b,.007),arc(b,H),arc(a,H)],'#bac5c2',3);
      g.out.faces.at(-1).smoothRadial=[cx,cz];
    }
    g.sign(cx+.178,1.53,cz-rho-.020,'Lối ra 1',.247,{width:.99,height:1.18,bg:'#eac64a',color:'#242824',secondary:'Công viên 23/9',yaw:0,frontOnly:true});
    const zx=-.89,xm=.70;
    for(const x of [xm-1.58,xm+1.58])box(x-.026,2.91,zx,.052,.60,.055,['#303735','#202929','#596562'],3);
    box(xm-2.12,2.52,zx,4.24,.48,.075,['#4b5452','#343e3b','#879087'],3);
    g.sign(xm,2.753,zx-.016,'↑  Lối ra 1',.308,{width:4.19,height:.438,bg:'#ffda36',secondary:'Exit 1',color:'#222720',yaw:0,frontOnly:true});
    g.out.escalator={run:(end-start)/23,rise:rise/23};
    return {scene:g.out,camera:{x:1.30,y:1.58,z:-5.23,yaw:.011,pitch:.105,fov:.86,horizontalFov:1.26,centerY:.50}};
  };
})();

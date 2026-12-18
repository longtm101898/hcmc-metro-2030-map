/* Public park-facing exterior illustration. Original geometry, not site survey.
   Visual evidence: Hiroyuki Oki / Nikken Sekkei completed photographs #08 + #09,
   photographed 23 Apr 2025; official Park 23/9 handover 25 Apr 2023.
   The glazing is a skylight, not a playable entrance. No photos are embedded. */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  window.MetroStationGround = function MetroStationGround({scene}) {
    const g = scene('#afcadc', '#d0d8cb');
    const {out} = g;
    out.light = {room:0, height:10.5, pitch:9.35, offset:8.6, phase:2.65};
    out.contact = [[0,0,5.2,.23],[-12,-11,1.9,.21],[13,-12,2.5,.25],[0,3,6.0,.15]];
    const f = (p,c,m=2,l) => {
      g.face(p,c); const face=out.faces[out.faces.length-1];
      face.mat=m;if(l!=null)face.cpuLayer=l;
    };
    const box = (x,y,z,w,h,d,cols,m=2) => {
      const i=out.faces.length;g.box(x,y,z,w,h,d,cols);for(let k=i;k<out.faces.length;k++)out.faces[k].mat=m;
    };
    const quad = (l,a,r,b,y,c,m=2,layer) => f([[l,y,a],[r,y,a],[r,y,b],[l,y,b]],c,m,layer);
    const ring = (r,t,y,x=0,z=0) => [x+r*Math.cos(t),y,z+r*Math.sin(t)];
    function round(R,r,y,c,m,n=52,layer) {
      for(let j=0;j<n;j++){
        const a=TAU*j/n,b=TAU*(j+1)/n;
        f([ring(r,a,y),ring(R,a,y),ring(R,b,y),ring(r,b,y)],c,m,layer);
      }
    }
    function band(r,h1,h2,colors,m,n=52,layer) {
      for(let j=0;j<n;j++){
        const a=TAU*j/n,b=TAU*(j+1)/n;
        const c=colors[(j+Math.floor(j/7))%colors.length];
        f([ring(r,a,h1),ring(r,b,h1),ring(r,b,h2),ring(r,a,h2)],c,m,layer);
      }
    }
    function stem(x,z,r,base,H,n,colors) {
      for(let j=0;j<n;j++){
        const a=TAU*j/n,b=TAU*(j+1)/n;
        f([ring(r,a,base,x,z),ring(r,b,base,x,z),ring(r*.78,b,H,x,z),
           ring(r*.78,a,H,x,z)],colors[j%colors.length],2);
      }
    }
    function leaf(x,z,y,rx,ry,rz,n,colors) {
      const v=(a,r,h)=>[x+rx*r*Math.cos(a),y+ry*h,z+rz*r*Math.sin(a)];
      for(let j=0;j<n;j++){
        const a=TAU*j/n,b=TAU*(j+1)/n,s=1-(j%3)*.09;
        const w=1-((j+1)%3)*.09;
        f([[x,y-ry*.64,z],v(a,s,0),v(b,w,0)],colors[0],2);
        f([v(a,s,0),v(a,s*.66,.65),v(b,w*.66,.65),v(b,w,0)],colors[j%3+1],2);
        f([v(a,s*.66,.65),[x+rx*.13,y+ry,z+rz*.06],v(b,w*.66,.65)],colors[(j+1)%3+1],2);
      }
    }
    function tree(x,z,h,w,a=0) {
      const palettes=[
        ['#3c5942','#5c7855','#668759','#789167'],
        ['#43583d','#6e8258','#7b9161','#879c74'],
        ['#365544','#587b63','#678c6c','#709676'],
      ];
      const colors=palettes[a%palettes.length];
      stem(x,z,.20,0,h*.79,8,['#746a55','#857762','#69664e']);
      leaf(x,z,h*.79,w,h*.26,w*.88,11,colors);
      leaf(x-w*.65,z+w*.19,h*.74,w*.66,h*.20,w*.62,9,colors);
      leaf(x+w*.61,z-w*.15,h*.73,w*.59,h*.19,w*.71,9,colors);
    }

    // Public park walk and plaza, separated from the market by a street.
    quad(-84,-62,84,109,-.15,'#9da981',2,-3);
    quad(-29,-38,31,15,-.04,'#b3b8a5',2,-2);
    const tones=['#cec6b3','#c9c0ae','#c5bda9','#d3cbb9','#c7c0b2','#cfc7b6'];
    for(let z=-29,i=0;z<14.3;z+=1.82,i++){
      for(let x=-25,j=0;x<26.6;x+=2.04,j++){
        const r=Math.min(26.6,x+2.04),b=Math.min(14.3,z+1.82);
        if(z<-16.1&&(x<-8.8||x>7.2))continue;
        if(z<-9.5&&x>16.8)continue;
        quad(x+.013,z+.013,r-.013,b-.013,0,tones[(i*13+j*7+i*j)%tones.length],1,-1);
      }
    }
    for(const [l,a,r,b,c] of [
      [-32,-38,-3.95,-16.10,'#748762'],[4.22,-37.9,31,-16.10,'#72875a'],
      [16.70,-16.10,31,-9.45,'#7d9065'],[-28,+3.90,-20.3,13.9,'#829166'],
      [18.4,1.7,29.7,13.9,'#738763'],
    ]) {
      quad(l-.08,a-.08,r+.08,b+.08,.017,'#d4ccae',2,0);
      quad(l,a,r,b,.033,c,2,0);
      for(let j=0;j<17;j++){
        const p=(j*3.754+.22)%1,q=(j*7.361+.397)%1;
        const x=l+.19+(r-l-.37)*p,z=a+.19+(b-a-.37)*q;
        const s=.14+.40*((j*13)%9)/8;
        f([[x,.038,z],[x+s,.038,z+s*.24],[x+s*.64,.038,z+s*.57]],j%3?'#7b9164':'#6c8258',2,0);
      }
    }
    quad(-78,14.8,75,23.2,-.065,'#686e6c',2,-1);
    quad(-60,14.31,60,14.82,-.02,'#c5c1ab',2,0);
    quad(-66,23.21,68,23.74,-.035,'#b7b5a2',2,0);
    quad(-64,23.65,67,34.4,-.071,'#b7afa0',2,-2);
    for(let i=-62;i<62;i+=4.4)quad(i,19.2,i+2.07,19.29,-.053,'#b3b9ab',2,0);
    for(const [x,z,h,w,i] of [
      [-23.7,-12.5,7,3.1,1],[-18,-7.8,6.7,2.6,0],[-23,3.2,5.6,2.7,2],
      [20.5,-10.4,6.3,3.1,0],[17.7,-3.4,6.4,2.8,2],[22.1,5.2,7.8,3.4,1],
      [13.3,11.5,4.25,2.05,2],[-13.6,12.7,3.8,1.6,1],
    ])tree(x,z,h,w,i);
    const stamps=[[-22,-13],[-18,-8],[19,-10],[20,5],[14,11]];
    for(const [x,z] of stamps){
      const p=[];for(let j=0;j<13;j++){const a=TAU*j/13;p.push([x+2.1*Math.cos(a)+.64*Math.sin(a),.082,z+1.52*Math.sin(a)+.25]);}
      f(p,'#37463523',2,0);
    }

    // Distant landmark only. Park-facing view puts the compact clock tower
    // behind the separate roadway at frame left; nothing marks an exit.
    const mx=-27,mz=30.6;
    box(mx-6.8,.02,mz+1.5,15.9,3.36,7.4,['#deccb5','#bfb39e','#d9c7ad']);
    box(mx-2.35,.02,mz,4.36,5.45,2.48,['#dfc9ae','#b7a68f','#d6c2a5']);
    box(mx-2.52,3.95,mz-.13,4.65,.14,2.86,['#eee1ca','#c7ba9e','#efdfc4']);
    box(mx-2.58,5.46,mz-.14,4.70,.14,2.85,['#e5d9c4','#b9aa8f','#eadac1']);
    f([[mx-2.77,5.6,mz-.30],[mx+2.30,5.6,mz-.30],[mx+.96,6.64,mz+.65],[mx-1.42,6.64,mz+.65]],'#aa6c58');
    f([[mx+2.30,5.6,mz-.30],[mx+2.16,5.6,mz+2.86],[mx+.92,6.64,mz+1.79],[mx+.96,6.64,mz+.65]],'#875748');
    f([[mx-2.77,5.6,mz-.30],[mx-2.67,5.6,mz+2.86],[mx-1.42,6.64,mz+1.79],[mx-1.42,6.64,mz+.65]],'#9c624f');
    f([[mx-6.95,3.38,mz+1.28],[mx+9.27,3.38,mz+1.28],[mx+8.80,4.46,mz+4.90],[mx-6.60,4.46,mz+4.90]],'#a76855');
    f([[mx+9.27,3.38,mz+1.28],[mx+9.55,3.38,mz+9.0],[mx+8.80,4.46,mz+4.90]],'#8d5c50');
    for(const [cx,cy,r,z,c] of [[mx-.18,4.73,.68,mz-.024,'#8d7869'],[mx-.18,4.73,.54,mz-.030,'#fbead1']]){
      f(Array.from({length:20},(_,j)=>[cx+Math.cos(TAU*j/20)*r,cy+Math.sin(TAU*j/20)*r,z]),c);
    }
    for(const ox of [-5,-3.35,3.89,5.68,7.43]) {
      g.xy(mx+ox-.51,.35,mx+ox+.51,2.38,mz+1.47,'#a29383');
      g.xy(mx+ox-.33,.36,mx+ox+.33,2.22,mz+1.45,'#71706a');
    }
    // Soft, nonliteral skyline: only relative background scale, no real-world paths.
    for(const [x,z,w,H,d,c,c2] of [
      [-49,49,10,10,8,'#a6afa7','#929f99'],[-39,51,7,15,7,'#adbbb8','#939f9d'],
      [-30,57,6,20,9,'#9baeb3','#85999f'],[-17.5,58,6.5,11,8,'#b4b7ab','#9ea89d'],
      [-9,63,8.8,18,13,'#a0aeb0','#8e9fa5'],[-3.7,70,9,14,9,'#a5afb1','#87999e'],
      [5.9,56,13.1,9.4,11,'#b9bdab','#a3af9e'],[13.1,67,6,21.5,7,'#93a8b3','#859aa6'],
      [20,60,7,16,9,'#9baeb6','#8c9ea6'],[31.3,54,8,13,8,'#b5b5a6','#9faa9d'],
      [38.3,73,10.3,21.2,9,'#a1b2ba','#91a3b2'],[49.3,64,8,11,9,'#a7b2aa','#94a49f'],
    ]) {
      box(x,-.16,z,w,H,d,[c,c2,c]);
      for(let k=1;k<Math.floor(H/2.0);k++){
        g.xy(x+.16,k*1.95,x+w-.16,k*1.95+.10,z-.012,c2);
      }
    }

    // Finished skylight rotunda. Tall thin window mullions stop below a
    // wide, low projecting disc and reveal a recessed light well through glass.
    const R=8.48, E=10.02, bays=52;
    const palettes=[
      ['#62929460','#7b9d946d'],['#719fa471','#417b8680'],
      ['#8ba6a777','#62898e70'],['#87a4a36f','#9eb4aa74'],
    ];
    round(10.27,8.18,.023,'#ded7c5',1,56,0);
    round(8.68,8.02,.098,'#b2b9ac',3,52,0);
    band(8.64,.021,.098,['#a7a99a','#b0ad9e'],3,bays);
    band(8.53,.096,.235,['#bec5b7','#c1c8bc'],3,bays);
    round(7.77,6.17,-.10,'#d3ccbb',1,52,-1);
    round(6.22,0,-1.14,'#465756',2,40,-2);
    band(6.19,-1.15,-.108,['#8c9b94','#929d94','#a3a798'],2,48,-2);
    band(6.18,-.12,.86,['#9ab9b076','#a8c2b16a','#b4c1ac6a'],4,46);
    band(6.20,.857,.918,['#c5c7b7','#d2d0bd'],3,46);
    for(let j=0;j<bays;j++){
      const a=TAU*j/bays,b=TAU*(j+1)/bays,d=(b-a)*.065;
      const p=palettes[Math.floor(j/13)%palettes.length];
      f([ring(R,a+d,.241),ring(R,b-d,.241),ring(R,b-d,3.58),ring(R,a+d,3.58)],p[j%2],4);
      f([ring(R+.014,a+d,1.345),ring(R+.014,b-d,1.345),ring(R+.014,b-d,1.388),ring(R+.014,a+d,1.388)],'#e1e7d543',4);
      f([ring(R+.023,a+d,2.40),ring(R+.023,b-d,2.40),ring(R+.023,b-d,2.49),ring(R+.023,a+d,2.49)],'#e1eade3d',4);
      const brace=j%13===0 ? .014 : .0086;
      f([ring(R+.039,a-brace,.13),ring(R+.039,a+brace,.13),ring(R+.039,a+brace,3.64),ring(R+.039,a-brace,3.64)],j%13===0?'#9da99e':'#d9dacb',3);
      f([ring(R-.062,a+brace,.13),ring(R+.047,a+brace,.13),ring(R+.047,a+brace,3.64),ring(R-.062,a+brace,3.64)],'#a3aea3',3);
    }
    round(E,8.03,3.58,'#e4dfcb',3,52);
    round(9.43,8.12,3.572,'#ebe8d3',3,52);
    for(let j=0;j<26;j++){
      const a=TAU*(j+.5)/26,x=9.05*Math.cos(a),z=9.05*Math.sin(a);
      const p=[];for(let k=0;k<9;k++){const t=TAU*k/9;p.push([x+.101*Math.cos(t),3.565,z+.101*Math.sin(t)]);}
      f(p,'#f7f1d9',5);
    }
    band(E,3.58,3.72,['#b5ad99','#c9bfab','#beb5a1'],3,60);
    band(E-.014,3.72,4.04,['#ada997','#a19f91','#aaa898','#a5a192'],3,60);
    band(E+.023,4.032,4.097,['#d5d4bf','#dfdbc7'],3,60);
    round(E,8.26,4.088,'#b7b5a0',3,56);
    band(8.26,4.087,4.42,['#c5c9b8','#bfc2b1'],3,56);

    // Abstract radial roof truss, seen only above/through; an interpretation
    // of the principle, not a surveyed count, plan, or literal photo texture.
    const N=16;
    function stepRing(r,m,y,shift=0){return ring(r,(m+shift)*TAU/N,y)}
    for(let j=0;j<N;j++) {
      const a=stepRing(8.25,j,4.25), b=stepRing(8.25,j+1,4.25);
      const tip=stepRing(5.69,j,4.39,.5),m=stepRing(3.72,j,4.48),n=stepRing(3.72,j+1,4.48);
      const p=stepRing(1.77,j,4.52,.5),q=stepRing(1.77,j+1,4.52,.5);
      f([a,b,tip],j%3?'#e0dfce':'#d4d5c1',3);
      f([a,m,tip],j%2?'#aac5c46c':'#82a8b18a',4);
      f([b,tip,n],j%2?'#82a8b18a':'#aac5c46c',4);
      f([m,p,tip],'#d1d5c3',3);f([tip,p,n],'#c1d2c097',4);
      f([p,q,n],'#ddddc9',3);
      f([p,q,[0,4.55,0]],j%2?'#d8dcc7':'#b6ced074',4);
    }
    round(1.82,1.47,4.533,'#bfc5b3',3,40);
    return {
      scene:out,
      floorY:0,
      camera:{x:-.78,y:1.68,z:-22.6,yaw:.024,pitch:-.024,fov:.86,horizontalFov:1.25,centerY:.54},
    };
  };
})();

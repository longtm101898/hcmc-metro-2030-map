/* Public, stylized Bến Thành spaces. Geometry is original illustration, not a surveyed station plan.
   Art references: Nikken Sekkei's completed station gallery; Hồng Đạt/TTXVN's individually
   captioned B1, lotus atrium and platform photos; HURC's public B1/B2 floor descriptions. */
(() => {
  'use strict';
  const pi = Math.PI;
  const palette = {
    concrete: '#b5c1c0', dark: '#233f48', slate: '#526c73', cyan: '#a4daee',
    blue: '#173d60', blueMid: '#276789', white: '#eff3e7', brass: '#e4bb65',
    threshold: '#173844', mist: '#aebfc1', glass: '#6c9aa4',
  };

  function scene(top, bottom) {
    const faces = [], signs = [];
    const out = {faces,signs,background:[top,bottom]};
    function face(p, fill, stroke) { faces.push(stroke ? {p,fill,stroke} : {p,fill}); }
    function xy(x1,y1,x2,y2,z,color,stroke) {
      face([[x1,y1,z],[x2,y1,z],[x2,y2,z],[x1,y2,z]],color,stroke);
    }
    function yz(y1,z1,y2,z2,x,color,stroke) {
      face([[x,y1,z1],[x,y1,z2],[x,y2,z2],[x,y2,z1]],color,stroke);
    }
    function xz(x1,z1,x2,z2,y,color,stroke) {
      face([[x1,y,z1],[x2,y,z1],[x2,y,z2],[x1,y,z2]],color,stroke);
    }
    function box(x,y,z,w,h,d,[front,side,top,bottom=side]=[]) {
      xy(x,y,x+w,y+h,z,front);
      xy(x,y,x+w,y+h,z+d,front);
      yz(y,z,y+h,z+d,x,side);
      yz(y,z,y+h,z+d,x+w,side);
      xz(x,z,x+w,z+d,y+h,top);
      xz(x,z,x+w,z+d,y,bottom);
    }
    function sign(x,y,z,label,size=.29,options={}) {
      signs.push({x,y,z,text:label,size,color:palette.white,...options});
    }
    return {out,face,xy,yz,xz,box,sign};
  }

  function tiled(g,l,r,a,b,step,hue,y=0) {
    for (let z=a,i=0;z<b-.0001;z+=step,i++) {
      for (let x=l,j=0;x<r-.0001;x+=step,j++) {
        const c=hue[(i*5+j*7)%hue.length];
        g.xz(x,z,Math.min(x+step,r),Math.min(z+step,b),y,c,'#777a7252');
        g.out.faces.at(-1).layer=-1;
      }
    }
  }

  // Actual station references show satin metal columns and pale overhead panel modules.
  function column(g,x,z,R,h) {
    const shades=['#a1a4a5','#b3b6b5','#c8caca','#d5d8d7','#dbdddb','#d4d6d4','#c6c9c7','#b9bdbc','#a8aeae','#9ba2a2','#979e9e','#969d9d'];
    for(let i=0;i<shades.length;i++) {
      const a=i*2*pi/shades.length,b=(i+1)*2*pi/shades.length;
      const ring=(r,t,y)=>[x+r*Math.cos(t),y,z+r*Math.sin(t)];
      g.face([ring(R,a,.14),ring(R,b,.14),ring(R,b,h),ring(R,a,h)],shades[i]);
      g.face([ring(R+.025,a,.012),ring(R+.025,b,.012),ring(R+.025,b,.14),ring(R+.025,a,.14)],i%3===1?'#b9bdbc':'#727b7c');
    }
  }

  function panelLight(g,x,z,y,w=.72,d=.69) {
    g.xz(x-.035,z-.035,x+w+.035,z+d+.035,y-.019,'#b0b3ad');
    g.xz(x,z,x+w,z+d,y-.025,'#fffcf0');
  }

  // Recessed charcoal grille and a narrow border, not a colored light bar.
  function grille(g,x,z,y,w=.45,d=.55) {
    g.xz(x,z,x+w,z+d,y-.013,'#999f9e');
    for(let i=1;i<6;i++) g.xz(x+.035,z+i*d/7,x+w-.035,z+i*d/7+.013,y-.017,'#5e6768');
  }

  function overheadSign(g,x,y,z,label,size,sub,options={}) {
    const w=options.span || .68, top=options.top || y+.44;
    const yaw=Number.isFinite(options.yaw)?options.yaw:0;
    for(const d of [-w/2,w/2]) g.box(x+d*Math.cos(yaw),y+.11,z-d*Math.sin(yaw),.023,Math.max(.06,top-y-.11),.023,['#535b60','#747c7e','#949b99']);
    g.sign(x,y,z-.012,label,size,{bg:'#172749',secondary:sub,maxPx:21,...options});
  }

  function slottedCeiling(g,l,r,a,b,y) {
    for (let z=a,i=0;z<b;z+=1.85,i++) {
      const z2=Math.min(z+1.85,b);
      for(let x=l,j=0;x<r-.01;x+=2.4,j++) {
        g.xz(x,z,Math.min(x+2.4,r),z2,y,
          (j+i)%4===0?'#d9d7cb':'#d0d0c6','#7f7f734f');
      }
      if(z2-z>1.15) {
        for(const x of [-1.85,1.5]) if(x>l && x+.8<r) {
          if(i%3!==2) panelLight(g,x,z+.45,y,.48,.56);
          else grille(g,x,z+.42,y,.32,.55);
        }
      }
    }
  }

  function busWall(g,l,r,b,H,z0=-7,step=2.5) {
    for (let z=z0,i=0;z<b-1e-5;z+=step,i++) {
      for (const x of [l,r]) {
        const z2=Math.min(z+step,b);
        g.yz(.02,z,.14,z2,x,'#858987');
        g.yz(.14,z,1.89,z2,x,i%3===0?'#d7d8d3':'#d0d2cf','#9d9f9a51');
        g.yz(1.89,z,H-.095,z2,x,i%3===0?'#e1e1da':'#dbdcd6','#a4a59f4f');
        g.yz(H-.095,z,H,z2,x,'#a2aaa8');
      }
    }
    g.xy(l,0,r,H,b,'#d7dbd4');
    g.xy(l,0,r,H,z0,'#c2c8c3');
  }

  function bench(g,x,z,w=2.05) {
    for (let j=0;j<3;j++) {
      const w1=w/3-.04, x1=x+j*w/3;
      g.box(x1,.45,z,w1,.09,.58,['#416e7d','#30505e','#71a1b0']);
      g.box(x1,.53,z+.48,w1,.43,.1,['#608e9d','#365b66','#9db9bb']);
      g.box(x1+.08,.03,z+.16,.07,.42,.3,['#465d65','#374951','#8ca4ad']);
    }
  }

  function boardingLine(g,x,z,width,len) {
    for (let n=0;n<len;n+=.5) {
      g.xz(x,z+n,x+width,z+Math.min(n+.5,len),.018,'#c8ac61','#78663d63');
      for (let i=0;i<3;i++) {
        const dx=x+.047+i*width*.25;
        for (const f of [.055,.173,.291,.409]) {
          g.xz(dx,z+n+f,dx+.048,z+n+f+.047,.021,'#dfc987');
        }
      }
    }
  }

  function makeConcourse() {
    const g=scene('#a2b4b6','#384e57');
    const w=9.8,b=29,H=4.9, z0=-8;
    busWall(g,-w,w,b,H,z0);
    const tiles=['#bbb9b3','#c1beb6','#b6b6b0','#c3c2ba','#bebdb7'];
    tiled(g,-w,w,z0,b,1.35,tiles);
    // Atrium-shaped recess and luminous lotus ribs.
    const cz=9.6,cx=0,R=5.58, trim=6.08;
    for (let z=z0;z<b;z+=1.6) {
      for (let x=-w;x<w-.01;x+=1.63) {
        const hi=Math.min(w,x+1.63),to=Math.min(b,z+1.6);
        if (x>=trim || hi<=-trim || z>=cz+trim || to<=cz-trim) {
          g.xz(x,z,hi,to,H,'#d3d5cf','#8b91895a');
        } else {
          if (x < -trim) g.xz(x,z,-trim,to,H,'#d3d5cf','#8b91895a');
          if (hi > trim) g.xz(trim,z,hi,to,H,'#d3d5cf','#8b91895a');
          const left=Math.max(x,-trim),right=Math.min(hi,trim);
          if(z<cz-trim) g.xz(left,z,right,cz-trim,H,'#d3d5cf','#8b91895a');
          if(to>cz+trim) g.xz(left,cz+trim,right,to,H,'#d3d5cf','#8b91895a');
        }
      }
      if (z+1.3<b) {
        panelLight(g,-7.55,z+.32,H,.78,.49);
        panelLight(g,6.8,z+.32,H,.78,.49);
        if (Math.abs(z-cz)>trim+1) {
          panelLight(g,-3.2,z+.32,H,.59,.49);
          panelLight(g,2.65,z+.32,H,.59,.49);
        }
      }
    }
    const radial=(r,angle,y)=>[cx+r*Math.cos(angle),y,cz+r*Math.sin(angle)];
    const square=(a,y)=>{
      const r=trim/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)));
      return radial(r,a,y);
    };
    const cuts=48, rings=[[.57,7.46],[1.09,7.47],[2.21,7.31],[3.32,7.04],[4.43,6.65],[5.22,6.16]];
    for (let i=0;i<cuts;i++) {
      const a=i/cuts*2*pi,c=(i+1)/cuts*2*pi;
      g.face([square(a,H),square(c,H),radial(R,c,H),radial(R,a,H)],'#d3d5cf');
      g.face([radial(R,a,H),radial(R,c,H),radial(R-.24,c,H+.13),radial(R-.24,a,H+.13)],'#e3e3d9');
      g.face([radial(R-.24,a,H+.13),radial(R-.24,c,H+.13),radial(R-.24,c,H+.61),radial(R-.24,a,H+.61)],'#afbab6');
      g.face([radial(R-.24,a,H+.61),radial(R-.24,c,H+.61),radial(5.22,c,6.16),radial(5.22,a,6.16)],'#eef0e7','#d4dfd74a');
      g.face([radial(.57,a,7.465),radial(.57,c,7.465),[0,7.465,cz]],'#bfdae1');
      if(i<24) {
        // From under the dome, the far face of the high atrium ring and its
        // opaque lower cladding frame the light above the concourse.
        g.face([radial(R-.16,a,3.72),radial(R-.16,c,3.72),radial(R-.2,c,5.52),radial(R-.2,a,5.52)],i%4===0?'#919da0':'#a2adae');
        if(i%3!==1) g.face([radial(R-.178,a,3.87),radial(R-.178,c,5.46),radial(R-.178,c,4.59)],'#e9eedbb5');
        g.face([radial(R-.19,a,5.52),radial(R-.19,c,5.52),radial(R-.37,c,6.13),radial(R-.37,a,6.13)],i%2?'#c8dbdb':'#a8c2c9','#e2e7e080');
      }
    }
    // Staggered triangular glass and honeycomb-aluminum fields. The metal appears opaque,
    // not as broad opaque gold spokes; pane counts and absolute elevations are illustrative.
    const parts=22, rib='#f7f7ee', glasses=['#94b6c6','#a9cada','#bfd5d4','#a2bed0'];
    const china=['#e4e4da','#d8dad0','#e9ebdf'];
    const phase=(i,j)=>(i+(j%2)*.5)*2*pi/parts;
    const rPoint=(i,j)=>radial(rings[j][0],phase(i,j),rings[j][1]);
    for(let j=1;j<rings.length;j++) {
      for(let i=0;i<parts;i++) {
        const a=rPoint(i,j-1),b=rPoint(i+1,j-1),c=rPoint(i,j),d=rPoint(i+1,j);
        if(j===1) {g.face([a,b,d,c],i%3===0?glasses[i%glasses.length]:china[i%china.length],rib); continue;}
        const which=(i+j)%4, white=china[(i+2*j)%china.length], glass=glasses[(i*3+j)%glasses.length];
        if(j%2===0) {
          g.face([a,b,d],which===0?white:glass,rib);
          g.face([a,d,c],which===0?glass:white,rib);
        } else {
          g.face([a,b,c],which===0?white:glass,rib);
          g.face([b,d,c],which===0?glass:white,rib);
        }
      }
    }
    // Light patterns honor the overhead lattice but are painted as a coarse approximation.
    for(let i=0;i<13;i++) {
      const angle=i*2*pi/13;
      const inner=(i%3)*.46+1.05,outer=3.3+(i%4)*.39;
      g.face([radial(inner,angle,.009),radial(outer,angle-.052,.009),radial(outer-.21,angle+.095,.009)],'#fbf4d487');
    }
    for (let z=-3;z<21;z+=.49) {
      g.xz(-.145,z,.145,z+.48,.012,'#c5a146');
      for(let j=0;j<3;j++) {
        g.xz(-.11+j*.09,z+.025,-.082+j*.09,z+.46,.016,'#ead47f');
      }
    }
    for (const z of [1.9,9.3,16.9,24.2]) {
      for (const x of [-6.94,6.52]) column(g,x,z,.52,H);
    }
    for (let i=0;i<3;i++) {
      const x=-6.9+i*1.07;
      g.box(x,0,16.1,.86,1.59,.5,['#626a6d','#4c5256','#b8bebc']);
      g.xy(x,.05,x+.86,.15,16.095,'#adb4b2');
      g.xy(x+.12,.88,x+.74,1.36,16.092,'#94bbc0');
      g.xy(x+.18,.94,x+.68,1.3,16.085,'#1f535a');
      g.xy(x+.19,.68,x+.66,.78,16.079,'#83999d');
      g.xy(x+.24,.47,x+.62,.57,16.079,'#122e38');
    }
    overheadSign(g,-5.37,2.82,16.0,'Máy bán vé',.28,'Ticket machines',{top:H,span:1.34,maxPx:16});
    for (const x of [-3.4,-2.2,-1.0,1.0,2.2,3.4]) {
      g.box(x-.34,0,22.2,.68,1.03,1.25,['#979d9b','#a7aca8','#d3d5cc']);
      g.xz(x-.22,22.39,x+.22,22.69,1.038,'#193e4d');
      g.xz(x-.05,22.47,x+.05,22.57,1.047,'#a7d7ab');
      g.xy(x-.25,.79,x+.25,.87,22.197,'#2d363a');
      g.xy(x-.25,.76,x+.25,.788,22.196,'#aeb6b3');
      // Opening-day photos show the bare steel housings and blue swing flaps.
      // Leave the wider gap unblocked in this illustrative scene.
      if (x===-3.4||x===-2.2||x===1||x===2.2) {
        g.face([[x+.32,.30,22.61],[x+.61,.43,22.96],[x+.61,.72,22.96],[x+.32,.79,22.61]],'#387bb4','#2e6797');
        g.face([[x+.88,.31,22.61],[x+.615,.43,22.96],[x+.615,.72,22.96],[x+.88,.79,22.61]],'#4686bc','#326898');
      }
    }
    overheadSign(g,0,3.12,20.74,'↓  Tuyến 1',.43,'Line 1 · B2',{span:2.15,top:H});
    overheadSign(g,0,3.74,19.0,'BẾN THÀNH',.49,'Sảnh ga · Concourse',{span:2.15,top:H});
    overheadSign(g,-5.2,2.89,10.0,'Sảnh ga B1',.25,'Concourse',{span:1.4,top:H,maxPx:14});
    for (const z of [5,11,19.5]) bench(g,5.1,z,2.35);
    for (const x of [-8.3,7.1]) {
      g.box(x,.07,26.2,1.1,1.2,.4,['#1e4b5d','#214049','#6c899a']);
      g.xy(x+.12,.3,x+.97,1.1,26.196,'#d3dfcf');
      for (let i=0;i<3;i++) {g.xy(x+.24,.5+i*.17,x+.83,.535+i*.17,26.192,i===1?'#447c88':'#718e89');}
    }
    return g.out;
  }

  function makeApproach() {
    const g=scene('#9ab5b9','#36505b');
    const w=4.9,b=24,H=3.75, z0=-6;
    busWall(g,-w-.65,w+.65,b,H,z0,1.9);
    tiled(g,-w,w,z0,7.2,1.22,['#babbb6','#bdc0ba','#b1b2ac','#c6c4bb']);
    slottedCeiling(g,-w-.65,w+.65,z0,b,H);
    // Transparent barriers on upper sides of the public stair opening.
    for (let z=.35;z<10.9;z+=1.2) {
      for(const x of [-4.57,4.57]) {
        g.yz(.10,z,1.05,z+1.19,x,'#a5b8b556','#adbebbbe');
        g.yz(1.043,z,1.091,z+1.19,x-.012,'#d7dfd8');
        g.box(x-.023,.04,z,.046,1.07,.042,['#aeb8b3','#6b7475','#cbd4cf']);
      }
    }
    for (const x of [-3.6,3.48]) {
      for (let z=z0;z<b;z+=2.4) {
        g.yz(.46,z+.14,.59,z+2.39,x,'#779498');
      }
    }
    // Paired inclined escalators modeled only in view; app walking stays on landing.
    for (const x of [-2.95,-1.41]) {
      const w1=1.23;
      for (let j=0;j<29;j++) {
        const z=6.7+j*.41,y=-j*.103;
        g.xy(x,y-.105,x+w1,y,z,'#44494a');
        g.xz(x,z,x+w1,z+.411,y,'#5c6263');
        g.xz(x+.06,z+.006,x+w1-.06,z+.045,y+.007,'#d8c570');
        for (let k=0;k<3;k++) g.xz(x+.04,z+.055+k*.1,x+w1-.04,z+.075+k*.1,y+.004,k===0?'#bdbead':'#536c73');
        for (const x1 of [x-.138,x+w1+.01]) {
          g.face([[x1,y-.12,z],[x1,y-.217,z+.41],[x1,y+.63,z+.41],[x1,y+.73,z]],'#a6b3b459');
          g.face([[x1-.08,y+.74,z],[x1+.08,y+.74,z],[x1+.08,y+.637,z+.41],[x1-.08,y+.637,z+.41]],'#25292b');
          g.face([[x1-.037,y+.758,z],[x1+.037,y+.758,z],[x1+.037,y+.655,z+.41],[x1-.037,y+.655,z+.41]],'#b8bfc0');
        }
      }
      g.box(x-.16,0,6.03,w1+.32,.07,.64,['#4f6b74','#638897','#aabec0']);
      g.sign(x+w1/2,.46,6.04,'↓',.20,{bg:'#236559',maxPx:16});
    }
    // The photographed public approach pairs escalators with a distinct broad stair.
    // Our downward view and positioning are a staged reconstruction, not the photo camera.
    const stairL=.36,stairR=3.71;
    for(let j=0;j<29;j++) {
      const z=6.7+j*.41,t=z+.41,y=-j*.103;
      g.xy(stairL,y-.103,stairR,y,z,'#777b79');
      g.xz(stairL,z,stairR,t,y,j%4===0?'#a7a6a0':'#9d9e98','#676d6b6e');
      g.xz(stairL+.01,z+.02,stairR-.01,z+.05,y+.006,'#cccac1');
      for(const x of [stairL+.04,stairR-.055]) {
        g.face([[x-.027,y+.82,z],[x+.027,y+.82,z],[x+.027,y+.717,t],[x-.027,y+.717,t]],'#e0e2de');
        g.face([[x,y+.76,z],[x,y+.82,z],[x,y+.717,t],[x,y+.657,t]],'#8f9595');
        if(j%4===0) g.box(x-.023,y,z+.1,.046,.8,.046,['#b5bab7','#777c7b','#e1e3df']);
      }
    }
    for(const [l,r] of [[-4.9,-3.13],[-.055,.34],[3.73,4.9]]) {
      for(let z=7;z<21;z+=1.3) {
        const y=(z-7)*-.251;
        g.face([[l,y,z],[r,y,z],[r,y-.327,z+1.3],[l,y-.327,z+1.3]],'#b4b9b5');
      }
    }
    for(let z=7;z<24;z+=1.4) {
      const z2=Math.min(z+1.4,b);
      g.xz(-4.9,z,4.9,z2,-3.0,'#91a9a8');
      g.yz(-3,z,.03,z2,-4.895,'#a0b7b6');
      g.yz(-3,z,.03,z2,4.895,'#9eb4b5');
    }
    g.xy(-4.9,-3.0,4.9,-.02,b-.005,'#86a5a6');
    g.xz(-2.18,16.6,2.18,19.16,-2.922,'#a9c1be');
    g.xy(-1.25,-2.64,1.25,-1.0,20.64,'#667e83');
    g.xy(-1.15,-2.55,1.15,-1.08,20.62,'#b4caca');
    column(g,-4.14,5.12,.40,H);
    column(g,4.14,5.12,.40,H);
    g.box(-.48,2.68,7.05,.055,1.07,.055,['#8a9fa3','#6b8a91','#bccace']);
    g.box(.43,2.68,7.05,.055,1.07,.055,['#8a9fa3','#6b8a91','#bccace']);
    g.sign(0,2.59,7.01,'↓  Ke ga B2',.39,{bg:'#19284b',maxPx:24,secondary:'Line 1 · Platform',secondaryColor:'#d5dbe4'});
    g.xz(-3.1,5.63,3.1,5.92,.012,'#dfb35b');
    g.xz(-.11,3.7,.11,5.4,.019,'#69a1a5');
    return g.out;
  }

  function makePlatform() {
    const g=scene('#b6b7ac','#8f9999');
    const l=-5.4,r=4.4,b=26,H=5.28,z0=-6;
    busWall(g,l-.26,r+.94,b,H,z0,1.35);
    tiled(g,l,r,z0,b,.98,['#b9b9b3','#c7c5bc','#bbbbb4','#c2c3bd','#b7b8b4']);
    slottedCeiling(g,l,4.5,z0,b,H);
    for(let z=-5;z<b-1.1;z+=2.76) {
      g.xz(-2.54,z,2.54,z+.46,H-.029,'#414548');
      for(const x of [-1.59,.07,1.59]) g.xz(x,z+.12,x+.19,z+.31,H-.034,'#fffbed');
    }
    boardingLine(g,3.25,z0,.45,b-z0);
    boardingLine(g,-4.47,z0,.45,b-z0);
    g.xz(3.73,z0,3.77,b,.014,'#daddd6');
    // TTXVN's public platform photo shows dark paired glass doors set in satin cladding;
    // omit the strapped yellow pre-opening sheets, their permanent finish is not evidenced.
    const doorsStart=g.out.faces.length,signStart=g.out.signs.length;
    for (let z=z0,i=0;z<b;z+=2.65,i++) {
      const z2=Math.min(b,z+2.65),tr=z2-z;
      if(tr<.2)break;
      g.yz(.015,z,3.74,z2,4.36,i%2?'#a5aaab':'#b5b8b7','#9095968e');
      g.yz(4.97,z,H,z2,4.356,'#d4d6d0','#acb0aa91');
      g.yz(.03,z,.16,z2,4.337,'#54595b');
      g.yz(2.57,z,2.63,z2,4.33,'#d1d2ce');
      g.yz(2.64,z,2.95,z2,4.329,i%3===1?'#283b69':'#d4d6ce');
      g.yz(2.97,z,3.29,z2,4.333,'#d3d3c9','#8f958776');
      g.yz(3.31,z,3.68,z2,4.333,'#bfc5c1','#8f958776');
      g.yz(3.72,z,4.97,z2,4.333,i%2?'#a8bcb9':'#b2c5c3','#808e8d');
      g.yz(3.75,z+.035,4.95,z+.058,4.315,'#758786');
      g.yz(3.91,z+.055,3.96,z2-.029,4.313,'#d1d7cd');
      g.yz(4.15,z+.05,4.19,z2-.026,4.311,'#cbd0c8');
      g.yz(4.94,z+.02,5,z2-.017,4.309,'#b8c1bb');
      if(tr<1)continue;
      const start=z+tr*.10,mid=z+tr*.50,finish=z+tr*.90;
      g.yz(.115,start,2.58,finish,4.302,'#2d3337');
      for(const [a,d] of [[start+.035,mid-.018],[mid+.018,finish-.035]]) {
        g.yz(.205,a,2.43,d,4.278,'#4d565b');
        g.yz(.239,a+.025,2.401,d-.02,4.274,i%2?'#39434c':'#454f55');
        g.yz(.43,a+.028,.64,d-.022,4.271,'#262f37');
        g.yz(1.03,a+.028,1.105,d-.021,4.269,'#b9beb8');
        g.yz(1.108,a+.028,1.147,d-.021,4.268,'#6f7474');
        g.face([[4.266,1.25,a+.032],[4.266,1.25,a+.08],[4.266,2.35,d-.04],[4.266,2.35,d-.09]],'#c9d3d327');
        g.face([[4.265,1.83,a+.028],[4.265,1.85,a+.028],[4.265,2.295,d-.05],[4.265,2.27,d-.05]],'#edf0df30');
      }
      g.yz(.12,mid-.018,2.57,mid+.018,4.247,'#20262a');
      g.yz(.13,start-.008,2.578,start+.024,4.251,'#a5aaa7');
      g.yz(.13,finish-.025,2.578,finish+.007,4.251,'#a5aaa7');
      g.yz(2.475,start,2.554,finish,4.251,'#1f2c33');
      g.yz(1.40,mid-.093,1.58,mid-.027,4.245,'#d9d8ce');
      g.yz(1.40,mid+.027,1.58,mid+.093,4.245,'#d9d8ce');
      if(i%3===1) g.sign(4.31,2.785,mid,'Bến Thành',.14,{yaw:pi*.5,width:tr*.69,bg:'#25365f',secondary:'Ben Thanh',maxPx:14,minPx:4,depthBias:-.12});
    }
    // Completed-photo B2 is an island. Mirror the repeating geometry but not
    // its text or timetable claims; both visible boarding edges stay outside walking bounds.
    const mirrored=x=>-5.33-(x-4.36);
    for(const f of g.out.faces.slice(doorsStart)) g.out.faces.push({...f,p:f.p.map(([x,y,z])=>[mirrored(x),y,z])});
    for(const sign of g.out.signs.slice(signStart)) g.out.signs.push({...sign,x:mirrored(sign.x),yaw:-pi*.5});
    for(const z of [5.4,15.4,24.4]) {
      column(g,-3.79,z,.43,H);
      column(g,3.64,z+2.0,.37,H);
    }
    // A central stair/escalator bank is the B2 sightline anchor. It is scenery,
    // not a second playable route or a map of the real stair position.
    for(let j=0;j<19;j++) {
      const z=18.6+j*.32,t=z+.32,y=j*.185;
      for(const [a,r,edge,plate] of [[-1.91,-1.08,'#e0c265','#494c4e'],[-.97,-.11,'#e0c265','#44494b'],[.09,1.7,'#bdc0b9','#8f9292']]) {
        g.xy(a,Math.max(0,y-.183),r,y,z,'#5f6464');
        g.xz(a,z,r,t,y,plate);
        g.xz(a+.012,z+.018,r-.012,z+.04,y+.006,edge);
      }
      for(const x of [-1.997,-1.028,-.035,1.74]) {
        g.face([[x-.037,y+.76,z],[x+.037,y+.76,z],[x+.037,y+.945,t],[x-.037,y+.945,t]],'#bec5c2');
        if(j%4===0) g.box(x-.02,y,z+.05,.04,.77,.04,['#a7afab','#737c7b','#cbd2cc']);
      }
      if(j<18) {
        g.face([[-1.997,.015,z],[-1.997,.015,t],[-1.997,y+.605,t],[-1.997,y+.42,z]],'#526566');
        g.face([[1.74,.015,z],[1.74,.015,t],[1.74,y+.605,t],[1.74,y+.42,z]],'#a5aeaa');
      }
    }
    for (const x of [-2.11,1.88]) g.box(x,.015,18.23,.062,2.58,.055,['#22375b','#182946','#52617a']);
    g.box(-2.11,2.54,18.19,4.06,.076,.06,['#1c3158','#14274c','#30446a']);
    g.sign(-.12,2.51,18.17,'↑  Sảnh ga',.33,{bg:'#efca4c',color:'#25303a',secondary:'Concourse',secondaryColor:'#343740',width:3.25,maxPx:17});
    // Light at the far connection and overhead wayfinding cue, no implied exit map.
    g.xy(-2.35,.015,2.16,2.75,b-.019,'#deded4');
    g.xy(-1.8,.035,1.62,2.44,b-.025,'#e7e7de');
    g.xy(-1.55,.04,1.37,2.27,b-.031,'#cbd0c6');
    panelLight(g,-.91,b-1.05,H,1.48,.75);
    overheadSign(g,-.03,2.81,10.43,'BẾN THÀNH',.42,'Ben Thanh · B2',{span:1.48,top:H,maxPx:21});
    overheadSign(g,2.48,2.86,18.65,'Ke ga',.30,'Platform',{span:.84,top:H,maxPx:17});
    overheadSign(g,-3.35,2.8,17.0,'↑  Sảnh ga B1',.25,'Concourse',{span:1.09,top:H,maxPx:15});
    return g.out;
  }

  const y=1.63;
  const pose=(x,z,yaw=0,pitch=0)=>({x,y,z,yaw,pitch});
  const tools={scene,tiled,column,panelLight,grille,overheadSign,slottedCeiling,busWall,bench,boardingLine};
  const b1=window.MetroStationB1?.(tools);
  const transit=b1&&window.MetroStationTransit?.(tools,b1);
  window.MetroStationWorld={
    ground:()=>window.MetroStationGround?.(tools),
    exit:(variant)=>window.MetroStationExit?.(tools,variant,b1),
    descent:transit?.descent,
    zones:[
      {
        id:'concourse',level:'B1',title:'Sảnh ga Bến Thành',
        desc:'Bắt đầu ở sảnh ngoài. Giếng trời nằm trong khu soát vé. Sàn liền dưới giếng trời nằm giữa hai cụm thang. Từ mỗi cụm có thể nhìn xuống một phần ke B2.',
        b1Gallery:transit?.lookout&&{pose:transit.lookout,scene:transit.scene},
        scene:b1?.scene||makeConcourse(), bounds:{minX:-5.65,maxX:5.65,minZ:-3,maxZ:20.9}, camera:pose(0,-1.18,0,.11),
        checkpoints:[
          {id:'lotus',label:'Nhìn giếng trời',pose:pose(-1.22,4.35,.18,.56)},
          {id:'gates',label:'Tới cổng soát vé',pose:pose(.1,17.45,0,.035)}
        ],
        ...b1,
      },
      {
        id:'approach',level:'B1 → B2',title:'Lối xuống ke ga',
        desc:'Quan sát thang bộ cạnh thang cuốn, rồi đi tiếp xuống ke ga B2. Đoạn chuyển tầng được rút gọn trong bản mô phỏng.',
        scene:transit?.approach?.scene||makeApproach(), bounds:{minX:-2.8,maxX:2.8,minZ:-2.7,maxZ:5.5}, camera:pose(0,-1,0,.015),
        checkpoints:[
          {id:'escalator',label:'Tới đầu thang cuốn',pose:pose(.09,4.45,.045,-.105)}
        ],
        ...transit?.approach,
      },
      {
        id:'platform',level:'B2',title:'Ke ga Metro số 1',
        desc:'Tìm biển Bến Thành, cửa chắn ke ga và vạch nổi màu vàng dọc mép ke.',
        scene:transit?.platform?.scene||makePlatform(), bounds:{minX:-2.9,maxX:3.05,minZ:-2.9,maxZ:21.8},
        obstacles:[{minX:-2.41,maxX:2.14,minZ:17.95,maxZ:22.1}], camera:pose(-.78,-.9,.085,.055),
        checkpoints:[
          {id:'station-sign',label:'Tới biển Bến Thành',pose:pose(-.35,5.45,.05,.055)},
          {id:'screen-doors',label:'Xem cửa chắn ke ga',pose:pose(1.82,12.65,.84,-.03)}
        ],
        ...transit?.platform,
      }
    ]
  };
})();

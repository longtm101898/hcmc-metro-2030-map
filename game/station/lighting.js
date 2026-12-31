/* A small original WebGL renderer for the station prototype. Offline, no dependencies.
   Geometry is depth-tested. Lighting and material patterns are analytic approximations. */
(() => {
  'use strict';

  const VERT = `
    precision highp float;
    attribute vec3 aPoint, aNormal;
    attribute vec4 aColor;
    attribute vec2 aStyle;
    uniform vec3 uEye, uRight, uUp, uForward;
    uniform vec4 uLens;
    uniform vec2 uEscalatorDelta;
    varying vec3 vPosition, vNormal;
    varying vec4 vColor;
    varying vec2 vStyle;
    void main(){
      vec3 point=aPoint;
      if(aStyle.x>10.5&&aStyle.x<12.5)point+=vec3(0.0,uEscalatorDelta.x,uEscalatorDelta.y);
      vec3 p=point-uEye;
      float z=dot(p,uForward);
      gl_Position=vec4(dot(p,uRight)*uLens.x,(dot(p,uUp)*uLens.y+uLens.z*z),
        z*1.002502-0.2002502+aStyle.y*z,z);
      vPosition=point;vNormal=aNormal;vColor=aColor;vStyle=aStyle;
    }`;
  const FRAG = `
    precision highp float;
    uniform vec3 uEye;
    uniform vec4 uRoom, uToplight;
    uniform float uPulse;
    uniform float uFine;
    uniform vec4 uContact[12];
    varying vec3 vPosition, vNormal;
    varying vec4 vColor;
    varying vec2 vStyle;
    float hash(vec3 v){
      vec3 q=fract(v*0.1031);
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float line(float x,float period,float wave){
      float s = abs(fract(x/period+0.5)-0.5)*period;
      return 1.0-smoothstep(0.0,wave,s);
    }
    void main(){
      vec3 p=vPosition;
      vec3 eye=normalize(uEye-p);
      vec3 n=normalize(vNormal);
      if(dot(n,eye)<0.0)n=-n;
      vec3 base=vColor.rgb;
      float material=vStyle.x;
      float direct=0.0;
      float shine=0.0;
      float room=uRoom.x;
      float period=uRoom.z;
      float local=abs(fract((p.z+uPulse)/period+0.5)-0.5)*period;
      vec3 nearest=vec3((p.x<0.0?-1.0:1.0)*uRoom.w, uRoom.y, p.z-local);
      vec3 ray=nearest-p;
      float dist=length(ray);
      vec3 lit=ray/max(0.001,dist);
      float orient=abs(dot(n,lit));
      direct=(0.23+0.63*orient)*exp(-dist*0.15);
      float fh=pow(max(0.0,dot(n,normalize(eye+lit))),18.0);
      float viewF=pow(1.0-abs(dot(eye,n)),3.1);
      vec3 reflectRay=reflect(-eye,n);
      float reflectTime=clamp((uRoom.y-p.y)/max(0.055,reflectRay.y),0.0,22.0);
      vec3 reflected=p+reflectRay*reflectTime;
      float refMask=smoothstep(.075,.31,reflectRay.y)*exp(-reflectTime*.075);
      float refStripe=(1.0-smoothstep(.08,.51,abs(fract((reflected.z+uPulse)/period+0.5)-0.5)*period))*refMask;
      float distanceToEye=length(uEye-p);
      float grainFade=1.0-smoothstep(2.7,16.0,distanceToEye);
      float h=0.5,wave=0.5;
      if(uFine>0.5){h=hash(floor(p*130.0));wave=hash(floor(p*21.0)+vec3(8.0,56.0,2.0));}
      float attenuation=1.0;
      float ambience=0.72+direct*0.30;
      if(material>0.5 && material<1.5){
        // Stone: sparse quartz speckles and soft sight-line reflections only.
        float stone=(h-0.5)*0.018*grainFade+(wave-0.5)*0.019;
        base+=vec3(stone+step(0.996,h)*0.026*grainFade);
        for(int i=0;i<12;i++){
          vec4 a=uContact[i];
          float d=length((p.xz-a.xy)*vec2(1.0,0.89));
          float s=(1.0-smoothstep(a.z*0.6,max(0.002,a.z*2.6),d))*a.w;
          attenuation*=1.0-s;
        }
        shine=fh*0.068+refStripe*viewF*0.067*(dist<12.0?1.0:0.1);
      }else if(material>1.5 && material<2.5){
        // Painted panels: diffuse, with reflected light, not glossy plastic.
        base+=vec3((h-0.5)*0.018);
        ambience-=abs(n.y)*0.031;
      }else if(material>2.5 && material<3.5){
        float flow=sin(p.x*14.0+p.z*9.0)*0.007;
        base+=vec3(flow+(h-0.5)*0.008*grainFade);
        shine=fh*0.20+refStripe*(0.032+viewF*0.12);
        ambience=0.69+direct*0.38;
      }else if(material>3.5 && material<4.5){
        // Faux reflected fascia and luminaires; no camera-captured imagery.
        float softPane=smoothstep(0.0,0.43,abs(fract((p.z+eye.z*1.2)/6.3)-0.5));
        float transverseBand=(1.0-smoothstep(0.09,0.25,
          abs(p.y-2.07+0.025*p.z+0.15*eye.z)))*0.11;
        shine=refStripe*(0.04+0.16*viewF)+softPane*0.024+transverseBand;
        ambience=0.72+0.26*direct;
      }else if(material>4.5 && material<5.5){
        gl_FragColor=vColor;
        return;
      }else if(material>5.5 && material<6.5){
        ambience=0.75+0.23*direct;
        shine=fh*0.078;
      }else if(material>13.5){
        // Local granite at public exit stair treads only.
        float dust=(h-.5)*.065*grainFade+(wave-.5)*.024;
        float quartz=step(.950,h)*(.038*grainFade);
        base+=vec3(dust+quartz);
        ambience=.74+direct*.28;
        shine=.021*fh;
      }else if(material>12.5){
        // Mottled honed stone on the gate-side sảnh only; no photographed
        // texture and no change to the lotus surface material.
        float mottle=hash(floor(p*5.5)+vec3(47.0,1.0,2.0));
        base+=vec3((h-.5)*.046*grainFade+(wave-.5)*.029+(mottle-.5)*.015);
        for(int i=0;i<12;i++){
          vec4 a=uContact[i];
          float shadow=1.0-smoothstep(a.z*.54,max(.002,a.z*2.35),length((p.xz-a.xy)*vec2(1.0,.89)));
          attenuation*=1.0-shadow*a.w*.78;
        }
        ambience=.77+direct*.29;
        shine=.039*fh+.032*refStripe*viewF;
      }else if(material>11.5){
        ambience=.92+direct*.31;
      }else if(material>10.5){
        base-=vec3(line(p.x,.025,.0038)*.024);
        ambience=.86+direct*.27;
        shine=fh*.035;
      }else if(material>9.5){
        // Dark platform doors: reflect only broad ochre/white light and the
        // opposite gallery band. No thin periodic image or moire.
        float angleBand=1.0-smoothstep(.10,.30,abs(p.y - 1.91 + .18*eye.z + .065*eye.y));
        float upperReturn=smoothstep(1.38,2.44,p.y);
        float longitudinal=0.66+.34*smoothstep(.16,.65,abs(eye.z));
        ambience=.71+direct*.19;
        shine=.028*upperReturn+.071*angleBand*longitudinal+(.035+.11*viewF)*refStripe;
      }else if(material>8.5){
        // Smooth, slightly tinted gallery canopy; its broad reflected lamps
        // are procedural and restricted to modeled architectural glazing.
        float reflectedGlow=refStripe*(.11+.29*viewF);
        float paleShoulder=smoothstep(.19,.70,abs(n.y))*.067;
        base=mix(base,vec3(.67,.75,.74),.10+viewF*.18);
        ambience=.60+direct*.41;
        shine=.035+paleShoulder+reflectedGlow+.10*fh;
      }else if(material>7.5){
        // Fine raised warning studs are analytic on the GPU, avoiding thousands
        // of tiny raised polygons. Low-resolution views softly blend the stipple.
        const float spacing=.112;
        vec2 tile=fract(p.xz/spacing)-.5;
        float d=length(tile*spacing);
        float relief=(1.0-smoothstep(.014,.023,d));
        float edge=(1.0-smoothstep(.022,.033,length((tile-vec2(.07,.11))*spacing)))-relief;
        float field=1.0-smoothstep(6.0,24.0,distanceToEye);
        base+=vec3(.125*relief-.036*max(0.0,edge))*field;
        ambience=.80+direct*.27;
      }else if(material>6.5){
        base+=vec3((h-0.5)*0.030);
        ambience=0.72+direct*0.32;
        shine=0.032*fh;
      }
      if(room>0.5 && room<1.5){
        // The concourse roof introduces noticeably cooler daylight into the warm room.
        vec2 atrium=p.xz-uToplight.xy;
        float day=exp(-0.031*dot(atrium,atrium));
        if(material>.5 && material<1.5 && n.y>.95 && abs(p.y)<.01){
          // Mirror the ring of 16 recessed lights in lightly honed stone.
          // A broad shoulder fades at grazing angles and a soft core follows the eye.
          vec2 hit=atrium+reflectRay.xz*(uToplight.w/max(.06,reflectRay.y));
          float radius=length(hit);
          float delta=radius-uToplight.z-.57;
          float sky=1.0-smoothstep(.0,uToplight.z+1.2,radius);
          shine+=sky*.115;
          if(abs(delta)<1.35){
            float arc=fract(atan(hit.x,hit.y)*2.5464791+.38)-.5;
            float r2=delta*delta+arc*arc*10.0;
            shine+=(.28*exp(-r2*17.0)+.105*exp(-r2*2.3))*smoothstep(.04,.27,reflectRay.y);
          }
        }
        base=mix(base,base*vec3(0.958,1.015,1.046),day*0.7);
        ambience+=day*0.24;
        if(n.y<0.0)ambience-=day*0.10;
      }
      if(room>1.5 && room<2.5){
        ambience-=max(0.0,-p.y)*.017;
        ambience+=material>1.5&&material<2.5?.072:.044;
        // A cool diffuse top spill at the public opening keeps the B1
        // daylight distinct from the warmer electric platform lights.
        // It does not imply a direct sightline up to the lotus.
        float fromOpening=p.z-25.5;
        float opening=exp(-.021*fromOpening*fromOpening)*(1.0-smoothstep(1.0,7.1,abs(p.x)));
        float high=smoothstep(1.1,6.8,p.y);
        ambience+=opening*mix(.024,.112,high);
        base=mix(base,base*vec3(.964,1.013,1.058),opening*mix(.22,.63,high));
        if(material>.5&&material<1.5&&p.y<.12&&n.y>.8){
          // Restrained warmer reflected light along the public platform.
          float spill=(1.0-smoothstep(.05,.82,local))*(.048 + .016*abs(p.x));
          ambience+=spill;
          base=mix(base,base*vec3(1.024,1.008,.985),.42);
        }
        if(material>1.5&&material<2.5&&p.y>8.70){
          // Gentle falloff around the transverse roof light slots, not an
          // image-painted flare. Rounded luminous parts remain geometry.
          float band=(1.0-smoothstep(.10,.93,local));
          float across=abs(p.x)-floor(abs(p.x)/2.90+.5)*2.90;
          float halo=band*(1.0-smoothstep(.06,.72,abs(across)));
          shine+=.020*halo;
        }
      }
      float edgeShade=1.0-smoothstep(3.0,26.0,dist)*0.059;
      vec3 litColor=base*ambience*attenuation*edgeShade+shine*vec3(1.0,0.981,0.942);
      litColor=mix(litColor,vec3(0.41,0.454,0.46),smoothstep(28.0,100.0,length(uEye-p))*0.17);
      gl_FragColor=vec4(litColor,vColor.a);
    }`;

  const SIGN_VERT = `
    precision highp float;
    attribute vec3 aPoint;
    attribute vec2 aUV;
    uniform vec3 uEye,uRight,uUp,uForward;
    uniform vec4 uLens;
    varying vec2 uv;
    void main(){
      vec3 p=aPoint-uEye;
      float z=dot(p,uForward);
      uv=aUV;
      gl_Position=vec4(dot(p,uRight)*uLens.x,dot(p,uUp)*uLens.y+uLens.z*z,z*1.002502-0.2002502-0.00013*z,z);
    }`;
  const SIGN_FRAG = `
    precision mediump float;
    varying vec2 uv;
    uniform sampler2D uGraphic;
    void main(){vec4 c=texture2D(uGraphic,uv);if(c.a<0.025) discard;gl_FragColor=c;}`;

  const colorCache = new Map();
  function color(value){
    if(colorCache.has(value))return colorCache.get(value);
    let s = typeof value==='string'?value.replace('#',''):'';
    if(s.length===3||s.length===4)s=[...s].map(x=>x+x).join('');
    const a = s.length>=6 ? [0,2,4,6].map((i)=>i<s.length?parseInt(s.slice(i,i+2),16)/255:1) : [.72,.74,.74,1];
    colorCache.set(value,a);return a;
  }

  function program(gl,vert,frag,atts,uniforms){
    const p=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
      const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(p,s);gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
    const at=Object.fromEntries(atts.map(a=>[a,gl.getAttribLocation(p,a)]));
    const u=Object.fromEntries(uniforms.map(a=>[a,gl.getUniformLocation(p,a)]));
    return {p,at,u};
  }
  function normal(p){
    const a=p[0], b=p[1], c=p[2]||p[0];
    const x=b[0]-a[0], y=b[1]-a[1], z=b[2]-a[2];
    const u=c[0]-a[0], v=c[1]-a[1], w=c[2]-a[2];
    const k=[y*w-z*v,z*u-x*w,x*v-y*u];
    const d=Math.hypot(...k);
    return d>1e-8?k.map(e=>e/d):[0,1,0];
  }
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));

  window.MetroStationLit = function MetroStationLit(screen, makeFallback) {
    // Render directly into the visible GPU canvas: copying each frame into a
    // 2D context forced costly synchronization and readback on slow devices.
    const canvas=screen;
    let gl;
    try{gl=canvas.getContext('webgl',{antialias:true,alpha:false,depth:true,powerPreference:'low-power',preserveDrawingBuffer:true});}catch(_){return makeFallback(screen);}
    if(!gl)return makeFallback(screen);
    let fallback=null,fallbackTried=false;
    function cpuLayer(){
      if(fallbackTried)return fallback;
      fallbackTried=true;
      const layer=document.createElement('canvas');
      layer.className='station-compatibility-layer';
      layer.setAttribute('aria-hidden','true');
      screen.insertAdjacentElement('afterend',layer);
      try{fallback=makeFallback(layer);}catch(_){fallback=null;}
      if(!fallback?.available){
        layer.remove();
        const app=screen.closest('#station-app');
        // Notify before hiding controls so the tour can preserve focus on
        // layouts which immediately blur a display:none canvas.
        const delegated=app&&!app.dispatchEvent(new Event('metro-station:graphics-unavailable',{cancelable:true}));
        if(app&&!delegated){app.dataset.scene='fallback';app.dataset.engine='text';}
        const notice=app?.querySelector('#fallback-note');
        if(notice)notice.hidden=false;
      }
      return fallback;
    }
    let mesh, decals, signBuffer, indexBuffer;
    try{
      const cameras=['uEye','uRight','uUp','uForward','uLens'];
      mesh=program(gl,VERT,FRAG,['aPoint','aNormal','aColor','aStyle'],[...cameras,'uRoom','uToplight','uPulse','uFine','uContact[0]','uEscalatorDelta']);
      decals=program(gl,SIGN_VERT,SIGN_FRAG,['aPoint','aUV'],[...cameras,'uGraphic']);
      signBuffer=gl.createBuffer();
      indexBuffer=gl.createBuffer();
    }catch(e){
      // Some otherwise-compatible GPUs deny shaders. Keep the local CPU path.
      return cpuLayer();
    }
    let compact=null;
    let signCache=new WeakMap();
    let cache=[];
    let lost=false;
    let lastPaint=null;
    let previousFrame=0,slow=0,fast=0,qualityTier=0;
    const allZeros=new Float32Array(48);
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault();lost=true;
      if(lastPaint){
        const cpu=cpuLayer();
        if(cpu?.available){
          cpu.render(...lastPaint);
          if(screen.closest('#station-app'))screen.closest('#station-app').dataset.engine='canvas-projection';
        }
      }
    });
    canvas.addEventListener('webglcontextrestored',()=>{lost=true;}); // stay CPU; don't risk stale GPU objects
    const buffer = data=>{
      const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);return b;
    };
    function build(scene){
      const cached=cache.find(x=>x.faces===scene.faces);
      if(cached)return cached;
      const solid=[], wire=[], glass=[], barrier=[];
      function emit(list,p,n,c,m,b){list.push(...p,...n,...c,m,b);}
      for(const face of scene.faces||[]){
        if(face.gpuSkip)continue;
        const p=face.p||[];
        if(p.length<2)continue;
        const n=normal(p);
        const radial=face.smoothRadial;
        const rounded=radial?p.map(point=>{
          const x=point[0]-radial[0],z=point[2]-radial[1],r=Math.hypot(x,z);
          return r>0.0001?[x/r,0,z/r]:n;
        }):null;
        let mat=Number.isFinite(face.mat)?face.mat:0;
        if(!mat&&face.layer===-1)mat=1;
        if(!mat&&face.fill&&/^#ff(?:fb|fc|fd|fe|ff)/i.test(face.fill))mat=5;
        const zBias=(face.depthBias??0)*0.00065+(face.layer??0)*-.000045;
        if(face.fill&&p.length>=3&&!face.open){
          const c=[...color(face.fill)];
          c[3]*=face.alpha??1;
          const data=c[3]<.995?[]:face.fareBarrier?barrier:solid;
          for(let i=1;i<p.length-1;i++){
            emit(data,p[0],rounded?.[0]||n,c,mat,zBias);emit(data,p[i],rounded?.[i]||n,c,mat,zBias);emit(data,p[i+1],rounded?.[i+1]||n,c,mat,zBias);
          }
          if(c[3]<.995){
            // CPU-sort the small number of genuinely transparent panes only.
            const c=p.reduce((s,a)=>s.map((v,i)=>v+a[i]),[0,0,0]).map(v=>v/p.length);
            const start=glass.length;
            glass.push({data,c,start,length:data.length/12});
          }
        }
        if(face.stroke){
          const c=color(face.stroke);
          // Draw thin, softened seams, not a heavy black sketch outline.
          const softened=[c[0],c[1],c[2],c[3]*(face.open?1:.44)];
          for(let i=1;i<p.length+(face.open?0:1);i++){
            emit(wire,p[i-1],n,softened,face.open?5:2,zBias-.000015);
            emit(wire,p[i%p.length],n,softened,face.open?5:2,zBias-.000015);
          }
        }
      }
      let gp=0;
      const flat=[];
      for(const o of glass){o.start=gp;gp+=o.length;flat.push(...o.data);delete o.data;}
      const indices=gp>0&&gp<65536?new Uint16Array(gp):null;
      // The short removable rail is the last opaque draw range. Opening it
      // never rebuilds the concourse or reorders the transparent panes.
      const openCount=solid.length/12;
      solid.push(...barrier);
      const result={faces:scene.faces,solid:buffer(solid),openCount,ns:solid.length/12,wire:buffer(wire),nw:wire.length/12,glass:buffer(flat),transparent:glass,indices};
      cache.push(result);
      if(cache.length>12){
        const prev=cache.shift();gl.deleteBuffer(prev.solid);gl.deleteBuffer(prev.wire);gl.deleteBuffer(prev.glass);
      }
      return result;
    }

    function setCamera(p, c){
      for(const [id,value] of [['uEye',c.eye],['uRight',c.right],['uUp',c.up],['uForward',c.forward]])gl.uniform3fv(p.u[id],value);
      gl.uniform4fv(p.u.uLens,c.lens);
    }
    function bindMesh(b){
      gl.bindBuffer(gl.ARRAY_BUFFER,b);
      for(const [id,k,offset] of [['aPoint',3,0],['aNormal',3,12],['aColor',4,24],['aStyle',2,40]]){
        const i=mesh.at[id];gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,k,gl.FLOAT,false,48,offset);
      }
    }
    function makeSign(s){
      if(signCache.has(s))return signCache.get(s);
      const surface=document.createElement('canvas');
      // Match the portrait directories to their physical aspect. A wide
      // texture forces an overly coarse mip level for the small lettering.
      // Use power-of-two dimensions for mipmapped WebGL 1 textures.
      const portrait=s.panel==='directory'||s.panel==='scooter'||s.panel==='lift-exit'||
        s.panel==='lift-instructions'||s.panel==='exit1-poster';
      const [tw,th]=s.squareTexture?[256,256]:portrait?[512,1024]:[1024,256];
      surface.width=tw;surface.height=th;
      const cx=surface.getContext('2d');
      if(!cx)return null;
      const lines=(Array.isArray(s.text)?s.text:String(s.text??'').split('\n')).map(String);
      const secondary=s.secondary??s.subtext;
      if(secondary)lines.push(String(secondary));
      const w=s.width||Math.max(.47,Math.max(...lines.map((x,i)=>x.length*(i ? .43 : .55)),1)*(s.size??.3)+.30);
      const h=s.height||Math.max(.24,(s.size??.3)*(1.56+Math.max(0,lines.length-1)*.81));
      if(s.bg||s.background){
        cx.fillStyle=s.bg||s.background;cx.fillRect(0,0,tw,th);
        cx.fillStyle='#ffffff17';cx.fillRect(0,0,tw,5);
      }
      if(s.border){cx.lineWidth=5;cx.strokeStyle=s.border;cx.strokeRect(2,2,tw-4,th-4);}
      cx.save();
      cx.translate(tw/2,th/2);cx.scale(tw/w,th/h);
      cx.textBaseline='middle';cx.textAlign='center';
      const u=s.size??.3,step=u*.80;
      if(s.panel)window.MetroStationPanel(cx,s,w,h);
      else lines.forEach((line,i)=>{
          const nominal=i===0?u:u*.58;
        // Canvas font metrics are in logical pixels, scale first via a large
        // local font to keep text crisp with world-unit coordinates.
        cx.save();cx.translate(0,(i-(lines.length-1)*.5)*step);cx.scale(.01,.01);
        cx.font=(i===0?'750':'500')+' '+(nominal*100)+'px Arial, sans-serif';
        cx.fillStyle=(i&&s.secondaryColor)||s.color||'#f6fafc';cx.fillText(line,0,0,w*91);cx.restore();
      });
      cx.restore();
      const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,surface);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      const value={t,w,h,s};signCache.set(s,value);return value;
    }
    function drawSigns(scene,c){
      gl.useProgram(decals.p);setCamera(decals,c);gl.uniform1i(decals.u.uGraphic,0);
      gl.bindBuffer(gl.ARRAY_BUFFER,signBuffer);
      for(const [id,n,offset] of [['aPoint',3,0],['aUV',2,12]]){
        gl.enableVertexAttribArray(decals.at[id]);gl.vertexAttribPointer(decals.at[id],n,gl.FLOAT,false,20,offset);
      }
      for(const s of scene.signs||[]){
        const origin=[s.x,s.y,s.z];
        const dx=origin[0]-c.eye[0],dy=origin[1]-c.eye[1],dz=origin[2]-c.eye[2];
        const depth=dx*c.forward[0]+dy*c.forward[1]+dz*c.forward[2];
        const side=dx*c.right[0]+dy*c.right[1]+dz*c.right[2];
        const elevation=dx*c.up[0]+dy*c.up[1]+dz*c.up[2];
        if(Math.hypot(dx,dy,dz)>70||depth<.12||
           Math.abs(side*c.lens[0])>depth+4.8||Math.abs(elevation*c.lens[1]+c.lens[2]*depth)>depth+1.4)continue;
        const fixed=Number.isFinite(s.yaw);let x=fixed?Math.cos(s.yaw):c.right[0], z=fixed?-Math.sin(s.yaw):c.right[2];
        // True geometry fixed along the wall; choose the readable side for
        // legacy dual-side station boards with no explicit front direction.
        if(fixed&&x*dz-z*dx<0){if(s.frontOnly)continue;x=-x;z=-z;}
        const o=makeSign(s);if(!o)continue;
        const p=(u,v)=>[origin[0]+x*u,origin[1]+v,origin[2]+z*u,u<0?0:1,v<0?0:1];
        const a=p(-o.w*.5,-o.h*.5),b=p(o.w*.5,-o.h*.5),d=p(o.w*.5,o.h*.5),e=p(-o.w*.5,o.h*.5);
        gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,o.t);
        gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([...a,...b,...d,...a,...d,...e]),gl.STREAM_DRAW);
        gl.drawArrays(gl.TRIANGLES,0,6);
      }
    }

    function render(scene,camera={},options={}){
      lastPaint=[scene,camera];
      if(lost||gl.isContextLost()){lost=true;return cpuLayer()?.render(scene,camera,options);}
      const rect=screen.getBoundingClientRect();
      const w=Math.max(1,rect.width||screen.clientWidth||1), h=Math.max(1,rect.height||screen.clientHeight||1);
      const mobile=w<=520;
      // Favor a short, even frame while the camera is moving; restore the
      // native still-frame cap after an input settles. This is CSS-invariant.
      const native=Math.min(Math.max(window.devicePixelRatio||1,1),mobile?1.45:1.35);
      const now=performance.now();
      if(options.moving&&previousFrame){
        const elapsed=now-previousFrame;
        if(elapsed<220&&elapsed>62){slow++;fast=0;}
        else if(elapsed<29){fast++;slow=0;}
        else if(elapsed>220){slow=0;fast=0;}
        if(slow>=3&&qualityTier<2){qualityTier++;slow=0;}
        if(fast>=18&&qualityTier>0){qualityTier--;fast=0;}
      }
      previousFrame=options.moving?now:0;
      const ratio=options.moving?Math.min(native,(mobile?[1.03,.92,.81]:[.87,.76,.66])[qualityTier]):native;
      const pxw=Math.round(w*ratio), pxh=Math.round(h*ratio);
      if(canvas.width!==pxw||canvas.height!==pxh){canvas.width=pxw;canvas.height=pxh;}
      const yaw=camera.yaw||0, pitch=clamp(camera.pitch||0,-1.30,1.30);
      const sy=Math.sin(yaw),cy=Math.cos(yaw),sp=Math.sin(pitch),cp=Math.cos(pitch);
      const vf=clamp(camera.fov||.98,.4,1.72), hf=clamp(camera.horizontalFov||1.17,.58,1.74);
      const focal=Math.min(h*.5/Math.tan(vf*.5),w*.5/Math.tan(hf*.5));
      const c={eye:[camera.x||0,camera.y??1.64,camera.z||0],right:[cy,0,-sy],up:[-sy*sp,cp,-cy*sp],forward:[sy*cp,sp,cy*cp],
        lens:[2*focal/w,2*focal/h,1-2*(camera.centerY??.5),0]};
      compact=c;
      const b=build(scene);
      gl.viewport(0,0,pxw,pxh);
      const bg=color(scene.background?.top||scene.background?.[0]||scene.background||'#9cabad');
      gl.clearColor(bg[0],bg[1],bg[2],1);gl.clearDepth(1);
      gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.useProgram(mesh.p);setCamera(mesh,c);
      const light=scene.light||{};
      gl.uniform4fv(mesh.u.uRoom,[light.room||0,light.height||4.7,light.pitch||2.7,light.offset||1.4]);
      gl.uniform4fv(mesh.u.uToplight,light.toplight||[0,0,0,0]);
      gl.uniform1f(mesh.u.uPulse,light.phase||0);
      gl.uniform1f(mesh.u.uFine,options.moving?0:1);
      const step=scene.escalator, f=step?clamp(options.stepPhase||0,0,1):0;
      gl.uniform2f(mesh.u.uEscalatorDelta,(step?.rise||0)*f,(step?.run||0)*f);
      let contacts=allZeros;
      if(Array.isArray(scene.contact)&&scene.contact.length){
        contacts=new Float32Array(allZeros);
        for(let i=0;i<Math.min(scene.contact.length,12);i++)contacts.set(scene.contact[i],i*4);
      }
      gl.uniform4fv(mesh.u['uContact[0]'],contacts);
      bindMesh(b.solid);gl.drawArrays(gl.TRIANGLES,0,options.fareOpen?b.openCount:b.ns);
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      if(b.nw){bindMesh(b.wire);gl.drawArrays(gl.LINES,0,b.nw);}
      if(b.transparent.length){
        bindMesh(b.glass);
        const depth=o=>(o.c[0]-c.eye[0])*c.forward[0]+(o.c[1]-c.eye[1])*c.forward[1]+(o.c[2]-c.eye[2])*c.forward[2];
        b.transparent.sort((a,b)=>depth(b)-depth(a));
        if(b.indices){
          // Depth-order the translucent glass in one draw submission.
          let at=0;
          for(const f of b.transparent)for(let i=0;i<f.length;i++)b.indices[at++]=f.start+i;
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,b.indices,gl.STREAM_DRAW);
          gl.drawElements(gl.TRIANGLES,b.indices.length,gl.UNSIGNED_SHORT,0);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,null);
        }
        else for(const f of b.transparent)gl.drawArrays(gl.TRIANGLES,f.start,f.length);
      }
      gl.depthMask(true);
      drawSigns(scene,c);
      return {width:w,height:h,ratio,count:b.ns/3};
    }
    return {available:true,get engine(){return lost?(cpuLayer()?.available?'canvas-projection':'text'):'webgl-lighting';},render,project:point=>{
      if(lost)return cpuLayer()?.project(point);
      if(!compact)return null;
      const [x,y,z]=Array.isArray(point)?point:[point.x,point.y,point.z];
      const p=[x-compact.eye[0],y-compact.eye[1],z-compact.eye[2]];
      const dot=a=>a[0]*p[0]+a[1]*p[1]+a[2]*p[2];
      const depth=dot(compact.forward);if(depth<.1)return null;
      const box=screen.getBoundingClientRect();
      const sx=(.5+.5*dot(compact.right)*compact.lens[0]/depth)*box.width;
      const sy=(.5-.5*(dot(compact.up)*compact.lens[1]/depth+compact.lens[2]))*box.height;
      return {x:sx,y:sy,depth,scale:compact.lens[0]*.5*box.width/depth,visible:sx>=0&&sy>=0&&sx<=box.width&&sy<=box.height};
    }};
  };
})();

/* Tiny perspective renderer for a closed, authored station scene. No assets or dependencies. */
(() => {
  'use strict';

  const NEAR = 0.10;
  const DPR_LIMIT = 1.6;
  const DEFAULT_VFOV = .98;
  const HORIZONTAL_FOV = 1.17;
  const numeric = (x, fallback = 0) => Number.isFinite(x) ? x : fallback;
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  // Share the same artwork between the flat WebGL texture and Canvas.
  function metroMural(ctx,w,project){
    const shape=(tone,...points)=>{
      ctx.fillStyle=tone;
      ctx.beginPath();
      for(const [x,y] of project?project(points):points)ctx.lineTo(x,y);
      ctx.closePath();ctx.fill();
    };
    const rect=(x,y,dx,dy,tone)=>{
      if(project)return shape(tone,[x,y],[x+dx,y],[x+dx,y+dy],[x,y+dy]);
      ctx.fillStyle=tone;
      ctx.fillRect(x,y,dx,dy);
    };
    rect(-w/2,-50,w,52,'#7bb8c9');
    for(let i=0;i<16;i++){
      const h=10+(i*13)%32;
      rect(-w/2+i*16,-h,14,h,i%2?'#467687':'#356479');
    }
    shape('#95abae',[-123,-7],[124,28],[124,39],[-123,0]);
    shape('#b2d9da',[-112,-16],[30,-32],[30,20],[-112,-7]);
    shape('#136eb2',[-112,-11],[30,1],[30,18],[-112,-7]);
    for(let i=0;i<6;i++){
      const x=-105+4*i*i,h=4+3*i;
      rect(x,-13-i*1.7,h*1.2,h,'#1c3547');
    }
    shape('#eff5ed',[26,-34],[92,-34],[103,-24],[103,17],[94,25],[22,22],[16,9],[16,-23]);
    shape('#134d84',[19,-22],[25,-31],[92,-31],[100,-23],[100,8],[19,8]);
    rect(27,-25,65,24,'#172e40');
    rect(19,12,81,6,'#147cc2');
    for(const x of [24,84])rect(x,3,11,5,'#fff3be');
    for(const x of [18,74])shape('#a2b2b5',[x,26],[x+7,26],[x+41,50],[x+28,50]);
  }

  // One face for decals and projected Canvas panels. Coordinates are relative
  // to the centre, in units of one hundredth of the panel height.
  window.MetroStationPanel = (ctx,sign,width,height,projection) => {
    const w=100*width/height;
    ctx.save();
    ctx.scale(height/100,height/100);
    const lettering=(text,x,y,px,max,color=sign.color,align='center',weight=700)=>{
      ctx.fillStyle=color;
      ctx.font=weight+' '+px+'px Arial, sans-serif';
      ctx.textAlign=align;
      ctx.textBaseline='middle';
      ctx.fillText(text,x,y,max);
    };
    if(sign.panel==='restriction'){
      const x=-w/2+62;
      for(const [r,c] of [[35,'white'],[31,'#e42a30']]){
        ctx.fillStyle=c;
        ctx.beginPath();ctx.arc(x,0,r,0,2*Math.PI);ctx.fill();
      }
      ctx.fillStyle='white';
      ctx.fillRect(x-23,-6,46,12);
      lettering(sign.text,38,-14,43,w-130);
      lettering(sign.secondary,38,22,26,w-130);
    }else if(sign.panel==='metro-mural'){
      metroMural(ctx,w);
    }else if(sign.panel==='exit1-poster'){
      // Photo 95: a sunburst, two red prohibition symbols and a pale footer.
      // Only the legible headline is set in type.
      ctx.fillStyle='#d7e1e5';
      ctx.fillRect(-w/2+2,-48,w-4,72);
      for(let i=0;i<10;i++){
        ctx.fillStyle=i%2?'#d58837':'#f3c960';
        ctx.beginPath();
        ctx.moveTo(0,-27);
        ctx.lineTo((i/10-.5)*(w-4),-48);
        ctx.lineTo(((i+1)/10-.5)*(w-4),-48);
        ctx.fill();
      }
      ctx.fillStyle='#354553';
      ctx.fillRect(-w*.42,-27,w*.84,6);
      ctx.fillRect(-w*.34,-20,w*.68,4);
      lettering(sign.text,0,-10,10,w*.72,'#862e26');
      lettering(sign.secondary,0,0,10,w*.72,'#862e26');
      ctx.strokeStyle='#9f2830';ctx.lineWidth=2;
      for(const x of [-10,10]){
        ctx.beginPath();ctx.arc(x,14,8,0,2*Math.PI);
        ctx.moveTo(x-6,8);ctx.lineTo(x+6,20);ctx.stroke();
      }
      ctx.fillStyle='#356552';ctx.fillRect(-w*.43,28,11,11);
      ctx.fillStyle='#55636c';
      for(const y of [28,32,36])ctx.fillRect(-w*.2,y,w*.6,1.6);
    }else if(sign.panel==='scooter'){
      // Original pictogram for the small sign above the Exit 3 bins.
      const disc=(x,y,r,color)=>{
        ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
      };
      const ink=sign.color,red='#b7252d';
      disc(0,-13,29,red);disc(0,-13,25,sign.bg);
      ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=ink;
      const stroke=(width,...points)=>{
        ctx.lineWidth=width;ctx.beginPath();
        for(const [x,y] of points)ctx.lineTo(x,y);
        ctx.stroke();
      };
      disc(-4,-30,4.2,ink);
      stroke(5,[-4,-23],[-7,-12],[-2,-1]);
      stroke(3.5,[-4,-22],[2,-16],[10,-16]);
      stroke(4,[-7,-12],[-13,-4],[-18,-7]);
      stroke(2.4,[-9,1],[10,1],[9,-17],[6,-17]);
      disc(-10,3,2.8,ink);disc(12,3,2.8,ink);
      ctx.strokeStyle=red;stroke(4,[-19,-32],[19,6]);
      lettering(sign.text,0,27,8.4,w-4);
      ctx.fillStyle='#d0af38';ctx.fillRect(-w/2+4,40,w-8,2);
    }else if(sign.panel==='platforms'){
      lettering('2',-w/2+67,0,77,95);
      lettering('1', w/2-67,0,77,95);
      lettering(sign.text,0,-14,42,w-260);
      lettering(sign.secondary,0,23,25,w-260);
    }else if(sign.panel==='directory'){
      lettering('Lối ra',-10,-39,8.5,25);
      lettering('Exit',-15,-30,6.5,16);
      lettering(sign.number,11,-34,24,18);
      ctx.textAlign='left';
      const bus=sign.number===2;
      sign.streets.forEach(([street,english],i)=>{
        // The Exit 3 directory leaves its bottom third unprinted.
        const y=bus?-20+i*15:-19+i*13.5;
        ctx.font=bus?'700 6px Arial, sans-serif':'700 6.5px Arial, sans-serif';
        ctx.fillText(street,-w/2+3,y,w-6);
        ctx.font='500 4.7px Arial, sans-serif';
        ctx.fillText(english,-w/2+3,y+7,w-6);
      });
      if(bus){
        // The photographed route numbers and the station feed disagree.
        // Show the interchange without claiming a current service list.
        ctx.fillRect(-w/2+3,23,w-6,.6);
        ctx.fillRect(-22,28,10,10);
        ctx.fillRect(-21,38,2,2);
        ctx.fillRect(-15,38,2,2);
        ctx.fillStyle=sign.bg;
        ctx.fillRect(-21,29,8,5);
        for(const x of [-21,-15])ctx.fillRect(x,35,2,1.5);
        lettering('Buýt · Bus',7,30,5.5,30);
        lettering('Bến xe buýt Sài Gòn',7,38,4.6,32);
      }
    }else if(sign.panel==='wheelchair'||sign.panel==='lift-priority'||sign.panel==='lift-instructions'){
      const blue=sign.panel==='wheelchair',card=sign.panel==='lift-instructions';
      ctx.strokeStyle=ctx.fillStyle=blue?'#ffffff':'#263c5a';
      ctx.lineCap=ctx.lineJoin='round';
      const line=(...points)=>{
        ctx.beginPath();
        for(const [x,y] of points)ctx.lineTo(x,y);
        ctx.stroke();
      };
      const head=(x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();};
      ctx.save();
      if(card){ctx.translate(-21,-22);ctx.scale(.17,.17);}
      else if(!blue){ctx.translate(-18,-15);ctx.scale(.38,.38);}
      ctx.lineWidth=7;
      head(-9,-34,8);
      line([-10,-19],[-5,7],[18,7],[28,30],[35,27]);
      line([-7,-8],[12,-8]);
      ctx.beginPath();ctx.arc(-12,15,21,.21,4.22);ctx.stroke();
      ctx.restore();
      if(card){
        // Shared EV2 card (#132, #153). Keep the three rows legible
        // without reproducing small print at platform scale.
        for(const y of [-13,13,39])ctx.fillRect(-w*.45,y,w*.9,4);
        ctx.fillRect(-w*.35,-41,w*.70,1.5);
        ctx.fillRect(-w*.30,-36,w*.60,1.5);
        ctx.lineWidth=2;
        // Hearing and vision symbols beside the wheelchair.
        line([-4,-25],[-2,-29],[3,-28],[4,-24],[0,-17],[-3,-18],[-1,-24],[1,-24]);
        line([12,-23],[20,-27],[28,-23],[20,-19],[12,-23]);
        head(20,-23,2);line([14,-29],[26,-17]);
        // Passengers with a cane, a priority user and children.
        for(const [x,y] of [[-21,1],[-15,1],[18,1],[-20,27],[-10,27],[17,27]]){
          head(x,y-6,2.3);
          ctx.fillRect(x-2,y-3,4,8);
          line([x-2,y+7],[x,y+2],[x+2,y+7]);
          if(y===27&&x<0)line([x-5,y-6],[x,y],[x+5,y-6]);
        }
        line([-15,-2],[-9,0],[-9,8]);head(20,2,2.8);
        line([13,34],[13,31],[21,31],[21,34]);
      }else if(!blue){
        for(const y of [-46,6,42])ctx.fillRect(-w*.43,y,w*.86,3);
        ctx.lineWidth=3.5;
        for(const [x,y] of [[16,-16],[-15,24],[10,24]]){
          head(x,y-12,4);
          line([x,y-5],[x,y+3],[x-5,y+12]);
          line([x,y+3],[x+5,y+12]);
        }
        line([16,-21],[26,-16],[30,-4]);
        head(25,22,3);
        line([10,20],[24,28],[24,36]);
      }
    }else if(sign.panel==='lift-direction'||sign.panel==='lift-exit'){
      const hanging=sign.panel==='lift-direction';
      ctx.save();
      if(projection)projection.place(-w*.21,30);
      else ctx.translate(hanging?-w*.21:0,hanging?0:-20);
      const scale=hanging?1:Math.min(.60,w/90);
      ctx.scale(scale,scale);
      ctx.fillStyle='#fffef2';ctx.fillRect(-30,-35,60,70);
      ctx.strokeStyle=ctx.fillStyle=sign.color;
      ctx.lineWidth=3;ctx.strokeRect(-23,-8,46,36);
      lettering('↓↑',0,-21,23,40);
      for(const x of [-12,0,12]){
        ctx.beginPath();ctx.arc(x,0,3.4,0,Math.PI*2);ctx.fill();
        ctx.fillRect(x-3,5,6,17);
      }
      ctx.restore();
      if(hanging){
        // Both renderers use the same arrow, including the tips of the head.
        const arrow=[[-24,0],[-5,-20],[1,-14],[-9,-4],[23,-4],[23,4],[-9,4],[1,14],[-5,20]]
          .map(([u,v])=>[u-w*.39,v]);
        ctx.fillStyle=sign.color;
        ctx.beginPath();
        for(const [u,v] of projection?projection.polygon(arrow):arrow)ctx.lineTo(u,v);
        ctx.closePath();ctx.fill();
        if(projection)projection.place(w*.17,w*.255);
        else ctx.translate(w*.17,0);
        lettering(sign.text.replace(/^← /,''),-w*.255,-15,38,w*.51,sign.color,'left');
        lettering(sign.secondary,-w*.255,23,25,w*.50,sign.color,'left',400);
      }else{
        lettering(sign.text,0,11,Math.min(15,w*.25),w*.87);
        lettering(sign.secondary,0,27,9,w*.8);
      }
    }else if(sign.panel==='exit-arrow'){
      const x=-w*.19;
      ctx.beginPath();
      for(const [u,v] of [[0,-36],[29,-7],[22,0],[5,-17],[5,35],[-5,35],[-5,-17],[-22,0],[-29,-7]])
        ctx.lineTo(x+u,v);
      ctx.closePath();
      ctx.fillStyle=sign.color;
      ctx.fill();
      lettering('Lối ra '+sign.number,w*.09,-14,42,w*.37);
      lettering(sign.secondary,w*.025,22,26,w*.23);
    }else if(sign.panel==='departures'){
      for(const side of [-1,1]){
        const x=side*w*.25;
        lettering(side<0?'1':'2',x-w*.216,0,47,39,'#eef1e9');
        for(const y of [-23,11]){
          lettering(sign.text,x-24,y,29,w*.5-166);
          lettering('––:––',x+w*.181,y,29,88);
        }
        lettering(sign.secondary,x,37,15,w*.42,'#d7d7c9');
      }
      ctx.fillStyle='#556064';ctx.fillRect(-1,-41,2,82);
    }
    ctx.restore();
  };

  window.MetroStationRenderer = function MetroStationRenderer(canvas) {
    const ctx = canvas.getContext('2d', {alpha: false});
    let width = 0, height = 0, ratio = 1;
    let view = null;
    const queue = [];
    let lastFaces = null, sourceFaces = null;
    let lastSigns = null;
    let points = [], byFace = [], localPoints = [];
    let lastBoxWidth = 0, lastBoxHeight = 0, motion = false;
    const wantedRatio = () => clamp(numeric(window.devicePixelRatio, 1), 1, motion ? 1 : DPR_LIMIT);

    // A near post can project onto a ceiling behind it. Only clip the
    // part above that plane, keeping both parts at the original sort depth.
    function splitAtCeiling(face) {
      if(!face.cpuOccluder)return face;
      const h=face.cpuOccluder[0][1],p=face.p;
      if(!p.some(q=>q[1]<h)||!p.some(q=>q[1]>h))return face;
      const low=[],high=[];
      let a=p.at(-1);
      for(const b of p){
        if((a[1]-h)*(b[1]-h)<0){
          const t=(h-a[1])/(b[1]-a[1]);
          const cut=[a[0]+t*(b[0]-a[0]),h,a[2]+t*(b[2]-a[2])];
          low.push(cut);high.push(cut);
        }
        if(b[1]<=h)low.push(b);
        if(b[1]>=h)high.push(b);
        a=b;
      }
      const cpuAnchor=face.cpuAnchor||[0,1,2].map(i=>p.reduce((s,q)=>s+q[i],0)/p.length);
      return [{...face,p:low,cpuAnchor,cpuOccluder:null},{...face,p:high,cpuAnchor}];
    }

    // Cache shared world vertices for static meshes. A floor change swaps the arrays.
    function prepare(scene) {
      const faces = scene.faces || [];
      const signs = scene.signs || [];
      if (faces === sourceFaces && signs === lastSigns) return;
      sourceFaces = faces; lastSigns = signs;
      lastFaces = faces.flatMap(splitAtCeiling);
      points = [];
      const seen = new Map();
      byFace = lastFaces.map(face => {
        const verts = face.p || [];
        return verts.map(point => {
          const id = point.join(',');
          if (seen.has(id)) return seen.get(id);
          const i = points.length;
          points.push(point);
          seen.set(id, i);
          return i;
        });
      });
      localPoints = points.map(() => [0, 0, 0]);
    }

    function resize() {
      const box = canvas.getBoundingClientRect();
      width = Math.max(1, box.width || canvas.clientWidth || canvas.width || 1);
      height = Math.max(1, box.height || canvas.clientHeight || canvas.height || 1);
      ratio = wantedRatio();
      const pxw = Math.max(1, Math.round(width * ratio));
      const pxh = Math.max(1, Math.round(height * ratio));
      if (canvas.width !== pxw || canvas.height !== pxh) {
        canvas.width = pxw;
        canvas.height = pxh;
      }
      lastBoxWidth = box.width;
      lastBoxHeight = box.height;
      return {width, height, ratio};
    }

    function updateView(camera) {
      const box = canvas.getBoundingClientRect();
      if (box.width !== lastBoxWidth || box.height !== lastBoxHeight ||
          ratio !== wantedRatio() || !width) resize();
      const yaw = numeric(camera.yaw);
      const pitch = clamp(numeric(camera.pitch), -1.3, 1.3);
      const fov = clamp(numeric(camera.fov, DEFAULT_VFOV), .42, 1.65);
      const horizontalFov = clamp(numeric(camera.horizontalFov, HORIZONTAL_FOV), .6, 1.65);
      const focal = Math.min(height * .5 / Math.tan(fov * .5), width * .5 / Math.tan(horizontalFov * .5));
      view = {
        x: numeric(camera.x), y: numeric(camera.y, 1.56), z: numeric(camera.z),
        cy: Math.cos(yaw), sy: Math.sin(yaw), cp: Math.cos(pitch), sp: Math.sin(pitch),
        ox: width * .5,
        oy: height * clamp(numeric(camera.centerY, .5), .25, .7),
        focal,
      };
    }

    function cameraSpace(p, target = [0, 0, 0]) {
      const dx = p[0] - view.x, dy = p[1] - view.y, dz = p[2] - view.z;
      const horizontalZ = view.sy * dx + view.cy * dz;
      target[0] = view.cy * dx - view.sy * dz;
      target[1] = view.cp * dy - view.sp * horizontalZ;
      target[2] = view.sp * dy + view.cp * horizontalZ;
      return target;
    }

    function screen(point) {
      const scale = view.focal / point[2];
      return [view.ox + point[0] * scale, view.oy - point[1] * scale];
    }

    // Clip BEFORE dividing by depth so walking past scenery never stretches it across the screen.
    function clipNear(verts) {
      const result = [];
      let before = verts[verts.length - 1];
      let inBefore = before[2] >= NEAR;
      for (const p of verts) {
        const inside = p[2] >= NEAR;
        if (inside !== inBefore) {
          const t = (NEAR - before[2]) / (p[2] - before[2]);
          result.push([
            before[0] + (p[0] - before[0]) * t,
            before[1] + (p[1] - before[1]) * t,
            NEAR,
          ]);
        }
        if (inside) result.push(p);
        before = p;
        inBefore = inside;
      }
      return result;
    }

    function project(point) {
      if (!view) return null;
      const v = cameraSpace(Array.isArray(point) ? point : [point.x, point.y, point.z]);
      if (!Number.isFinite(v[2]) || v[2] < NEAR) return null;
      const [x, y] = screen(v);
      return { x, y, depth: v[2], scale: view.focal / v[2], visible: x >= 0 && y >= 0 && x <= width && y <= height };
    }

    function drawFace(entry) {
      const {face, poly} = entry;
      ctx.globalAlpha = clamp(numeric(face.alpha, 1), 0, 1);
      ctx.beginPath();
      ctx.moveTo(poly[0][0], poly[0][1]);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i][0], poly[i][1]);
      if (!face.open) ctx.closePath();
      if (face.fill && !face.open) {
        ctx.fillStyle = face.fill;
        ctx.fill();
      }
      if (face.stroke) {
        ctx.strokeStyle = face.stroke;
        ctx.lineWidth = clamp(numeric(face.lineWidth, 1), .3, 8);
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }

    function drawSign(entry) {
      const {sign, center, pos} = entry;
      const main = sign.text ?? '';
      const lines = Array.isArray(main) ? main.map(v => String(v)) : String(main).split('\n');
      if (sign.secondary ?? sign.subtext) lines.push(String(sign.secondary ?? sign.subtext));
      if (!lines.some(Boolean)) return;
      const fontPx = (sign.size ?? .3) * view.focal / center[2];
      if (!sign.panel && fontPx < numeric(sign.minPx, 6)) return;
      const size = Math.min(fontPx, numeric(sign.maxPx, Math.max(95, width * .23)));
      // Fixed wall signs may opt into foreshortening while freestanding gameplay
      // labels default to camera-facing for readability.
      let squeeze = 1;
      if (Number.isFinite(sign.yaw)) {
        const x=Math.cos(sign.yaw), z=-Math.sin(sign.yaw);
        if(sign.frontOnly&&x*(sign.z-view.z)-z*(sign.x-view.x)<0)return;
        squeeze = Math.abs(x*view.cy-z*view.sy);
        if (squeeze < .15 && !sign.projectPanel) return;
      }
      const lineWidths = [];
      const isSub = i => i !== 0;
      const setFont = i => {
        ctx.font = (isSub(i) ? (sign.subWeight ?? 600) : (sign.weight ?? 750)) +
          ' ' + (isSub(i) ? size * .61 : size) + 'px ' +
          (sign.font || 'system-ui, -apple-system, sans-serif');
      };
      for (let i = 0; i < lines.length; i++) {
        setFont(i);
        lineWidths.push(ctx.measureText(lines[i]).width);
      }
      const textWidth = Math.max(...lineWidths);
      const paddingX = size * numeric(sign.padX, .45);
      const paddingY = size * numeric(sign.padY, .3);
      const displayW = Number.isFinite(sign.width) ? sign.width * view.focal / center[2] : textWidth + paddingX * 2;
      const step = size * .92;
      const displayH = Number.isFinite(sign.height) ? sign.height * view.focal / center[2] : size * 1.18 + (lines.length - 1) * step + paddingY * 2;
      if (pos[0] + displayW < 0 || pos[1] + displayH < 0 || pos[0] - displayW > width || pos[1] - displayH > height) return;

      ctx.save();
      ctx.globalAlpha = clamp(numeric(sign.alpha, 1), 0, 1);
      if(sign.projectPanel){
        // Match the physical panel even on an oblique look through the glass.
        // Clip to the perspective outline and align glyphs to its tangent at
        // the centre. The old horizontal rectangle floated off the crossbar.
        const dx=Math.cos(sign.yaw),dz=-Math.sin(sign.yaw);
        const local=(u,v)=>cameraSpace([sign.x+u*dx,sign.y-v,sign.z+u*dz]);
        const w=sign.width/2,h=sign.height/2;
        const outline=clipNear([local(-w,-h),local(w,-h),local(w,h),local(-w,h)]).map(screen);
        ctx.beginPath();
        outline.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
        ctx.closePath();
        ctx.clip();
        ctx.fillStyle=sign.bg;
        ctx.fill();
        const tangent=(q,p=center)=>[q[0]-p[0]*q[2]/p[2],p[1]*q[2]/p[2]-q[1]];
        if(sign.panel==='metro-mural'||sign.panel==='lift-direction'){
          const unit=sign.height/100;
          const at=(x,y)=>local(x*unit,y*unit);
          const polygon=points=>clipNear(points.map(([x,y])=>at(x,y))).map(screen);
          if(sign.panel==='metro-mural')metroMural(ctx,sign.width/unit,polygon);
          else{
            // Use a separate tangent for each block. Its farthest corner
            // sets the scale so the icon and text stay inside the sign.
            const place=(x,half)=>{
              const p=at(x,0);
              if(p[2]<NEAR){ctx.scale(0,0);return;}
              const far=Math.max(...[x-half,x+half].flatMap(u=>[at(u,-40)[2],at(u,40)[2]]));
              const scale=view.focal/far;
              ctx.transform(...tangent(at(x+1,0),p),...tangent(at(x,1),p),...screen(p));
              ctx.scale(scale,scale);
            };
            window.MetroStationPanel(ctx,sign,sign.width/unit,100,{polygon,place});
          }
          ctx.restore();
          return;
        }
        ctx.transform(...tangent(local(1,0)),...tangent(local(0,1)),...pos);
        if(['directory','lift-instructions','lift-exit'].includes(sign.panel)){
          // At oblique angles the far edge is smaller than the centre
          // tangent. Fit the lettering inside that edge before clipping.
          const far=Math.max(...[-w,w].flatMap(u=>[-h,h].map(v=>local(u,v)[2])));
          const fit=center[2]/far;
          ctx.scale(fit,fit);
        }
      }else{
        ctx.translate(pos[0], pos[1]);
        ctx.scale(squeeze, 1);
      }
      if (!sign.projectPanel && (sign.bg || sign.background)) {
        ctx.fillStyle = sign.bg || sign.background;
        ctx.fillRect(-displayW / 2, -displayH / 2, displayW, displayH);
      }
      if (sign.border) {
        ctx.strokeStyle = sign.border;
        ctx.lineWidth = Math.max(.6, Math.min(2, size * .05));
        ctx.strokeRect(-displayW / 2, -displayH / 2, displayW, displayH);
      }
      if(sign.panel){
        window.MetroStationPanel(ctx,sign,displayW,displayH);
        ctx.restore();
        return;
      }
      const top = -(lines.length - 1) * step * .5;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      for (let i = 0; i < lines.length; i++) {
        setFont(i);
        ctx.fillStyle = (isSub(i) && sign.secondaryColor) || sign.color || '#f6fafc';
        ctx.fillText(lines[i], 0, top + step * i + (i === 0 ? 0 : size * .04), Math.max(1, displayW - paddingX * 1.2));
      }
      ctx.restore();
    }

    function render(scene, camera = {}, options = {}) {
      if (!ctx || !scene) return null;
      motion = Boolean(options.moving);
      updateView(camera);
      prepare(scene);
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      ctx.globalAlpha = 1;
      if (scene.background && typeof scene.background === 'object') {
        const gradient = ctx.createLinearGradient(0, 0, 0, height);
        gradient.addColorStop(0, scene.background.top || scene.background[0] || '#171e24');
        gradient.addColorStop(1, scene.background.bottom || scene.background[1] || '#14191d');
        ctx.fillStyle = gradient;
      } else ctx.fillStyle = scene.background || '#192228';
      ctx.fillRect(0, 0, width, height);

      for (let i = 0; i < points.length; i++) cameraSpace(points[i], localPoints[i]);
      queue.length = 0;
      const apertureSources=scene.b2Apertures??(scene.b2Aperture?[scene.b2Aperture]:[]);
      const apertures=apertureSources.filter(p=>p.length>=3)
        .map(quad=>clipNear(quad.map(p=>cameraSpace(p))).map(screen)).filter(poly=>poly.length>=3);
      for (let i = 0; i < lastFaces.length; i++) {
        const face = lastFaces[i];
        if(face.fareBarrier&&options.fareOpen)continue;
        if(face.b2Vista&&!apertures.length)continue;
        if(face.cpuMinZ!=null&&view.z<face.cpuMinZ)continue;
        if(face.cpuVisible&&!face.cpuVisible(view))continue;
        if(face.cpuBelow!=null&&view.y>face.cpuBelow)continue;
        let verts = byFace[i].map(idx => localPoints[idx]);
        // Open faces are for small floor details; all filled geometry uses near clipping.
        if (verts.length < (face.open ? 2 : 3) || verts.every(p => p[2] < NEAR)) continue;
        const near = verts.some(p => p[2] < NEAR);
        if (near) verts = clipNear(verts);
        if (verts.length < (face.open ? 2 : 3)) continue;
        const poly = verts.map(screen);
        if (poly.every(p => p[0] < -3) || poly.every(p => p[0] > width + 3) ||
            poly.every(p => p[1] < -3) || poly.every(p => p[1] > height + 3)) continue;
        // Tiny procedural rivets/score lines on the richer meshes need not
        // overwork the compatibility renderer once they are sub-pixel.
        if (!face.stroke && !face.open) {
          let loX=Infinity,hiX=-Infinity,loY=Infinity,hiY=-Infinity;
          for (const q of poly) {
            loX=Math.min(loX,q[0]);hiX=Math.max(hiX,q[0]);
            loY=Math.min(loY,q[1]);hiY=Math.max(hiY,q[1]);
          }
          if ((hiX-loX)*(hiY-loY)<.48) continue;
        }
        const centerDepth = face.cpuAnchor ? cameraSpace(face.cpuAnchor)[2]
          : verts.reduce((n, p) => n + p[2], 0) / verts.length;
        const depth = centerDepth + numeric(face.cpuBias, numeric(face.depthBias));
        queue.push({face, poly, depth, layer: numeric(face.cpuLayer, numeric(face.layer)), order: i});
      }

      for (let i = 0; i < lastSigns.length; i++) {
        const sign = lastSigns[i];
        if (sign.b2Vista && !apertures.length) continue;
        if (sign.cpuVisible && !sign.cpuVisible(view)) continue;
        const center = cameraSpace([sign.x, sign.y, sign.z]);
        if (!Number.isFinite(center[2]) || center[2] < NEAR || center[2] > numeric(sign.maxDistance, 80)) continue;
        const depth=(sign.cpuAnchor?cameraSpace(sign.cpuAnchor):center)[2]+numeric(sign.depthBias,-.02);
        queue.push({sign, center, pos: screen(center), depth, layer: numeric(sign.layer), order: lastFaces.length + i});
      }
      queue.sort((a, b) => a.layer - b.layer || b.depth - a.depth || a.order - b.order);
      let clipped=false;
      let lastOccluder,visibleArea;
      for (const entry of queue) {
        // These faces paint first, behind the existing slab and rails. Keep
        // them in the projected hole wherever depth-sorting is approximate.
        if(Boolean((entry.face||entry.sign)?.b2Vista)!==clipped){
          clipped=!clipped;
          if(clipped){
            ctx.save();
            ctx.beginPath();
            // Clip once to the union: separate clip() calls would intersect.
            for(const aperture of apertures){
              aperture.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
              ctx.closePath();
            }
            ctx.clip();
          }else ctx.restore();
        }
        const occluder=entry.face?.cpuOccluder;
        if(occluder&&view.y<occluder[0][1]){
          // Reuse the projected ceiling outline for the entire landing.
          // Even-odd clipping leaves the viewport outside the outline.
          if(occluder!==lastOccluder){
            lastOccluder=occluder;
            visibleArea=null;
            const outline=clipNear(occluder.map(p=>cameraSpace(p))).map(screen);
            if(outline.length>=3){
              visibleArea=new Path2D();
              visibleArea.rect(0,0,width,height);
              outline.forEach(([x,y],i)=>i?visibleArea.lineTo(x,y):visibleArea.moveTo(x,y));
              visibleArea.closePath();
            }
          }
          if(visibleArea){
            ctx.save();
            ctx.clip(visibleArea,'evenodd');
            drawFace(entry);
            ctx.restore();
            continue;
          }
        }
        if (entry.face) drawFace(entry);
        else {
          ctx.globalAlpha = 1;
          drawSign(entry);
        }
      }
      if(clipped)ctx.restore();
      ctx.globalAlpha = 1;
      return {width, height, ratio, count: queue.length};
    }

    return {available: Boolean(ctx), render, resize, project};
  };
})();

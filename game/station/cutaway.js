(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const app = el('station-app'), bar = el('station-view-mode'), panel = el('station-cutaway');
  const walk = el('station-mode-walk'), cut = el('station-mode-cut'), depth = el('cutaway-depth');
  const model = el('cutaway-model'), faces = el('cutaway-faces'), labels = el('cutaway-labels');
  if (![app, bar, panel, walk, cut, depth, model, faces, labels].every(Boolean)) return;

  // Diagram coordinates, deliberately not CAD or meter units. Lotus opening
  // and B1→B2 visitor atrium are independent (AIJ §4.5, Figs. 6–7).
  const diagram = [], solids = [];
  const W = 124, D = 36, lo = -W/2, hi = W/2, far = -D/2, near = D/2;
  const G = 0, B1 = -19, B2 = -39, B3 = -54, B4 = -69;
  const lotus = {x:-28, z:-4, rx:8, rz:8};
  // A photographed passenger diagram shows two rectangular voids, but
  // provides no measured position. Only the larger has a walk-mode view.
  const atrium = {x:24,z:0,rx:11,rz:6}, referenceVoid={x:-10,z:-1,rx:6,rz:4.3};
  const b1Voids=[referenceVoid,atrium];
  const floorEdge = '#273d3d', softEdge = '#466760';
  const points = (a,b,c,d,y) => [[a,y,c],[b,y,c],[b,y,d],[a,y,d]];
  function face(layer, polygon, fill, {stroke='none', opacity=1, dashed=false, bias=0}={}) {
    diagram.push({layer,polygon,fill,stroke,opacity,dashed,bias});
  }
  function slab(layer,a,b,c,d,top,t,palette) {
    if (a>=b || c>=d) return;
    const [up,right,front,back] = palette, bot = top-t;
    solids.push({layer,a,b,c,d,top,bot});
    const opts = {stroke:floorEdge, bias:.02};
    face(layer,points(a,b,c,d,top),up,opts);
    face(layer,[[a,bot,d],[b,bot,d],[b,top,d],[a,top,d]],front,opts);
    face(layer,[[b,bot,c],[b,bot,d],[b,top,d],[b,top,c]],right,opts);
    face(layer,[[a,bot,c],[b,bot,c],[b,top,c],[a,top,c]],back,opts);
    face(layer,[[a,bot,c],[a,bot,d],[a,top,d],[a,top,c]],back,opts);
  }
  function plateWithOpening(layer,y,t,opening,palette) {
    const {x,z,rx,rz}=opening;
    slab(layer,lo,x-rx,far,near,y,t,palette);
    slab(layer,x+rx,hi,far,near,y,t,palette);
    slab(layer,x-rx,x+rx,far,z-rz,y,t,palette);
    slab(layer,x-rx,x+rx,z+rz,near,y,t,palette);
  }
  function column(layer,x,z,y0,y1) {
    const n=8, r=.95;
    for(let i=0;i<n;i++){
      const a=i*Math.PI*2/n, b=(i+1)*Math.PI*2/n;
      const ax=x+r*Math.cos(a), az=z+r*Math.sin(a), bx=x+r*Math.cos(b), bz=z+r*Math.sin(b);
      face(layer,[[ax,y0,az],[bx,y0,bz],[bx,y1,bz],[ax,y1,az]],['#8faaa4','#b9cbc3','#d0d9ce','#75918a'][i%4],{stroke:'#395653'});
    }
  }

  plateWithOpening('G',G,1.15,lotus,['#bdd1b7','#7f9b83','#93ae96','#77917d']);
  // Close the square collar into its round opening before adding the folds.
  // The quadrants also preserve the silhouette when G is exposed by the cut.
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8, b=(i+1)*Math.PI/8;
    const round=t=>[lotus.x+8*Math.cos(t),G,lotus.z+8*Math.sin(t)];
    const collar=t=>{const u=8/Math.max(Math.abs(Math.cos(t)),Math.abs(Math.sin(t)));return [lotus.x+u*Math.cos(t),G,lotus.z+u*Math.sin(t)];};
    face('G',[round(a),collar(a),collar(b),round(b)],'#bdd1b7');
  }
  // Cylindrical glazed drum with a wide, gently sloped lotus roof and closed crown,
  // matching the ground-level pavilion proportions instead of a sharp cone.
  const rim = (i,r,y) => [lotus.x+Math.cos(i*Math.PI/8)*r,y,lotus.z+Math.sin(i*Math.PI/8)*r];
  const crownPeak = [lotus.x,4.32,lotus.z];
  for(let i=0;i<16;i++){
    const a=rim(i,8.2,.12), b=rim(i+1,8.2,.12);
    const eaveA=rim(i,8.45,3.2), eaveB=rim(i+1,8.45,3.2);
    const crownA=rim(i,3.4,4.0), crownB=rim(i+1,3.4,4.0);
    const glassStyle={stroke:'#5d8789',opacity:.62,bias:.04};
    const roofStyle={stroke:'#648b89',bias:.04};
    face('G',[a,b,eaveB,eaveA],i%2 ? '#9ec8d2' : '#b2d5dc',glassStyle);
    face('G',[eaveA,eaveB,crownB,crownA],i%2 ? '#d8f0e9' : '#f4f5d9',roofStyle);
    face('G',[crownA,crownB,crownPeak],i%2 ? '#e3f4ee' : '#f6f7de',{stroke:'#7ca19e',opacity:.88,bias:.04});
    face('daylight',[a,b,rim(i+1,5.7,B1+.08),rim(i,5.7,B1+.08)],'#f9e7a2',{opacity:.12,bias:.06});
  }
  const b1skin=['#aac3b7','#739a90','#83a99e','#658982'];
  // Along B1 the diagram's two voids are disjoint in X. Build each
  // side as a true hole; the opaque slab remains under the lotus.
  let cursor=lo;
  for(const {x,z,rx,rz} of b1Voids){
    slab('B1',cursor,x-rx,far,near,B1,1.4,b1skin);
    slab('B1',x-rx,x+rx,far,z-rz,B1,1.4,b1skin);
    slab('B1',x-rx,x+rx,z+rz,near,B1,1.4,b1skin);
    cursor=x+rx;
  }
  slab('B1',cursor,hi,far,near,B1,1.4,b1skin);
  // Straight B1 guards, not fare rails nor the curved lower canopy.
  for(const {x,z,rx,rz} of b1Voids)for(const line of [z-rz,z+rz]){
    face('B1',[[x-rx,B1,line],[x+rx,B1,line],[x+rx,B1+2.5,line],[x-rx,B1+2.5,line]],
      '#b3d8d2',{opacity:.37,stroke:'#bbdfd6'});
    for(let u=x-rx;u<=x+rx;u+=4.4)
      slab('B1',u-.07,u+.07,line-.07,line+.07,B1+2.55,2.54,['#b8e2d9','#6d9290','#9ac7be','#6d9290']);
  }
  for(const x of [-53,-14,5,43,55]){
    column('B1',x,-9,B1,-2.55);
    column('B1',x,9,B1,-2.55);
  }
  // This section shows vertical relationships only. The walk-mode
  // boundary cannot be transposed into a factual section from these sources.
  slab('B2',lo,hi,far,near,B2-1,1.5,['#6b847d','#587970','#77968a','#54746b']);
  slab('B2',lo+3,hi-3,-5,5,B2,.92,['#d3dbcc','#6f968c','#8daf9f','#628a80']);
  for(const z of [-5,4.6]){
    face('B2',points(lo+3,hi-3,z,z+.42,B2+.02),'#ffcf64');
  }
  for(const z of [-10.5,-8,8,10.5]) slab('B2',lo+2,hi-2,z,z+.28,B2-.7,.18,['#304e56','#27383b','#405d62','#283d43']);
  for(const x of [-44,-21,0,39,54])column('B2',x,0,B2,-21.5);
  for(const z of [-5,5]){
    const head = B2+4.6;
    for(let x=lo+5;x<hi-5;x+=9){
      const end=Math.min(x+8.8,hi-5);
      face('B2',[[x,B2+.15,z],[end,B2+.15,z],[end,head,z],[x,head,z]],'#9fd6db',{opacity:.28,stroke:'#9bc8c5'});
      face('B2',[[x,head,z],[end,head,z],[end,head+1.05,z],[x,head+1.05,z]],'#448197',{stroke:'#316474'});
    }
  }
  for(let i=0;i<13;i++) {
    const x=14+i*1.58, y=B1-(i+1)*(B1-B2)/13;
    slab('atrium',x,x+1.58,-2.15,2.15,y,1.54,['#e4cf9f','#a39071','#c5b78c','#a49370']);
  }
  for(const zSide of [-3.3,3.3])
    face('atrium',[[14,B1,zSide],[34.5,B2,zSide],[34.5,B2+1.6,zSide],[14,B1+1.6,zSide]],'#7e9599',{stroke:'#4f686d',opacity:.85});
  for(let i=0;i<8;i++) {
    const x=referenceVoid.x-referenceVoid.rx+.4+i*1.4, y=B1-(i+1)*(B1-B2)/8;
    slab('atrium',x,x+1.4,referenceVoid.z-1.6,referenceVoid.z+1.6,y,1.54,['#d8c79e','#9a8b6f','#bcaf8a','#998b6d']);
  }
  for(const zSide of [referenceVoid.z-2.5,referenceVoid.z+2.5])
    face('atrium',[[referenceVoid.x-referenceVoid.rx+.4,B1,zSide],[referenceVoid.x-referenceVoid.rx+11.6,B2,zSide],[referenceVoid.x-referenceVoid.rx+11.6,B2+1.5,zSide],[referenceVoid.x-referenceVoid.rx+.4,B1+1.5,zSide]],'#7e9599',{stroke:'#4f686d',opacity:.85});
  // Central glass elevator shaft (EV2) linking B1 and the B2 island platform between the two voids.
  {
    const ex0=4.2, ex1=6.8, ez0=-1.3, ez1=1.3, eTop=B1+2.6, eBot=B2+.15;
    for(const [a,b] of [[[ex0,ez0],[ex1,ez0]],[[ex1,ez0],[ex1,ez1]],[[ex1,ez1],[ex0,ez1]],[[ex0,ez1],[ex0,ez0]]])
      face('atrium',[[a[0],eBot,a[1]],[b[0],eBot,b[1]],[b[0],eTop,b[1]],[a[0],eTop,a[1]]],'#a9d8de',{opacity:.42,stroke:'#5b8c94'});
    face('atrium',points(ex0,ex1,ez0,ez1,eTop),'#9eb8b4',{stroke:'#5b8c94',opacity:.78});
  }
  for(const top of [B3,B4]){
    const bot=top-2, attrs={stroke:'#9cb4ad',opacity:.5,dashed:true};
    face('reserve',points(lo,hi,far,near,top),'#58736f',attrs);
    face('reserve',[[lo,bot,near],[hi,bot,near],[hi,top,near],[lo,top,near]],'#465f5b',attrs);
    face('reserve',[[hi,bot,far],[hi,bot,near],[hi,top,near],[hi,top,far]],'#445e5b',attrs);
  }
  // Context envelope, not a drawing of the actual perimeter or foundations.
  for (const [layer,top,bot] of [['B1',G-1.5,B1-1.55],['B2',B1-1.55,B2-2.52],['reserve',B2-2.52,B4-2]]) {
    const wall={opacity:.33,stroke:softEdge,dashed:layer==='reserve',bias:-.08};
    face(layer,[[lo,bot,far],[hi,bot,far],[hi,top,far],[lo,top,far]],'#52726c',wall);
    face(layer,[[lo,bot,far],[lo,bot,near],[lo,top,near],[lo,top,far]],'#52726c',wall);
  }

  // Looking down means a solid upper floor always occludes lower geometry
  // along the same ray. Depth sort only within each group, otherwise the
  // average depth of a long slab lets far column tops poke through it.
  const paintBand={reserve:0,B2:1,atrium:2,B1:3,daylight:4,G:5};
  const enabled = {G:true,B1:true,B2:true,reserve:true};
  const layerText = {G:'G, mặt đất',B1:'B1, sảnh',B2:'B2, ke đảo',reserve:'B3 đến B4, lớp minh họa'};
  const visibleLayer = l => l==='atrium' ? enabled.B1&&enabled.B2 : l==='daylight' ? enabled.G&&enabled.B1 : enabled[l];
  const opts = {axis:'length',yaw:.49,open:30};
  const axisButtons = [...panel.querySelectorAll('[data-cut-direction]')];
  const layers = [...panel.querySelectorAll('[data-cut-layer]')];
  const rangeOutput = el('cutaway-depth-value'), status=el('cutaway-status');
  const ns = 'http://www.w3.org/2000/svg';
  const make=(type,attrs={})=>{
    const node=document.createElementNS(ns,type);
    Object.entries(attrs).forEach(([key,value])=>node.setAttribute(key,value));
    return node;
  };
  const projectAt = (p,sy,cy,sp,cp) => {
    const d=p[0]*sy+p[2]*cy,y=p[1]+30;
    return {x:p[0]*cy-p[2]*sy,y:d*sp-y*cp,d:d*cp+y*sp};
  };
  const sectionFace = (polygon,axis,edge) => {
    const out=[];
    for(let i=0;i<polygon.length;i++) {
      const a=polygon[i], b=polygon[(i+1)%polygon.length];
      const pa=a[axis]<=edge, pb=b[axis]<=edge;
      if(pa)out.push(a);
      if(pa!==pb){const t=(edge-a[axis])/(b[axis]-a[axis]);out.push(a.map((v,j)=>v+(b[j]-v)*t));}
    }
    return out;
  };
  let queued=false;
  function draw(){
    queued=false;
    if (panel.hidden) return;
    const sy=Math.sin(opts.yaw),cy=Math.cos(opts.yaw),sp=.42,cp=Math.sqrt(1-sp*sp);
    const project=p=>projectAt(p,sy,cy,sp,cp);
    const axis=opts.axis==='length'?2:0;
    const edge=axis===2?near-D*opts.open/100:hi-W*opts.open/100;
    const box=[];
    for(const x of [lo,hi])for(const y of [B4-2,5.5])for(const z of [far,near])box.push(project([x,y,z]));
    const minX=Math.min(...box.map(p=>p.x)),maxX=Math.max(...box.map(p=>p.x));
    const minY=Math.min(...box.map(p=>p.y)),maxY=Math.max(...box.map(p=>p.y));
    const scale=Math.min(635/(maxX-minX),392/(maxY-minY));
    const pt=p=>[410+(p.x-(minX+maxX)/2)*scale,228+(p.y-(minY+maxY)/2)*scale];
    const drawn=[];
    for (const f of diagram) {
      if (!visibleLayer(f.layer)) continue;
      const poly = sectionFace(f.polygon,axis,edge).map(project);
      if (poly.length<3)continue;
      drawn.push({f,poly,band:paintBand[f.layer],d:poly.reduce((z,p)=>z+p.d,0)/poly.length+f.bias});
    }
    for(const {layer,a,b,c,d,top,bot} of solids){
      if(!visibleLayer(layer)||edge<=(axis===2?c:a)||edge>=(axis===2?d:b))continue;
      const cap=axis===2?[[a,bot,edge],[b,bot,edge],[b,top,edge],[a,top,edge]]
        :[[edge,bot,c],[edge,bot,d],[edge,top,d],[edge,top,c]];
      const poly=cap.map(project),fill=layer==='atrium'?'#c6ac83':layer==='B2'?'#57847e':'#83a99b';
      drawn.push({f:{fill,stroke:'#254344',opacity:1},poly,band:paintBand[layer],d:poly.reduce((sum,p)=>sum+p.d,0)/4+.04});
    }
    drawn.sort((a,b)=>a.band-b.band || a.d-b.d);
    const fragment=document.createDocumentFragment();
    for(const {f,poly} of drawn){
      const attrs={points:poly.map(p=>pt(p).map(v=>v.toFixed(2)).join(',')).join(' '),fill:f.fill,stroke:f.stroke,'stroke-width':'.8','stroke-linejoin':'round',opacity:f.opacity};
      if(f.dashed)attrs['stroke-dasharray']='3 3';
      fragment.append(make('polygon',attrs));
    }
    faces.replaceChildren(fragment);
    const labelFrag=document.createDocumentFragment();
    const floorLabels=[['G','G',G,'Mặt đất'],['B1','B1',B1,'Sảnh'],['B2','B2',B2,'Ke đảo'],['reserve','B3',B3,''],['reserve','B4',B4,'']];
    for(const [k,label,y,desc] of floorLabels){
      if(!enabled[k])continue;
      const [a,b]=pt(project([lo,y,axis===2?edge:near]));
      const x=Math.min(Math.max(a-70,14),645), top=b-13;
      const group=make('g',{});
      group.append(make('path',{d:`M ${x+51} ${top+15} H ${a+4}`,stroke:'#acd2c7',fill:'none','stroke-width':'1.3'}));
      group.append(make('rect',{x,y:top,width:51,height:30,rx:7,fill:k==='reserve'?'#adbfbb':'#d7eee6'}));
      const name=make('text',{x:x+25,y:top+22,'text-anchor':'middle'});name.textContent=label;group.append(name);
      // The controls contain the expanded captions; keep the narrow transverse labels clear.
      if(desc&&opts.axis==='length'){
        const tag=make('text',{x:x+4,y:top+46,class:'cutaway-caption',style:'fill:#d8eee5;paint-order:stroke;stroke:#12282a;stroke-width:3px;stroke-linejoin:round'});tag.textContent=desc;group.append(tag);
      }
      labelFrag.append(group);
    }
    if(!Object.values(enabled).includes(true)){
      const message=make('text',{x:410,y:228,'text-anchor':'middle',style:'fill:#deefe8'});message.textContent='Chọn một tầng để tiếp tục xem';labelFrag.append(message);
    }
    labels.replaceChildren(labelFrag);
    model.dataset.faces=String(drawn.length);
  }
  function schedule(){if(!queued&&!panel.hidden){queued=true;requestAnimationFrame(draw);}}
  function updateDepth(){opts.open=Number(depth.value);rangeOutput.value=opts.open+'%';schedule();}
  function direction(axis,announce=true){
    opts.axis=axis;opts.yaw=axis==='length'?.49:1.16;
    axisButtons.forEach(button=>button.setAttribute('aria-pressed',String(axis===button.dataset.cutDirection)));
    if(announce)status.textContent=axis==='length'?'Đang xem mặt cắt dọc.':'Đang xem mặt cắt ngang.';
    schedule();
  }
  function move(degrees){opts.yaw=Math.max(.17,Math.min(1.40,opts.yaw+degrees));schedule();}
  for(const button of panel.querySelectorAll("[data-cut-orbit]")){
    button.addEventListener("click",()=>move(button.dataset.cutOrbit==="left"?-.11:.11));
  }
  function show(isCut) {
    panel.hidden=!isCut;
    app.dataset.stationMode=isCut?'cut':'walk';
    cut.setAttribute('aria-pressed',String(isCut));walk.setAttribute('aria-pressed',String(!isCut));
    if(isCut){app.dispatchEvent(new Event('metro-station:leave-walk'));schedule();}
  }
  const walkGuide=el('guide-button');
  const tourMoving=()=>walkGuide?.getAttribute('aria-disabled')==='true'||app.dataset.b1RouteStop==='walking';
  function updateModeAvailability(){
    const busy=tourMoving(),flag=String(busy);
    if(cut.getAttribute('aria-disabled')!==flag)cut.setAttribute('aria-disabled',flag);
    cut.title=busy?'Đợi chuyến đi bộ đến điểm dừng.':'Xem mặt cắt ga';
  }
  if(typeof MutationObserver==='function'){
    const changes=new MutationObserver(updateModeAvailability);
    changes.observe(app,{attributeFilter:['data-b1-route-stop']});
    if(walkGuide)changes.observe(walkGuide,{attributeFilter:['aria-disabled']});
  }
  updateModeAvailability();
  walk.addEventListener('click',()=>show(false));
  cut.addEventListener('click',()=>{if(!tourMoving())show(true);});
  axisButtons.forEach(b=>b.addEventListener('click',()=>direction(b.dataset.cutDirection)));
  layers.forEach(box=>box.addEventListener('change',()=>{
    const key=box.dataset.cutLayer;enabled[key]=box.checked;
    status.textContent=(box.checked?'Đã hiện ':'Đã ẩn ')+layerText[key]+'.';schedule();
  }));
  depth.addEventListener('input',updateDepth);
  el('cutaway-reset').addEventListener('click',()=>{
    depth.value=30;updateDepth();direction('length',false);
    for(const box of layers){box.checked=true;enabled[box.dataset.cutLayer]=true;}
    status.textContent='Đã đặt lại mặt cắt dọc và hiển thị tất cả các tầng.';
  });
  model.addEventListener('keydown',event=>{
    if (!['ArrowLeft','ArrowRight','Home'].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if(event.key==='Home') direction(opts.axis,false);
    else move(event.key==='ArrowLeft'?-.11:.11);
  });
  app.addEventListener('keydown',event=>{
    if(!panel.hidden&&event.key==='Escape'){event.preventDefault();event.stopPropagation();show(false);walk.focus({preventScroll:true});}
  });
  let drag;
  model.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,active:false};
  });
  model.addEventListener('pointermove',event=>{
    if(!drag||drag.id!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.active && (Math.abs(dx)<5||Math.abs(dx)<Math.abs(dy)))return;
    if(!drag.active){drag.active=true;model.setPointerCapture?.(drag.id);}
    drag.x=event.clientX;move(dx*.008);
  });
  const end=event=>{if(drag?.id===event.pointerId)drag=null;};
  for(const name of ['pointerup','pointercancel','lostpointercapture','pointerleave'])model.addEventListener(name,end);
  if (typeof model.createSVGPoint !== 'function') {
    model.setAttribute('hidden','');
    panel.querySelectorAll('.cutaway-tools button,.cutaway-tools input').forEach(control=>control.disabled=true);
    el('cutaway-unavailable').hidden=false;
  }
  bar.hidden=false;
})();

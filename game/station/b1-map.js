/* An orientation aid for the authored walkable floor, never a station plan.
   Derive footprints and live position from the actual scene, not a second
   layout or a guess at where the photographs were taken. */
(() => {
  'use strict';
  const ns='http://www.w3.org/2000/svg';
  function shape(tag,attrs={}){
    const element=document.createElementNS(ns,tag);
    for(const [name,value] of Object.entries(attrs))element.setAttribute(name,value);
    return element;
  }
  window.MetroStationB1Map=(details,svg)=>{
    if(!details||!svg)return null;
    let source,position,route,destination,project;
    let currentPath=null;
    let currentTarget=null;
    function build(zone){
      const walk=zone.walkRegions;
      if(!walk?.length||!zone.b1MapLandmarks||!zone.exitStops)return;
      const ends=walk.flatMap(r=>r.corners||[{x:r.minX,z:r.minZ},{x:r.maxX,z:r.maxZ}]);
      const x0=Math.min(...ends.map(p=>p.x)),x1=Math.max(...ends.map(p=>p.x));
      const z0=Math.min(...ends.map(p=>p.z)),z1=Math.max(...ends.map(p=>p.z));
      const scale=Math.min(312/(x1-x0),156/(z1-z0));
      project=({x,z})=>[180+(x-(x0+x1)*.5)*scale,99-(z-(z0+z1)*.5)*scale];
      const rect=(r,cls)=>{
        if(r.corners)return shape('polygon',{points:r.corners.map(c=>project(c).map(v=>v.toFixed(2)).join(',')).join(' '),class:cls});
        const [x,y]=project({x:r.minX,z:r.maxZ});
        return shape('rect',{x,y,width:(r.maxX-r.minX)*scale,height:(r.maxZ-r.minZ)*scale,class:cls});
      };
      const layers=document.createDocumentFragment();
      // Edge strokes underneath the full union, so branch mouths have no
      // visually sealed wall. The route is the real guide path, not a map line.
      for(const r of walk)layers.append(rect(r,'b1-map-edge'));
      for(const r of walk)layers.append(rect(r,'b1-map-floor'));
      if(zone.paidInterior)layers.append(rect(zone.paidInterior,'b1-map-paid'));
      route=shape('polyline',{class:'b1-map-path',fill:'none'});
      layers.append(route);
      const landmarks=[
        [zone.b1MapLandmarks.lotus,'Giếng trời',0,15],
        [zone.b1MapLandmarks.gates,'Cổng vé 1',38,-7],
        ...(zone.b1MapLandmarks.lift?[[zone.b1MapLandmarks.lift,'Thang máy',-42,-8]]:[]),
        ...(zone.b1MapLandmarks.b2Stairs?[[zone.b1MapLandmarks.b2Stairs,'Xuống B2',44,6]]:[]),
      ];
      for(const [p,label,dx,dy] of landmarks){
        const [x,y]=project(p);
        layers.append(shape('circle',{cx:x,cy:y,r:3,class:'b1-map-landmark'}));
        const text=shape('text',{x:x+dx,y:y+dy,class:'b1-map-label','text-anchor':'middle'});
        text.textContent=label;layers.append(text);
      }
      const exitRadius=7.8, minGap=exitRadius*2+3.4;
      const exits=Object.entries(zone.exitStops).map(([key,p])=>{
        const [ax,ay]=project(p);
        return {key,ax,ay,bx:ax,by:ay,side:ax>=180?1:-1};
      });
      // Fan clustered exit badges outward with short leader lines while
      // keeping anchor dots at the true projected branch stops.
      for(const side of [-1,1]){
        const onSide=exits.filter(e=>e.side===side);
        // An exit standing clear of the others keeps its badge on its own stop.
        const group=onSide.filter(e=>onSide.some(o=>o!==e&&Math.hypot(e.ax-o.ax,e.ay-o.ay)<minGap)).sort((a,b)=>a.ay-b.ay);
        if(!group.length)continue;
        const midY=group.reduce((s,e)=>s+e.ay,0)/group.length;
        const span=(group.length-1)*minGap;
        const topY=Math.max(exitRadius+5,Math.min(200-exitRadius-5-span,midY-span/2));
        const baseX=side>0?Math.min(360-exitRadius-5,Math.max(...group.map(e=>e.ax))+20):Math.max(exitRadius+5,Math.min(...group.map(e=>e.ax))-20);
        group.forEach((e,i)=>{e.bx=baseX;e.by=topY+i*minGap;});
      }
      for(const e of exits){
        if(Math.hypot(e.bx-e.ax,e.by-e.ay)>2){
          layers.append(shape('line',{x1:e.ax.toFixed(2),y1:e.ay.toFixed(2),x2:e.bx.toFixed(2),y2:e.by.toFixed(2),class:'b1-map-leader'}));
          layers.append(shape('circle',{cx:e.ax.toFixed(2),cy:e.ay.toFixed(2),r:2.6,class:'b1-map-exit-anchor'}));
        }
        layers.append(shape('circle',{cx:e.bx.toFixed(2),cy:e.by.toFixed(2),r:exitRadius,class:'b1-map-exit','data-exit-badge':e.key}));
        const text=shape('text',{x:e.bx.toFixed(2),y:e.by.toFixed(2),class:'b1-map-number','text-anchor':'middle','dominant-baseline':'central'});
        text.textContent=e.key;layers.append(text);
      }
      // The side cue drops below any exit badge that reaches into its line.
      const crowding=exits.filter(e=>e.bx-exitRadius<112);
      const cueY=crowding.some(e=>Math.abs(e.by-50)<exitRadius+10)?Math.max(...crowding.map(e=>e.by))+exitRadius+14:54;
      for(const [label,x,y,anchor] of [
        ['↑ Hướng Hàm Nghi (Đông)',180,12,'middle'],
        ['↓ Công viên 23/9 (Tây)',180,196,'middle'],
        ['← Chợ Bến Thành',8,cueY,'start'],
      ]){
        const cue=shape('text',{x,y,class:'b1-map-label','text-anchor':anchor,opacity:'.72'});
        cue.textContent=label;layers.append(cue);
      }
      destination=shape('circle',{r:10.5,class:'b1-map-destination',fill:'none'});
      position=shape('g',{class:'b1-map-position'});
      position.append(shape('circle',{r:6.2}),shape('path',{d:'M -3 -3 L 0 -10 L 3 -3 Z'}));
      layers.append(destination,position);
      svg.replaceChildren(layers);
      source=zone;
    }
    return {paint(zone,pose,{routePath,routeId,selectId,inspecting,fareTarget}){
      if(!zone.b1MapLandmarks||!zone.walkRegions?.length)return;
      details.hidden=false;
      if(!details.open)return;
      if(source!==zone)build(zone);
      if(!project||!position)return;
      const [x,y]=project(pose);
      position.setAttribute('transform',`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${(pose.yaw*180/Math.PI).toFixed(1)})`);
      details.dataset.position=inspecting?'paused':'live';
      if(routePath!==currentPath){
        currentPath=routePath;
        route.setAttribute('points',routePath?routePath.map(p=>project(p).map(v=>v.toFixed(2)).join(',')).join(' '):'');
      }
      const target=routePath?routePath.at(-1):fareTarget;
      const id=(routePath?routeId:selectId)+'|'+target?.x+'|'+target?.z;
      if(id!==currentTarget){
        currentTarget=id;
        destination.style.display=target?'':'none';
        if(target){
          const [tx,ty]=project(target);destination.setAttribute('cx',tx);destination.setAttribute('cy',ty);
        }
      }
    }};
  };
})();

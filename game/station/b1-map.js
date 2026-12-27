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
      const layout=zone.layout;
      if(!layout)return;
      const plan=ends.map(layout.toPlan);
      const u0=Math.min(...plan.map(p=>p.u)),u1=Math.max(...plan.map(p=>p.u));
      const v0=Math.min(...plan.map(p=>p.v)),v1=Math.max(...plan.map(p=>p.v));
      const scale=Math.min(310/(u1-u0),145/(v1-v0));
      project=p=>{
        const {u,v}=layout.toPlan(p);
        return [180+(u-(u0+u1)*.5)*scale,99+(v-(v0+v1)*.5)*scale];
      };
      const rect=(r,cls,extra={})=>{
        if(r.corners)return shape('polygon',{points:r.corners.map(c=>project(c).map(v=>v.toFixed(2)).join(',')).join(' '),class:cls,...extra});
        const [x,y]=project({x:r.minX,z:r.minZ}),[xx,yy]=project({x:r.maxX,z:r.maxZ});
        return shape('rect',{x,y,width:xx-x,height:yy-y,class:cls,...extra});
      };
      const midpoint=r=>({x:(r.minX+r.maxX)*.5,z:(r.minZ+r.maxZ)*.5});
      const layers=document.createDocumentFragment();
      // Edge strokes underneath the full union, so branch mouths have no
      // visually sealed wall. The route is the real guide path, not a map line.
      for(const r of walk)layers.append(rect(r,'b1-map-edge'));
      for(const r of walk)layers.append(rect(r,'b1-map-floor'));
      const {paid,office}=layout;
      const outline={corners:[
        {x:paid.minX,z:paid.minZ},{x:office.minX,z:paid.minZ},
        {x:office.minX,z:office.maxZ},{x:paid.maxX,z:office.maxZ},
        {x:paid.maxX,z:paid.maxZ},{x:paid.minX,z:paid.maxZ},
      ]};
      layers.append(rect(outline,'b1-map-paid'));
      const clip=shape('clipPath',{id:'b1-paid-outline'});
      clip.append(rect(outline,''));
      layers.append(clip);
      for(const key of ['clearHall','west','east','lift']){
        const area=layout[key];
        layers.append(rect(area,'b1-map-area '+key,{'data-b1-map-area':key,'clip-path':'url(#b1-paid-outline)'}));
      }
      layers.append(rect(layout.ev1.shaft,'b1-map-area lift',{'data-b1-map-area':'ev1'}));
      // The arrows label the direction of descent in the simulated space,
      // not a real sign or a route to follow through the opening.
      for(const key of ['west','east']){
        const pit=layout[key],{head,direction}=layout.flights[key];
        const length=pit.maxZ-pit.minZ;
        // Keep the small arrow clear of the landmark dot inside the short void.
        const [a,y]=project({x:midpoint(pit).x-1.18,z:head+direction*length*.18});
        const [b]=project({x:midpoint(pit).x,z:head+direction*length*.82});
        const tip=b-direction*3.2;
        layers.append(shape('path',{d:`M ${a} ${y} H ${b} M ${tip} ${y-2.6} L ${b} ${y} L ${tip} ${y+2.6}`,
          class:'b1-map-flight','data-b1-map-flight':key}));
      }
      const [lx,ly]=project(layout.lotus);
      layers.append(shape('circle',{cx:lx,cy:ly,r:layout.lotus.radius*scale,class:'b1-map-toplight'}));
      route=shape('polyline',{class:'b1-map-path',fill:'none'});
      layers.append(route);
      // Reserve separate lanes for the arrow and its landmark marker.
      const marker=pit=>({...midpoint(pit),x:midpoint(pit).x+1.18});
      const landmarks=[
        [layout.lotus,'Giếng trời',0,62,'lotus'],
        [layout.gate1,'Cổng vé 1',0,-29,'gate1'],
        [layout.gate2,'Cổng vé 2',62,-2,'gate2'],
        [marker(layout.west),'Ô ngắn',-7,17,'west'],
        [marker(layout.east),'Ô dài',0,26,'east'],
        [midpoint(layout.lift),'EV2',0,-9,'ev2'],
        [layout.ev1,'EV1',0,29,'ev1'],
      ];
      for(const [p,label,dx,dy,key] of landmarks){
        const [x,y]=project(p);
        layers.append(shape('circle',{cx:x,cy:y,r:2.7,class:'b1-map-landmark','data-b1-map-point':key}));
        if(key==='ev1'){
          // Preserve the door anchor even when the live position covers it.
          layers.append(shape('line',{x1:x,y1:y,x2:x,y2:y+15,stroke:'#b8d4d5'}),
            shape('circle',{cx:x,cy:y+15,r:2.7,class:'b1-map-landmark','data-b1-map-callout':key}));
        }
        const node=shape('text',{x:x+dx,y:y+dy,class:'b1-map-label','text-anchor':'middle','data-b1-map-landmark':key});
        if(key==='gate2'){
          // Leave the walkable east gallery clear for the live route and arrow.
          layers.append(shape('line',{x1:x+5,y1:y,x2:x+dx-18,y2:y,stroke:'#b8d4d5'}));
          for(const [text,offset] of [['Cổng ',0],['vé 2',12]]){
            const line=shape('tspan',{x:x+dx,dy:offset});
            line.textContent=text;node.append(line);
          }
        }else node.textContent=label;
        layers.append(node);
      }
      const exitRadius=7.8, minGap=exitRadius*2+3.4;
      const exits=Object.entries(zone.exitStops).map(([key,p])=>{
        const [ax,ay]=project(p);
        return {key,ax,ay,bx:ax,by:ay,side:ax>=180?1:-1};
      });
      // Keep the two arm labels off the route and clear of the live
      // position disc. Their leader dots remain at the indoor stops.
      for(const e of exits){
        if(e.key==='2'){e.bx=e.ax-22;e.by=e.ay-13;}
        if(e.key==='3'){e.bx=e.ax+22;e.by=e.ay-6;}
      }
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
      for(const [label,x,y,anchor] of [
        ['← Phía Cổng 1',10,194,'start'],
        ['Phía Cổng 2 →',350,194,'end'],
      ]){
        const cue=shape('text',{x,y,class:'b1-map-label','text-anchor':anchor,opacity:'.82'});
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
      position.setAttribute('transform',`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${((pose.yaw*180/Math.PI+90)%360).toFixed(1)})`);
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

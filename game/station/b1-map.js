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
      const x0=Math.min(...walk.map(r=>r.minX)),x1=Math.max(...walk.map(r=>r.maxX));
      const z0=Math.min(...walk.map(r=>r.minZ)),z1=Math.max(...walk.map(r=>r.maxZ));
      const scale=Math.min(312/(x1-x0),156/(z1-z0));
      project=({x,z})=>[180+(x-(x0+x1)*.5)*scale,99-(z-(z0+z1)*.5)*scale];
      const rect=(r,cls)=>{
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
      const labels=[
        [zone.b1MapLandmarks.lotus,'Giếng trời',0,15],
        [zone.b1MapLandmarks.gates,'Cổng vé',0,13],
        ...Object.entries(zone.exitStops).map(([key,p])=>[p,key,0,0]),
      ];
      for(const [p,label,dx,dy] of labels){
        const [x,y]=project(p);
        const number=/^[1236]$/.test(label);
        layers.append(shape('circle',{cx:x,cy:y,r:number?8.2:3,class:number?'b1-map-exit':'b1-map-landmark'}));
        const text=shape('text',{x:x+dx,y:y+dy,class:number?'b1-map-number':'b1-map-label',
          'text-anchor':'middle',...(number?{'dominant-baseline':'central'}:{})});
        text.textContent=label;layers.append(text);
      }
      destination=shape('circle',{r:10.5,class:'b1-map-destination',fill:'none'});
      position=shape('g',{class:'b1-map-position'});
      position.append(shape('circle',{r:6.2}),shape('path',{d:'M -3 -3 L 0 -10 L 3 -3 Z'}));
      layers.append(destination,position);
      svg.replaceChildren(layers);
      source=zone;
    }
    return {paint(zone,pose,{routePath,routeId,selectId,inspecting}){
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
      const id=routePath?routeId:selectId;
      if(id!==currentTarget){
        currentTarget=id;
        const target=id==='home'?zone.home:zone.exitStops[id]||zone.checkpoints?.find(point=>point.id===id)?.pose;
        destination.style.display=target?'':'none';
        if(target){
          const [tx,ty]=project(target);destination.setAttribute('cx',tx);destination.setAttribute('cy',ty);
        }
      }
    }};
  };
})();

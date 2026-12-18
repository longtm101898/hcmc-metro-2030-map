import { pointInPolygon, RIVER, riverCrossings } from './world.mjs';

const add = (a, b, t) => ({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
const len = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const clamp = (v,min,max) => Math.max(min,Math.min(max,v));

function soften(vertices) {
  const result = [vertices[0]];
  for (let i=1;i<vertices.length-1;i++) {
    const a=vertices[i-1], b=vertices[i], c=vertices[i+1];
    const radius=Math.min(15,len(a,b)*.31,len(b,c)*.31);
    if (radius < 1) continue;
    const s=add(b,a,radius/len(a,b)), e=add(b,c,radius/len(b,c));
    result.push(s);
    for(let j=1;j<=5;j++) {
      const t=j/5;
      result.push(add(add(s,b,t),add(b,e,t),t));
    }
  }
  result.push(vertices.at(-1));
  return result;
}
function elbows(a, b) {
  const d={x:b.x-a.x,y:b.y-a.y};
  const ux=Math.sign(d.x),uy=Math.sign(d.y),dx=Math.abs(d.x),dy=Math.abs(d.y),diag=Math.min(dx,dy);
  if(diag<1||Math.abs(dx-dy)<1) return [[a,b]];
  const first={x:a.x+ux*diag,y:a.y+uy*diag};
  const last={x:b.x-ux*diag,y:b.y-uy*diag};
  const middle={x:(first.x+last.x)/2,y:(first.y+last.y)/2};
  const horizontal=dx>=dy;
  const midpointDogleg=horizontal
    ? [a,{x:middle.x-ux*diag/2,y:a.y},{x:middle.x+ux*diag/2,y:b.y},b]
    : [a,{x:a.x,y:middle.y-uy*diag/2},{x:b.x,y:middle.y+uy*diag/2},b];
  return [midpointDogleg,[a,first,b],[a,last,b],[a,b]];
}
function wetRuns(points, toWorld) {
  const geo=points.map(toWorld);
  let wet=0;
  for(let i=1;i<geo.length;i++) {
    wet+=riverCrossings(geo[i-1],geo[i]);
    if(i>1&&pointInPolygon(geo[i-1],RIVER)) wet--;
  }
  return wet;
}
function offsetPath(path, offset) {
  return path.map((p,i) => {
    const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)];
    const d=len(a,b)||1;
    return {x:p.x-(b.y-a.y)/d*offset,y:p.y+(b.x-a.x)/d*offset};
  });
}
function compile(points) {
  const distances=[0];
  for(let i=1;i<points.length;i++) distances.push(distances.at(-1)+len(points[i-1],points[i]));
  return {points,distances,length:distances.at(-1)};
}
export function pointAt(track,t) {
  const distance=track.length*clamp(t,0,1);
  const i=track.distances.findIndex((d,index)=>index>0&&d>=distance);
  if(i<1) return track.points.at(-1);
  return add(track.points[i-1],track.points[i],(distance-track.distances[i-1])/(track.distances[i]-track.distances[i-1]||1));
}
// Exact sampled visual stroke is reused for train positions and pointer/insertion. If a designed
// bend would cross additional water, prefer the alternate orientation or a modeled direct span.
function clearOf(path, obstacles, clearance) {
  return obstacles.every(q=>path.slice(1).every((b,i)=>{
    const a=path[i],vx=b.x-a.x,vy=b.y-a.y;
    const t=clamp(((q.x-a.x)*vx+(q.y-a.y)*vy)/(vx*vx+vy*vy||1),0,1);
    return len(q,add(a,b,t))>=clearance;
  }));
}
export function layoutTracks(a,b,offsets,toWorld,wetCount,obstacles=[],clearance=0) {
  const variants=elbows(a,b).map(soften);
  let fallback=null;
  // A whole shared segment selects one centerline, never different elbows on neighboring tracks.
  for(const scale of offsets.some(Boolean)?[1,.8,.6,.35,.18,.07]:[1]){
    for(const bias of offsets.length>1?[0,2.5,-2.5,5,-5,7,-7]:[0]){
      for(const path of variants){
        const family=offsets.map(offset=>offsetPath(path,offset*scale+bias));
        if(family.some(track=>wetRuns(track,toWorld)!==wetCount))continue;
        fallback??=family;
        if(family.every(track=>clearOf(track,obstacles,clearance)))return family.map(compile);
      }
    }
  }
  const straight=variants.find(path=>wetRuns(path,toWorld)===wetCount)||[a,b];
  return (fallback||offsets.map(()=>straight)).map(compile);
}
export function layoutTrack(a,b,offset,toWorld,wetCount,obstacles=[],clearance=0){
  return layoutTracks(a,b,[offset],toWorld,wetCount,obstacles,clearance)[0];
}

/* An authored, non-metric layout shared by the B1 scene, plan and section.
   UTH B1F supports the order and relative length of the two voids, not
   measured positions, a compass bearing, or wayfinding. The opposed heads
   and larger clear hall model visitor feedback, not an as-built survey. */
(() => {
  'use strict';
  const box=(minX,maxX,minZ,maxZ)=>Object.freeze({minX,maxX,minZ,maxZ});
  const hall=box(-18.7,16.9,-31.2,42.5);
  const paid=box(-12.65,12.65,-10.11,30.0);
  const short=4.8, long=2.2*short, hallSpan=15.76, eastEnd=25.92;
  const east=box(-10.48,-2.53,eastEnd-long,eastEnd);
  const west=box(east.minX,east.maxX,east.minZ-hallSpan-short,east.minZ-hallSpan);
  const clearHall=box(paid.minX,paid.maxX,west.maxZ,east.minZ);
  const lotus=Object.freeze({x:0,z:(clearHall.minZ+clearHall.maxZ)*.5,radius:7.08});
  const liftX=(east.minX+east.maxX)*.5;
  const lift=box(liftX-1.08,liftX+1.08,east.minZ-.83,east.minZ+.72);
  const liftApron=box(east.minX,east.maxX,lift.minZ-2.33,east.minZ);
  const flight=(pit,direction,run,landing)=>{
    // Local positive Z runs down the flight. In world coordinates, the
    // two visitors at the outer heads descend in opposing directions.
    const risers=29,lead=.12,head=direction>0?pit.minZ:pit.maxZ;
    const foot=head+direction*(lead+risers*run+landing);
    return Object.freeze({direction,head,foot,run,landing,risers,lead});
  };
  const flights=Object.freeze({west:flight(west,1,.245,.90),east:flight(east,-1,.204,.68)});
  const feet=Object.freeze({west:flights.west.foot,east:flights.east.foot});
  window.MetroStationB1Layout=Object.freeze({
    hall,paid,clearHall,lotus,west,east,lift,liftApron,flights,feet,platformY:-4.67,
    gate1:Object.freeze({x:paid.minX,z:10.2}),
    gate2:Object.freeze({x:0,z:paid.maxZ}),
    // The plan and section read the same opening order left to right.
    toPlan:({x,z})=>({u:z,v:x}),
  });
})();

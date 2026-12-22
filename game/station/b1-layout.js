/* An authored, non-metric layout shared by the B1 scene, plan and section.
   UTH B1F supports the order and relative length of the two voids, not
   measured positions, a compass bearing, or wayfinding. */
(() => {
  'use strict';
  const box=(minX,maxX,minZ,maxZ)=>Object.freeze({minX,maxX,minZ,maxZ});
  const hall=box(-17.7,15.2,-31.2,42.5);
  const paid=box(-11.75,11.75,-7.41,26.5);
  const short=4.8, span=2.2*short, eastHead=22.42;
  const east=box(-10.48,-2.53,eastHead-span,eastHead);
  const west=box(east.minX,east.maxX,east.minZ-span-short,east.minZ-span);
  const clearHall=box(paid.minX,paid.maxX,west.maxZ,east.minZ);
  const lotus=Object.freeze({x:0,z:(clearHall.minZ+clearHall.maxZ)*.5,radius:7.08});
  const liftX=(east.minX+east.maxX)*.5;
  const lift=box(liftX-1.08,liftX+1.08,east.minZ-.83,east.minZ+.72);
  const liftApron=box(east.minX,east.maxX,lift.minZ-2.33,east.minZ);
  const flight=(pit,run,landing)=>{
    const risers=29,lead=.12;
    return Object.freeze({run,landing,risers,lead,foot:pit.maxZ-lead-risers*run-landing});
  };
  const flights=Object.freeze({west:flight(west,.245,.90),east:flight(east,.204,.68)});
  const feet=Object.freeze({west:flights.west.foot,east:flights.east.foot});
  window.MetroStationB1Layout=Object.freeze({
    hall,paid,clearHall,lotus,west,east,lift,liftApron,flights,feet,platformY:-4.67,
    gate1:Object.freeze({x:paid.minX,z:10.2}),
    gate2:Object.freeze({x:0,z:paid.maxZ}),
    // The plan and section read the same opening order left to right.
    toPlan:({x,z})=>({u:z,v:x}),
  });
})();

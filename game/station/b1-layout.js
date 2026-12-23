/* An authored, non-metric layout shared by the B1 scene, plan and section.
   MetroVN/UTH B1F, B2F and its 3D model support the two voids and the
   direction of their flights. The plan ratios are approximate:
   no measured positions, compass bearing or official wayfinding. */
(() => {
  'use strict';
  const box=(minX,maxX,minZ,maxZ)=>Object.freeze({minX,maxX,minZ,maxZ});
  // B1F, projected onto the long axis: 225 / 497 / 500 pixels,
  // 255 across both wells. Retain the clear span around the lotus.
  const hallSpan=15.76, unit=hallSpan/497, short=225*unit, long=500*unit;
  const westHead=-.40, eastRim=westHead+hallSpan;
  const east=box(-10.48,-2.53,eastRim,eastRim+long);
  const west=box(east.minX,east.maxX,westHead-short,westHead);
  const paid=box(-12.65,12.65,-10.11,east.maxZ+284*unit);
  const hall=box(-18.7,16.9,-31.2,paid.maxZ+12.5);
  const office=box(west.maxX+1.08,paid.maxX,paid.minZ,west.maxZ+.18);
  const clearHall=box(paid.minX,paid.maxX,west.maxZ,east.minZ);
  const lotus=Object.freeze({x:-2.0,z:(clearHall.minZ+clearHall.maxZ)*.5,radius:7.55});
  const liftX=(east.minX+east.maxX)*.5;
  // On the B1F zoning plan and Nikken #05/#132, the glazed EV2 shaft projects
  // into the west end of the long opening with only its west door frame flush on B1.
  const lift=box(liftX-.81,liftX+.81,east.minZ-.22,east.minZ+1.14);
  const liftApron=box(east.minX,east.maxX,lift.minZ-2.33,east.minZ);
  const flight=(pit,direction,run,landing)=>{
    // Local positive Z runs down each flight. The short head opens onto
    // the lotus hall; the long head is on the far side of its void.
    const risers=29,landingIndex=14,lead=.12,head=direction>0?pit.minZ:pit.maxZ;
    const foot=head+direction*(lead+risers*run+landing);
    return Object.freeze({direction,head,foot,run,landing,landingIndex,risers,lead});
  };
  const flights=Object.freeze({west:flight(west,-1,.206,.58),east:flight(east,-1,.192,.52)});
  const feet=Object.freeze({west:flights.west.foot,east:flights.east.foot});
  // Keep both rows inside the void, clear of the glass and bowed soffit.
  const columns=Object.freeze({offset:3.12,radius:.38,
    rows:Object.freeze([(lift.maxZ+feet.east)*.5,feet.east-2.54])});
  const beamZ=feet.east-1.90;
  window.MetroStationB1Layout=Object.freeze({
    hall,paid,office,clearHall,columns,beamZ,lotus,west,east,lift,liftApron,flights,feet,platformY:-4.67,
    gate1:Object.freeze({x:paid.minX,z:lotus.z}),
    gate2:Object.freeze({x:0,z:paid.maxZ}),
    // The plan and section read the same opening order left to right.
    toPlan:({x,z})=>({u:z,v:x}),
  });
})();

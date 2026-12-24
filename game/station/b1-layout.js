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
  // B1F, above grid 20. One public opening beyond Gate 2. In this frame
  // t increases to the right on the plan, d measures depth from the hall.
  // Dimensions are illustrative. For each arm the same affine frame maps
  // its walls, SVG footprint, route nodes and collision boundaries.
  function eastPassage(){
    const center=paid.maxZ+7.1, half=2.6, depth=6.6, elbow=10.6, radius=1.8;
    const at=(t,d)=>({x:hall.minX-d,z:center+t});
    const rect=(l,r,a,b)=>box(hall.minX-b,hall.minX-a,center+l,center+r);
    function arm(number,origin,across,forward,width,length,limit,stop){
      const [u,v]=across,[s,c]=forward,det=u*c-s*v;
      const point=(t,d)=>at(origin[0]+u*t+s*d,origin[1]+v*t+c*d);
      const local=p=>{
        const t=p.z-center-origin[0],d=hall.minX-p.x-origin[1];
        return {x:(c*t-s*d)/det,z:(u*d-v*t)/det};
      };
      const yaw=Math.atan2(-c,s),signYaw=Math.atan2(-u,-v);
      const region=(l,r,a,b)=>({
        minX:l,maxX:r,minZ:a,maxZ:b,local,
        axis:{x:Math.sin(yaw),z:Math.cos(yaw)},
        corners:[point(l,a),point(r,a),point(r,b),point(l,b)]
      });
      const w=width/2-.2;
      // Keep the projecting directory pier outside the walkable strip.
      const regions=number===2?[region(-w,w,-.35,5.98),
        region(-1.02,w,5.8,6.98),region(-w,w,6.8,limit)]
        :[region(-w,w,-.42,limit)];
      return {number,point,local,yaw,signYaw,width,length,regions,
        stop:{...point(0,stop),y:1.64,yaw,pitch:.022,fov:1.03,horizontalFov:1.39,centerY:.50}};
    }
    // The two corners of the inclined opening are (-2.6,3.4) and (-.2,6.6).
    const two=arm(2,[-1.4,5],[.6,.8],[-.8,.6],4,16.9,11.45,3.45);
    two.flight={foot:11.95,top:two.length-.064-.64,rise:2.31};
    const three=arm(3,[elbow,depth],[1,0],[.18,1],2*radius,10,6.75,4.12);
    const trunk=rect(-half+.2,half-.2,-.34,depth-.2);
    // B1F: the connector is roughly 28% of the common opening.
    // The full-width turning bay and the centre lines stay in place.
    const linkHalf=.75,axisD=depth-radius,inner=elbow-radius;
    const link=rect(half-.42,inner+.42,axisD-linkHalf+.2,axisD+linkHalf-.2);
    const bend=rect(inner+.2,elbow+radius-.2,depth-2*radius+.2,depth-.2);
    const regions=[trunk,link,bend,...two.regions,...three.regions];
    const nodes=[at(0,-.7),at(0,.45),at(0,axisD),two.point(0,.45),
      two.point(-.8,5.7),two.point(-.8,7.1),at(half-.3,axisD),
      at(inner+.3,axisD),at(elbow,axisD),three.point(0,.55),three.point(0,6)];
    const branchAt=p=>{
      const a=two.local(p);
      if(a.z>.08&&a.z<=two.length&&Math.abs(a.x)<two.width/2)return 2;
      if(p.z>center+half&&p.x<=bend.maxX)return 3;
      return null;
    };
    const inCommon=p=>p.x<hall.minX&&p.x>=hall.minX-depth&&
      Math.abs(p.z-center)<=half&&!branchAt(p);
    function inward(p){
      if(branchAt(p)===2){
        // Rejoin the clear strip first when standing beside the stair.
        const t=two.local(p).x;
        if(Math.abs(t)>1)return two.yaw+Math.sign(t)*Math.PI/2;
        return two.yaw+Math.PI;
      }
      if(p.z<=trunk.maxZ)return Math.PI/2;
      if(p.x<=hall.minX-depth)return three.yaw+Math.PI;
      // Line up with the narrow opening before turning across the bay.
      if(p.z>center+inner&&(p.x<link.minX||p.x>link.maxX))
        return p.x<link.minX?Math.PI/2:-Math.PI/2;
      return Math.PI;
    }
    const maxZ=Math.max(...regions.flatMap(r=>r.corners?.map(p=>p.z)??[r.maxZ]));
    return {center,half,depth,elbow,radius,linkHalf,axisD,at,two,three,regions,nodes,
      branchAt,inCommon,inward,maxZ};
  }
  window.MetroStationB1Layout=Object.freeze({
    eastPassage:eastPassage(),hall,paid,office,clearHall,columns,beamZ,lotus,west,east,lift,liftApron,flights,feet,platformY:-4.67,
    gate1:Object.freeze({x:paid.minX,z:lotus.z}),
    gate2:Object.freeze({x:0,z:paid.maxZ}),
    // The plan and section read the same opening order left to right.
    toPlan:({x,z})=>({u:z,v:x}),
  });
})();

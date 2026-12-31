/* An authored, non-metric layout shared by the B1 scene, plan and section.
   MetroVN/UTH B1F, B2F and its 3D model support the two voids and the
   direction of their flights. The plan ratios are approximate:
   no measured positions, compass bearing or official wayfinding. */
(() => {
  'use strict';
  const box=(minX,maxX,minZ,maxZ)=>Object.freeze({minX,maxX,minZ,maxZ});
  // Preserve the B1F west well, lotus span, EV2 rim and Gate 2 chainage.
  // The original 500 px long well compressed the lower landing. Extend
  // only its stair end using B2F ratios, retaining the same tread profile.
  const hallSpan=15.76, unit=hallSpan/497, short=225*unit;
  const westHead=-.40, eastRim=westHead+hallSpan;
  // Width between platform screens in model units. The B2F island is
  // ~212 px across; measured along its axis from the stair-facing lift
  // wall, the two feet are ~223 and ~252 px away respectively.
  const island=Object.freeze({left:-5.36,right:5.04});
  const width=island.right-island.left, liftFace=eastRim+1.14;
  const fixedFoot=liftFace+1.19*width, escalatorFoot=liftFace+1.05*width;
  const risers=29,landingIndex=14,lead=.12;
  // Transverse spans relative to the well centre, in platform coordinates.
  // B2F long bank: fixed flight ~51/212 and full bank ~108/212 of the island.
  const bank=(fixed,inner,outer)=>Object.freeze({
    fixed:Object.freeze(fixed),lanes:Object.freeze([Object.freeze(inner),Object.freeze(outer)]),
    railReach:.49,
  });
  const flight=(head,run,landing,bank,escalatorFoot)=>{
    const direction=-1,foot=head+direction*(lead+risers*run+landing);
    return Object.freeze({direction,head,foot,run,landing,landingIndex,risers,lead,bank,
      escalatorFoot:escalatorFoot??foot});
  };
  const run=.192,landing=.52;
  const flights=Object.freeze({
    west:flight(westHead,.206,.58,bank([-.465,2.795],[-1.865,-.605],[-3.335,-2.045])),
    east:flight(fixedFoot+lead+risers*run+landing,run,landing,
      bank([.15,2.65],[-1.23,.01],[-2.65,-1.41]),escalatorFoot),
  });
  const feet=Object.freeze({west:flights.west.foot,east:flights.east.foot});
  const east=box(-10.48,-2.53,eastRim,flights.east.head);
  const west=box(east.minX,east.maxX,westHead-short,westHead);
  const paid=box(-12.65,12.65,-10.11,eastRim+(500+284)*unit);
  const hall=box(-18.7,16.9,-31.2,paid.maxZ+12.5);
  // B1F along the west bay: end wall → EV1 door → pier → nearest
  // bottom riser of Exit 1, about 0 : 127 : 203 : 258–271 on plan.
  // The door faces -X. The depth behind the wall is illustrative.
  // Expand the bay about the threshold. Door, pier and riser stay fixed.
  const doorZ=-37.15,doorX=-6.90,bayScale=1.04;
  const ev1=Object.freeze({
    x:doorX,z:doorZ,pierZ:doorZ+1.58,callZ:doorZ-.815,
    bayScale,wallZ:doorZ-2.65*bayScale,returnZ:doorZ+2.55*bayScale,
    shaft:box(doorX,doorX+2.55,doorZ-1.15,doorZ+1.15),
  });
  const office=box(west.maxX+1.08,paid.maxX,paid.minZ,west.maxZ+.18);
  const clearHall=box(paid.minX,paid.maxX,west.maxZ,east.minZ);
  const lotus=Object.freeze({x:-2.0,z:(clearHall.minZ+clearHall.maxZ)*.5,radius:7.55});
  const liftX=(east.minX+east.maxX)*.5;
  // B2F shaft envelope. Extend towards the short well so both flight
  // offsets remain measured from the same stair-facing glass.
  const lift=box(liftX-1.30,liftX+1.30,liftFace-3.00,liftFace);
  const liftApron=box(east.minX,east.maxX,lift.minZ-2.33,east.minZ);
  // Grid 16 is shared. Grid 17 is staggered on the two sides of
  // the void (1F, 1E). Offsets are relative to the lift centreline.
  const bay=(side,pitch)=>Object.freeze({side,near:liftFace+.18*width,
    far:liftFace+(.18+pitch)*width});
  const offset=2.84, bays=Object.freeze([bay(-1,.67),bay(1,.44)]);
  // Grid 18 is staggered by ~48 px on B2F. Set the centres slightly
  // outboard of grids 16–17 to clear the rails and the column bases.
  const rows=bays.flatMap(({side,near,far})=>[
    [side*offset,near],[side*offset,far],
    [side*3.12,liftFace+width*(side<0?342:294)/212],
  ]);
  const columns=Object.freeze({offset,radius:.38,bays,rows:Object.freeze(rows.map(Object.freeze))});
  const beamZ=escalatorFoot-.68;
  // B1F, above grid 20. One public opening beyond Gate 2. In this frame
  // t increases to the right on the plan, d measures depth from the hall.
  // Dimensions are illustrative. For each arm the same affine frame maps
  // its walls, SVG footprint, route nodes and collision boundaries.
  function eastPassage(){
    // B1F, straight distances from the midpoint of the 112 px doorway:
    // ~339 px to the Exit 3 bend, ~292 px to the centre of Exit 2's first
    // riser. Project the bend onto the door normal (~37 px), keeping
    // the approved radial distance and both branch headings unchanged.
    const center=paid.maxZ+7.1, half=2.6, depth=6.6, radius=.985;
    const axisD=2*half*37/112,linkHalf=.75;
    // The link stays narrow up to the last 21 plan pixels. Only the
    // outside of the turn has a shallow recess for overrun recovery.
    const bendStart=axisD-.93,bendEnd=axisD+linkHalf,threeOrigin=axisD+1.5;
    // Original bend coordinates in door space. Keep the exact length
    // instead of scaling the rounded 339 px a second time.
    const turnDistance=Math.hypot(15,4.8);
    const elbow=Math.sqrt(turnDistance**2-axisD**2);
    const at=(t,d)=>({x:hall.minX-d,z:center+t});
    const rect=(l,r,a,b)=>box(hall.minX-b,hall.minX-a,center+l,center+r);
    function arm(number,origin,across,forward,landing,length,limit,stop,approach){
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
      // Widths are measured between finishes. Inset the centre of the
      // walker by .20 and open the landing only after the wall returns.
      const clear=approach.width/2-.2;
      const behindPier=number===2?landing.pierBack+.2:null;
      const regions=[region(-clear,clear,-.42,number===2?landing.pierDepth-.2:limit)];
      if(number===2){
        // Keep the original shared hall diagonal independent of the landing.
        regions.push(region(-1.8,1.8,-2.15,-.2),
          region(landing.pierEdge+.2,clear,landing.pierDepth-.3,behindPier+.1),
          region(landing.left+.2,landing.right-.2,behindPier,limit));
      }
      // Exit 3's recesses are scenery. The walkable strip stays continuous
      // through the last step, without side pockets behind the wall returns.
      const entry=point(0,number===2?behindPier+.15:limit-.75);
      function returnYaw(p){
        const {x:t,z:d}=local(p);
        // Aim in world coordinates so either side turns towards the centre.
        // Behind the projecting pier we must clear it before turning again.
        const aroundPier=number===2&&t<landing.pierEdge+.2&&d>=behindPier;
        if(d<=.5||(!aroundPier&&Math.abs(t)<=clear*.8))return yaw+Math.PI;
        const next=aroundPier?point(landing.guide,behindPier):point(0,0);
        return Math.atan2(next.x-p.x,next.z-p.z);
      }
      return {number,point,local,yaw,signYaw,width:landing.right-landing.left,landing,length,approach,regions,entry,returnYaw,
        stop:{...point(0,stop),y:1.64,yaw,pitch:.022,fov:1.03,horizontalFov:1.39,centerY:.50}};
    }
    // From the first tread, B1F spans about 130 px, including a
    // 24 px landing. Keep the decorative steps beyond the walking limit.
    const scale=2*half/112,foot=9.1,top=foot+130*scale,halfLanding=12*scale;
    // B1F inner lines: 53 and 30 px against a 112 px shared opening.
    // A shallow recess on the left holds the Exit 2 directory and stair.
    const pierBack=6.60;
    const two=arm(2,[-1.4,5],[.6,.8],[-.8,.6],
      {left:-1.63,right:1.225,pierEdge:-.48,pierDepth:6.26,pierBack,guide:-.21},
      top+.64+.064,foot-.5,3.45,{width:2.45,end:pierBack});
    // B1F shows two groups of steps. Only the approach is walkable.
    const middle=(foot+top)/2;
    two.flight={foot,top,rise:2.31,stepsPerFlight:12,landingStart:middle-halfLanding,landingEnd:middle+halfLanding};
    // The B1F run continues behind the directory. Only extend the
    // backdrop to the first stair line (~384 px from the turn).
    const skew=.18,run=384*scale;
    const scenicEnd=(Math.sqrt(run**2*(1+skew**2)-((threeOrigin-axisD)*skew)**2)
      -(threeOrigin-axisD))/(1+skew**2);
    // The cross axis is oblique. Keep the return beyond the entire
    // perpendicular section through the last walkable centre point.
    const limit=6.75,stretch=Math.hypot(1,skew),width=1.4;
    const three=arm(3,[elbow,threeOrigin],[1,0],[skew,1],
      {left:-1.10,right:1.46,posterDepth:9.936,reveal:-.20},scenicEnd,limit,4.12,
      {width:width*stretch,end:limit+width*.5*skew/stretch});
    // Split at the ends of the inset diagonal. One bounding box would
    // allow the player through both return walls at the mouth of Exit 2.
    const inset=two.regions[1].maxX;
    const mouth=rect(-half+.2,half-.2,-.34,hall.minX-two.point(-inset,-.2).x);
    const trunk=rect(two.point(inset,-.2).z-center,half-.2,3.2,depth-.2);
    // B1F: the connector is roughly 28% of the common opening.
    const inner=elbow-radius;
    const linkEntry=mouth.maxZ;
    const link=rect(half-.42,inner+.42,axisD-linkHalf+.2,axisD+linkHalf-.2);
    const bend=rect(inner+.2,elbow+radius-.2,bendStart+.2,bendEnd-.2);
    // Join the square turn to the original inclined axis without
    // widening the connector in front of its inner jamb.
    const neck=rect(elbow-three.regions[0].maxX,elbow+three.regions[0].maxX,
      bendEnd-.2,threeOrigin+.1);
    const regions=[mouth,trunk,link,bend,neck,...two.regions,...three.regions];
    const nodes=[at(0,-.7),at(0,.45),at(0,axisD),at(0,4.8),two.point(0,.45),two.entry,
      two.point(two.landing.guide,5.7),two.point(two.landing.guide,7.1),
      at(half-.3,axisD),at(inner+.3,axisD),at(elbow,axisD),three.point(0,.55),three.entry];
    const branchAt=p=>{
      const a=two.local(p);
      if(a.z>.08&&a.z<=two.length&&a.x>two.landing.left&&a.x<two.landing.right)return 2;
      if(p.z>center+half&&p.x<=bend.maxX)return 3;
      return null;
    };
    const inCommon=p=>p.x<hall.minX&&p.x>=hall.minX-depth&&
      Math.abs(p.z-center)<=half&&!branchAt(p);
    function inward(p){
      if(branchAt(p)===2)return two.returnYaw(p);
      if(p.z<=trunk.maxZ)return Math.PI/2;
      if(p.x<=hall.minX-threeOrigin)return three.returnYaw(p);
      // Line up with the narrow opening before turning across the bay.
      if(p.z>center+inner&&(p.x<link.minX||p.x>link.maxX))
        return p.x<link.minX?Math.PI/2:-Math.PI/2;
      return Math.PI;
    }
    const maxZ=Math.max(...regions.flatMap(r=>r.corners?.map(p=>p.z)??[r.maxZ]));
    return {center,half,depth,elbow,radius,bendStart,bendEnd,threeOrigin,linkHalf,axisD,linkEntry,link,bend,neck,at,two,three,regions,nodes,
      branchAt,inCommon,inward,maxZ};
  }
  window.MetroStationB1Layout=Object.freeze({
    eastPassage:eastPassage(),hall,ev1,paid,office,clearHall,island,columns,beamZ,lotus,west,east,lift,liftApron,flights,feet,platformY:-4.67,
    gate1:Object.freeze({x:paid.minX,z:lotus.z}),
    gate2:Object.freeze({x:0,z:paid.maxZ}),
    // The plan and section read the same opening order left to right.
    toPlan:({x,z})=>({u:z,v:x}),
  });
})();

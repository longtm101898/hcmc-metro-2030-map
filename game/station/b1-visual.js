/* Original B1 surface details, not navigation geometry.
   The West approach uses the slatted-to-smooth canopy transition visible
   at Gate 1 in Thanh Niên (December 2024) and UTH MetroVN service photos.
   Fixture positions are illustrative, with no reproduction of source pixels. */
(() => {
  'use strict';

  window.MetroStationB1Visual = ({g, poly, plate, facade, low, left, right, near, cz, R, boundaryZ, gateLineX, gateFrame, faceGate, infoBack}) => {
    const z0 = near + .07;
    // Stop at the open edge and before the simulated gate boundary. None of
    // the cooler, low public soffit overlaps the lotus aperture.
    const z1 = Math.min(boundaryZ - .12, cz - R - .30);
    if (z1 - z0 > 2) {
      const ceiling = low - .067;
      const insetLeft = Math.max(left + .22, -11.1);
      const insetRight = Math.min(right - .22, 9.1);
      // Keep the slatted arrival distinct from the smooth gate-front
      // ceiling band. The projected boundary, not fixture counts, is the cue.
      const band = Math.min(2.85, (z1 - z0) * .26);
      const transition = z1 - band;
      // Room-wide ceiling plates carry cpuLayer so the painter-ordered
      // fallback draws them before any sign hanging below them.
      plate(g, left + .018, z0, right - .018, z1, ceiling + .012, '#dfe2df', 2, {cpuLayer: -.5});
      for (let z = z0, i = 0; z < transition - .12; z += 2.38, i++) {
        const end = Math.min(z + 2.38, transition);
        plate(g, insetLeft, z + .028, insetRight, end - .028, ceiling,
          ['#d7dad7', '#dddfda', '#daddd8'][i % 3], 2, {cpuLayer: -.4});
        if (end - z < .55) continue;
        for (let rib = z + .18; rib < end - .17; rib += .142) {
          if (rib >= end - .38 && rib <= end - .21 && i % 2 === 0) continue;
          plate(g, insetLeft + .03, rib, insetRight - .03, rib + .015,
            ceiling - .002, '#aeb5b1', 2, {cpuLayer: -.39});
        }
        if (i % 2 === 0) for (const [a,b] of [[-9.8,-6.45],[-3.7,.12],[2.7,5.2]]) {
          if (a < insetLeft || b > insetRight) continue;
          plate(g, a - .10, end - .371, b + .10, end - .218, ceiling - .007, '#5d6669', 3, {cpuLayer: -.38});
          plate(g, a, end - .346, b, end - .248, ceiling - .011, '#f3f7f7', 5, {cpuLayer: -.37});
        }
      }
      const flat = ceiling - .052;
      plate(g, left + .03, transition + .012, right - .03, z1, flat, '#e8e8e3', 2, {cpuLayer: -.4});
      plate(g, left + .03, transition + .012, right - .03, transition + .054, flat - .004, '#adafab', 2);
      facade(g, left + .03, flat, right - .03, ceiling + .011, transition + .012, '#d5d9d4', 2);
      // Shallow recessed round diffusers, distinct from the entry slots.
      const disc = (x,z,r,y,tint,mat) => poly(g, Array.from({length:16}, (_,i) => {
        const a = i * Math.PI / 8;
        return [x + r * Math.cos(a), y, z + r * Math.sin(a)];
      }), tint, mat);
      for (const [i,x] of [-12.25,-8.5,-4.1,.25,4.5,8.75,12.4].entries()) {
        if (x < left + .3 || x > right - .3) continue;
        const z = transition + band * (i % 2 === 0 ? .49 : .61);
        disc(x, z, .157, flat - .006, '#aab0ab', 3);
        disc(x, z, .123, flat - .011, '#fbfbf3', 5);
      }
      // Leave the neutral tiled gate apron intact. The strongly striped
      // floor in UTH's wall-side photograph is a local condition, not
      // evidence for striping across this approach or its tactile branch.
    }
    // North public corridor (#138, #246, #411). Short bays of aluminium
    // slats span the aisle, with recessed light strips and a smooth return
    // over Gate 1. The west hall treatment above is a different ceiling.
    const soffit=low-.13, end=gateLineX+.51, start=left+.12;
    const strip=(a,b,c,d,y,color,mat,layer)=>plate(g,a,b,c,d,y,color,mat,{cpuLayer:layer});
    for(let z=cz-14.4;z<cz+7;z+=2.4){
      strip(start,z,end,z+2.4,soffit+.018,'#454c50',2,-.40);
      for(let k=0;k<15;k++){
        const a=z+.16+k*.149;
        strip(start,a,end,a+.129,soffit,k%2?'#d6d7d2':'#e2e1dc',2,-.38);
      }
      for(let x=start+.35;x<end-.9;x+=1.96){
        strip(x,z+.018,x+1.48,z+.133,soffit-.006,'#f7fcff',5,-.36);
      }
    }
    strip(end,cz-4.8,end+1.25,cz+4.8,soffit-.015,'#d6d8d5',2,-.35);
    for(let i=-3;i<=3;i++){
      const z=cz+i*1.4;
      strip(end,z,end+1.25,z+.015,soffit-.022,'#727777',3,-.34);
      strip(end+.42,z+.62,end+.56,z+.76,soffit-.029,'#fffdf4',5,-.33);
    }

    // The verified paid-side view has an information frontage across the
    // gates from the fare adjustment service. Use a shallow, opaque glazed
    // insert on the back of the information bay, not another doorway or room.
    if (facade && g.sign) (gateFrame || (draw => draw()))(() => {
      const {x0=-9.68, x1=-7.38, z=boundaryZ+.343} = infoBack || {};
      facade(g,x0,.095,x1,2.66,z,'#bfc7c6',3);
      facade(g,x0+.069,.17,x1-.069,2.54,z+.006,'#8e9c9e',3);
      facade(g,x0+.105,.26,x1-.105,2.49,z+.011,'#718285',2);
      facade(g,x0+.118,.31,x1-.118,2.44,z+.014,'#8f9fa0',2);
      facade(g,x0+.14,.48,x1-.14,1.92,z+.019,'#697e82',2);
      facade(g,x0+.141,1.94,x1-.14,2.14,z+.023,'#9aafb0',3);
      for(const x of [x0+.11,x0+.94,x0+1.64,x1-.14])
        facade(g,x,.275,x+.044,2.49,z+.029,'#c4cbca',3);
      g.sign((x0+x1)/2,2.72,z+.048,'Thông tin',.16,{bg:'#173968',color:'#f4f3ed',
        secondary:'Information',width:1.38,height:.28,yaw:Math.PI,frontOnly:true,maxPx:18});
    });

    // The clock collider (±1.40 by ±.48, turned with the clock) still bounds
    // this wider but shallow oval pedestal. Its cream/navy geometric edge is
    // original artwork. Do not move or add the clock itself here.
    const tau = Math.PI * 2, pedestal = g.out.faces.length;
    const ring = (i,x,z,y) => [x * Math.cos(i * tau / 24),y,cz + z * Math.sin(i * tau / 24)];
    const shell = (lower,upper,tones) => {
      for(let i=0;i<24;i++) {
        poly(g,[ring(i,...lower),ring(i+1,...lower),ring(i+1,...upper),ring(i,...upper)],tones[i % tones.length],2);
      }
    };
    shell([.90,.427,.007],[.90,.427,.087],['#386888','#3e708b','#426e89']);
    shell([.90,.428,.087],[.90,.428,.752],['#3c6688','#537996','#456d8b']);
    shell([.90,.429,.752],[.93,.44,.82],['#4d7897','#476c8b','#537f9b']);
    shell([.93,.44,.82],[.91,.426,.86],['#bcced3','#a0b9ca','#b2c6d0']);
    poly(g,Array.from({length:24},(_,i)=>ring(i,.91,.426,.862)),'#e9e8db',2);
    for(const side of [-1,1]) {
      // Small inlays sit on a curved shell. Compensate for the depth
      // average of its wider facets only in the Canvas painter.
      const p=(x,y,depth=.014)=>[x,y,cz+side*(depth+.429*Math.sqrt(1-(x/.90)**2))];
      const halfHeight=x=>.142+.141*Math.sqrt(1-Math.pow(Math.max(0,Math.abs(x)-.545)/.183,2));
      for(let i=0;i<14;i++) {
        const x=-.726+i*.1037, next=x+.1037;
        const points=(a,b,ys,ds)=>[p(a,.423-ys(a),ds),p(b,.423-ys(b),ds),
          p(b,.423+ys(b),ds),p(a,.423+ys(a),ds)];
        poly(g,points(x,next,halfHeight,.014),'#a9b8b6',2,{cpuBias:-.13});
        poly(g,points(x*.955,next*.955,k=>halfHeight(k)*.879,.019),'#eae8db',2,{cpuBias:-.18});
      }
      // A few original, abstract tapered arcs, not the actual train logo.
      for(const [y,s,w] of [[.31,.029,.044],[.43,.074,.031],[.54,.043,.025]])
        for(let i=0;i<9;i++) {
          const x=-.52+i*.095,b=x+.095;
          const f=t=>y+s*Math.sin((t+.58)*4.18);
          poly(g,[p(x,f(x),.024),p(b,f(b),.024),p(b,f(b)+w,.024),p(x,f(x)+w,.024)],'#4d779a',2,{cpuBias:-.24});
        }
    }
    if (faceGate) for (const face of g.out.faces.slice(pedestal)) face.p = face.p.map(faceGate);
  };
})();

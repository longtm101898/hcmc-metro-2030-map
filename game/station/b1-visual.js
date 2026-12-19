/* Original B1 surface details. These are drawing helpers, not navigation
   geometry. The public passage references Nov 2025 rider photos and the
   Dec 2024 Gate 1 photos; the plinth references Jul 2026 opening photos.
   Nothing here reproduces photograph pixels, a surveyed floor plan or
   the artwork's original patterns. */
(() => {
  'use strict';

  window.MetroStationB1Visual = ({g, poly, plate, facade, low, left, right, near, cz, R, boundaryZ}) => {
    const z0 = near + .07;
    // Stop at the open edge and before the simulated gate boundary. None of
    // the cooler, low public soffit overlaps the lotus aperture.
    const z1 = Math.min(boundaryZ - .12, cz - R - .30);
    if (z1 - z0 > 2) {
      const ceiling = low - .067;
      const insetLeft = Math.max(left + .22, -11.1);
      const insetRight = Math.min(right - .22, 6.8);
      plate(g, left + .018, z0, right - .018, z1, ceiling + .012, '#d9dbd7');
      for (let z = z0, i = 0; z < z1 - .12; z += 2.38, i++) {
        const end = Math.min(z + 2.38, z1);
        plate(g, insetLeft, z + .028, insetRight, end - .028, ceiling,
          ['#d8dad5', '#dfe0da', '#dcdfd9'][i % 3]);
        if (end - z < .55) continue;
        // Fine transverse joints above the central walking band; inset
        // linear fixtures are deliberately sparse and cooler than sunlight.
        for (let rib = z + .18; rib < end - .17; rib += .142) {
          if (rib >= end - .38 && rib <= end - .21 && i % 2 === 0) continue;
          plate(g, insetLeft + .03, rib, insetRight - .03, rib + .012,
            ceiling - .002, '#b9bfb9', 2);
        }
        if (i % 2 === 0) for (const [a,b] of [[-9.8,-6.45],[-3.7,.12],[2.7,5.2]]) {
          if (a < insetLeft || b > insetRight) continue;
          plate(g, a - .10, end - .371, b + .10, end - .218, ceiling - .007, '#5d6669', 3);
          plate(g, a, end - .346, b, end - .248, ceiling - .011, '#f3f7f7', 5);
        }
      }
      // An original rhythmic band of grays. Only the B1 model owns the
      // yellow approach cue, so two decorative lines cannot cross here.
      const bandLeft = Math.max(left + .24, -6.4);
      const bandRight = Math.min(right - .24, 1.72);
      for (let z = z0, i = 0; z < z1 - .03; z += 1.12, i++) {
        const end = Math.min(z + 1.12, z1);
        plate(g, bandLeft, z, bandRight, end - .026, .0048,
          ['#aaaead', '#a0a7a8', '#b8bcb8', '#adb2b0'][i % 4], 2, {layer:-.83});
      }
    }

    // The verified paid-side view has an information frontage across the
    // hall from the fare adjustment service. Use a shallow, opaque glazed
    // insert on the staged bank divider, not another doorway or room.
    if (facade && g.sign) {
      const x0=-9.68, x1=-7.38, z=boundaryZ+.343;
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
    }

    // The pre-existing clock collider (x ±1.40, z ±.48) still bounds this
    // wider but shallow oval pedestal. Its cream/navy geometric edge is
    // original artwork. Do not move or add the clock itself here.
    const tau = Math.PI * 2;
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
      const p=(x,y,depth=.014)=>[x,y,cz+side*(depth+.429*Math.sqrt(1-(x/.90)**2))];
      const halfHeight=x=>.142+.141*Math.sqrt(1-Math.pow(Math.max(0,Math.abs(x)-.545)/.183,2));
      for(let i=0;i<14;i++) {
        const x=-.726+i*.1037, next=x+.1037;
        const points=(a,b,ys,ds)=>[p(a,.423-ys(a),ds),p(b,.423-ys(b),ds),
          p(b,.423+ys(b),ds),p(a,.423+ys(a),ds)];
        poly(g,points(x,next,halfHeight,.014),'#a9b8b6',2);
        poly(g,points(x*.955,next*.955,k=>halfHeight(k)*.879,.019),'#eae8db',2);
      }
      // A few original, abstract tapered arcs, not the actual train logo.
      for(const [y,s,w] of [[.31,.029,.044],[.43,.074,.031],[.54,.043,.025]])
        for(let i=0;i<9;i++) {
          const x=-.52+i*.095,b=x+.095;
          const f=t=>y+s*Math.sin((t+.58)*4.18);
          poly(g,[p(x,f(x),.024),p(b,f(b),.024),p(b,f(b)+w,.024),p(x,f(x)+w,.024)],'#4d779a',2);
        }
    }
  };
})();

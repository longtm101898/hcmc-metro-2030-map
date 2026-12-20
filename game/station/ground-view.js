/* Optional fixed viewpoints. Neither owns any route, camera or indoor state. */
(() => {
  'use strict';
  const app=document.getElementById('station-app');
  const guide=document.getElementById('guide-button');
  const project=target=>window.MetroStationRenderer?.(target);
  const inB1=()=>app?.dataset.zone==='concourse';

  function mount(key,build,contextual=false) {
    const open=document.getElementById(key+'-open');
    const dialog=document.getElementById(key+'-dialog');
    const canvas=document.getElementById(key+'-canvas');
    const viewport=canvas?.parentElement;
    if(!open||typeof dialog?.showModal!=='function'||!viewport)return;
    let renderer,initialized=false,frame=0,variant='1',pulse=0,motionStarted=0,lastPulse=0;
    let orbit=0,pitch=0,drag=null;
    const orbitControls=dialog.querySelector('.ground-orbit');
    const resetView=()=>{orbit=0;pitch=0;};
    function orbitView(camera){
      if(!orbit&&!pitch)return camera;
      const initial=camera.yaw??0,r=key==='ground'?5.5:2.65;
      const yaw=initial+orbit, tilt=(camera.pitch??0)+pitch;
      return {...camera,yaw,pitch:tilt,
        x:(camera.x??0)+r*(Math.sin(initial)-Math.sin(yaw)),
        z:(camera.z??0)+r*(Math.cos(initial)-Math.cos(yaw))};
    }
    function rotate(dy,dp=0){
      const max=key==='ground'?.275:.18;
      orbit=Math.min(max,Math.max(-max,orbit+dy));
      pitch=Math.min(.16,Math.max(-.16,pitch+dp));
      schedule();
    }
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
    const boards=new Map();
    const label=dialog.querySelector('#exit-caption');
    const walkTo=dialog.querySelector('#exit-walk-to');
    const syncWalk=()=>{
      if(!walkTo)return;
      const paid=app.dataset.b1Fare==='paid';
      const text=paid?'Quay lại cảnh B1':('Đi bộ đến lối '+variant);
      walkTo.dataset.b1ExitWalk=variant;
      walkTo.hidden=app.dataset.scene!=='3d';
      if(walkTo.textContent!==text)walkTo.textContent=text;
    };
    const selectors=Array.from(dialog.querySelectorAll('button[data-variant]'));
    const captions={
      '1':'Lối 1: thang cuốn tối màu có mép bậc vàng, cạnh thang bộ lát đá. Góc này không thể hiện đường đi hoặc khoảng cách từ cổng soát vé.',
      '2':'Lối 2: dải gờ vàng chạy bên trái hành lang ốp gạch, hướng về thang bộ ở xa.',
      '3':'Lối 3: bảng vàng tại góc tường ốp gạch, cạnh vách kim loại có gân. Ảnh không cho thấy cầu thang.',
      '6':'Lối 6: biển hộp số 6 trên vách bên trái, tay vịn kim loại và dải cảnh báo chấm nổi ngang chân thang.',
    };
    function paint(){
      frame=0;
      if(!dialog.open)return;
      if(!initialized){
        initialized=true;
        try{
          renderer=window.MetroStationLit?.(canvas,project)||project(canvas);
        }catch(_){renderer=null;}
      }
      try {
        if(renderer?.available){
          const mode=renderer.engine||'canvas-projection';
          dialog.dataset.groundEngine=mode;
          if(orbitControls)orbitControls.hidden=mode==='text';
          if(mode==='text')return;
          if(!boards.has(variant))boards.set(variant,build(variant));
          const board=boards.get(variant);
          if(board){
            const elapsed=motionStarted?performance.now()-motionStarted:Infinity;
            const animate=key==='exit'&&variant==='1'&&mode==='webgl-lighting'&&board.scene.escalator&&
              elapsed<3000&&!document.hidden&&!reduce.matches&&app.dataset.motion!=='reduced';
            renderer.render(board.scene,orbitView(board.camera),{moving:Boolean(drag),stepPhase:animate?elapsed%610/610:0});
            if(animate&&!pulse){
              const tick=now=>{
                pulse=0;
                if(!dialog.open||variant!=='1')return;
                if(now-lastPulse>=42){lastPulse=now;schedule();}
                else pulse=requestAnimationFrame(tick);
              };
              pulse=requestAnimationFrame(tick);
            }
            return;
          }
        }
      }catch(_){renderer=null;}
      dialog.dataset.groundEngine='text';
      if(orbitControls)orbitControls.hidden=true;
    }
    const schedule=()=>{if(dialog.open&&!frame)frame=requestAnimationFrame(paint);};
    orbitControls?.addEventListener('click',event=>{
      const button=event.target.closest('button[data-orbit]');
      if(!button)return;
      if(button.dataset.orbit==='reset'){resetView();schedule();}
      else rotate(button.dataset.orbit==='left'?-.11:.11);
    });
    canvas.addEventListener('pointerdown',event=>{
      if(!dialog.open||event.button!==0||!event.isPrimary||dialog.dataset.groundEngine==='text')return;
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,touch:event.pointerType==='touch'};
      canvas.setPointerCapture?.(event.pointerId);
    });
    canvas.addEventListener('pointermove',event=>{
      if(event.pointerId!==drag?.id)return;
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      drag.x=event.clientX;drag.y=event.clientY;
      if(drag.touch&&Math.abs(dx)<Math.abs(dy))return; // mobile dialog can still scroll
      rotate(-dx*.004,drag.touch?0:dy*.004);
    });
    for(const kind of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(kind,event=>{
      if(event.pointerId===drag?.id){drag=null;schedule();}
    });
    for(const button of selectors)button.addEventListener('click',()=>{
      const next=button.dataset.variant;
      if(next===variant||!captions[next])return;
      variant=next;
      resetView();
      motionStarted=performance.now();
      lastPulse=0;
      if(pulse){cancelAnimationFrame(pulse);pulse=0;}
      for(const item of selectors)item.setAttribute('aria-pressed',String(item===button));
      if(label)label.textContent=captions[variant];
      syncWalk();
      schedule();
    });
    const update=()=>{
      // Keep the B1 button stable from arrival until leaving the level.
      // Reaching the fare gates while holding forward cannot shift the controls.
      open.hidden=contextual&&!inB1();
      if(contextual)open.disabled=guide?.getAttribute('aria-disabled')==='true';
    };
    update();
    if(contextual){
      const observer=new MutationObserver(update);
      observer.observe(app,{attributes:true,attributeFilter:['data-zone']});
      if(guide)observer.observe(guide,{attributes:true,attributeFilter:['disabled','aria-disabled']});
    }
    open.addEventListener('click',()=>{
      if(dialog.open||open.hidden||open.disabled)return;
      if(contextual){
        const branch=app.dataset.b1Branch;
        const selected=document.getElementById('b1-exit-route')?.value;
        const initial=selectors.find(button=>button.dataset.variant===(branch||selected));
        if(initial)initial.click();
      }
      syncWalk();
      dialog.returnValue='';
      dialog.showModal();
      resetView();
      motionStarted=performance.now();
      lastPulse=0;
      schedule();
    });
    // Native modal makes the page inert; wrap the keyboard edges explicitly.
    dialog.addEventListener('keydown',event=>{
      if(event.key!=='Tab')return;
      const stops=[...dialog.querySelectorAll('button:not([disabled]),a[href],summary')].filter(el=>el.matches('summary')||(!el.closest('details:not([open])')&&el.getClientRects().length));
      const first=stops[0],last=stops[stops.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    });
    dialog.addEventListener('close',()=>{
      if(drag&&canvas.hasPointerCapture?.(drag.id))canvas.releasePointerCapture(drag.id);
      drag=null;
      if(frame){cancelAnimationFrame(frame);frame=0;}
      if(pulse){cancelAnimationFrame(pulse);pulse=0;}
      if(dialog.returnValue!=='walk-to-exit'&&open.isConnected&&!open.hidden&&!open.disabled)open.focus({preventScroll:true});
    });
    if('ResizeObserver' in window)new ResizeObserver(schedule).observe(viewport);
    window.addEventListener('resize',schedule,{passive:true});
    canvas.addEventListener('webglcontextlost',schedule);
  }

  mount('ground',()=>window.MetroStationWorld?.ground?.());
  mount('exit',variant=>window.MetroStationWorld?.exit?.(variant),true);
})();

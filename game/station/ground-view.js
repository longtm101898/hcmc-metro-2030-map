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
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)');
    const boards=new Map();
    const label=dialog.querySelector('#exit-caption');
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
          if(mode==='text')return;
          if(!boards.has(variant))boards.set(variant,build(variant));
          const board=boards.get(variant);
          if(board){
            const elapsed=motionStarted?performance.now()-motionStarted:Infinity;
            const animate=key==='exit'&&variant==='1'&&mode==='webgl-lighting'&&board.scene.escalator&&
              elapsed<3000&&!document.hidden&&!reduce.matches&&app.dataset.motion!=='reduced';
            renderer.render(board.scene,board.camera,{stepPhase:animate?elapsed%610/610:0});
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
    }
    const schedule=()=>{if(dialog.open&&!frame)frame=requestAnimationFrame(paint);};
    for(const button of selectors)button.addEventListener('click',()=>{
      const next=button.dataset.variant;
      if(next===variant||!captions[next])return;
      variant=next;
      motionStarted=performance.now();
      lastPulse=0;
      if(pulse){cancelAnimationFrame(pulse);pulse=0;}
      for(const item of selectors)item.setAttribute('aria-pressed',String(item===button));
      if(label)label.textContent=captions[variant];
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
      dialog.showModal();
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
      if(frame){cancelAnimationFrame(frame);frame=0;}
      if(pulse){cancelAnimationFrame(pulse);pulse=0;}
      if(open.isConnected&&!open.hidden&&!open.disabled)open.focus({preventScroll:true});
    });
    if('ResizeObserver' in window)new ResizeObserver(schedule).observe(viewport);
    window.addEventListener('resize',schedule,{passive:true});
    canvas.addEventListener('webglcontextlost',schedule);
  }

  mount('ground',()=>window.MetroStationWorld?.ground?.());
  mount('exit',variant=>window.MetroStationWorld?.exit?.(variant),true);
})();

(function () {
  'use strict';

  const $ = id => document.getElementById(id);
  const app = $('station-app');
  const canvas = $('view-canvas');
  const guide = $('guide-button');
  const guideLabel = $('guide-label');
  const status = $('guide-status');
  const b1GalleryNote = $('b1-gallery-note');
  const b1PublicView = $('b1-public-view'), b1PublicViewNote = $('b1-public-view-note'),
    b1ViewReturn = $('b1-view-return'), b1LookDown = $('b1-look-down');
  const publicViewCopy = new Map([
    ['west',{title:'Sảnh ngoài · Cổng soát vé 1',note:'Cổng 1 ở cạnh bắc khu soát vé.'}],
    ['east',{title:'Sảnh ngoài · Cổng soát vé 2',note:'Sảnh đợi và máy bán vé. Chỉ quan sát, không qua cổng 2.'}],
    ['exits',{title:'Khu biển lối ra',note:'Biển lối ra phố, không phải cổng soát vé.'}],
    ['aisle',{title:'Hành lang sảnh ngoài',note:'Đối chiếu sàn đá, trần ô vuông và dãy cột. Góc nhìn minh họa, không đổi vị trí đang đi.'}]
  ]);
  const b1RoutePanel=$('b1-route-panel'),b1RouteSelect=$('b1-exit-route'),b1RouteGo=$('b1-route-go'),
    b1RouteReadout=$('b1-route-readout');
  const transitOpen=$('b1-transit-open'),transitReturn=$('b1-transit-return');
  const b1Map=window.MetroStationB1Map?.($('b1-map'),$('b1-map-svg'));
  const liftNote=$('b1-lift-note'),b1Inward=$('b1-route-inward'),
    b1ExitWalks=$('b1-map-routes'),b1MapFareNote=$('b1-map-fare-note'),exitWalkTo=$('exit-walk-to'),
    b1InwardCue=$('b1-inward-cue'),cancelInward=$('b1-cancel-inward');
  let inwardExit1=false, returnArm=null, b1PriorGaze=null;
  const b1FareTransition=$('b1-fare-transition'),textFareOut=$('b1-text-fare-out');
  let transitResume=null,b1Fare='public',b2Source='separate';
  const b1Names={home:'sảnh ngoài',lotus:'giếng trời hoa sen',gates:'cổng soát vé 1','gate-out':'mặt trong cổng soát vé 1','paid-view':'góc nhìn từ giếng trời','b2-stairs':'cụm thang B2 gần Cổng soát vé 2','b2-west':'cụm thang B2 gần Cổng soát vé 1',ev1:'sảnh trước thang máy EV1',ev2:'sảnh trước thang máy EV2',
    1:'lối 1',2:'lối 2',3:'lối 3',6:'lối 6'};
  const isExit=id=>/^[1236]$/.test(id);
  const fallback = [
    {id:'concourse', level:'B1', title:'Sảnh Bến Thành', desc:'Từ sảnh B1, đi theo biển Tuyến 1 đến lối xuống ke ga.', advanceLabel:'Xem lối xuống ke ga', holdAfterCheckpoints:true},
    {id:'approach', level:'B1 → B2', title:'Lối xuống ke ga', desc:'Bạn đã đến lối xuống tầng B2, nơi tàu Metro số 1 đón khách.', advanceLabel:'Xuống tầng B2', holdAfterCheckpoints:true},
    {id:'platform', level:'B2', title:'Ke ga Metro số 1', desc:'Đây là khu vực đón tàu hướng Suối Tiên. Đứng phía trong dải chờ.', advanceLabel:'Đến khu vực chờ tàu'},
  ];

  const actual = window.MetroStationWorld?.zones;
  const hasWorld = Array.isArray(actual) && actual.length >= 3;
  const zones = fallback.map((zone,index) => {
    const authored = hasWorld ? (actual.find(item => item.id === zone.id) || actual[index]) : {};
    return {...zone, ...authored, desc: authored.desc || zone.desc, advanceLabel: authored.advanceLabel || zone.advanceLabel};
  });
  let renderer = null;
  const makeCanvasProjection=target=>window.MetroStationRenderer?.(target);
  try { if (hasWorld) renderer=window.MetroStationLit?.(canvas,makeCanvasProjection)||makeCanvasProjection(canvas); }
  catch (_) { try { renderer=makeCanvasProjection(canvas); } catch (_) { renderer=null; } }
  let has3d = Boolean(renderer?.available);
  app.dataset.scene = has3d ? '3d' : 'fallback';
  app.dataset.engine = renderer?.engine || (has3d ? "canvas-projection" : "text");
  $('fallback-note').hidden = has3d;
  document.querySelector('.movement').hidden = !has3d;

  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const phoneView = window.matchMedia('(max-width:680px)');
  let motionOverride = null;
  const reducesMotion = () => motionOverride ?? preference.matches;
  let zix = 0;
  let st = 0;
  let complete = false;
  let pose = {};
  let bearingText = '';
  let quietStatusDepth = 0;
  let animation = null;
  let frame = null;
  let lastTime = 0;
  let pointer = null;
  let heldForward = null;
  let b1OverviewOpen = false, inspectionOpener = null, inspectionZoom = 1, zoom = 1;
  let routePhase='idle',routeId='',manualBranch='';
  let suppressForwardClickUntil = 0;
  let rotatedForwardTouch = null;
  const forwardButton = $('walk-forward');
  const keys = new Set();
  const motion = $('motion-toggle');
  motion.hidden = !has3d;
  const CAMERA_DEFAULT = {x:0, y:1.64, z:0, yaw:0, pitch:0, fov:.98, horizontalFov:1.17, centerY:.5};
  const PI2 = Math.PI * 2;
  const clamp = (value,min,max) => Math.max(min,Math.min(value,max));
  const activeZone = () => zones[zix];
  const activeCheckpoint = () => activeZone().checkpoints?.[st];
  const guideBusy = () => Boolean(animation?.blocking);
  const setGuideAvailability = () => {
    guide.setAttribute('aria-disabled',String(guideBusy()));
    if(!guideBusy())guide.style.removeProperty('--walk-progress');
  };
  function setWalkProgress(elapsed,duration){
    if(guideBusy()&&duration>0){
      // Mutate the progress bar only, never the live-region itinerary.
      guide.style.setProperty('--walk-progress',Math.round(100*clamp(elapsed/duration,0,1))+'%');
    }
  }
  const inspectionTitle = mode => publicViewCopy.get(mode)?.title ||
    ({layout:'Bố cục B1 · Góc tham chiếu',branches:'Nhánh lối ra ở B1',gallery:'Nhìn xuống ke B2'})[mode];
  const currentZoom = () => b1OverviewOpen ? inspectionZoom : zoom;
  const inspectionPose = (zone,mode) => publicViewCopy.has(mode) ? zone.publicViews?.[mode] :
    ({layout:zone.b1OverviewPose,branches:zone.b1BranchesPose,gallery:zone.b1Gallery?.pose})[mode];
  const normalizeAngle = angle => ((angle+Math.PI)%PI2+PI2)%PI2-Math.PI;
  const atStairHead = () => Boolean(has3d && window.MetroStationWorld?.descent?.length &&
    activeZone().id==='approach' && st===0 && !animation?.blocking &&
    pose.x>=.24 && pose.x<=1.88 && Math.abs(pose.z-activeZone().photoPose.z)<=.54);
  function atModeledGates(beforeGuidedStop=true){
    const zone=activeZone(), area=zone.gateObservationArea;
    return Boolean(has3d && zone.id==='concourse' && (!beforeGuidedStop||st<2) && !animation?.blocking && area &&
      pose.x>=area.minX && pose.x<=area.maxX && pose.z>=area.minZ && pose.z<=area.maxZ);
  }
  function atB1LookArea(p){
    return Boolean(has3d && inB1() && b1Fare==='paid' && !b1OverviewOpen && !animation?.blocking && p &&
      pose.x>=p.minX && pose.x<=p.maxX && pose.z>=p.minZ && pose.z<=p.maxZ);
  }
  const atB2Portal=()=>atB1LookArea(activeZone().fare?.b2Portal);
  function facingEV2(){
    const ev2=activeZone().fare?.ev2Entry;
    // The west head and EV2 approach share the solid apron, but face
    // opposite ways. Never offer "Cúi nhìn" while at the EV2 front.
    return Boolean(ev2&&has3d&&inB1()&&b1Fare==='paid'&&!b1OverviewOpen&&!animation?.blocking&&
      Math.abs(pose.x-ev2.x)<1.62&&pose.z>=ev2.z-.42&&pose.z<=ev2.z+2.65&&
      Math.abs(normalizeAngle(pose.yaw-ev2.yaw))<1.10);
  }
  const atWestB2=()=>atB1LookArea(activeZone().fare?.westLook)&&!facingEV2();
  const b1B2View=()=>atB2Portal()?'east':atWestB2()?'west':'';
  function b1GazeIsActive(){
    const next=b1PriorGaze?.look;
    return Boolean(next&&['x','z','yaw','pitch'].every(key=>next[key]===pose[key]));
  }
  function paintLocalAffordance(){
    const stairs=String(atStairHead()), gates=String(atModeledGates()), b2Portal=String(atB2Portal());
    const lift=String(facingEV2());
    if(app.dataset.facingEv2!==lift)app.dataset.facingEv2=lift;
    if(app.dataset.atGates!==gates)app.dataset.atGates=gates;
    if(app.dataset.atB2Portal!==b2Portal)app.dataset.atB2Portal=b2Portal;
    if(b1LookDown){
      const localLook=b1B2View();
      if(app.dataset.b1LookAt!==localLook)app.dataset.b1LookAt=localLook;
      b1LookDown.hidden=!localLook;
      const pressed=String(!b1LookDown.hidden&&b1GazeIsActive());
      if(b1LookDown.getAttribute('aria-pressed')!==pressed)b1LookDown.setAttribute('aria-pressed',pressed);
    }
    if(app.dataset.atStairs!==stairs){
      app.dataset.atStairs=stairs;
      if(activeZone().id==='approach'&&st===0&&!bearingText)
        guideLabel.textContent=stairs==='true'?'Tiếp tục theo hướng dẫn':(activeCheckpoint()?.label||activeZone().advanceLabel);
    }
  }

  function tellB1Overview(open) {
    if(b1OverviewOpen!==open)inspectionZoom=1;
    b1OverviewOpen=open;
    if(!open)inspectionOpener=null;
    if(app.dataset.b1View!==(open||'walk'))app.dataset.b1View=open||'walk';
    if(b1PublicView)b1PublicView.value=open||'';
    if(b1PublicViewNote){
      const scope=publicViewCopy.get(open)?.note||
        (open==='layout'?'Góc nhìn từ sảnh đã soát vé. Không di chuyển qua cổng.':'');
      b1PublicViewNote.hidden=!scope;
      b1PublicViewNote.textContent=scope;
    }
    if(b1ViewReturn)b1ViewReturn.hidden=!open;
    paintSeparateScope();
    const title=$('zone-title');
    const nextTitle=inspectionTitle(open)||currentZoneTitle();
    if(title.textContent!==nextTitle)title.textContent=nextTitle;
    $('zone-level').textContent=open?'B1':activeZone().level;
    // Separate inspection never rewrites the tour location or camera pose.
  }
  function paintSeparateScope(){
    if(b1GalleryNote)b1GalleryNote.hidden=b1OverviewOpen!=='gallery'&&(zix===0||b2Source==='continuous');
  }
  const inB1=()=>activeZone().id==='concourse';
  const currentZoneTitle=()=>!inB1()?activeZone().title:b1Fare==='paid'?'Sảnh trong khu soát vé':'Sảnh ngoài ga Bến Thành';
  function gatePose(side=b1Fare) {
    const fare=activeZone().fare;
    return side==='paid'?fare?.paidGate:fare?.publicGate;
  }
  function atFareCrossing(){
    const p=gatePose();
    if(!p)return false;
    // Measured along and across the entry direction of the modeled gate line.
    const entry=activeZone().fare.publicGate.yaw,ax=Math.sin(entry),az=Math.cos(entry);
    const along=(pose.x-p.x)*ax+(pose.z-p.z)*az;
    if(Math.abs((pose.x-p.x)*az-(pose.z-p.z)*ax)>2.4)return false;
    return b1Fare==='paid'
      ?(along>=-1.8&&along<=1.5)
      :(along>=-1.5&&along<=2.05);
  }
  function fareDestination(id){
    const zone=activeZone(),paid=b1Fare==='paid';
    if(id==='gates')return paid?null:gatePose();
    if(id==='gate-out')return paid?gatePose():null;
    if(id==='lotus')return paid?zone.fare?.lotusStop:null;
    if(id==='paid-view')return paid?zone.fare?.lookBack:null;
    if(id==='b2-stairs')return paid?zone.fare?.b2Entry:null;
    if(id==='b2-west')return paid?zone.fare?.westEntry:null;
    if(id==='ev1')return paid?null:zone.fare?.ev1Entry;
    if(id==='ev2')return paid?zone.fare?.ev2Entry:null;
    if(id==='home')return paid?gatePose():zone.home;
    return paid?null:zone.exitStops?.[id];
  }
  function currentFareAllows(a,b,zone=activeZone()){
    const rect=zone.paidInterior;
    if(!rect)return true;
    return b1Fare==='paid'?walkSegment(a,b,[rect]):!segmentBlocked(a,b,[rect]);
  }
  const walkTap=.75;
  // Check both the first opening and a step beyond the jamb. The turn
  // buttons use the same test as the cue, including at the doorway edges.
  function linkCorrection(passage,yaw){
    const {link}=passage;
    const x=pose.x+Math.tan(yaw)*Math.max(0,passage.linkEntry-pose.z);
    const ahead=x+walkTap*Math.sin(yaw);
    if(Math.max(x,ahead)>link.maxX)return -1;
    if(Math.min(x,ahead)<link.minX)return 1;
    return 0;
  }
  // Prefer looking straight down the link. From deeper in the shared
  // hall, aim halfway between the two samples used by linkCorrection.
  function linkHeading(passage){
    if(!linkCorrection(passage,0))return 0;
    const {link,linkEntry}=passage;
    const dx=(link.minX+link.maxX)/2-pose.x;
    const yaw=clamp(Math.atan2(dx,Math.max(0,linkEntry-pose.z)+walkTap/2),-.49,.49);
    return linkCorrection(passage,yaw)?null:yaw;
  }
  function lookStep(by){
    const next=normalizeAngle(pose.yaw+by),passage=activeZone().layout?.eastPassage;
    if(!passage?.inCommon(pose)||returnArm||Math.abs(pose.yaw)>=.5)return next;
    // Shorten a corrective nudge only if it would skip the safe interval.
    const target=linkHeading(passage);
    if(target!==null&&linkCorrection(passage,pose.yaw)===Math.sign(by)&&
      (next-target)*by>0&&(Math.abs(next)>=.5||linkCorrection(passage,next)))return target;
    return next;
  }
  function exit2TurnCue({two}){
    const {x,z}=two.local(pose),angle=normalizeAngle(pose.yaw-two.yaw);
    // A third 0.48 rad nudge can be necessary to clear the shoulder.
    // Keep the cue until the walker actually faces away from this arm.
    if(z<two.regions[1].minZ||z>0||Math.abs(angle)>Math.PI/2)return '';
    const clear=two.regions[0].maxX;
    // Guide a button-sized step across the diagonal shoulder. A parallel
    // heading can face the stairs while still missing the narrow opening.
    if(Math.abs(x)>clear){
      if(Math.abs(x+walkTap*Math.sin(angle))<=clear)return 'Lối 2 · Tiến một bước';
      return x>0?'Lối 2 · Nhìn trái để tránh góc tường':'Lối 2 · Nhìn phải để tránh góc tường';
    }
    if(Math.abs(angle)>.25)
      return 'Lối 2 · Nhìn '+(angle>0?'trái':'phải')+' theo hành lang';
    return 'Lối 2 · Đi thẳng';
  }
  function eastTurnCue(passage){
    if(!passage)return '';
    const {link,three,bend}=passage;
    const yaw=normalizeAngle(pose.yaw);
    if(passage.branchAt(pose)===3){
      const local=three.local(pose);
      if(local.z>=0||pose.z<bend.minZ-3.2)return '';
      // Preview the turn while the hanging arrow is still readable.
      // Only prompt the actual turn once the assisted step clears the jamb.
      if(pose.z<bend.minZ-2)
        return Math.abs(yaw)<=.56?'Lối 3 · Đi thêm, sắp rẽ trái':'';
      const atTurn=canTurnIntoExit3(pose,passage);
      if(enteringExit3(pose,passage)){
        const step=exit3Step(pose,passage,walkTap);
        const angle=normalizeAngle(Math.atan2(step.x-pose.x,step.z-pose.z)-yaw);
        if(Math.abs(angle)>.5)
          return (angle<0?'↖':'↗')+' Lối 3 · Bấm Tiến để căn '+(angle<0?'trái':'phải');
        return '↑ Lối 3 · Tiến vào hành lang';
      }
      // Keep guiding partial and overshot turns, even against the jamb.
      // A nudge is 0.48 rad, so the last one can start outside the
      // assisted heading range when approaching from an oblique angle.
      if(yaw<-.56&&yaw>-2.25){
        if(!atTurn)return '↱ Lối 3 · Nhìn phải về phía hành lang';
        return yaw>three.yaw?'← Lối 3 · Nhìn trái thêm':'→ Lối 3 · Nhìn phải một chút';
      }
      if(Math.abs(yaw)>.56)return '';
      return atTurn?'← Lối 3 · Rẽ trái tại đây':'Lối 3 · Đi thêm rồi rẽ trái';
    }
    if(!passage.inCommon(pose))return '';
    if(Math.abs(normalizeAngle(yaw+Math.PI/2))<.5){
      if(pose.x>=link.minX&&pose.x<=link.maxX)return 'Lối 3 · Rẽ phải tại đây';
      return pose.x>link.maxX?'Lối 3 · Đi thêm rồi rẽ phải':'Lối 3 · Lùi lại rồi rẽ phải';
    }
    const toTwo=exit2TurnCue(passage);
    if(toTwo)return toTwo;
    // Keep the repositioning cue through intermediate left turns.
    if(yaw>-Math.PI/2+.5&&yaw<.5&&linkHeading(passage)===null)
      return 'Lối 3 · Nhìn trái rồi '+(pose.x<link.minX?'lùi lại':'đi thêm');
    if(Math.abs(yaw)<.5){
      const correction=linkCorrection(passage,yaw);
      if(correction)return 'Lối 3 · Chếch '+(correction<0?'trái':'phải')+' rồi tiến';
      return 'Lối 3 · Đi thẳng';
    }
    return '';
  }
  function paintInwardCue(zone,ready){
    if(!b1InwardCue)return;
    const t=zone.exit1Inward;
    if(ready&&inwardExit1&&t&&(t.clearX!=null?pose.x>t.clearX:pose.z>t.clearZ))inwardExit1=false;
    const passage=zone.layout?.eastPassage;
    // Keep return guidance through the shared landing, but release it
    // when a walker chooses another arm or leaves the common doorway.
    const arm=passage?.branchAt(pose);
    if(returnArm&&(arm?arm!==returnArm:!passage?.inCommon(pose)))returnArm=null;
    const outbound=ready&&!returnArm&&!inwardExit1&&eastTurnCue(passage);
    const show=ready&&(outbound||returnArm||(inwardExit1&&t))&&b1Fare==='public'&&!b1OverviewOpen&&!guideBusy();
    b1InwardCue.hidden=!show;
    if(!show)return;
    let highlight=Boolean(outbound)&&arm===3;
    let copy='Mô phỏng · Đi tiếp tới miệng hành lang';
    if(outbound)copy=outbound;
    else if(returnArm){
      const angle=normalizeAngle(passage.inward(pose)-pose.yaw);
      const direction=Math.abs(angle)<.25?'Đi tiếp':Math.abs(angle)>2.6?'Quay lại':
        'Rẽ '+(angle>0?'phải':'trái');
      copy='Mô phỏng · '+direction+' về sảnh ngoài';
      if(arm===3&&Math.abs(angle)<.25){
        const {x,z}=passage.three.local(pose);
        if(z>1&&Math.abs(x)>.4)copy='Đi tiếp về giữa lối';
      }
      // The wall fills the view before the hanging sign is visible.
      // Keep the final turn actionable without steering the camera.
      if(arm===3&&pose.z>=passage.bend.minZ&&pose.x>=passage.link.minX-walkTap){
        if(pose.x<passage.link.minX){
          // The first press only lines up the last step to the junction.
          copy=Math.abs(angle)<.25?'Đi tiếp · Sắp rẽ phải về sảnh':
            'Bấm “Quay vào sảnh” để căn hướng, rồi Tiến';
          highlight=true;
        }else if(pose.x>passage.link.maxX&&Math.abs(angle)>2.6){
          // A sustained press can carry the walker past the far jamb.
          copy='Lùi một bước rồi bấm “Quay vào sảnh”';
          highlight=true;
        }else if(angle>=.25&&angle<=2.6){
          copy='→ Rẽ phải · Bấm “Quay vào sảnh”';
          highlight=true;
        }
      }
    }else if(t.mouthZ!=null?pose.z>=t.mouthZ-.94:pose.x>=t.mouthX-.94){
      // Relative to the walker's view, not a compass bearing or an as-built arrow.
      const angle=normalizeAngle(Math.atan2(t.turn.x-pose.x,t.turn.z-pose.z)-pose.yaw);
      copy=Math.abs(angle)<.40?'Mô phỏng · Đi tiếp theo sảnh ngoài':
        Math.abs(angle)<.95?'Mô phỏng · Chếch '+(angle>0?'phải':'trái')+' theo sảnh ngoài':
        Math.abs(angle)>2.46?'Mô phỏng · Quay về lối đi bên ngoài lan can':
        'Mô phỏng · Rẽ '+(angle>0?'phải':'trái')+' theo sảnh ngoài';
    }
    b1InwardCue.classList.toggle('turn-cue',highlight);
    if(b1InwardCue.textContent!==copy)b1InwardCue.textContent=copy;
  }
  function paintB1Route(){
    if(!b1RoutePanel)return;
    const zone=activeZone(),ready=has3d&&zone.id==='concourse'&&Boolean(zone.exitStops);
    b1RoutePanel.hidden=!ready;
    paintInwardCue(zone,ready);
    if(!ready)return;
    const walking=routePhase==='walking',branch=zone.branchAt?.(pose)||'';
    const common=zone.layout.eastPassage.inCommon(pose);
    const lotus=zone.b1MapLandmarks?.lotus;
    const nearGates=atModeledGates(false),nearLotus=lotus&&Math.hypot(pose.x-lotus.x,pose.z-lotus.z)<8.3;
    const {ev1}=zone.layout;
    const nearEV1=pose.x>=ev1.x-4&&pose.x<=ev1.x&&Math.abs(pose.z-ev1.z)<1.45;
    const nearEV2=facingEV2();
    const paid=b1Fare==='paid';
    const place=paid?(nearEV2?'sảnh trước thang máy EV2 · chỉ quan sát':
      atB2Portal()?'cụm thang B2 gần Cổng soát vé 2':atWestB2()?'cụm thang B2 gần Cổng soát vé 1 · chỉ quan sát':nearGates?'phía trong cổng soát vé 1':nearLotus?'góc ngắm giếng trời · trong khu soát vé':'sảnh trong khu soát vé'):
      nearEV1?'sảnh trước thang máy EV1 · chỉ quan sát':branch?'nhánh lối ra '+branch:common?'hành lang chung lối 2–3':nearGates?'trước cổng soát vé 1':'sảnh ngoài · chưa qua cổng';
    app.dataset.b1Fare=b1Fare;
    for(const choice of b1RouteSelect.options){
      const paidOnly=['lotus','paid-view','b2-stairs','b2-west','ev2','gate-out'].includes(choice.value);
      choice.disabled=choice.hidden=paidOnly!==paid;
    }
    if(!b1RouteSelect.selectedOptions[0]||b1RouteSelect.selectedOptions[0].disabled)b1RouteSelect.value=paid?'lotus':'gates';
    const atGate=atFareCrossing();
    const scope=$('b1-route-scope');
    if(scope){scope.hidden=!paid;scope.textContent=paid?(nearEV2
      ?'Chỉ quan sát sảnh EV2. Mô phỏng không mở cửa hay vận hành thang máy.'
      :'Muốn tới lối 1, 2, 3 hoặc 6, hãy ra lại cổng soát vé 1.') : '';}
    b1FareTransition.textContent=atGate?(paid?'Ra sảnh ngoài (mô phỏng)':'Qua cổng (mô phỏng)'):'Tới cổng soát vé 1';
    b1FareTransition.setAttribute('aria-disabled',String(guideBusy()));
    b1FareTransition.title=atGate?'Đổi phía cổng trong mô phỏng; không cần vé thật.':
      'Tới điểm dừng cạnh cổng, không tự đi xuyên qua cổng.';
    b1FareTransition.classList.toggle('is-ready',atGate);
    const targetName=b1Names[routeId]||'điểm đến';
    const arrived=routePhase==='arrived'&&isExit(routeId)&&branch===Number(routeId)&&
      Math.hypot(pose.x-zone.exitStops[routeId].x,pose.z-zone.exitStops[routeId].z)<.55;
    if(b1Inward){
      b1Inward.hidden=paid||(!branch&&!common)||Boolean(b1OverviewOpen);
      b1Inward.disabled=guideBusy();
      cancelInward.hidden=b1Inward.hidden||!returnArm||guideBusy();
    }
    if(b1ExitWalks){
      b1ExitWalks.hidden=paid;
      for(const button of b1ExitWalks.querySelectorAll('button'))button.disabled=guideBusy()&&!walking;
    }
    if(b1MapFareNote)b1MapFareNote.hidden=!paid;
    const text=walking?'Đang đi tới '+targetName+' trong B1. Có thể dừng để tự đi.':
      arrived
        ? 'Đã đến điểm dừng trong nhà của '+targetName+'. Không đi tiếp lên mặt đất.'
        : 'Vị trí: '+place+(reducesMotion()?' · Có thể tự đi từng bước.':'.');
    if(b1RouteReadout.textContent!==text)b1RouteReadout.textContent=text;
    if(liftNote)liftNote.hidden=paid||(!nearEV1&&String(branch)!=='1');
    b1Map?.paint(zone,pose,{routePath:animation?.b1Route?animation.path:null,routeId,
      selectId:b1RouteSelect?.value,inspecting:Boolean(b1OverviewOpen),fareTarget:fareDestination(b1RouteSelect.value)});
    for(const [key,value] of Object.entries({b1Route:routeId,b1RouteStop:routePhase,b1Branch:String(branch),b1Common:String(common)}))
      if(app.dataset[key]!==value)app.dataset[key]=value;
    const goText=walking?'Dừng':reducesMotion()?'Xem điểm dừng':'Đi tới';
    if(b1RouteGo.textContent!==goText)b1RouteGo.textContent=goText;
    b1RouteGo.title=reducesMotion()?'Giảm chuyển động: đổi ngay góc nhìn tới điểm dừng mô phỏng.':'Đi bộ trong cảnh 3D tới điểm dừng.';
    b1RouteGo.classList.toggle('is-walking',walking);
    b1RouteGo.disabled=guideBusy()&&!animation?.b1Route;
    b1RouteSelect.disabled=walking||guideBusy();
    if(!walking&&String(branch)!==manualBranch){
      manualBranch=String(branch);
      if(branch)announce('Đã tới nhánh mô phỏng lối '+branch+'.');
    }
  }
  // Reserve the left edge for the bins when the directory leaves enough
  // room on the right. Project its actual corners after rendering so a
  // sideways step, look or zoom works identically with either renderer.
  function placeExit3Labels(scene,{width,height}){
    if(app.dataset.b1Branch!=='3'||b1OverviewOpen)return;
    const panel=scene.signs.find(s=>s.panel==='directory'&&s.number===3);
    if(!panel)return;
    const xs=[],ys=[];
    for(const u of [-panel.width/2,panel.width/2])for(const v of [-panel.height/2,panel.height/2]){
      const point=renderer.project([panel.x+u*Math.cos(panel.yaw),panel.y+v,panel.z-u*Math.sin(panel.yaw)]);
      if(point){xs.push(point.x);ys.push(point.y);}
    }
    if(!xs.length)return;
    const left=Math.min(...xs),right=width-Math.max(...xs);
    const title=$('zone-stack'),current=app.dataset.b1Labels;
    // Phones put the title and picker at opposite ends. Stack them in
    // the open space above or below the directory when it reaches either.
    if(phoneView.matches){
      const above=Math.min(...ys),below=height-Math.max(...ys);
      const room=title.offsetHeight+b1PublicView.offsetHeight+30;
      let side='split';
      if(left<Math.max(title.offsetWidth,b1PublicView.offsetWidth)+16&&right<width){
        if(above>=room&&below<b1PublicView.offsetHeight+(current==='top'?24:12))side='top';
        if(below>=room&&above<title.offsetHeight+(current==='bottom'?24:12))side='bottom';
      }
      if(current!==side)app.dataset.b1Labels=side;
      return;
    }
    const room=Math.max(title.offsetWidth,b1PublicView.offsetWidth)+20;
    // Leave a little hysteresis at the threshold during a drag.
    const side=right>=room+(current==='left'?12:0)||right>=left?'right':'left';
    if(current!==side)app.dataset.b1Labels=side;
  }
  function render() {
    paintLocalAffordance();
    paintB1Route();
    const inspectionZone=zones[0];
    if(transitOpen)transitOpen.disabled=guideBusy();
    if(transitReturn)transitReturn.disabled=guideBusy();
    if(b1PublicView){
      // One picker owns every separate B1 view; Return appears beside it.
      const showPublic=has3d&&zix===0&&
        [...b1PublicView.options].some(option=>option.value&&inspectionPose(inspectionZone,option.value));
      b1PublicView.hidden=!showPublic;
      b1PublicView.disabled=guideBusy();
      if(showPublic)for(const option of b1PublicView.options){
        if(option.value)option.disabled=!inspectionPose(inspectionZone,option.value);
      }
    }
    if(b1ViewReturn)b1ViewReturn.hidden=!has3d||zix!==0||!b1OverviewOpen;
    if (!has3d) return;
    const zone = activeZone();
    const lookout=b1OverviewOpen==='gallery'?inspectionZone.b1Gallery:null;
    const view=inspectionPose(inspectionZone,b1OverviewOpen)||pose;
    const lensScale=currentZoom();
    const lens=angle=>2*Math.atan(Math.tan(angle*.5)/lensScale);
    const camera=lensScale===1?view:{...view,fov:lens(view.fov??CAMERA_DEFAULT.fov),horizontalFov:lens(view.horizontalFov??CAMERA_DEFAULT.horizontalFov)};
    const frame = renderer.render(lookout?.scene||(b1OverviewOpen?inspectionZone.scene:zone.scene), camera, {
      fareOpen:Boolean(animation?.fareCrossing),
      moving:!b1OverviewOpen&&Boolean(animation||keys.size||pointer||heldForward?.started)
    });
    if(!has3d)return; // graphics loss may switch modes synchronously inside render
    if(zone.id==='concourse'&&frame)placeExit3Labels(zone.scene,frame);
    const activeEngine=renderer.engine || 'canvas-projection';
    if(app.dataset.engine!==activeEngine)app.dataset.engine=activeEngine;
    // One mesh and one set of GPU buffers per physical space. The overlay
    // uses projection of the real waypoint, not a duplicate full-room mesh.
    const target = complete||b1OverviewOpen||zone.id==='concourse' ? null : activeCheckpoint();
    // A floor marker behind the EV2 shaft or the seats must not appear on the door.
    if (target?.pose && !animation?.blocking &&
        (zone.id!=='platform'||!segmentBlocked(view,target.pose,zone.obstacles))) {
      window.MetroStationWayfinding?.mark(renderer.project?.([target.pose.x,(zone.floorY??0)+.035,target.pose.z]),target.id,frame);
    } else window.MetroStationWayfinding?.mark(null);
  }

  function announce(text) { if(!quietStatusDepth)status.textContent = text; }
  function withoutInterimStatus(action) {
    quietStatusDepth++;
    try { action(); } finally { quietStatusDepth--; }
  }
  function visitDescription(defaultText) {
    if(inB1()&&has3d)return currentLocationStatus()+' '+$('zone-desc').textContent;
    return window.MetroStationWayfinding?.describeVisit?.(activeZone().id,st,complete) || defaultText;
  }
  function announceVisit(defaultText, intro = '') { announce(intro + visitDescription(defaultText)); }
  function currentLocationStatus() {
    const location=activeZone();
    return location.id==='approach'
      ? 'Góc nhìn riêng khu xuống ke B2.'
      : location.id==='concourse' ? (b1Fare==='paid'?'Vị trí: sảnh trong khu soát vé, tầng B1.':'Vị trí: sảnh ngoài, chưa qua cổng soát vé, tầng B1.')
      : 'Vị trí hiện tại: '+location.title+', tầng '+location.level+'.';
  }
  function textFallbackStatus() {
    return 'Đã chuyển sang tham quan bằng chữ. '+currentLocationStatus()+' Dùng nút hướng dẫn để đi tiếp.';
  }

  function paintUI(announceChange = false) {
    paintLocalAffordance();
    const zone = activeZone();
    app.dataset.zone = zone.id;
    app.dataset.complete = String(complete);
    app.dataset.checkpoint = String(st);
    app.dataset.motion = reducesMotion() ? 'reduced' : 'full';
    $('zone-title').textContent = inspectionTitle(b1OverviewOpen)||currentZoneTitle();
    $('zone-level').textContent = b1OverviewOpen?'B1':zone.level;
    $('fallback-label').textContent = zone.level;
    const walkB1=has3d&&zone.id==='concourse', b1=zone.id==='concourse';
    app.dataset.b1Fare=b1Fare;
    $('objective-eyebrow').textContent = b1 ? 'MÔ PHỎNG · B1' : complete ? 'ĐÃ ĐẾN NƠI' : 'CẢNH MINH HỌA · B2';
    $('objective').textContent = b1 ? 'Khám phá sảnh B1' : complete ? 'Bạn đã đến ke ga Metro số 1' : 'Tìm ke ga Metro số 1';
    $('zone-desc').textContent = b1?(b1Fare==='paid'
      ?'Bạn đã qua cổng mô phỏng. Giếng trời và đồng hồ gốm ở sảnh này.'
        +(walkB1?' Tới lối xuống ke B2 rồi kéo lên trong khung cảnh để nhìn xuống, vẫn đứng ở B1.':'')
      :'Chọn điểm đến hoặc tự đi. Qua cổng soát vé 1 để xem giếng trời.')
      :complete?'Bạn có thể nhìn quanh ke ga B2 hoặc trở lại sảnh B1.':zone.desc;
    paintSeparateScope();
    guide.hidden=walkB1; // One destination picker owns the visual B1 visit.
    if(transitOpen)transitOpen.hidden=!walkB1;
    if(textFareOut)textFareOut.hidden=has3d||!b1||b1Fare!=='paid';
    if(transitReturn)transitReturn.hidden=!transitResume||zone.id==='concourse';
    const textAction = !has3d && (b1?(b1Fare==='public'?(st<1?'Tới cổng soát vé 1':'Qua cổng (mô phỏng)'):
      st<=2?'Đọc về giếng trời':'Xem riêng khu xuống B2'):
      window.MetroStationWayfinding?.labelTextAction?.(zone.id,st,complete));
    guideLabel.textContent = bearingText || textAction || (complete ? 'Về sảnh B1' :
      (atStairHead() ? 'Tiếp tục theo hướng dẫn' : (activeCheckpoint()?.label || (walkB1?'Chọn điểm đến trong B1':zone.advanceLabel))));
    setGuideAvailability();
    motion.setAttribute('aria-pressed', String(reducesMotion()));
    $('b1-text-reference-note').hidden=has3d||!b1||b1Fare!=='public';
    const dots = $('scene-steps');
    dots.hidden=walkB1;
    dots.replaceChildren(...zones.map((_,i) => {
      const span = document.createElement('span');
      span.className = 'step-dot';
      span.dataset.current = String(zix === i);
      return span;
    }));
    if (announceChange) announceVisit(complete ? 'Đã đến nơi. Bạn đang ở ke ga Metro số 1, tầng B2.' : `${zone.level}. ${zone.title}. ${zone.desc}`);
  }

  function segmentBlocked(a,b,obstacles=[]) {
    return obstacles.some(box=>{
      let enter=0,leave=1;
      for(const [axis,lo,hi] of [['x',box.minX,box.maxX],['z',box.minZ,box.maxZ]]){
        const d=b[axis]-a[axis];
        if(Math.abs(d)<1e-9){
          if(a[axis]<=lo||a[axis]>=hi)return false;
        }else{
          const l=(lo-a[axis])/d,h=(hi-a[axis])/d;
          enter=Math.max(enter,Math.min(l,h));leave=Math.min(leave,Math.max(l,h));
          if(enter>=leave)return false;
        }
      }
      return true;
    });
  }

  // Clip one movement segment against the union of public walk
  // rectangles. Coverage must be continuous, so neither a quick tap nor
  // an automatic corridor corner can skip across a solid wall.
  function walkSegment(a0,b0,regions){
    if(!regions?.length)return true;
    const ranges=[];
    for(const r of regions){
      let lo=0,hi=1;
      const [a,b]=r.local?[r.local(a0),r.local(b0)]:[a0,b0];
      for(const [k,min,max] of [['x',r.minX,r.maxX],['z',r.minZ,r.maxZ]]){
        const d=b[k]-a[k],epsilon=1e-7;
        if(Math.abs(d)<epsilon){if(a[k]<min-epsilon||a[k]>max+epsilon){lo=2;break;}}
        else{
          const s=(min-a[k])/d,t=(max-a[k])/d;
          lo=Math.max(lo,Math.min(s,t));hi=Math.min(hi,Math.max(s,t));
          if(lo>hi+epsilon)break;
        }
      }
      if(lo<=hi+1e-7)ranges.push([lo,hi]);
    }
    let end=0;
    ranges.sort((p,q)=>p[0]-q[0]);
    for(const [lo,hi] of ranges){
      if(lo>end+1e-7)break;
      end=Math.max(end,hi);
      if(end>=1-1e-7)return true;
    }
    return false;
  }
  // Slide candidates for a blocked step: inside a skewed walk region its own
  // axes come first, then each world axis, larger first.
  function slides(from,to,zone) {
    const dx = to.x-from.x, dz = to.z-from.z;
    const alongX = [to.x,from.z], alongZ = [from.x,to.z];
    const inside = r => {
      const p = r.local(from);
      return p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ;
    };
    return [...(zone.walkRegions||[]).filter(r => r.axis && inside(r)).flatMap(({axis}) => {
      const along = dx*axis.x+dz*axis.z, across = dz*axis.x-dx*axis.z;
      return [[from.x+along*axis.x,from.z+along*axis.z],[from.x-across*axis.z,from.z+across*axis.x]];
    }), ...(Math.abs(dx) >= Math.abs(dz) ? [alongX,alongZ] : [alongZ,alongX])];
  }
  function ruleBounds(candidate) {
    const zone = activeZone();
    if (zone.bounds) {
      const {minX,maxX,minZ,maxZ} = zone.bounds;
      candidate.x = clamp(candidate.x,minX,maxX);
      candidate.z = clamp(candidate.z,minZ,maxZ);
    }
    const free = (x,z) => !zone.obstacles?.some(obstacle => (
      x > obstacle.minX && x < obstacle.maxX && z > obstacle.minZ && z < obstacle.maxZ
    )) && zone.canWalk?.({x,z}) !== false;
    if (!free(candidate.x,candidate.z)) {
      // Slide along whatever blocks a diagonal step: keep the larger axis if it is clear.
      [candidate.x,candidate.z] = slides(pose,candidate,zone).find(([x,z]) => free(x,z)) || [pose.x,pose.z];
    }
    return candidate;
  }

  // Only assist straight forward steps after a left turn in the bay.
  // Approach the centre of the mouth before following the inclined run.
  // Do not rotate the camera, increase speed or bypass segment collision.
  // The whole bay can feed the assisted step, even where the walker
  // is outside the narrower straight run's projected width.
  function canTurnIntoExit3(from,passage){
    return passage&&!returnArm&&from.z>=passage.bend.minZ;
  }
  function enteringExit3(from,passage){
    return canTurnIntoExit3(from,passage)&&
      Math.abs(normalizeAngle(from.yaw-passage.three.yaw))<.32;
  }
  function exit3Step(from,passage,distance){
    const {three,neck,regions}=passage;
    const local=three.local(from);
    if(local.z>=three.approach.end)return null;
    const target=three.point(0,0);
    // From the outer edge the straight segment to the opening can cut
    // its jamb. Line up on the connector side before crossing the corner.
    if(from.x>=neck.maxX&&!walkSegment(from,target,regions)){
      const dx=neck.maxX-from.x,dz=target.z-from.z;
      const k=Math.min(1,distance/Math.hypot(dx,dz));
      return {x:from.x+dx*k,z:from.z+dz*k};
    }
    const gap=local.z<0?Math.hypot(target.x-from.x,target.z-from.z):0;
    if(gap>distance){
      const f=distance/gap;
      return {x:from.x+(target.x-from.x)*f,z:from.z+(target.z-from.z)*f};
    }
    // Spend only the remainder of a tap past the mouth. A full step
    // towards a nearby target would overshoot into the opposite wall.
    const start=gap?target:from;
    return {x:start.x+Math.sin(three.yaw)*(distance-gap),z:start.z+Math.cos(three.yaw)*(distance-gap)};
  }
  function shift(from,forward,strafe) {
    const zone=activeZone(),passage=zone.layout?.eastPassage;
    const step=forward>0&&!strafe&&enteringExit3(from,passage)&&exit3Step(from,passage,forward);
    const to=ruleBounds({...from,...(step||{
      x:from.x+Math.sin(from.yaw)*forward+Math.cos(from.yaw)*strafe,
      z:from.z+Math.cos(from.yaw)*forward-Math.sin(from.yaw)*strafe})});
    // A key or tap can span a thin fare paddle or B2 post with both
    // endpoints clear. Keep the fare and walk-region checks local to B1.
    const clear=to=>{
      if(zone.id==='platform')return !segmentBlocked(from,to,zone.obstacles);
      return zone.id!=='concourse'||(!segmentBlocked(from,to,zone.obstacles)&&
        walkSegment(from,to,zone.walkRegions)&&currentFareAllows(from,to,zone));
    };
    if(clear(to))return to;
    // A diagonal step that clips a corner still slides along its larger clear axis.
    return slides(from,to,zone).map(([x,z])=>ruleBounds({...to,x,z}))
      .find(p=>(p.x!==from.x||p.z!==from.z)&&clear(p))||{...from};
  }

  function focusWalkScene(){
    const target=has3d?canvas:$('zone-title');
    if(!target)return;
    target.focus({preventScroll:true});
    const viewport=$('station-walkthrough');
    const bounds=viewport.getBoundingClientRect();
    if(bounds.top<0||bounds.bottom>window.innerHeight)
      viewport.scrollIntoView({block:'start'});
  }

  function openSeparateTransit(){
    if(zix!==0||guideBusy())return;
    stopForwardHold({cancelled:true});endCanvasCapture();keys.clear();animation=null;
    b2Source='separate';app.dataset.b2Source='separate';
    transitResume={pose:{...pose},zoom,st,routeId,routePhase,fare:b1Fare};
    openZone(1,false);
    announce('Đang xem riêng khu xuống B2. Chưa mô phỏng đường nối từ sảnh B1.');
    focusWalkScene();
  }

  function restoreB1(){
    if(!transitResume){openZone(0);return;}
    const saved=transitResume;transitResume=null;
    b2Source='separate';delete app.dataset.b2Source;
    stopForwardHold({cancelled:true});endCanvasCapture();keys.clear();animation=null;
    zix=0;complete=false;st=saved.st;bearingText='';pose=saved.pose;
    routeId=saved.routeId;routePhase=saved.routePhase;b1Fare=saved.fare;tellB1Overview(false);
    zoom=saved.zoom;
    paintUI();render();
    focusWalkScene();
    announce('Đã trở lại đúng vị trí ở sảnh B1.');
  }

  transitOpen?.addEventListener('click',openSeparateTransit);
  transitReturn?.addEventListener('click',restoreB1);

  function openZone(index, speak = true) {
    stopForwardHold();
    zix = index;
    if(index===0){b1Fare='public';if(b1RouteSelect)b1RouteSelect.value='gates';}
    zoom = 1;
    routePhase='idle';routeId='';manualBranch='';inwardExit1=false;returnArm=null;
    app.dataset.b1Route='';app.dataset.b1RouteStop='idle';app.dataset.b1Branch='';app.dataset.b1Common='false';
    tellB1Overview(false);
    bearingText = '';
    st = 0;
    complete = false;
    pose = {...CAMERA_DEFAULT,...activeZone().camera};
    paintUI(speak);
    render();
  }

  function endAnimation() {
    if (!animation) return;
    const a = animation;
    animation = null;
    setGuideAvailability();
    pose = {...a.to};
    if (a.done) a.done();
    else { paintUI(); render(); }
  }

  function schedule() {
    if (frame === null) frame = requestAnimationFrame(tick);
  }

  function animateTo(to, duration, done, blocking = false, detour = null) {
    if (animation?.blocking) return;
    animation = null;
    if (reducesMotion() || !has3d || duration <= 0) {
      pose = {...to};
      if (done) done();
      else render();
      return;
    }
    animation = {from:{...pose}, to:{...to}, start:performance.now(), duration, done, blocking};
    if(detour?.points.length){
      const from=animation.from;
      const route=[from,...detour.points,to],lengths=[0];
      for(let i=1;i<route.length;i++)lengths.push(lengths.at(-1)+Math.hypot(route[i].x-route[i-1].x,route[i].z-route[i-1].z));
      const total=lengths.at(-1);
      const viewKeys=['y','pitch','fov','horizontalFov','centerY'];
      const path=route.map((point,i)=>{
        const u=lengths[i]/total;
        return {...point,yaw:normalizeAngle(from.yaw+normalizeAngle(to.yaw-from.yaw)*u),
          ...Object.fromEntries(viewKeys.map(key=>[key,from[key]+(to[key]-from[key])*u]))};
      });
      Object.assign(animation,{path,lengths,total,duration:Math.min(detour.maxDuration,540+total*176)});
    }
    // Script blocks activation while animating; unlike native .disabled this
    // keeps keyboard focus on the Guide, so Enter can continue the tour.
    if (blocking) setGuideAvailability();
    schedule();
  }

  function guidedFloorDetour(from,to,zone,{fareSide=null}={}) {
    const {bounds,obstacles=[],paidInterior,walkRegions}=zone;
    if(!bounds||!obstacles.length)return null;
    const active=fareSide==='public'&&paidInterior?[...obstacles,paidInterior]:obstacles;
    const blocked=(a,b)=>segmentBlocked(a,b,active)||!walkSegment(a,b,walkRegions)||
      (fareSide==='paid'&&paidInterior&&!walkSegment(a,b,[paidInterior]));
    if(!blocked(from,to))return null;
    const nodes=[from,to,...(zone.navPoints||[]).filter(p=>!blocked(p,p))];
    for(const b of active)
      for(const x of [b.minX-.12,b.maxX+.12])
        for(const z of [b.minZ-.12,b.maxZ+.12]){
          const p={x,z};
          if(x>=bounds.minX&&x<=bounds.maxX&&z>=bounds.minZ&&z<=bounds.maxZ&&!blocked(p,p))nodes.push(p);
        }

    // Distances through visible authored collision corners, only for the
    // occasional photo approach blocked by an authored column or the stair.
    const cost=nodes.map(()=>Infinity),previous=nodes.map(()=>-1),done=nodes.map(()=>false);
    const length=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
    cost[0]=0;
    for(let k=0;k<nodes.length;k++){
      let best=-1;
      for(let i=0;i<nodes.length;i++)if(!done[i]&&Number.isFinite(cost[i])&&(best<0||cost[i]<cost[best]))best=i;
      if(best===-1||best===1)break;
      done[best]=true;
      for(let j=0;j<nodes.length;j++)if(!done[j]){
        const next=cost[best]+length(nodes[best],nodes[j]);
        if(next<cost[j]&&!blocked(nodes[best],nodes[j])){cost[j]=next;previous[j]=best;}
      }
    }
    if(previous[1]<0)return [];
    const route=[to];
    for(let j=previous[1];j>=0;j=previous[j])route.unshift(nodes[j]);

    const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
    const rounded=[];
    for(let i=1;i<route.length-1;i++){
      const a=route[i-1],corner=route[i],b=route[i+1];
      const span=Math.min(.34,length(corner,a)*.35,length(corner,b)*.35);
      const lead=lerp(corner,a,span/length(corner,a)),trail=lerp(corner,b,span/length(corner,b));
      const arc=[lead,.25,.50,.75,trail].map(q=>typeof q==='number'
        ?lerp(lerp(lead,corner,q),lerp(corner,trail,q),q):q);
      const test=[rounded.at(-1)||from,...arc,b];
      if(test.slice(1).every((p,j)=>!blocked(test[j],p)))rounded.push(...arc);
      else rounded.push(corner);
    }
    return rounded;
  }

  // Preserve the two distinct approaches as real floor routes: a short
  // curve-side approach near Gate 1 and a walk along the glass near Gate 2.
  // Every optional waypoint still goes through the existing collision planner;
  // if the visitor approaches unusually, fall back to a reachable short path.
  function b1DestinationDetour(from,to,zone,id){
    const detour=(a,b)=>guidedFloorDetour(a,b,zone,{fareSide:b1Fare});
    const direct=()=>detour(from,to);
    const anchors=zone.b1RouteAnchors?.[id];
    if(b1Fare!=='paid'||!anchors?.length||Math.hypot(from.x-to.x,from.z-to.z)<2.65)return direct();
    // Waypoints describe the visitor's path before the landing, not the
    // slope below it. Skip passed waypoints along either approach.
    const stair=id==='b2-west'||id==='b2-stairs';
    const approach=Math.sign(anchors.at(-1).z-anchors[0].z);
    const via=stair?anchors.filter(p=>(p.z-from.z)*approach>=-.75):anchors;
    const {ev2Entry}=zone.fare;
    if(id==='ev2'&&from.x<=-4.1&&from.z>=zone.layout.clearHall.minZ&&from.z<=ev2Entry.z+3.2)return direct();
    const result=[];
    let prev=from;
    for(const next of [...via,to]){
      if(Math.hypot(next.x-prev.x,next.z-prev.z)<.015)continue;
      const route=detour(prev,next);
      if(route&&!route.length)return direct();
      if(route)result.push(...route);
      if(next!==to)result.push(next);
      prev=next;
    }
    return result.length?result:null;
  }

  function stopB1Route(speak=true){
    if(!animation?.b1Route)return false;
    animation=null; routePhase='paused';
    setGuideAvailability();paintB1Route();
    if(speak)announce('Đã dừng đi tự động. Dùng các nút mũi tên để đi tiếp.');
    return true;
  }
  function walkB1Route(id){
    const zone=activeZone();
    if(!has3d||zone.id!=='concourse'||(guideBusy()&&!animation?.b1Route))return;
    if(animation?.b1Route)stopB1Route(false);
    if(id==='home'&&b1Fare==='paid')id='gate-out';
    const to=fareDestination(id);
    if(!to){announce('Hãy qua cổng mô phỏng trước khi chọn điểm ở phía bên kia.');return;}
    const targetName=b1Names[id]||'điểm đến';
    stopForwardHold({cancelled:true});endCanvasCapture();keys.clear();animation=null;tellB1Overview(false);
    const from={...pose},detour=b1DestinationDetour(from,to,zone,id);
    if(detour&&!detour.length){
      announce('Chưa tìm được lối đi trong mô phỏng từ vị trí này. Hãy thử lùi ra sảnh.');render();return;
    }
    inwardExit1=false;returnArm=null;
    if([...b1RouteSelect.options].some(option=>option.value===String(id)&&!option.disabled))
      b1RouteSelect.value=String(id);
    routeId=String(id);routePhase='walking';
    const arrive=()=>{
      routePhase='arrived';
      setGuideAvailability();render();
      announce(isExit(id)?'Đã đến điểm dừng trong nhà của '+targetName+'.':'Đã đến '+targetName+' tại B1.');
    };
    if(reducesMotion()||Math.hypot(from.x-to.x,from.z-to.z)<.08){
      pose={...CAMERA_DEFAULT,...to};arrive();return;
    }
    const raw=[from,...(detour||[]),to].filter((p,i,list)=>i===0||Math.hypot(p.x-list[i-1].x,p.z-list[i-1].z)>1e-6);
    const first=raw[1],distance=Math.hypot(first.x-from.x,first.z-from.z);
    if(distance>.84){
      const k=.64/distance;
      raw.splice(1,0,{x:from.x+(first.x-from.x)*k,z:from.z+(first.z-from.z)*k});
    }
    const points=raw.map((p,i,list)=>{
      if(i===0)return from;
      if(i===list.length-1)return {...CAMERA_DEFAULT,...to};
      const nxt=list[i+1];
      return {...CAMERA_DEFAULT,...p,yaw:Math.atan2(nxt.x-p.x,nxt.z-p.z),pitch:.036,fov:1.04,horizontalFov:1.27};
    });
    const lengths=[0];
    for(let i=1;i<points.length;i++)lengths.push(lengths.at(-1)+Math.hypot(points[i].x-points[i-1].x,points[i].z-points[i-1].z));
    const total=lengths.at(-1);
    animation={b1Route:true,path:points,lengths,total,start:performance.now(),
      duration:Math.min(17500,1150+total*252),to:points.at(-1),blocking:true,done:arrive};
    bearingText='';
    setGuideAvailability();render();
    announce('Đang đi bộ tới '+targetName+' trong sảnh B1.');
    schedule();
  }
  function crossFare(){
    if(!inB1()||guideBusy())return;
    if(has3d&&!atFareCrossing()){walkB1Route(b1Fare==='paid'?'gate-out':'gates');return;}
    const zone=activeZone(),enter=b1Fare==='public',fare=zone.fare,entry=gatePose(),p=enter?fare?.firstPaid:fare?.publicGate;
    // Only the explicit crossing can retract the centre rail.
    const fixed=zone.obstacles.filter(o=>o!==fare.barrier);
    const direct=Boolean(p&&!segmentBlocked(pose,p,fixed)&&walkSegment(pose,p,zone.walkRegions));
    const viaEntry=Boolean(!direct&&entry&&p&&
      !segmentBlocked(pose,entry,fixed)&&walkSegment(pose,entry,zone.walkRegions)&&
      !segmentBlocked(entry,p,fixed)&&walkSegment(entry,p,zone.walkRegions));
    if(has3d&&!direct&&!viaEntry){
      announce('Hãy đứng ở điểm dừng trước cổng để đi qua.');return;
    }
    stopForwardHold({cancelled:true});endCanvasCapture();keys.clear();tellB1Overview(false);
    const done=()=>{
      b1Fare=enter?'paid':'public';
      st=enter?2:1;routePhase='idle';routeId='';bearingText='';
      if(b1RouteSelect)b1RouteSelect.value=enter?'lotus':'gates';
      paintUI();render();
      announce(enter?'Đã qua cổng mô phỏng. Giếng trời và đồng hồ gốm ở phía sảnh trong.':
        'Đã ra sảnh ngoài qua cổng mô phỏng. Có thể chọn nhánh lối ra.');
    };
    if(!has3d){done();return;}
    const heading=normalizeAngle((fare?.publicGate?.yaw||0)+(enter?0:Math.PI));
    // Turn at the aligned gate first, then walk in the same scene. No
    // segment across the fare boundary is generated by ordinary movement.
    const end={...CAMERA_DEFAULT,...p,yaw:heading};
    const passGate=()=>{
      animateTo({...pose,yaw:heading,pitch:.01},200,()=>{
        // Leaving, finish facing along the public corridor instead of the wall opposite the gate.
        const turn=!enter&&Number.isFinite(fare.exitYaw);
        animateTo(end,1070,turn?()=>{animateTo({...end,yaw:fare.exitYaw,pitch:.02},320,done,true);render();}:done,true);
        if(animation)animation.fareCrossing=true;
        render();
      },true);
      render();
    };
    if(viaEntry){
      animateTo({...CAMERA_DEFAULT,...entry,yaw:heading,pitch:.01},280,passGate,true);
      render();
    }else passGate();
  }
  b1FareTransition?.addEventListener('click',crossFare);
  textFareOut?.addEventListener('click',()=>{crossFare();guide.focus({preventScroll:true});});
  b1RouteGo?.addEventListener('click',()=>{if(!stopB1Route())walkB1Route(b1RouteSelect?.value);else render();});
  cancelInward?.addEventListener('click',()=>{
    returnArm=null;
    render();
    focusWalkScene();
    announce('Đã dừng chỉ dẫn về sảnh.');
  });
  b1Inward?.addEventListener('click',()=>{
    if(!inB1()||guideBusy()||b1OverviewOpen||b1Fare!=='public')return;
    const zone=activeZone(),branch=zone.branchAt?.(pose);
    const stop=zone.exitStops?.[branch],passage=zone.layout.eastPassage;
    if(!stop&&!passage.inCommon(pose))return;
    stopForwardHold({cancelled:true});endCanvasCapture();keys.clear();
    // Remember the originating arm on repeated turns in the common area.
    if(!branch)returnArm??='common';
    else returnArm=branch===2||branch===3?branch:null;
    const inward=returnArm?passage.inward(pose):stop.yaw+Math.PI;
    pose={...pose,yaw:normalizeAngle(inward),pitch:.025};
    routePhase='idle';routeId='';
    inwardExit1=branch===1;
    if(inwardExit1&&b1RouteSelect.value==='1')b1RouteSelect.value='gates';
    render();
    focusWalkScene();
    announce(inwardExit1?'Đã quay vào sảnh. Dùng W hoặc nút Tiến, rồi theo hướng sảnh ngoài trong mô phỏng.':
      'Đã quay mặt về phía sảnh ngoài. Có thể tự đi hoặc chọn điểm đến.');
  });
  b1ExitWalks?.addEventListener('click',event=>{
    const id=event.target.closest('button')?.dataset.b1ExitWalk;
    if(isExit(id)&&b1Fare==='public')walkB1Route(id);
  });
  exitWalkTo?.addEventListener('click',()=>{
    const id=exitWalkTo.dataset.b1ExitWalk,dialog=$('exit-dialog');
    if(!dialog?.open||!has3d||!inB1()||guideBusy()||!isExit(id))return;
    dialog.close('walk-to-exit');
    if(b1Fare==='paid'){
      focusWalkScene();
      announce('Hãy quay qua cổng soát vé để ra sảnh ngoài trước khi chọn lối '+id+'.');
      return;
    }
    walkB1Route(id);
    focusWalkScene();
  });
  b1RouteSelect?.addEventListener('change',render);
  $('b1-map')?.addEventListener('toggle',render);
  app.addEventListener('metro-station:leave-walk',()=>{stopForwardHold({cancelled:true});endCanvasCapture();keys.clear();animation=null;render();});
  $('ground-open')?.addEventListener('click',()=>{if(stopB1Route(false))render();});

  function descend() {
    const path = window.MetroStationWorld?.descent;
    if (!has3d || reducesMotion() || !Array.isArray(path) || path.length < 2) { openZone(zix+1); return; }
    const view = {...CAMERA_DEFAULT,...pose};
    const first = {...CAMERA_DEFAULT,...path[0]};
    const yawError = normalizeAngle(first.yaw-view.yaw);
    const pitchError = first.pitch-view.pitch;
    const yawDelta = Math.abs(yawError)>.52 ? yawError : 0;
    const pitchDelta = Math.abs(pitchError)>.31 ? pitchError : 0;
    // The visitor may turn freely before deliberately asking to descend. Gently
    // face the steps while stationary before starting the very same walk.
    const align = yawDelta || pitchDelta ? {
      from:view,yawDelta,pitchDelta,
      duration:Math.max(400,Math.abs(yawDelta)*1500/1.68,Math.abs(pitchDelta)*1500/.78),
    } : null;
    const facing = align ? {...view,yaw:normalizeAngle(view.yaw+yawDelta),pitch:view.pitch+pitchDelta} : view;
    const points = [facing,...path.map(p=>({...CAMERA_DEFAULT,...p}))];
    let total = 0;
    const lengths = [0];
    for(let i=1;i<points.length;i++) {
      const a=points[i-1], b=points[i];
      total += Math.max(.35,Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z));
      lengths.push(total);
    }
    bearingText = align ? 'Đang xoay về thang bộ…' : 'Đang xuống tầng B2…';
    animation = {path:points,lengths,total,align,start:performance.now(),duration:5200,to:points.at(-1),blocking:true,done:()=>openZone(zix+1)};
    paintUI();
    announce(align ? 'Đang xoay tại chỗ về phía thang bộ.' : 'Đang đi xuống B2 từ lối thang bộ.');
    schedule();
  }

  function descendFromB1(){
    if(!atB2Portal()||guideBusy())return;
    stopForwardHold({cancelled:true});endCanvasCapture();keys.clear();animation=null;
    b2Source='continuous';app.dataset.b2Source='continuous';
    transitResume={pose:{...pose},zoom,st,routeId,routePhase,fare:b1Fare};
    zix=1;zoom=1;routePhase='idle';routeId='';bearingText='';st=0;complete=false;tellB1Overview(false);
    // Preserve the live head view across the change of coordinate frame.
    const {layout}=window.MetroStationWorld.zones[0];
    const {flightFootZ}=activeZone().scene.platformLift;
    pose={...pose,x:pose.x-(layout.east.minX+layout.east.maxX)/2,
      y:pose.y-layout.platformY,z:pose.z-layout.feet.east+flightFootZ};
    paintUI(false);render();
    descend();
  }

  app.addEventListener('metro-station:descend',()=>{
    if(atB2Portal()){descendFromB1();return;}
    if(!atStairHead())return;
    keys.clear();pointer=null;
    descend();
  });
  app.addEventListener('metro-station:graphics-unavailable',event=>{
    event.preventDefault();
    if(!has3d)return;
    const focused=document.activeElement;
    const recoverFocus=Boolean(focused?.closest('#view-canvas,.movement,#motion-toggle,.wf-stair-action,.b1-view-controls,#b1-route-panel'));
    stopB1Route(false);
    tellB1Overview(false);
    if(b1PublicView)b1PublicView.hidden=true;
    if(b1ViewReturn)b1ViewReturn.hidden=true;
    has3d=false;
    stopForwardHold();
    keys.clear();pointer=null;
    app.dataset.scene='fallback';app.dataset.engine='text';
    $('fallback-note').hidden=false;
    if(b1RoutePanel)b1RoutePanel.hidden=true;
    document.querySelector('.movement').hidden=true;
    motion.hidden=true;
    // A requested scene change may finish while rendering is lost. Keep
    // the accessible status to one notice that includes the actual result.
    withoutInterimStatus(()=>{
      if(animation)endAnimation();
      else paintUI();
    });
    window.MetroStationWayfinding?.mark(null);
    announce(textFallbackStatus());
    if(recoverFocus&&!guideBusy())guide.focus({preventScroll:true});
  });

  function renderManual(dt) {
    let forward = Number(keys.has('w') || keys.has('arrowup')) - Number(keys.has('s') || keys.has('arrowdown'));
    let strafe = Number(keys.has('d')) - Number(keys.has('a'));
    if (forward && strafe) { forward *= .7071; strafe *= .7071; }
    const rotation = Number(keys.has('arrowright'))-Number(keys.has('arrowleft'));
    if (rotation) pose.yaw = normalizeAngle(pose.yaw+rotation*1.65*dt);
    if (forward || strafe) pose = shift(pose, forward*2.35*dt, strafe*2.35*dt);
    if (forward || strafe || rotation) render();
  }

  function tick(now) {
    frame = null;
    const elapsed = lastTime ? Math.max(0,(now-lastTime)/1000) : .016;
    const dt = Math.min(.045,elapsed);
    lastTime = now;
    // DOM lostpointercapture can arrive only on the next pointer event.
    // Check the actual capture while the finger is still stationary as well.
    if(heldForward?.captured&&!forwardButton.hasPointerCapture(heldForward.id)){
      if(stopForwardHold({cancelled:true})&&!animation)render();
    }
    if (animation) {
      const a = animation;
      let sinceStart = now-a.start;
      if(a.b1Route){
        // If this renderer loses frames, slow the simulated walk rather
        // than skip half a corridor in a single frame to catch up.
        const delta=Math.max(0,now-(a.routeTick??a.start));
        a.routeTick=now;
        a.routeElapsed=(a.routeElapsed||0)+Math.min(100,delta);
        sinceStart=a.routeElapsed;
      }
      setWalkProgress(sinceStart,a.duration+(a.align?.duration||0));
      if(a.align&&sinceStart<a.align.duration){
        const q=clamp(sinceStart/a.align.duration,0,1),ease=q*q*(3-2*q);
        const {from,yawDelta,pitchDelta}=a.align;
        pose={...from,yaw:normalizeAngle(from.yaw+yawDelta*ease),pitch:from.pitch+pitchDelta*ease};
        render();
        if(animation)schedule();
        return;
      }
      if(a.align&&!a.align.completed){
        a.align.completed=true;
        bearingText='Đang xuống tầng B2…';
        paintUI();
        announce('Đang đi xuống B2 từ lối thang bộ.');
      }
      const t = clamp((sinceStart-(a.align?.duration||0))/a.duration,0,1);
      if (t >= 1) endAnimation();
      else {
        const ease = t*t*(3-2*t);
        let from=a.from,to=a.to,u=ease;
        if(a.path){
          const at=ease*a.total;
          let i=1;while(i<a.path.length-1&&a.lengths[i]<at)i++;
          from=a.path[i-1];to=a.path[i];
          u=(at-a.lengths[i-1])/(a.lengths[i]-a.lengths[i-1]);
        }
        const lerp = k => from[k]+(to[k]-from[k])*u;
        pose = {...from, x:lerp('x'), y:lerp('y'), z:lerp('z'),
          yaw:normalizeAngle(from.yaw+normalizeAngle(to.yaw-from.yaw)*u),pitch:lerp('pitch'),
          fov:lerp('fov'),horizontalFov:lerp('horizontalFov'),centerY:lerp('centerY')};
        render();
      }
    } else if (heldForward && now >= heldForward.after) {
      const seconds = heldForward.started ? Math.min(.12,elapsed) : .016;
      heldForward.started = true;
      // Keep ordinary small collision probes even when the software GPU
      // drops a frame. Holding stays on B1 and cannot activate any waypoint.
      const parts = Math.max(1,Math.ceil(seconds/.04));
      for(let i=0;i<parts;i++)pose = shift(pose,4.1*seconds/parts,0);
      render();
    } else if (keys.size) renderManual(dt);
    if (animation || keys.size || heldForward) schedule();
    else lastTime = 0;
  }

  function reachCheckpoint(intro = '') {
    st += 1;
    const zone = activeZone();
    if (st < (zone.checkpoints?.length || 0)) {
      paintUI();
      render();
      announceVisit(`Đã tới điểm chỉ dẫn. Tiếp theo: ${guideLabel.textContent}.`,intro);
    } else if (zix+1 < zones.length) {
      if (zone.holdAfterCheckpoints) {
        paintUI();
        render();
        announceVisit(`Đã tới điểm chỉ dẫn. Tiếp theo: ${zone.advanceLabel}.`,intro);
      } else openZone(zix+1);
    } else {
      complete = true;
      paintUI(!intro);
      render();
      if(intro)announceVisit('Đã đến nơi. Bạn đang ở ke ga Metro số 1, tầng B2.',intro);
    }
  }

  guide.addEventListener('keydown',event=>{
    // A held Enter can repeat after unlock; a Space pressed while busy
    // can queue a release-click after unlock. A fresh available press
    // keeps its native behavior, as do pointer and assistive clicks.
    const activation=event.key==='Enter'||event.key===' '||event.key==='Spacebar';
    if(activation&&(guideBusy()||event.repeat))event.preventDefault();
  });
  guide.addEventListener('click', () => {
    if (animation?.blocking) return;
    stopForwardHold();
    tellB1Overview(false);
    zoom=1;
    if (complete) { restoreB1(); return; }
    keys.clear();
    const zone = activeZone();
    if(!has3d&&zone.id==='concourse'){
      if(b1Fare==='public'){
        if(st<1){st=1;paintUI();announce('Bạn đang ở trước cổng soát vé 1. Chọn qua cổng mô phỏng để tiếp tục.');}
        else crossFare();
      }else if(st<=2){st=3;paintUI();announce('Giếng trời hoa sen và đồng hồ gốm nằm trong sảnh đã soát vé, trên sàn B1.');}
      else openSeparateTransit();
      return;
    }
    const next = activeCheckpoint();
    if (!next?.pose) {
      if (has3d&&zone.id==='concourse'){b1RouteSelect?.focus();return;}
      if (zone.id === 'approach' && zix+1 < zones.length && window.MetroStationWorld?.descent) descend();
      else if (zix+1 < zones.length) openZone(zix+1);
      else { complete = true; paintUI(true); render(); }
      return;
    }
    const to = {...CAMERA_DEFAULT,...pose,...next.pose};
    to.yaw = Number.isFinite(next.pose.yaw) ? next.pose.yaw : Math.atan2(to.x-pose.x,to.z-pose.z);
    const dist = Math.hypot(to.x-pose.x,to.z-pose.z);
    const isLotus = zone.id==='concourse'&&next.id==='lotus';
    const sameFloorPhoto = zone.id==='platform'||isLotus||(zone.id==='concourse'&&next.id==='gates');
    const detour=sameFloorPhoto&&has3d?guidedFloorDetour(pose,to,zone,{fareSide:zone.id==='concourse'?b1Fare:null}):null;
    if(detour&&!detour.length){
      if(zone.id==='concourse'){
        announce('Chưa tìm được đường trong mô phỏng. Lùi về sảnh chính hoặc tự đi để chọn góc khác.');
        render();return;
      }
      // If no safe local animation exists, show the promised viewing point
      // explicitly, not a camera that walks through a concrete obstacle.
      const intro=zone.id==='platform'?'Đã đổi góc nhìn trên ke B2. ':'Đã đổi góc nhìn ở sảnh B1. ';
      animateTo(to,0,()=>reachCheckpoint(intro),true);
    }else animateTo(to,dist<.20 ? 0 : Math.min(3200,540+dist*176),reachCheckpoint,true,
      detour?{points:detour,maxDuration:isLotus?3200:4800}:null);
  });

  function returnB1View(){
    if(!b1OverviewOpen)return;
    const trigger=inspectionOpener;
    tellB1Overview(false);render();
    announce('Đã trở về góc đi bộ. '+currentLocationStatus());
    const target=trigger?.isConnected&&!trigger.disabled&&trigger.getClientRects().length?trigger:canvas;
    target.focus({preventScroll:true});
  }
  function inspectB1View(mode,trigger){
    if(!has3d||animation?.blocking||!inspectionPose(zones[0],mode))return;
    if(b1OverviewOpen===mode){returnB1View();return;}
    stopForwardHold({cancelled:true});
    endCanvasCapture();keys.clear();animation=null;
    if(!b1OverviewOpen)inspectionOpener=trigger;
    tellB1Overview(mode);
    render();
    const publicCopy=publicViewCopy.get(mode);
    if(publicCopy){announce(publicCopy.title+'. '+publicCopy.note);return;}
    announce(b1OverviewOpen==='layout'
      ?'Bố cục B1, góc tham chiếu từ sảnh đã soát vé. Chỉ đổi góc nhìn, không di chuyển qua cổng.'
      :b1OverviewOpen==='branches'
        ?'Góc nhìn các nhánh ở sảnh B1. Vị trí chỉ minh họa, không phải chỉ đường.'
        :b1OverviewOpen==='gallery'
          ?'Góc nhìn riêng từ B1 xuống ke Metro 1 ở B2. Lan can kính thẳng ở B1; kính cong nằm trên cửa chắn ke B2. Không mô phỏng đường nối từ sảnh.'
          :'Đã trở về góc nhìn trước. '+currentLocationStatus());
  }
  b1PublicView?.addEventListener('change',()=>{
    viewPickerListOpen=false;
    if(b1PublicView.value)inspectB1View(b1PublicView.value,b1PublicView);
    else returnB1View();
  });
  // Escape should close the picker's open list first and the separate view second, so track
  // (conservatively) whether that list is open; focus stays on the picker for arrow-key browsing.
  let viewPickerListOpen=false;
  b1PublicView?.addEventListener('mousedown',()=>{viewPickerListOpen=!viewPickerListOpen;});
  b1PublicView?.addEventListener('blur',()=>{viewPickerListOpen=false;});
  b1PublicView?.addEventListener('keydown',event=>{
    if([' ','Enter','F4'].includes(event.key)||(event.altKey&&/^Arrow(Up|Down)$/.test(event.key)))viewPickerListOpen=!viewPickerListOpen;
  });
  b1ViewReturn?.addEventListener('click',returnB1View);
  b1LookDown?.addEventListener('click',()=>{
    const view=b1B2View(), fare=activeZone().fare;
    const target=view==='east'?fare?.b2Sight:view==='west'?fare?.westSight:null;
    if(!target)return;
    stopForwardHold({cancelled:true});endCanvasCapture();keys.clear();animation=null;
    if(b1GazeIsActive()){
      pose={...pose,yaw:b1PriorGaze.yaw,pitch:b1PriorGaze.pitch};
      b1PriorGaze=null;render();
      announce('Đã trở về hướng nhìn trước đó ở B1.');
      return;
    }
    const dx=target.x-pose.x,dz=target.z-pose.z;
    // Aim at the B2 island from the actual position; never change floors,
    // advance the route, open the separate gallery, or move the walker.
    const look={x:pose.x,z:pose.z,yaw:Math.atan2(dx,dz),
      pitch:clamp(Math.atan2(target.y-pose.y,Math.hypot(dx,dz)),-.62,.83)};
    b1PriorGaze={yaw:pose.yaw,pitch:pose.pitch,look};
    pose={...pose,...look};render();
    announce('Đang nhìn xuống ke B2 từ đầu thang. Bạn vẫn đứng ở B1.');
  });
  $('reset-button').addEventListener('click', () => {
    transitResume=null;b1PriorGaze=null;animation = null; keys.clear();endCanvasCapture();
    openZone(0);
  });
  motion.addEventListener('click', () => {
    stopForwardHold();
    const reduce = !reducesMotion();
    motionOverride = reduce;
    if(reduce&&stopB1Route(false)){
      paintUI();render();announce('Đã giảm chuyển động và dừng đi tự động tại chỗ.');return;
    }
    const finishesVisit = reduce && guideBusy();
    // The reached stop and the setting belong to the same deliberate action.
    // A live region should not discard the former in a second write.
    if(finishesVisit)withoutInterimStatus(endAnimation);
    else if(reduce&&animation)endAnimation();
    paintUI();
    const setting=reduce?'Đã giảm chuyển động. Các bước chuyển cảnh sẽ đổi ngay.':'Đã bật chuyển động khi đổi cảnh.';
    if(!finishesVisit){paintB1Route();announce(setting);return;}
    if(!has3d){announce(textFallbackStatus()+' '+setting);return;}
    const zone=activeZone(), reached=visitDescription(currentLocationStatus());
    const floor=reached.includes(zone.level)||zone.id==='approach'?'':'Tầng '+zone.level+'. ';
    announce(setting+' '+floor+reached);
  });
  preference.addEventListener?.('change', () => {
    stopForwardHold();
    if (reducesMotion() && animation&&!stopB1Route(false)) endAnimation();
    paintUI();render();
  });

  function nudge(by, rotation) {
    if (!has3d || (animation?.blocking&&!animation.b1Route)) return;
    stopB1Route(false);
    stopForwardHold();
    keys.clear();
    tellB1Overview(false);
    if (rotation) animateTo({...pose,yaw:lookStep(by),pitch:0},200);
    else animateTo(shift(pose,by,0),210);
  }
  $('look-left').addEventListener('click', () => nudge(-.48,true));
  $('look-right').addEventListener('click', () => nudge(.48,true));
  $('walk-back').addEventListener('click', () => nudge(-walkTap,false));
  function stopForwardHold({cancelled=false}={}) {
    if (!heldForward) return false;
    const {id,started} = heldForward;
    heldForward = null;
    if (started || cancelled) suppressForwardClickUntil = performance.now()+750;
    if (forwardButton.hasPointerCapture?.(id)) forwardButton.releasePointerCapture(id);
    return started;
  }
  forwardButton.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    suppressForwardClickUntil = 0;
    rotatedForwardTouch = null;
    stopB1Route(false);
    if(b1OverviewOpen){tellB1Overview(false);render();}
    if (event.pointerType !== 'touch' || !has3d || reducesMotion() || activeZone().id !== 'concourse' || animation?.blocking || pointer || heldForward) return;
    heldForward = {id:event.pointerId, x:event.clientX, y:event.clientY, after:performance.now()+280, started:false};
    try { forwardButton.setPointerCapture?.(event.pointerId); } catch (_) { /* Implicit touch capture also works. */ }
    heldForward.captured=Boolean(forwardButton.hasPointerCapture?.(event.pointerId));
    schedule();
  });
  window.addEventListener('pointermove', event => {
    const h=heldForward;
    if(!h||event.pointerId!==h.id||Math.hypot(event.clientX-h.x,event.clientY-h.y)<24)return;
    if(stopForwardHold({cancelled:true})&&!animation)render();
  });
  for(const name of ['pointerup','pointercancel','lostpointercapture']){
    const target=name==='lostpointercapture'?forwardButton:window;
    target.addEventListener(name,event=>{
      if(heldForward?.id!==event.pointerId)return;
      if(stopForwardHold({cancelled:name!=='pointerup'})&&!animation)render();
    });
  }
  forwardButton.addEventListener('contextmenu',event=>{if(heldForward)event.preventDefault();});
  forwardButton.addEventListener('click', event => {
    // Some touch browsers still synthesize a click at release. Never add
    // another step after a hold, but preserve keyboard/screen-reader clicks.
    // A device rotation may relocate the button without dispatching the
    // old touch's release yet. Drop its click regardless of elapsed time.
    const rotatedRelease=rotatedForwardTouch!==null&&(
      event.pointerId===rotatedForwardTouch||event.pointerType==='touch'||event.pointerId==null
    );
    if(event.detail>0&&(rotatedRelease||performance.now()<suppressForwardClickUntil)){
      suppressForwardClickUntil=0;
      return;
    }
    nudge(walkTap,false);
  });

  function setZoom(value){
    const next=clamp(value,1,1.7);
    if(Math.abs(next-currentZoom())<.001)return false;
    if(b1OverviewOpen)inspectionZoom=next;else zoom=next;
    render();return true;
  }
  canvas.addEventListener('wheel',event=>{
    // Scrolling the page or browser-pinch must work as normal until the
    // visitor explicitly focuses the scene and deliberately wheel-zooms.
    if(!has3d||guideBusy()||document.activeElement!==canvas||event.ctrlKey||event.metaKey||
       Math.abs(event.deltaX)>Math.abs(event.deltaY)||!event.deltaY)return;
    const scale=event.deltaMode===1?18:event.deltaMode===2?canvas.clientHeight:1;
    if(setZoom(currentZoom()*Math.exp(-clamp(event.deltaY*scale,-130,130)*.0027)))event.preventDefault();
  },{passive:false});
  const recognized = new Set(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright']);
  window.addEventListener('keydown', event => {
    const k = event.key.toLowerCase();
    if(k==='escape'&&stopB1Route()){event.preventDefault();render();return;}
    if(k==='escape'&&event.target===b1PublicView&&viewPickerListOpen){viewPickerListOpen=false;return;}
    if(k==='escape'&&!document.querySelector('dialog[open]')&&b1OverviewOpen&&
       (event.target===b1PublicView||!event.target.closest?.('select'))){
      event.preventDefault();returnB1View();return;
    }
    if(has3d&&!guideBusy()&&document.activeElement===canvas&&!event.altKey&&!event.ctrlKey&&!event.metaKey&&['+','=','-','0'].includes(k)){
      event.preventDefault();setZoom(k==='0'?1:currentZoom()*(k==='-'?1/1.14:1.14));return;
    }
    if (!has3d || document.activeElement!==canvas || !recognized.has(k) || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest?.('input,textarea,select,summary,[contenteditable]')) return;
    event.preventDefault();
    stopB1Route(false);
    if (animation?.blocking) return;
    tellB1Overview(false);
    if (reducesMotion()) {
      if (event.repeat || keys.has(k)) return;
      keys.add(k);
      if (k === 'arrowleft' || k === 'arrowright') pose.yaw = normalizeAngle(pose.yaw+(k==='arrowleft' ? -.28 : .28));
      else if (k === 'a' || k==='d') pose = shift(pose,0,k==='a' ? -.45 : .45);
      else pose = shift(pose,k==='w'||k==='arrowup' ? .55 : -.55,0);
      render();
      return;
    }
    animation = null;
    if (!keys.has(k)) {
      keys.add(k);
      renderManual(.042);
    }
    schedule();
  });
  window.addEventListener('keyup', event => {
    if(keys.delete(event.key.toLowerCase())&&!keys.size&&!animation)render();
  });
  function release() {
    const wasHolding=stopForwardHold({cancelled:true});
    const moving=keys.size||pointer||wasHolding;keys.clear();pointer=null;
    if(moving&&!animation&&!document.hidden)render();
  }
  function endCanvasCapture(){
    const drag=pointer;
    pointer=null;
    if(drag&&canvas.hasPointerCapture?.(drag.id))canvas.releasePointerCapture(drag.id);
  }
  function cancelTouchesOnRotation(){
    const held = heldForward;
    const drag = pointer?.touch ? pointer : null;
    if(!held&&!drag)return;
    if(held){
      rotatedForwardTouch=held.id;
      stopForwardHold({cancelled:true});
    }
    if(drag)endCanvasCapture();
    if(!animation&&!document.hidden)render();
  }
  window.addEventListener('orientationchange',cancelTouchesOnRotation,{passive:true});
  window.screen.orientation?.addEventListener?.('change',cancelTouchesOnRotation);
  window.addEventListener('blur', release);
  canvas.addEventListener('blur', release);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      release();
      if (animation&&!stopB1Route(false)) endAnimation();
    } else if(!animation)render();
  });

  window.addEventListener('pointerdown',event=>{
    // A second finger can land outside the canvas in a compact native
    // pinch. Relinquish camera ownership before browser pointercancel.
    if(event.pointerType==='touch'&&!event.isPrimary&&pointer?.reservesVerticalPan){
      endCanvasCapture();
      if(!animation)render();
    }
  },{capture:true,passive:true});

  canvas.addEventListener('pointerdown', event => {
    if(event.pointerType==='touch'&&!event.isPrimary)return;
    if(event.button===0&&stopB1Route(false))render();
    if (event.button !== 0 || pointer || animation?.blocking) return;
    animation = null;
    if(b1OverviewOpen){tellB1Overview(false);render();}
    canvas.focus({preventScroll:true});
    // Short landscape layouts reserve vertical touch drags for scrolling.
    // Chromium can send a move before it cancels an individual scroll.
    const reservesVerticalPan = event.pointerType==='touch' &&
      getComputedStyle(canvas).touchAction.split(/\s+/).includes('pan-y');
    pointer = {id:event.pointerId, x:event.clientX, y:event.clientY,touch:event.pointerType==='touch',reservesVerticalPan};
    canvas.setPointerCapture?.(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer?.id || animation?.blocking) return;
    const dx = event.clientX-pointer.x, dy = event.clientY-pointer.y;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pose.yaw = normalizeAngle(pose.yaw-dx*.007);
    if(!pointer.reservesVerticalPan)pose.pitch = clamp(pose.pitch+dy*.006,-.62,.83);
    render();
  });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) {
    canvas.addEventListener(name, event => {
      if(pointer?.id===event.pointerId){pointer=null;if(!animation)render();}
    });
  }
  if ('ResizeObserver' in window) new ResizeObserver(() => { if (!animation) render(); }).observe(canvas);
  else window.addEventListener('resize', render, {passive:true});
  app.addEventListener('metro-station:wayfinding-ready',()=>{
    if(!has3d)paintUI();
    announceVisit(activeZone().desc);
  });
  openZone(0,false);
  guide.disabled=false; // initial HTML guard only, until event handlers are bound
})();

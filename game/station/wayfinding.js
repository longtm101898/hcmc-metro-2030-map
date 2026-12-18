(function () {
  'use strict';

  const app = document.getElementById('station-app');
  const viewport = app?.querySelector('.viewport');
  const canvas = document.getElementById('view-canvas');
  const guide = document.getElementById('guide-button');
  const guideLabel = document.getElementById('guide-label');
  const desc = document.getElementById('zone-desc');
  const eyebrow = document.getElementById('objective-eyebrow');
  const goal = document.getElementById('objective');
  if (!app || !viewport || !canvas || !guide || !guideLabel || !desc) return;

  const stops = [
    { key: 'concourse', label: 'Sảnh B1' },
    { key: 'gates', label: 'Cổng vé' },
    { key: 'approach', label: 'Lối xuống' },
    { key: 'platform', label: 'Ke B2' },
  ];
  // Descriptions retain the publicly documented landmarks while avoiding
  // exact dimensions, gate numbers, operating routes, or invented paths.
  const textVisits = {
    concourse: [
      'Bạn ở sảnh B1. Giếng trời chiếu sáng xuống sảnh, không mở thẳng xuống B2. Một khoảng thông tầng riêng cho phép nhìn xuống ke Tuyến 1 ở B2.',
      'Giếng trời hình hoa sen đưa ánh sáng vào sảnh. Những thanh mái trắng đan chéo quanh các ô kính.',
      'Dãy cổng soát vé có cánh chắn xanh. Cảnh B1 có các nhánh có thể đi bộ và nút Ảnh tham chiếu lối ra mở riêng bốn góc nhìn. Cảnh xuống ke không mô phỏng đường qua cổng.',
    ],
    approach: [
      'Ở góc nhìn lối xuống, giữa hai dãy lan can kính là một cụm thang bộ và hai thang cuốn.',
      'Từ đầu thang bộ có thể nhìn xuống ke B2 giữa hai dãy cửa chắn. Đoạn đi xuống trong mô phỏng tiếp nối qua cùng một khoảng thông tầng.',
    ],
    platform: [
      'Bạn đã tới ke B2 của Tuyến 1. Đây là ke đảo: sân ga ở giữa, với hai dãy cửa chắn ở hai phía.',
      'Nhìn ngược lên lối xuống, có thể nhận ra lại cụm thang bộ và hai thang cuốn vừa đi qua.',
      'Cửa kính ngăn sân ga với đường ray. Dải gờ nổi chạy dọc mép ke. Bạn đã tham quan xong và có thể quay về sảnh B1.',
    ],
  };
  const textActions = {
    concourse: ['Đọc về giếng trời', 'Đọc về cổng soát vé', 'Đọc về lối xuống ke'],
    approach: ['Đọc về đầu thang bộ', 'Tiếp tục tới ke B2'],
    platform: ['Đọc về cụm thang từ dưới ke', 'Đọc về cửa chắn ke ga', 'Về sảnh B1'],
  };
  function textAt(entries, zone, checkpoint, complete = false) {
    const group = entries[zone];
    if (!group) return '';
    const index = complete ? group.length - 1 : Number(checkpoint) || 0;
    return group[Math.max(0, Math.min(group.length - 1, index))];
  }
  function describeVisit(zone, checkpoint, complete) {
    return textAt(textVisits, zone, checkpoint, complete);
  }
  function labelTextAction(zone, checkpoint, complete) {
    return textAt(textActions, zone, checkpoint, complete);
  }

  const actions = {
    lotus: {label: 'Điểm ngắm giếng trời', zone: 'concourse', maxDepth: 9},
    gates: {label: 'Cổng soát vé', zone: 'concourse', maxDepth: 17},
    stairs: {label: 'Đầu thang xuống', zone: 'approach', maxDepth: 7},
    escalator: {label: 'Đầu thang xuống', zone: 'approach', maxDepth: 7},
    'station-sign': {label: 'Điểm nhìn cụm thang', zone: 'platform', maxDepth: 15},
    'screen-doors': {label: 'Điểm nhìn cửa chắn', zone: 'platform', maxDepth: 12},
  };

  const trail = document.createElement('ol');
  trail.className = 'wf-trail';
  trail.setAttribute('role', 'list');
  trail.setAttribute('aria-label', 'Lộ trình trong bản mô phỏng');
  const steps = stops.map((stop, index) => {
    const item = document.createElement('li');
    const indexLabel = document.createElement('span');
    indexLabel.className = 'wf-number';
    indexLabel.setAttribute('aria-hidden', 'true');
    indexLabel.textContent = String(index + 1);
    item.append(indexLabel, document.createTextNode(stop.label));
    trail.append(item);
    return item;
  });
  const callout = document.createElement('span');
  callout.className = 'wf-cue';
  callout.hidden = true;
  callout.setAttribute('aria-hidden', 'true');
  const cueLabel = document.createElement('span');
  cueLabel.className = 'wf-cue-label';
  callout.append(cueLabel);
  const localDescent = document.createElement('button');
  localDescent.className = 'wf-stair-action';
  localDescent.type = 'button';
  localDescent.hidden = true;
  localDescent.setAttribute('aria-label', 'Xuống B2 bằng thang bộ');
  const stairIcon = document.createElement('span');
  stairIcon.className = 'wf-stair-icon';
  stairIcon.setAttribute('aria-hidden', 'true');
  stairIcon.textContent = '↓';
  const localLabel = document.createTextNode('Xuống B2');
  localDescent.append(stairIcon, localLabel);
  const localStatus = document.createElement('span');
  localStatus.className = 'sr-only';
  localStatus.setAttribute('role', 'status');
  localStatus.setAttribute('aria-live', 'polite');
  const dock = document.createElement('div');
  dock.className = 'wf-dock';
  dock.append(trail, localDescent);
  viewport.append(callout, dock, localStatus);
  app.dataset.wayfinding = 'ready';

  const guideBlocked = () => guide.disabled || guide.getAttribute('aria-disabled') === 'true';

  let manualTransfer = null;
  localDescent.addEventListener('click', () => {
    if(localDescent.hidden||guideBlocked())return;
    const zone=app.dataset.zone;
    if(zone==='concourse'&&app.dataset.atGates==='true'){
      manualTransfer='approach';
      app.dispatchEvent(new Event('metro-station:view-approach'));
    }else if(zone==='approach'&&app.dataset.atStairs==='true'){
      manualTransfer='platform';
      app.dispatchEvent(new Event('metro-station:descend'));
    }
  });
  const touch = window.matchMedia('(pointer: coarse)');
  const help = document.getElementById('control-help');
  const keyHelp = document.getElementById('key-description');
  const shownHelp = help?.querySelector('p');
  const visualHelp = shownHelp?.textContent;
  const textHelp = 'Chọn nút ngay dưới mô tả để đọc từng điểm. Bạn không cần dùng các phím di chuyển.';
  const hint = document.createElement('p');
  hint.textContent = 'Nhãn trong khung cảnh đánh dấu điểm quan sát trong mô phỏng, không phải biển chỉ dẫn của ga.';
  const holdHint = document.createElement('p');
  holdHint.textContent = 'Khi bật chuyển động, giữ ↑ trên màn hình cảm ứng để đi liên tục ở sảnh B1. Chạm một lần để tiến một bước.';
  help?.append(hint, holdHint);

  // The route controller still owns transitions, accessible status, and button labels.
  // Narration here describes landmarks to look for, not routes in the real station.
  function update() {
    const zone = app.dataset.zone;
    const step = Number(app.dataset.checkpoint || 0);
    const nearGates=zone==='concourse'&&app.dataset.atGates==='true';
    const milestone = zone === 'concourse' && (step >= 2 || nearGates) ? 'gates' : zone;
    const index = stops.findIndex(stop => stop.key === milestone);
    if (index < 0) return;
    const complete = app.dataset.complete === 'true';
    const modelOnly = app.dataset.scene !== '3d';
    if (shownHelp && shownHelp.textContent !== (modelOnly ? textHelp : visualHelp)) {
      shownHelp.textContent = modelOnly ? textHelp : visualHelp;
    }
    if (keyHelp) keyHelp.hidden = modelOnly;
    hint.hidden = modelOnly;
    holdHint.hidden = modelOnly || !touch.matches;
    const aligning = zone === 'approach' && guideBlocked() && /^Đang xoay/.test(guideLabel.textContent);
    const descending = zone === 'approach' && guideBlocked() && /Đang xuống/.test(guideLabel.textContent);
    const stairsAvailable=zone==='approach'&&app.dataset.atStairs==='true';
    const mode=!complete&&!modelOnly&&!guideBlocked()?(nearGates?'gates':stairsAvailable?'stairs':''):'';
    if(localDescent.dataset.mode!==mode){
      localDescent.dataset.mode=mode;
      localDescent.hidden=!mode;
      if(mode){
        const atGates=mode==='gates';
        localLabel.data=atGates?'Xem lối xuống ke ga':'Xuống B2';
        stairIcon.textContent=atGates?'↗':'↓';
        localDescent.setAttribute('aria-label',atGates?'Xem lối xuống ke ga (chuyển góc nhìn)':'Xuống B2 bằng thang bộ');
        localStatus.textContent=atGates?'Đã tới khu cổng vé. Có thể chọn Xem lối xuống ke ga để đổi góc nhìn.':
          'Đã tới đầu thang bộ. Nút Xuống B2 đã xuất hiện.';
      }else localStatus.textContent='';
    }
    if(manualTransfer===zone){
      manualTransfer=null;
      // The local button disappears across zones. Recover only an abandoned
      // focus, never a visible control the visitor deliberately moved to.
      const active=document.activeElement;
      if(active===localDescent||active===document.body||active===null){
        guide.focus({preventScroll:true});
      }
    }else if(manualTransfer&&zone==='concourse')manualTransfer=null;

    steps.forEach((item, n) => {
      if (n === index) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
      item.dataset.passed = String(n < index);
    });

    const guideName = guideLabel.textContent.trim();
    const guideAction = guideName ? `“${guideName}”` : 'nút hướng dẫn';
    let copy;
    if (modelOnly) copy = describeVisit(zone, step, complete);
    else if (complete) copy = 'Bạn có thể nhìn quanh ke B2 hoặc quay về sảnh.';
    else if (aligning) copy = 'Đang xoay tại chỗ về phía thang bộ, rồi mới đi xuống.';
    else if (descending) copy = 'Bạn đang đi xuống bằng thang bộ. Cảnh vẫn tiếp nối tới ke B2.';
    else if (mode === 'gates') copy = 'Có thể tự đi trong B1 hoặc chọn lối ra. Nút xem lối xuống chỉ đổi góc nhìn.';
    else if (zone === 'concourse' && step < 2 && touch.matches && app.dataset.motion === 'full') copy = `Chọn ${guideAction} hoặc giữ ↑ để tự đi.`;
    else if (zone === 'concourse' && step < 1) copy = `Chọn ${guideAction} để bắt đầu, hoặc tự đi quanh sảnh.`;
    else if (zone === 'concourse' && step < 2) copy = 'Nhìn biển Tuyến 1 phía trên dãy cổng soát vé.';
    else if (zone === 'concourse') copy = 'Có thể tự đi trong B1 hoặc chọn lối ra. Nút xem lối xuống chỉ đổi góc nhìn.';
    else if (mode === 'stairs') copy = 'Chọn “Xuống B2” khi sẵn sàng.';
    else if (zone === 'approach' && step < 1) copy = `Chọn ${guideAction} hoặc tự tới đầu thang.`;
    else if (zone === 'approach') copy = `Chọn ${guideAction} để đi tiếp, hoặc nhìn quanh trước.`;
    else if (step < 1) copy = 'Bạn đã ở ke đảo B2. Hai dãy cửa kính chạy dọc hai bên.';
    else copy = 'Nhìn cửa chắn kính và dải nổi màu vàng dọc mép ke.';

    if (desc.textContent !== copy) desc.textContent = copy;
    const goalLabel = complete ? 'Bạn đã đến ke ga Metro số 1' :
      zone === 'platform' ? 'Quan sát ke ga Metro số 1' : 'Tìm ke ga Metro số 1';
    if (goal && goal.textContent !== goalLabel) goal.textContent = goalLabel;
    const routeLabel = complete ? 'ĐÃ ĐẾN NƠI' : 'LỘ TRÌNH B1 → B2';
    if (eyebrow && eyebrow.textContent !== routeLabel) eyebrow.textContent = routeLabel;
    if (complete || modelOnly) callout.hidden = true;
  }

  const observer = new MutationObserver(update);
  observer.observe(app, {
    attributes: true,
    attributeFilter: ['data-zone', 'data-checkpoint', 'data-complete', 'data-scene', 'data-engine', 'data-at-stairs', 'data-at-gates', 'data-motion'],
  });
  observer.observe(guideLabel, {childList: true, characterData: true, subtree: true});
  observer.observe(guide, {attributes: true, attributeFilter: ['disabled', 'aria-disabled']});
  update();

  // Visual, non-interactive label placed using the engine's actual projected landmark.
  // Omit off-screen, distant and conflicting-zone cues. This does not raycast occlusion.
  let width = canvas.clientWidth;
  let height = canvas.clientHeight;
  function resize() {
    const nextWidth = canvas.clientWidth;
    if (nextWidth !== width) {
      width = nextWidth;
      // Re-clamp a visible cue even when no motion repaints the scene.
      callout.style.setProperty('--cue-w', width + 'px');
    }
    height = canvas.clientHeight;
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(resize).observe(viewport);
  else window.addEventListener('resize', resize, {passive: true});
  window.MetroStationWayfinding = {
    describeVisit,
    labelTextAction,
    mark(point, landmark, frame) {
      const cue = actions[landmark];
      // Use the allocation that actually produced this projection; the
      // separately registered layout observer can be delivered later.
      const cueWidth = Math.round(frame?.width || width);
      const cueHeight = Math.round(frame?.height || height);
      if (!cue || cue.zone !== app.dataset.zone || !point?.visible || guideBlocked() ||
          app.dataset.scene !== '3d' || app.dataset.complete === 'true' ||
          point.depth < 1.1 || point.depth > cue.maxDepth ||
          point.x < 69 || point.x > cueWidth - 69 || point.y < 95 || point.y > cueHeight - 46) {
        callout.hidden = true;
        return;
      }
      if (cueLabel.textContent !== cue.label) cueLabel.textContent = cue.label;
      callout.style.cssText = `--cue-x:${Math.round(point.x)}px; --cue-y:${Math.round(point.y)}px; --cue-w:${cueWidth}px`;
      callout.hidden = false;
    },
  };
  app.dispatchEvent(new Event('metro-station:wayfinding-ready'));
})();

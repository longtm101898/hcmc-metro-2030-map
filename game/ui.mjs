import { createGame, advance, previewEdit, editRoute, addTrain, removeTrain, deleteLine, chooseUpgrade } from './engine.mjs';
import { RIVER_PATH, CANAL_PATHS, riverCrossings, STAGE_BOUNDS } from './world.mjs';
import { copy } from './copy.mjs';
import { layoutTracks, pointAt } from './track.mjs';

const $ = id => document.getElementById(id);
const board = $('map-board');
const canvas = $('game-map');
const ctx = canvas.getContext('2d', { alpha: false });
const overlay = $('station-overlay');
const dialogs = ['start-dialog', 'upgrade-dialog', 'result-dialog', 'help-dialog', 'delete-dialog'].map($);
const mediaReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const preference = 'metro-language';
const scoreKey = 'metro-game-best-classic-v1';
const themeKey = 'metro-game-theme';

const storage = {
  read(key) { try { return localStorage.getItem(key); } catch { return null; } },
  store(key, value) { try { localStorage.setItem(key, String(value)); } catch { /* optional preference */ } },
};
const languageFromUrl = () => new URLSearchParams(location.hash.slice(1)).get('lang');
function initialLanguage() {
  const explicit = languageFromUrl();
  const saved = storage.read(preference);
  return explicit === 'en' || explicit === 'vi' ? explicit : saved === 'en' ? 'en' : 'vi';
}

let theme = storage.read(themeKey) === 'night' ? 'night' : 'day';
let sceneAt = 0, clockPercent = null, rushSignature = '', lastSnap = null, lastDelivered = 0;
const born = new Map(), particles = [], trackCache = new Map();
let lang = initialLanguage();
let tr = copy[lang];
let mode = 'classic';
let state = createGame({ mode });
let activeLine = state.routes[0]?.id;
let started = false, paused = false, speed = 1;
let tutorial = true, helpOpen = false, fromStation = null;
let drag = null, stationTargets = new Map(), oldDock = '', oldHud = '';
let upgradeSignature = '', clockAt = null, toastTimer = null, toastData = null;
let best = Math.max(0, Number.parseInt(storage.read(scoreKey) || '0', 10) || 0);
let openResult = false, sound = false, audio = null;
const view = { w: 1, h: 1, dpr: 1, bounds: [...STAGE_BOUNDS[2026]], targetYear: 2026 };
let points = new Map(), segments = [];
const themes = {
  day:{paper:'#faf5e8',wash:'#f3e8d0',water:'#bce4ed',waterEdge:'#8dcedb',ink:'#292f44',faint:'#475e74',cream:'#fffaf0',label:'#344154',warn:'#b82c4e',selection:'#354b91',landmark:'#23355b',window:'#101d33'},
  night:{paper:'#080f23',wash:'#121e3a',water:'#142d4b',waterEdge:'#214a69',ink:'#e9f2ff',faint:'#8aafce',cream:'#132039',label:'#dce8ff',warn:'#ff7190',selection:'#c0d1ff',landmark:'#97bbf7',window:'#101d33'},
};
let paints = themes[theme];
function applyTheme() {
  paints=themes[theme];
  document.documentElement.dataset.theme=theme;
  document.querySelector('meta[name="theme-color"]').content=paints.paper;
  $('theme-game').setAttribute('aria-pressed', String(theme==='night'));
  $('theme-game').setAttribute('aria-label', theme==='night'?tr.dayTheme:tr.night);
  setText('start-theme',theme==='night'?tr.dayTheme:tr.night);
}
function toggleTheme() {
  theme=theme==='night'?'day':'night';
  storage.store(themeKey,theme);
  applyTheme();
}

const findStation = id => state.stations.find(station => station.id === id);
const findLine = () => state.routes.find(route => route.id === activeLine);
const isDialogOpen = () => dialogs.some(dialog => dialog.open);
const setText = (id, value) => { const el = $(id); if (el.textContent !== value) el.textContent = value; };

function updateLanguages() {
  tr = copy[lang];
  applyTheme();
  document.documentElement.lang = lang;
  document.title = tr.title;
  $('game-title').textContent = tr.title;
  for (const el of document.querySelectorAll('[data-copy]')) {
    const text = tr[el.dataset.copy];
    if (typeof text === 'string') el.textContent = text;
  }
  $('game-language').textContent = lang === 'vi' ? 'EN' : 'VI';
  $('game-language').setAttribute('aria-label', lang === 'vi' ? 'English' : 'Tiếng Việt');
  $('start-language').textContent = lang === 'vi' ? 'English' : 'Tiếng Việt';
  $('back-to-map').href = $('start-back').href = '../#lang=' + lang;
  overlay.setAttribute('aria-label', tr.mapStations);
  $('line-dock').setAttribute('aria-label', tr.lineGroup);
  document.querySelector('.mode-pick').setAttribute('aria-label', tr.modeGroup);
  $('game-help').setAttribute('aria-label', tr.help);
  $('add-train').setAttribute('aria-label', tr.addTrain);
  $('remove-train').setAttribute('aria-label', tr.removeTrain);
  $('share-copy').setAttribute('aria-label', tr.shareLabel);
  oldDock = oldHud = upgradeSignature = '';
  renderStartMode();
  updateHUD();
  updateDock();
  updateHint();
  if (toastData) $('map-toast').textContent = toastText(toastData);
  if ($('upgrade-dialog').open) renderUpgrade();
  if ($('result-dialog').open) renderResult(false);
  updateStations();
  renderRush(true);
}
function toggleLanguage() {
  lang = lang === 'en' ? 'vi' : 'en';
  storage.store(preference, lang);
  const hash = new URLSearchParams();
  hash.set('lang', lang);
  history.replaceState(history.state, '', '#' + hash);
  updateLanguages();
}
function renderStartMode() {
  for (const button of document.querySelectorAll('[data-mode]')) button.setAttribute('aria-pressed', String(mode === button.dataset.mode));
  setText('mode-explanation', tr[mode + 'Body']);
}
function updateHUD() {
  updateClock();
  const key = [lang, state.year, state.week, state.day, state.delivered, paused, speed, sound, started].join('|');
  if (key === oldHud) return;
  oldHud = key;
  setText('game-year', String(state.year));
  setText('game-day', tr.day(state.week, state.day));
  $('game-day').dataset.week = state.week;
  $('game-day').dataset.day = state.day;
  setText('game-delivered', tr.shortScore(state.delivered));
  $('game-delivered').setAttribute('aria-label',tr.score(state.delivered));
  $('game-delivered').dataset.delivered = state.delivered;
  if(state.delivered>lastDelivered&&!mediaReducedMotion.matches) {
    const score=$('game-delivered');
    score.getAnimations?.().forEach(animation=>animation.cancel());
    score.animate?.([{transform:'scale(1)'},{transform:'scale(1.10)',offset:.38},{transform:'scale(1)'}],{duration:320,easing:'ease-out'});
  }
  lastDelivered=state.delivered;
  $('speed-game').textContent = speed + '×';
  $('speed-game').setAttribute('aria-pressed', String(speed === 2));
  $('speed-game').setAttribute('aria-label', speed === 2 ? tr.speedOff : tr.speedOn);
  $('pause-game').setAttribute('aria-pressed', String(paused));
  $('pause-game').setAttribute('aria-label', paused ? tr.resume : tr.pause);
  $('pause-game').querySelector('.wide').textContent = paused ? tr.resume : tr.pause;
  $('sound-game').setAttribute('aria-pressed', String(sound));
  $('sound-game').setAttribute('aria-label', sound ? tr.soundOff : tr.soundOn);
  $('speed-game').disabled = $('pause-game').disabled = !started;
}
function updateClock() {
  const progress=Math.round(state.pendingUpgrades.length?100:((state.elapsed%42)/42)*100);
  const day=(Math.max(1,state.day)-1)%7+1;
  const text=tr.day(state.week,state.day);
  const sig=[progress,tr.clock,text].join('|');
  if(sig===clockPercent)return;
  clockPercent=sig;
  const clock=$('game-clock');
  clock.style.setProperty('--progress',100-progress);
  clock.setAttribute('aria-label',tr.clock);
  clock.setAttribute('aria-valuetext',text);
  clock.setAttribute('aria-valuenow',progress);
  setText('clock-number',day);
}
function renderRush(force=false) {
  const id=state.rush?.id||'';
  if(!force&&rushSignature===id)return;
  rushSignature=id;
  const toast=$('rush-toast');
  toast.hidden=!id;
  toast.dataset.rush=id;
  if(id&&tr.rush[id]){
    toast.children[0].textContent=tr.rush[id][0];
    toast.children[1].textContent=tr.rush[id][1];
  }
}
function updateHint() {
  const station = fromStation && findStation(fromStation);
  setText('game-hint', station ? tr.partnerHelp(station.shortName) : tutorial ? tr.tutorial : '');
}
function activateButton(button, handler) {
  // Web mobile engines can suppress the first compatibility click after a captured map drag.
  // Activate only a stationary primary touch that both starts and ends on this button.
  let candidate = null, touchActivated = -Infinity;
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary) return;
    candidate = event.pointerType === 'touch' && event.button === 0
      ? {id:event.pointerId,x:event.clientX,y:event.clientY} : null;
    if (event.pointerType === 'mouse') touchActivated = -Infinity;
  });
  button.addEventListener('pointercancel', event => {
    if (candidate?.id === event.pointerId) candidate = null;
  });
  button.addEventListener('pointermove', event => {
    if (candidate?.id === event.pointerId && Math.hypot(event.clientX-candidate.x,event.clientY-candidate.y) > 8) candidate = null;
  });
  button.addEventListener('pointerup', event => {
    if (candidate?.id !== event.pointerId) return;
    const last = candidate;
    candidate = null;
    if (button.disabled || Math.hypot(event.clientX-last.x,event.clientY-last.y) > 8 ||
        !button.contains(document.elementFromPoint(event.clientX,event.clientY))) return;
    touchActivated = performance.now();
    handler(event);
  });
  button.addEventListener('click', event => {
    if (event.detail && performance.now() - touchActivated < 650 &&
        (event.pointerType !== 'mouse' || event.sourceCapabilities?.firesTouchEvents)) return;
    handler(event);
  });
}

function updateDock() {
  const key = [lang, started, activeLine, state.reserveTrains, state.availableTunnels, ...state.routes.map(r => [r.id, r.stops.length, r.trains.length].join('_'))].join('|');
  if (key === oldDock) return;
  oldDock = key;
  setText('reserve-trains', tr.reserve(state.reserveTrains));
  setText('available-tunnels', tr.tunnels(state.availableTunnels));
  $('available-tunnels').dataset.tunnels = state.availableTunnels;
  $('reserve-trains').dataset.trains = state.reserveTrains;
  const dock = $('line-dock');
  const focusedLine = dock.contains(document.activeElement) && document.activeElement.dataset.line;
  for (const route of state.routes) {
    let button = dock.querySelector('[data-line="' + route.id + '"]');
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.dataset.line = route.id;
      const dot = document.createElement('span');
      dot.className = 'route-mark';
      dot.setAttribute('aria-hidden', 'true');
      button.append(dot, document.createElement('span'), document.createElement('small'));
      button.children[2].style.gridColumn = '1 / -1';
      activateButton(button, () => pickLine(route.id));
      dock.append(button);
    }
    button.style.setProperty('--route', route.color);
    button.setAttribute('aria-pressed', String(activeLine === route.id));
    button.setAttribute('aria-label', tr.lineSummary(route.name, route.stops.length, route.trains.length));
    button.dataset.stopCount = route.stops.length;
    button.dataset.trainCount = route.trains.length;
    button.children[1].textContent = route.name;
    button.children[2].textContent = lang === 'vi' ? route.stops.length + ' ga' : route.stops.length + (route.stops.length === 1 ? ' stop' : ' stops');
  }
  for (const button of [...dock.children]) if (!state.routes.some(r => r.id === button.dataset.line)) button.remove();
  if (focusedLine && !dock.contains(document.activeElement)) dock.querySelector('[data-line="' + focusedLine + '"]')?.focus();
  const line = findLine();
  $('add-train').disabled = !started || !line || line.stops.length < 2 || state.reserveTrains <= 0;
  $('remove-train').disabled = !started || !line || !line.trains.length;
  $('delete-line').disabled = !started || !line || !line.stops.length;
}
function pickLine(id) {
  activeLine = id;
  clearGesture();
  updateDock();
}
function clearGesture() {
  if (drag && board.hasPointerCapture(drag.id)) board.releasePointerCapture(drag.id);
  drag = null;
  fromStation = null;
  updateHint();
}
function toastText({ key, value }) {
  return typeof tr[key] === 'function' ? tr[key](value) : tr[key] || tr.cannotEdit;
}
function toast(key, error = false, value) {
  toastData = { key, value };
  const text = toastText(toastData);
  const element = $('map-toast');
  element.textContent = text;
  element.dataset.error = String(error);
  element.hidden = false;
  setText('game-feedback', text);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    element.hidden = true;
    toastData = null;
  }, error ? 3000 : 2000);
}
function needsTunnel(preview) {
  return preview?.ok === false && /tunnel/i.test(preview.reason || '');
}
function applyEdit(from, to, options) {
  const result = editRoute(state, activeLine, from, to, options);
  if (!result?.ok) toast(needsTunnel(result) ? 'outOfTunnels' : 'cannotEdit', true);
  else {
    tutorial = false;
    if (result.tunnels > 0) toast('tunnelCost', false, result.tunnels);
    else if (result.tunnels < 0) toast('tunnelRefund', false, -result.tunnels);
    else toast('linked');
    playTone('edit');
  }
  updateDock();
  updateHint();
}
function tapStation(id) {
  if (fromStation && fromStation !== id) {
    const start = fromStation;
    fromStation = null;
    applyEdit(start, id);
  } else {
    fromStation = fromStation === id ? null : id;
    updateHint();
    if (fromStation) setText('game-feedback', tr.chooseStation);
  }
}

function restart() {
  state = createGame({ mode });
  activeLine = state.routes[0]?.id;
  started = true;
  paused = false;
  speed = 1;
  tutorial = true;
  born.clear(); particles.length=0; trackCache.clear(); lastDelivered=0;
  renderRush(true);
  openResult = false;
  fromStation = null;
  drag = null;
  clockAt = null;
  toastData = null;
  oldDock = oldHud = upgradeSignature = '';
  clearTimeout(toastTimer);
  $('map-toast').hidden = true;
  view.bounds = [...STAGE_BOUNDS[state.year]];
  view.targetYear = state.year;
  for (const dialog of dialogs) if (dialog.open) dialog.close();
  $('share-copy').hidden = true;
  setText('share-status', '');
  $('share-copy').value = '';
  updateHUD();
  updateDock();
  updateHint();
  updateStations();
  overlay.querySelector('.station-target')?.focus({preventScroll: true});
}
function renderUpgrade() {
  const choices = state.pendingUpgrades;
  const signature = [lang, ...choices.map(upgrade => upgrade.id)].join('|');
  if (!choices.length || signature === upgradeSignature) return;
  upgradeSignature = signature;
  const container = $('upgrade-options');
  container.replaceChildren();
  for (const upgrade of choices) {
    const [name, detail] = tr.upgrades[upgrade.id];
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.upgrade = upgrade.id;
    const title = document.createElement('strong');
    const subtitle = document.createElement('span');
    title.textContent = name;
    subtitle.textContent = detail;
    button.append(title, subtitle);
    button.addEventListener('click', () => {
      chooseUpgrade(state, upgrade.id);
      if (state.pendingUpgrades.length) return;
      $('upgrade-dialog').close();
      upgradeSignature = '';
      oldHud = oldDock = '';
      clockAt = null;
      updateHUD();
      updateDock();
      playTone('edit');
    });
    container.append(button);
  }
}
function resultRows() {
  const station = state.failedStation;
  const name = (typeof station === 'string' ? findStation(station)?.shortName ?? station : station?.shortName || station?.name) ?? tr.unknown;
  return [
    [tr.statDelivered, state.delivered],
    [tr.statDay, tr.day(state.week, state.day)],
    [tr.statYear, state.year],
    [tr.statStation, name],
    [tr.best, best],
  ];
}
function renderResult(save = true) {
  if (save && mode === 'classic' && state.delivered > best) {
    best = state.delivered;
    storage.store(scoreKey, best);
  }
  const stats = $('result-stats');
  stats.replaceChildren();
  for (const [label, value] of resultRows()) {
    const dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    stats.append(dt, dd);
  }
}
async function shareResult() {
  const text = [tr.title + ' · ' + tr[mode], ...resultRows().map(([name, value]) => name + ': ' + value)].join('\n');
  try {
    if (!navigator.clipboard?.writeText) throw Error('clipboard unavailable');
    await navigator.clipboard.writeText(text);
    setText('share-status', tr.shareCopied);
  } catch {
    const input = $('share-copy');
    input.hidden = false;
    input.value = text;
    input.focus();
    input.select();
    setText('share-status', tr.shareSelect);
  }
}

let lastSound = -Infinity;
function playTone(kind) {
  if (!sound || !audio || audio.state !== 'running' || document.hidden) return;
  const now = audio.currentTime;
  if (now - lastSound < 0.12) return;
  lastSound = now;
  const pentatonic=[220,261.63,293.66,329.63,392,440,523.25,587.33,659.25,784];
  const chords = {board:[4], delivered:[5,7], edit:[3,5], overload:[1,0], gameover:[2,0]};
  const notes=chords[kind]||chords.edit;
  notes.forEach((note,i)=>{
    const at=now+i*.082, fundamental=pentatonic[note];
    // A short struck-bar voice: fundamental, quiet fast overtone, no continuous soundtrack.
    for(const [harmonic,volume,lifetime] of [[1,.025,.23],[2,.005,.10]]) {
      const oscillator=audio.createOscillator(), gain=audio.createGain();
      oscillator.type='sine';
      oscillator.frequency.setValueAtTime(fundamental*harmonic,at);
      gain.gain.setValueAtTime(.0001,at);
      gain.gain.exponentialRampToValueAtTime(volume,at+.005);
      gain.gain.exponentialRampToValueAtTime(.0001,at+lifetime);
      oscillator.connect(gain); gain.connect(audio.destination);
      oscillator.start(at); oscillator.stop(at+lifetime+.015);
    }
  });
}
async function toggleSound() {
  if (sound) {
    sound = false;
    updateHUD();
    return;
  }
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    audio ??= new Audio();
    await audio.resume();
    sound = audio.state === 'running';
    if (sound) playTone('edit');
  } catch { sound = false; }
  updateHUD();
}

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function sizeCanvas() {
  view.w = Math.max(1, canvas.clientWidth);
  view.h = Math.max(1, canvas.clientHeight);
  view.dpr = Math.min(devicePixelRatio || 1, 3);
  const w = Math.round(view.w * view.dpr), h = Math.round(view.h * view.dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}
function placeWorld(x,y) {
  return {x:view.offsetX+x*view.sx,y:view.offsetY+y*view.sy};
}
function unproject(p) {
  return {x:(p.x-view.offsetX)/view.sx,y:(p.y-view.offsetY)/view.sy};
}
function projectFrame(dt) {
  if(state.year!==view.targetYear)view.targetYear=state.year;
  const target=STAGE_BOUNDS[view.targetYear]||STAGE_BOUNDS[2026];
  const mix=mediaReducedMotion.matches?1:1-Math.exp(-dt*6.5);
  for(let i=0;i<4;i++)view.bounds[i]+=(target[i]-view.bounds[i])*mix;
  const [x0,y0,x1,y1]=view.bounds;
  const mobile=view.w<780, short=view.h<480;
  const top=short?108:mobile?168:110;
  const bottom=short?89:mobile?125:118;
  const px=mobile?34:82;
  const horizon=Math.max(90, view.h-top-bottom);
  const sx=Math.max(64,view.w-2*px)/(x1-x0),sy=horizon/(y1-y0);
  view.sx=Math.min(sx,sy*1.85);
  view.sy=Math.min(sy,sx*1.50);
  view.offsetX=view.w/2-(x0+x1)/2*view.sx;
  view.offsetY=top+horizon/2-(y0+y1)/2*view.sy;
  points=new Map(state.stations.map(s=>{
    const p=placeWorld(s.x,s.y);
    // Keep the map's modeled/world coordinates unchanged; the entire projection keeps allowed
    // station extents clear of HUD, even while the stage bounds ease outwards.
    return [s.id,p];
  }));
}
function waterPath(path,fill,stroke) {
  ctx.beginPath();
  for(const [command,...coords] of path) {
    if(command==='M'){const p=placeWorld(...coords);ctx.moveTo(p.x,p.y);}
    if(command==='C'){
      const a=placeWorld(coords[0],coords[1]),b=placeWorld(coords[2],coords[3]),c=placeWorld(coords[4],coords[5]);
      ctx.bezierCurveTo(a.x,a.y,b.x,b.y,c.x,c.y);
    }
    if(command==='Z')ctx.closePath();
  }
  ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=.8;ctx.stroke();}
}
function silhouette(type,x,y,sz) {
  const p=placeWorld(x,y);
  const s=Math.max(.64,Math.min(1.4,view.w/900))*sz;
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(s,s);
  ctx.globalAlpha=.087;ctx.fillStyle=paints.landmark;ctx.strokeStyle=paints.landmark;ctx.lineJoin='round';
  if(type==='market'){
    ctx.beginPath();ctx.moveTo(-43,9);ctx.lineTo(-43,-6);ctx.lineTo(-28,-14);ctx.lineTo(-11,-14);
    ctx.lineTo(-9,-34);ctx.lineTo(0,-43);ctx.lineTo(9,-34);ctx.lineTo(11,-14);ctx.lineTo(28,-14);ctx.lineTo(43,-6);ctx.lineTo(43,9);ctx.closePath();ctx.fill();
    ctx.globalCompositeOperation='source-over';ctx.globalAlpha=.030;ctx.fillStyle=paints.paper;
    ctx.beginPath();ctx.arc(0,-25,4.2,0,Math.PI*2);ctx.fill();
  } else if(type==='tower'){
    const spires=[[-16,-36,8],[-11,-55,8],[-6,-72,9],[1,-87,8],[7,-60,8],[13,-42,7],[18,-27,6]];
    for(const [sx,sy,w] of spires)ctx.fillRect(sx,sy,w,-sy);
    ctx.fillRect(5,-98,1.5,12);ctx.fillRect(-22,0,50,3);
  } else {
    ctx.rotate(-.24);ctx.beginPath();ctx.roundRect(-45,-6,90,12,3);ctx.fill();
    ctx.globalAlpha=.06;ctx.lineWidth=2;ctx.beginPath();
    ctx.setLineDash([4,5]);ctx.moveTo(-38,0);ctx.lineTo(38,0);ctx.stroke();ctx.setLineDash([]);
  }
  ctx.restore();
}
function paintBase() {
  ctx.setTransform(view.dpr,0,0,view.dpr,0,0);
  const wash=ctx.createRadialGradient(view.w*.46,view.h*.45,0,view.w*.48,view.h*.5,Math.max(view.w,view.h)*.78);
  wash.addColorStop(0,paints.paper);wash.addColorStop(1,paints.wash);
  ctx.fillStyle=wash;ctx.fillRect(0,0,view.w,view.h);
  waterPath(RIVER_PATH,paints.water,paints.waterEdge);
  for(const canal of CANAL_PATHS)waterPath(canal,paints.water);
  silhouette('market',.21,.67,1.05);
  silhouette('tower',.428,.29,1.02);
  silhouette('runway',.22,.17,1.00);
}
function canonicalEdge(a,b){return a<b?a+':'+b:b+':'+a;}
function getTracks(a,b,offsets) {
  const from=points.get(a),to=points.get(b);
  const key=[a,b,...offsets,state.stations.length,view.sx,view.sy,view.offsetX,view.offsetY].map(v=>typeof v==='number'?Math.round(v*5)/5:v).join('|');
  if(!trackCache.has(key)) {
    if(trackCache.size>540)trackCache.clear();
    const direct=riverCrossings(findStation(a),findStation(b));
    const obstacles=[...points].filter(([id])=>id!==a&&id!==b).map(([,p])=>p);
    trackCache.set(key,layoutTracks(from,to,offsets,unproject,direct,obstacles,view.w<560?19:21));
  }
  return trackCache.get(key);
}
function buildSegments() {
  const grouped=new Map();
  for(const route of state.routes) {
    const n=route.stops.length,count=route.loop?n:n-1;
    for(let i=0;i<count;i++){
      const a=route.stops[i],b=route.stops[(i+1)%n];
      if(a===b||!points.has(a)||!points.has(b))continue;
      const key=canonicalEdge(a,b);
      if(!grouped.has(key))grouped.set(key,[]);
      grouped.get(key).push({route,a,b});
    }
  }
  segments=[];
  for(const group of grouped.values()){
    const [{a,b}]=group;
    const first=a<b?a:b,last=a<b?b:a;
    const spacing=view.w<560?7.6:9;
    const offsets=group.map((_,i)=>(i-(group.length-1)/2)*spacing);
    const tracks=getTracks(first,last,offsets);
    const start=tracks[0].points[0],finish=tracks.at(-1).points[0];
    const crowded=tracks.length>1&&Math.hypot(start.x-finish.x,start.y-finish.y)/(tracks.length-1)<4;
    for(const [i,{route,a,b}] of group.entries()){
      segments.push({route,a,b,track:tracks[i],reversed:a!==first,shared:crowded?{index:i,count:tracks.length}:null});
    }
  }
}
function curvePoint(edge,t){return pointAt(edge.track,edge.reversed?1-t:t);}
function traceTrack(track) {
  ctx.beginPath();
  track.points.forEach((p,i)=>{if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);});
}
function renderTracks() {
  buildSegments();
  ctx.lineCap='round';ctx.lineJoin='round';
  if(theme==='night')for(const edge of segments){
    traceTrack(edge.track);ctx.strokeStyle=edge.route.color;ctx.globalAlpha=.23;ctx.lineWidth=12;ctx.stroke();ctx.globalAlpha=1;
  }
  for(const edge of segments){
    traceTrack(edge.track);ctx.strokeStyle=paints.cream;ctx.lineWidth=7;ctx.stroke();
  }
  for(const edge of segments){
    traceTrack(edge.track);ctx.strokeStyle=edge.route.color;ctx.lineWidth=edge.route.id===activeLine?5.85:4.9;
    if(edge.shared){
      // Extremely tight modeled river geometry cannot always accept a lateral shift. Keep the
      // tunnel honest but alternate service colors so a concurrent line is never hidden.
      ctx.lineCap='butt';ctx.lineDashOffset=edge.shared.index*8;
      ctx.setLineDash([8,(edge.shared.count-1)*8]);
    }
    ctx.stroke();
    if(edge.shared){ctx.setLineDash([]);ctx.lineDashOffset=0;ctx.lineCap='round';}
  }
}
function drawShape(name, x, y, r, fill, stroke = null, width = 1) {
  ctx.beginPath();
  if (name === 'circle') ctx.arc(x, y, r, 0, Math.PI * 2);
  else {
    const coords = name === 'square' ? [[-1,-1],[1,-1],[1,1],[-1,1]] :
      name === 'triangle' ? [[0,-1.19],[1.1,.87],[-1.1,.87]] :
      name === 'diamond' ? [[0,-1.27],[1,0],[0,1.27],[-1,0]] :
      Array.from({ length: 10 }, (_, i) => {
        const a = i * Math.PI / 5 - Math.PI / 2;
        return [Math.cos(a) * (i % 2 ? .48 : 1.23), Math.sin(a) * (i % 2 ? .48 : 1.23)];
      });
    for (const [i, [dx, dy]] of coords.entries()) {
      if (i) ctx.lineTo(x + dx * r, y + dy * r); else ctx.moveTo(x + dx * r, y + dy * r);
    }
    ctx.closePath();
  }
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
}
function renderTrains() {
  for (const route of state.routes) for (const train of route.trains) {
    const edge = segments.find(s => s.route.id === route.id && ((s.a === train.from && s.b === train.to) || (s.b === train.from && s.a === train.to)));
    if (!edge) continue;
    const progress = clamp(train.progress || 0, 0, 1);
    const t = edge.a === train.from ? progress : 1 - progress;
    const p = curvePoint(edge, t);
    const near = curvePoint(edge, clamp(t + (t < .965 ? .033 : -.033), 0, 1));
    ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(Math.atan2(near.y-p.y,near.x-p.x));
    const riders=Math.min(8,train.passengers.length);
    const rows=riders>4?2:1;
    const length=rows>1?39:35,height=rows>1?16:14;
    if(theme==='night') {ctx.shadowColor=route.color;ctx.shadowBlur=9;}
    ctx.fillStyle=route.color;ctx.strokeStyle=paints.cream;ctx.lineWidth=1.15;
    ctx.beginPath();ctx.roundRect(-length/2,-height/2,length,height,3.5);ctx.fill();ctx.stroke();
    ctx.shadowBlur=0;
    ctx.fillStyle=paints.window;
    ctx.beginPath();ctx.roundRect(-length/2+3.2,-height/2+2,length-6.4,height-4,2.3);ctx.fill();
    for(let i=0;i<riders;i++) {
      const n=train.passengers[i];
      const cy=rows===1?0:i<4?-3.3:3.3;
      drawShape(n.shape,-10.8+(i%4)*7.2,cy,2.45,'#fff8e6');
    }
    ctx.restore();
  }
}
function rectOverlaps(a,b) {return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;}
function popFactor(id) {
  if(!born.has(id))born.set(id,sceneAt);
  const t=(sceneAt-born.get(id))/.54;
  if(!started||mediaReducedMotion.matches||t>=1)return 1;
  return 1-.48*Math.exp(-4.6*t)*Math.cos(11.9*t);
}
function renderTutorial() {
  if(!started||!tutorial||drag||fromStation)return;
  const a=points.get('ben-thanh'),b=points.get('thao-dien');
  if(!a||!b)return;
  const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||1;
  const sx=a.x+dx/d*23,sy=a.y+dy/d*23,ex=b.x-dx/d*23,ey=b.y-dy/d*23;
  ctx.save();
  ctx.strokeStyle=paints.selection;
  ctx.lineWidth=2.2;
  ctx.setLineDash([5,7]);ctx.lineDashOffset=mediaReducedMotion.matches?0:-sceneAt*23;
  ctx.beginPath();ctx.moveTo(sx,sy);ctx.lineTo(ex,ey);ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();ctx.moveTo(ex-dx/d*8+dy/d*4,ey-dy/d*8-dx/d*4);ctx.lineTo(ex,ey);ctx.lineTo(ex-dx/d*8-dy/d*4,ey-dy/d*8+dx/d*4);ctx.stroke();
  ctx.font='720 12px system-ui,sans-serif';ctx.textAlign='center';
  const label=tr.tutorialVisual, w=ctx.measureText(label).width+20;
  const x=clamp((a.x+b.x)/2-11,w/2+8,view.w-w/2-8);
  const y=(a.y+b.y)/2+21;
  ctx.fillStyle=paints.cream;ctx.beginPath();ctx.roundRect(x-w/2,y-13,w,23,11);ctx.fill();
  ctx.fillStyle=paints.selection;ctx.fillText(label,x,y+2);ctx.restore();
}
function renderStations() {
  const compact=view.w<560;
  const radius=compact?11.25:13;
  const occupied=[...points.values()].map(({x,y})=>({x:x-radius-5,y:y-radius-5,w:2*radius+10,h:2*radius+10}));
  for(const station of state.stations) {
    const {x,y}=points.get(station.id),pop=popFactor(station.id);
    const related=state.routes.filter(route=>route.stops.includes(station.id)).length;
    if(related>1){
      ctx.beginPath();ctx.arc(x,y,(radius+4.2)*pop,0,Math.PI*2);
      ctx.strokeStyle=paints.faint;ctx.lineWidth=1.9;ctx.stroke();
    }
    if(station.overload>0) {
      ctx.beginPath();ctx.arc(x,y,radius+7,-Math.PI/2,-Math.PI/2+2*Math.PI*clamp(station.overload/state.overloadLimit,.035,1));
      ctx.strokeStyle=paints.warn;ctx.lineWidth=2.9;
      ctx.globalAlpha=mediaReducedMotion.matches?1:.76+.24*Math.sin(sceneAt*7)**2;ctx.stroke();ctx.globalAlpha=1;
    }
    drawShape(station.shape,x,y,radius*pop,paints.cream,paints.ink,2.35);
  }
  const order=[...state.stations].sort((a,b)=>Number(fromStation===b.id)-Number(fromStation===a.id));
  ctx.font='690 '+(compact?11:13)+'px system-ui,sans-serif';
  ctx.textAlign='left';ctx.textBaseline='alphabetic';
  const insetTop=view.h<480?91:compact?153:92,insetBottom=view.h<480?80:compact?114:100;
  const fits=p=>p.x>=5&&p.y>=insetTop&&p.x+p.w<=view.w-5&&p.y+p.h<=view.h-insetBottom&&!occupied.some(box=>rectOverlaps(p,box));
  // Allocate labels before queues so heavily loaded stations never crowd their neighbors' names.
  for(const station of order){
    const {x,y}=points.get(station.id),label=station.shortName;
    const w=ctx.measureText(label).width+6,h=compact?15:17,gap=radius+7;
    const options=[[x-w/2,y-gap-h],[x-w/2,y+gap],[x+gap,y-h/2],[x-gap-w,y-h/2],[x+gap,y-gap-h],[x-gap-w,y-gap-h],[x+gap,y+gap],[x-gap-w,y+gap]];
    const spot=options.map(([x,y])=>({x,y,w,h})).find(fits);
    if(!spot)continue;
    occupied.push(spot);
    ctx.lineWidth=4;ctx.strokeStyle=paints.paper;ctx.strokeText(label,spot.x+3,spot.y+h-3);
    ctx.fillStyle=paints.label;ctx.fillText(label,spot.x+3,spot.y+h-3);
  }
  for(const station of state.stations){
    const count=station.waiting.length;
    if(!count)continue;
    const {x,y}=points.get(station.id),gap=radius+7;
    const unit=compact?8.5:10.2;
    const n=Math.min(count,8);
    const columns=Math.min(4,n),rows=Math.ceil(n/4);
    const w=unit*columns+(count>n?15:0),h=unit*rows;
    const options=[[x+gap,y+4],[x-gap-w,y+4],[x+gap,y-h-4],[x-gap-w,y-h-4],[x-w/2,y+gap],[x-w/2,y-gap-h]];
    let spot=options.map(([x,y])=>({x,y,w,h})).find(fits);
    if(!spot){
      const fallback=options.map(([x,y])=>({x,y,w:21,h:12})).find(fits);
      if(!fallback)continue;
      occupied.push(fallback);
      ctx.fillStyle=paints.label;ctx.font='740 9px system-ui';ctx.fillText('⊕'+count,fallback.x,fallback.y+9);
      continue;
    }
    occupied.push(spot);
    for(let i=0;i<n;i++){
      const q=station.waiting[i];
      drawShape(q.shape,spot.x+unit*(.5+i%4),spot.y+unit*(.5+Math.floor(i/4)),compact?3.05:3.7,paints.ink);
    }
    if(count>n){ctx.fillStyle=paints.label;ctx.font='740 9px system-ui';ctx.fillText('+'+(count-n),spot.x+unit*columns,spot.y+8);}
  }
}
function addFx(stationId,type,count=1) {
  if(mediaReducedMotion.matches||!stationId)return;
  if(type==='deliver'){
    const existing=particles.find(p=>p.id===stationId&&p.type===type&&sceneAt-p.at<.17);
    if(existing){existing.count+=count;return;}
  }
  if(particles.length>=32)particles.shift();
  particles.push({id:stationId,type,at:sceneAt,count});
}
function renderParticles() {
  if(mediaReducedMotion.matches){particles.length=0;return;}
  for(let i=particles.length-1;i>=0;i--){
    const item=particles[i],p=points.get(item.id);
    const t=(sceneAt-item.at)/(item.type==='snap'?.35:.72);
    if(t>=1||!p){particles.splice(i,1);continue;}
    ctx.save();ctx.globalAlpha=(1-t)*.76;
    ctx.strokeStyle=item.type==='snap'?paints.selection:paints.faint;ctx.lineWidth=1.8;
    ctx.beginPath();ctx.arc(p.x,p.y,14+19*(1-Math.pow(1-t,3)),0,Math.PI*2);ctx.stroke();
    if(item.type==='deliver'){
      ctx.fillStyle=paints.label;ctx.font='770 13px system-ui';ctx.textAlign='center';
      ctx.fillText('+'+item.count,clamp(p.x+(p.x<view.w-45?25:-25),16,view.w-16),p.y+27-13*t);
    }
    ctx.restore();
  }
}
function renderPreview() {
  const line=findLine();
  if(!line)return;
  const start=(drag?.edge && curvePoint(drag.edge,.5))||points.get(drag?.from||fromStation);
  if(!start||!drag?.moved){lastSnap=null;return;}
  const toId=nearestStation(drag.point,drag.from),end=points.get(toId)||drag.point;
  const result=toId&&previewEdit(state,activeLine,drag.from,toId,drag.edge?{insertAfter:drag.edge.a}:undefined);
  const danger=result?.ok===false;
  if(toId&&toId!==lastSnap&&!danger)addFx(toId,'snap');
  lastSnap=toId;
  if(toId&&!drag.edge) {
    const first=drag.from<toId?drag.from:toId,last=drag.from<toId?toId:drag.from;
    traceTrack(getTracks(first,last,[0])[0]);
  } else {ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.lineTo(end.x,end.y);}
  ctx.setLineDash([5,5]);ctx.strokeStyle=danger?paints.warn:paints.selection;
  ctx.lineWidth=3;ctx.stroke();ctx.setLineDash([]);
  if(toId){
    ctx.beginPath();ctx.arc(end.x,end.y,16,0,Math.PI*2);
    ctx.strokeStyle=danger?paints.warn:paints.selection;ctx.lineWidth=2;ctx.stroke();
  }
  if(result?.tunnels>0){
    const label=danger&&needsTunnel(result)?tr.outOfTunnels:tr.tunnelCost(result.tunnels);
    ctx.font='720 11px system-ui,sans-serif';
    const width=ctx.measureText(label).width+14;
    const x=clamp((start.x+end.x-width)/2,4,Math.max(4,view.w-width-4));
    const y=clamp((start.y+end.y)/2-25,8,view.h-28);
    ctx.fillStyle=danger?'#9b263f':'#27334b';ctx.beginPath();ctx.roundRect(x,y,width,21,6);ctx.fill();
    ctx.fillStyle='#fff';ctx.textAlign='left';ctx.fillText(label,x+7,y+14);
  }
}
function updateStations() {
  for (const station of state.stations) {
    const p = points.get(station.id);
    if (!p) continue;
    let button = stationTargets.get(station.id);
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'station-target';
      button.dataset.station = station.id;
      button.addEventListener('click', e => {
        if (e.detail === 0 && started && !isDialogOpen()) tapStation(station.id);
      });
      overlay.append(button);
      stationTargets.set(station.id, button);
    }
    button.disabled = !started;
    button.dataset.selected = String(fromStation === station.id);
    button.style.left = p.x + 'px';
    button.style.top = p.y + 'px';
    const routeNames = state.routes.filter(route => route.stops.includes(station.id)).map(route => route.name);
    const label = tr.target(station.name, tr.shape[station.shape], station.waiting.length, station.overload > 0) + (routeNames.length ? ', ' + routeNames.join(', ') : '');
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
  }
  for (const [id, button] of stationTargets) {
    if (!state.stations.some(station => station.id === id)) { button.remove(); stationTargets.delete(id); }
  }
}
function nearestStation(p, excluded) {
  let best = 36, found = null;
  for (const [id, q] of points) {
    if (id === excluded) continue;
    const distance = Math.hypot(p.x-q.x,p.y-q.y);
    if (distance < best) { best = distance; found = id; }
  }
  return found;
}
function nearestEdge(p) {
  let best = 15, found = null;
  for (const edge of segments) {
    if (edge.route.id !== activeLine) continue;
    for (let n = 1; n < 10; n++) {
      const q = curvePoint(edge, n * .1);
      const distance = Math.hypot(p.x-q.x,p.y-q.y);
      if (distance < best) { best = distance; found = edge; }
    }
  }
  return found;
}
function localPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX-rect.left, y: event.clientY-rect.top };
}

board.addEventListener('pointerdown', event => {
  if (!started || isDialogOpen() || drag || !event.isPrimary || event.button !== 0) return;
  const p = localPoint(event);
  const button = event.target.closest('.station-target');
  const from = nearestStation(p) || button?.dataset.station;
  const edge = !from && nearestEdge(p);
  if (!from && !edge) return;
  drag = { id: event.pointerId, from: from || edge.a, edge, start: p, point: p, moved: false };
  board.setPointerCapture(event.pointerId);
});
board.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  drag.point = localPoint(event);
  if (Math.hypot(drag.point.x-drag.start.x, drag.point.y-drag.start.y) >= 8) drag.moved = true;
});
board.addEventListener('pointerup', event => {
  if (drag?.id !== event.pointerId) return;
  const last = drag;
  drag = null;
  if (board.hasPointerCapture(last.id)) board.releasePointerCapture(last.id);
  const p = localPoint(event);
  if (!last.moved && Math.hypot(p.x-last.start.x,p.y-last.start.y) < 8) {
    if (!last.edge) tapStation(last.from);
    return;
  }
  const to = nearestStation(p, last.from);
  fromStation = null;
  if (to) applyEdit(last.from, to, last.edge ? { insertAfter: last.edge.a } : undefined);
  updateHint();
});
board.addEventListener('pointercancel', clearGesture);
board.addEventListener('lostpointercapture', event => {
  if (drag?.id === event.pointerId) clearGesture();
});

function eventFeed() {
  const events = state.events.splice(0);
  for(const event of events) {
    if(event.type==='spawn'&&event.stationId)born.set(event.stationId,sceneAt);
    if(event.type==='delivered')addFx(event.stationId,'deliver');
  }
  if (events.some(e => e.type === 'gameover')) playTone('gameover');
  else if (events.some(e => e.type === 'overload')) playTone('overload');
  else if (events.some(e => e.type === 'delivered')) playTone('delivered');
  else if (events.some(e => e.type === 'board')) playTone('board');
}
function frame(now) {
  const dt = clockAt === null ? 0 : clamp((now - clockAt) / 1000, 0, .05);
  clockAt = now;
  if (!document.hidden) {
    sceneAt+=dt;
    if (started && !paused && !helpOpen && !isDialogOpen() && state.status === 'playing') {
      advance(state, dt * speed);
      eventFeed();
    }
    if (started && state.pendingUpgrades.length && !isDialogOpen()) {
      clearGesture();
      renderUpgrade();
      $('upgrade-dialog').showModal();
    }
    if (started && state.status === 'gameover' && !openResult && !isDialogOpen()) {
      openResult = true;
      clearGesture();
      renderResult();
      $('result-dialog').showModal();
    }
    projectFrame(dt);
    paintBase();
    renderTracks();
    renderTutorial();
    renderPreview();
    renderTrains();
    renderStations();
    renderParticles();
    renderRush();
    updateStations();
    updateHUD();
    updateDock();
  }
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => { clockAt = null; clearGesture(); });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !isDialogOpen()) clearGesture();
});
for (const id of ['start-dialog','upgrade-dialog','result-dialog']) $(id).addEventListener('cancel', e => e.preventDefault());
$('help-dialog').addEventListener('close', () => { helpOpen = false; clockAt = null; });
activateButton($('game-language'), toggleLanguage);
activateButton($('theme-game'), toggleTheme);
activateButton($('start-theme'), toggleTheme);
activateButton($('start-language'), toggleLanguage);
activateButton($('sound-game'), toggleSound);
for (const button of document.querySelectorAll('[data-mode]')) button.addEventListener('click', () => {
  mode = button.dataset.mode;
  renderStartMode();
});
activateButton($('start-game'), restart);
activateButton($('speed-game'), () => { speed = speed === 1 ? 2 : 1; updateHUD(); });
activateButton($('pause-game'), () => { paused = !paused; clockAt = null; updateHUD(); });
activateButton($('add-train'), () => {
  const result = addTrain(state, activeLine);
  toast(result.ok ? 'trainAdded' : result.reason === 'no-trains' ? 'noTrain' : 'needsRoute', !result.ok);
  updateDock();
});
activateButton($('remove-train'), () => {
  const result = removeTrain(state, activeLine);
  toast(result.ok ? 'trainRemoved' : 'noTrainToRemove', !result.ok);
  updateDock();
});
activateButton($('delete-line'), () => { clearGesture(); $('delete-dialog').showModal(); });
activateButton($('cancel-delete'), () => { $('delete-dialog').close(); });
activateButton($('confirm-delete'), () => {
  $('delete-dialog').close();
  const result = deleteLine(state, activeLine);
  if (result.ok) toast('lineCleared');
  updateDock();
  $('line-dock').querySelector('[aria-pressed="true"]')?.focus();
});
activateButton($('game-help'), () => {
  clearGesture();
  helpOpen = true;
  $('help-dialog').showModal();
});
activateButton($('close-help'), () => $('help-dialog').close());
activateButton($('restart-game'), restart);
activateButton($('share-result'), shareResult);
const observer = new ResizeObserver(() => { sizeCanvas(); });
observer.observe(board);
sizeCanvas();
updateLanguages();
$('start-dialog').showModal();
requestAnimationFrame(frame);

import { createGame, advance, previewEdit, editRoute, addTrain, removeTrain, deleteLine, chooseUpgrade } from './engine.mjs';
import { RIVER, CANAL, THU_THIEM, STAGE_BOUNDS } from './world.mjs';
import { copy } from './copy.mjs';

const $ = id => document.getElementById(id);
const board = $('map-board');
const canvas = $('game-map');
const ctx = canvas.getContext('2d', { alpha: false });
const overlay = $('station-overlay');
const dialogs = ['start-dialog', 'upgrade-dialog', 'result-dialog', 'help-dialog', 'delete-dialog'].map($);
const mediaReducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const preference = 'metro-language';
const scoreKey = 'metro-game-best-classic-v1';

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
const paints = { paper: '#f8faf3', grid: '#ebf0e7', water: '#ceeae5', waterEdge: '#a6ccc4', ink: '#243c39', faint: '#496660', cream: '#fbfcf6', label: '#32534b', warn: '#a22943', selection: '#915165' };

const findStation = id => state.stations.find(station => station.id === id);
const findLine = () => state.routes.find(route => route.id === activeLine);
const isDialogOpen = () => dialogs.some(dialog => dialog.open);
const setText = (id, value) => { const el = $(id); if (el.textContent !== value) el.textContent = value; };

function updateLanguages() {
  tr = copy[lang];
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
  const key = [lang, state.year, state.week, state.day, state.delivered, paused, speed, sound, started].join('|');
  if (key === oldHud) return;
  oldHud = key;
  setText('game-year', String(state.year));
  setText('game-day', tr.day(state.week, state.day));
  $('game-day').dataset.week = state.week;
  $('game-day').dataset.day = state.day;
  setText('game-delivered', tr.score(state.delivered));
  $('game-delivered').dataset.delivered = state.delivered;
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
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = 'sine';
  const frequencies = { board: [420, 490], delivered: [480, 675], edit: [368, 535], overload: [260, 221], gameover: [220, 155] };
  const [start, finish] = frequencies[kind] || frequencies.edit;
  oscillator.frequency.setValueAtTime(start, now);
  oscillator.frequency.exponentialRampToValueAtTime(finish, now + .115);
  gain.gain.setValueAtTime(.0001, now);
  gain.gain.exponentialRampToValueAtTime(.029, now + .015);
  gain.gain.exponentialRampToValueAtTime(.0001, now + .18);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.start(now);
  oscillator.stop(now + .19);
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
function placeWorld(x, y) {
  const [x0, y0, x1, y1] = view.bounds;
  const compact = view.w < 560;
  const px = compact ? 37 : 56;
  const py = compact ? 49 : 61;
  const sx = Math.max(10, view.w - 2 * px) / (x1 - x0);
  const sy = Math.max(10, view.h - 2 * py) / (y1 - y0);
  return {
    x: view.w / 2 + (x - (x0 + x1) / 2) * Math.min(sx, sy * 1.54),
    y: view.h / 2 + (y - (y0 + y1) / 2) * Math.min(sy, sx * 1.36),
  };
}
function projectFrame(dt) {
  if (state.year !== view.targetYear) view.targetYear = state.year;
  const target = STAGE_BOUNDS[view.targetYear] || STAGE_BOUNDS[2026];
  const mix = mediaReducedMotion.matches ? 1 : 1 - Math.exp(-dt * 6.5);
  // Ease within the map itself. Keep newly added stations in the safe area from frame one
  // by clamping to a safe inset during the transition.
  for (let i = 0; i < 4; i++) view.bounds[i] += (target[i] - view.bounds[i]) * mix;
  const safe = view.w < 560 ? 28 : 36;
  points = new Map(state.stations.map(s => {
    const p = placeWorld(s.x, s.y);
    return [s.id, { x: clamp(p.x, safe, view.w - safe), y: clamp(p.y, safe, view.h - safe) }];
  }));
}
function paintPolygon(points, fill, stroke) {
  if (!points?.length) return;
  ctx.beginPath();
  for (const [i, pair] of points.entries()) {
    const p = placeWorld(pair[0], pair[1]);
    if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
}
function mapText(value, position, fontSize = 10, align = 'left') {
  if (position.x < 10 || position.y < 10 || position.x > view.w - 10 || position.y > view.h - 10) return;
  ctx.font = '650 ' + fontSize + 'px system-ui,sans-serif';
  ctx.fillStyle = paints.faint;
  ctx.textAlign = align;
  ctx.fillText(value, position.x, position.y);
}
function paintBase() {
  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.fillStyle = paints.paper;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.strokeStyle = paints.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  const grid = view.w < 560 ? 27 : 38;
  for (let x = grid / 2; x < view.w; x += grid) { ctx.moveTo(x, 0); ctx.lineTo(x, view.h); }
  for (let y = grid / 2; y < view.h; y += grid) { ctx.moveTo(0, y); ctx.lineTo(view.w, y); }
  ctx.stroke();
  paintPolygon(THU_THIEM, '#e8f1e8', '#dbe8df');
  paintPolygon(RIVER, paints.water, paints.waterEdge);
  paintPolygon(CANAL, '#deefea', '#c9e1d9');
  mapText(tr.orientation, {x: 12, y: 19}, 9);
  const north = {x: view.w - 28, y: 19};
  mapText('N', north, 10, 'center');
  ctx.beginPath();
  ctx.moveTo(north.x - 4, 31); ctx.lineTo(north.x, 25); ctx.lineTo(north.x + 4, 31);
  ctx.strokeStyle = paints.faint; ctx.lineWidth = 1.35; ctx.stroke();
  mapText(tr.river, placeWorld(.57, .83), view.w < 560 ? 8 : 11, 'center');
  if (view.w >= 560) {
    mapText(tr.canal, placeWorld(.27, .45), 10, 'center');
    mapText(tr.district, placeWorld(.64, .70), 10, 'center');
  }
}
function canonicalEdge(a, b) { return a < b ? a + ':' + b : b + ':' + a; }
function buildSegments() {
  const grouped = new Map();
  for (const route of state.routes) {
    const n = route.stops.length;
    const count = route.loop ? n : n - 1;
    for (let i = 0; i < count; i++) {
      const a = route.stops[i], b = route.stops[(i + 1) % n];
      if (a === b || !points.has(a) || !points.has(b)) continue;
      const key = canonicalEdge(a, b);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push({ route, a, b });
    }
  }
  segments = [];
  for (const group of grouped.values()) {
    for (const [i, { route, a, b }] of group.entries()) {
      const first = points.get(a), last = points.get(b);
      const dx = last.x - first.x, dy = last.y - first.y;
      const distance = Math.hypot(dx, dy) || 1;
      const nx = -dy / distance, ny = dx / distance;
      const canonical = a < b ? 1 : -1;
      // Offset relative to a canonical orientation, even on lines drawn in opposite directions.
      const spacing = view.w < 560 ? 6 : 7;
      const offset = (i - (group.length - 1) / 2) * spacing * canonical;
      const bend = Math.min(11, distance * .088) * canonical;
      segments.push({
        route, a, b,
        start: { x: first.x + nx * offset, y: first.y + ny * offset },
        end: { x: last.x + nx * offset, y: last.y + ny * offset },
        control: { x: (first.x + last.x) / 2 + nx * (offset + bend), y: (first.y + last.y) / 2 + ny * (offset + bend) },
      });
    }
  }
}
function curvePoint(edge, t) {
  const inv = 1 - t;
  return {
    x: inv * inv * edge.start.x + 2 * inv * t * edge.control.x + t * t * edge.end.x,
    y: inv * inv * edge.start.y + 2 * inv * t * edge.control.y + t * t * edge.end.y,
  };
}
function traceEdge(edge) {
  ctx.beginPath();
  ctx.moveTo(edge.start.x, edge.start.y);
  ctx.quadraticCurveTo(edge.control.x, edge.control.y, edge.end.x, edge.end.y);
}
function renderTracks() {
  buildSegments();
  ctx.lineCap = 'round';
  for (const edge of segments) {
    traceEdge(edge); ctx.strokeStyle = paints.cream; ctx.lineWidth = edge.route.id === activeLine ? 7.5 : 6.1; ctx.stroke();
  }
  for (const edge of segments) {
    traceEdge(edge); ctx.strokeStyle = edge.route.color; ctx.lineWidth = edge.route.id === activeLine ? 5 : 3.8; ctx.stroke();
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
    const neighbor = curvePoint(edge, clamp(t + (t < .95 ? .04 : -.04), 0, 1));
    const dx = neighbor.x - p.x, dy = neighbor.y - p.y;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = route.color;
    ctx.strokeStyle = paints.cream;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-10, -4.2, 20, 8.4, 2.5);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    for (let i = 0; i < Math.min(4, train.passengers.length); i++) ctx.fillRect(-6 + i * 3.5, -1.4, 2.4, 2.8);
    ctx.restore();
  }
}
function rectOverlaps(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
function renderStations() {
  const compact = view.w < 560;
  const radius = compact ? 8 : 10;
  const occupied = [...points.values()].map(({x,y}) => ({x:x-radius-3, y:y-radius-3, w:2*radius+6, h:2*radius+6}));
  for (const station of state.stations) {
    const p = points.get(station.id);
    if (!p) continue;
    const { x, y } = p;
    const related = state.routes.filter(route => route.stops.includes(station.id)).length;
    if (related > 1) {
      ctx.beginPath(); ctx.arc(x, y, radius + 4, 0, Math.PI * 2);
      ctx.strokeStyle = '#4c746d'; ctx.lineWidth = 1.65; ctx.stroke();
    }
    if (station.overload > 0) {
      ctx.beginPath(); ctx.arc(x, y, radius + 7, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * clamp(station.overload / state.overloadLimit, .035, 1));
      ctx.strokeStyle = paints.warn; ctx.lineWidth = 2.5; ctx.stroke();
    }
    drawShape(station.shape, x, y, radius, paints.cream, paints.ink, 2);
    const n = Math.min(station.waiting.length, 12);
    if (!n) continue;
    const dx = x < view.w - 58 ? 1 : -1;
    const right = dx === 1;
    const initial = x + dx * (radius + 9);
    const sy = y + 7;
    for (let i = 0; i < n; i++) {
      const q = station.waiting[i];
      drawShape(q.shape, initial + dx * ((i % 4) * 7), sy + Math.floor(i / 4) * 7, 2.5, paints.ink);
    }
    occupied.push({x: right ? initial - 4 : initial - 24, y: sy - 4, w: 29, h: Math.ceil(n / 4) * 7 + 2});
    if (station.waiting.length > n) {
      ctx.fillStyle = paints.ink; ctx.font = '750 8px system-ui'; ctx.textAlign = right ? 'left' : 'right';
      ctx.fillText('+' + (station.waiting.length - n), initial, sy + 24);
    }
  }
  const order = [...state.stations].sort((a,b) => Number(fromStation === b.id) - Number(fromStation === a.id));
  ctx.font = '650 ' + (compact ? 10 : 12) + 'px system-ui,sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  for (const station of order) {
    const {x,y} = points.get(station.id);
    const label = station.shortName;
    const w = ctx.measureText(label).width + 6, h = compact ? 14 : 16;
    const gap = radius + 6;
    const candidates = [
      {x:x-w/2,y:y-gap-h}, {x:x-w/2,y:y+gap},
      {x:x+gap,y:y-h/2}, {x:x-gap-w,y:y-h/2},
      {x:x+gap,y:y-gap-h}, {x:x-gap-w,y:y-gap-h},
    ];
    const spot = candidates.map(p => ({...p,w,h})).find(p =>
      p.x > 5 && p.y > 25 && p.x + w < view.w - 5 && p.y + h < view.h - 7 &&
      !occupied.some(box => rectOverlaps(p, box)));
    if (!spot) continue;
    occupied.push(spot);
    ctx.lineWidth = 3;
    ctx.strokeStyle = paints.paper;
    ctx.strokeText(label, spot.x + 3, spot.y + h - 3);
    ctx.fillStyle = paints.label;
    ctx.fillText(label, spot.x + 3, spot.y + h - 3);
  }
}
function renderPreview() {
  const line = findLine();
  if (!line) return;
  const start = (drag?.edge && curvePoint(drag.edge, .5)) || points.get(drag?.from || fromStation);
  if (!start || !drag?.moved) return;
  const toId = nearestStation(drag.point, drag.from);
  const end = points.get(toId) || drag.point;
  const result = toId && previewEdit(state, activeLine, drag.from, toId, drag.edge ? { insertAfter: drag.edge.a } : undefined);
  const danger = result?.ok === false;
  ctx.beginPath();
  ctx.setLineDash([5, 5]);
  ctx.moveTo(start.x,start.y);
  ctx.lineTo(end.x,end.y);
  ctx.strokeStyle = danger ? paints.warn : paints.selection;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);
  if (toId) {
    ctx.beginPath(); ctx.arc(end.x, end.y, 14, 0, 2 * Math.PI);
    ctx.strokeStyle = danger ? paints.warn : paints.selection; ctx.lineWidth = 2; ctx.stroke();
  }
  if (result?.tunnels > 0) {
    const label = danger && needsTunnel(result) ? tr.outOfTunnels : tr.tunnelCost(result.tunnels);
    ctx.font = '720 11px system-ui,sans-serif';
    const width = ctx.measureText(label).width + 14;
    const x = clamp((start.x+end.x-width)/2, 4, Math.max(4, view.w-width-4));
    const y = clamp((start.y+end.y)/2-25, 8, view.h-28);
    ctx.fillStyle = danger ? paints.warn : paints.ink;
    ctx.beginPath(); ctx.roundRect(x,y,width,21,6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
    ctx.fillText(label,x+7,y+14);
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
  if (events.some(e => e.type === 'gameover')) playTone('gameover');
  else if (events.some(e => e.type === 'overload')) playTone('overload');
  else if (events.some(e => e.type === 'delivered')) playTone('delivered');
  else if (events.some(e => e.type === 'board')) playTone('board');
}
function frame(now) {
  const dt = clockAt === null ? 0 : clamp((now - clockAt) / 1000, 0, .05);
  clockAt = now;
  if (!document.hidden) {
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
    renderPreview();
    renderTrains();
    renderStations();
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

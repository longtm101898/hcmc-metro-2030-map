import { LINE_STYLES, riverCrossings, STATIONS } from "./world.mjs";

export const WEEK_LENGTH = 42;
export const DAY_LENGTH = 6;
export const STEP = 1 / 30;
export const MAX_FRAME_DT = .25;
const MAX_WAITING = 40;
const MAX_EVENTS = 64;
const START_THRESH = 6;
const LINE_SPEED = .145;
const STOP_DWELL = .36;
const LOAD_LIMIT = 5;
export const RUSH_OFFSET = 12;
export const RUSH_DURATION = 18;
const RUSH_KINDS = ["commute", "rain", "airport", "fireworks"];
const stateLookup = state => new Map(state.stations.map(station => [station.id, station]));
const getRoute = (state, id) => state.routes.find(route => route.id === id);
const getStation = (state, id) => state.stations.find(station => station.id === id);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const result = (ok, reason = null, details = {}) => ({ ok, reason, ...details });

function random(state, key = "random") {
  let seed = state[key];
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  state[key] = seed >>> 0;
  return state[key] / 4294967296;
}
function emit(state, type, details = {}) {
  if (state.events.length === MAX_EVENTS) state.events.shift();
  state.events.push({ type, ...details });
}
const nextLine = index => ({ ...LINE_STYLES[index], stops: [], loop: false, trains: [] });

export function createGame({ mode = "classic", seed = 2026 } = {}) {
  const state = {
    mode: mode === "zen" ? "zen" : "classic",
    status: "playing",
    elapsed: 0, day: 1, week: 1, year: 2026, ticks: 0, accumulator: 0,
    stations: [], routes: LINE_STYLES.slice(0, 3).map((_, index) => nextLine(index)),
    threshold: START_THRESH, overloadLimit: 14,
    reserveTrains: 3, trainTotal: 3, availableTunnels: 2, tunnelTotal: 2, carriageBonus: 0,
    pendingUpgrades: [], failedStation: null,
    rush: null, rushWeek: 0, rushBoosted: 0, rushBonus: 0, demandEnabled: true,
    delivered: 0, spawned: 0, recovered: 0, transfers: 0, edits: 0, events: [],
    nextPassenger: 1, nextTrain: 1, nextStation: 0, nextSpawn: 2.1,
    random: (Number(seed) >>> 0) || 2026,
    rushRandom: ((Number(seed) ^ 0x9e3779b9) >>> 0) || 1,
  };
  spawnDueStations(state);
  for (let i = 0; i < state.stations.length; i++) {
    enqueueNewPassenger(state, state.stations[i], state.stations[(i + 1) % state.stations.length].shape);
  }
  return state;
}

function spawnDueStations(state) {
  while (state.nextStation < STATIONS.length) {
    const station = STATIONS[state.nextStation];
    if (station.appears > state.elapsed + 1e-8 ||
        (state.week < 2 && (station.shape === "diamond" || station.shape === "star"))) break;
    state.stations.push({ ...station, waiting: [], overload: 0, peak: 0 });
    state.nextStation++;
    emit(state, "spawn", { stationId: station.id });
  }
}

function enqueueNewPassenger(state, station, shape, rushId = null) {
  const passenger = {
    id: state.nextPassenger++, shape, origin: station.id, born: state.elapsed, rushId,
    lastLine: null, transfers: 0, replans: 0, alightAt: null, boardedAt: null,
  };
  station.waiting.push(passenger);
  station.peak = Math.max(station.peak, station.waiting.length);
  state.spawned++;
  return passenger;
}

export function destinationShapes(state, originId) {
  return [...new Set(state.stations.filter(s => s.id !== originId).map(s => s.shape))];
}

function preferredShapes(state, station) {
  const shapes = destinationShapes(state, station.id);
  const different = shapes.filter(shape => shape !== station.shape);
  return different.length ? different : shapes;
}

function pickRushDemand(state) {
  const rush = state.rush;
  if (!rush) return null;
  // Don't use a short event to push a station that is already close to
  // overcrowding over the line. Normal arrivals may still do so.
  const candidates = state.stations.filter(station => station.waiting.length < Math.min(MAX_WAITING, state.threshold - 1));
  const randomPick = options => options[Math.floor(random(state, "rushRandom") * options.length)];
  let station, shape;
  if (rush.id === "commute" || rush.id === "fireworks") {
    const destination = randomPick(rush.focusIds.map(id => getStation(state, id)).filter(Boolean));
    if (!destination) return null;
    station = randomPick(candidates.filter(origin => origin.id !== destination.id && origin.shape !== destination.shape));
    shape = destination.shape;
  } else {
    station = randomPick(candidates.filter(origin => rush.focusIds.includes(origin.id)));
    if (station) shape = randomPick(preferredShapes(state, station));
  }
  return station && shape ? { station, shape } : null;
}

function spawnPassenger(state) {
  // New riders favour the city centre slightly, while every unlocked station is eligible.
  // Suppression when queues are saturated is not a loss: a request was never spawned.
  const options = state.stations.filter(s => s.waiting.length < MAX_WAITING && destinationShapes(state, s.id).length);
  if (!options.length) return;
  const picked = random(state);
  const station = options[0].id === "ben-thanh" && picked < .16
    ? options[0] : options[Math.floor(random(state) * options.length)];
  const shapes = preferredShapes(state, station);
  const defaultShape = shapes[Math.floor(random(state) * shapes.length)];
  const bias = state.rush && random(state, "rushRandom") < .36 ? pickRushDemand(state) : null;
  if (bias) {
    state.rushBoosted++;
    enqueueNewPassenger(state, bias.station, bias.shape, state.rush.id);
  } else enqueueNewPassenger(state, station, defaultShape);
}

function rushDefinition(state) {
  const id = RUSH_KINDS[(state.week - 1) % RUSH_KINDS.length];
  const has = id => !!getStation(state, id);
  if (id === "airport" && has("tan-son-nhat")) return { id, focusIds: ["tan-son-nhat"] };
  if (id === "fireworks" && has("ben-thanh") && has("thu-thiem")) return { id, focusIds: ["ben-thanh", "thu-thiem"] };
  if (id === "commute") return { id, focusIds: ["ben-thanh"] };
  return { id: "rain", focusIds: ["ba-son", "tan-cang", "thao-dien"].filter(has) };
}

function endRush(state) {
  if (!state.rush) return;
  emit(state, "rush-end", { id: state.rush.id });
  state.rush = null;
}

function updateRush(state) {
  if (state.rush && state.elapsed >= state.rush.endsAt) endRush(state);
  const startsAt = (state.week - 1) * WEEK_LENGTH + RUSH_OFFSET;
  if (!state.rush && state.rushWeek !== state.week && state.elapsed >= startsAt) {
    state.rushWeek = state.week;
    const endsAt = startsAt + RUSH_DURATION;
    const { id, focusIds } = rushDefinition(state);
    state.rush = { id, focusIds, startsAt, endsAt, bonusTimes: state.week < 3 ? [startsAt + 7] : [startsAt + 6, startsAt + 13] };
    emit(state, "rush-start", { id, focusIds: [...focusIds], startsAt, endsAt });
  }
  const rush = state.rush;
  if (!rush?.bonusTimes.length || state.elapsed < rush.bonusTimes[0]) return;
  rush.bonusTimes.shift();
  if (!state.demandEnabled) return;
  const bonus = pickRushDemand(state);
  if (bonus) {
    state.rushBonus++;
    enqueueNewPassenger(state, bonus.station, bonus.shape, rush.id);
  }
}

export function routeTunnelCost(state, stops, loop = false) {
  const stations = stateLookup(state);
  let total = 0;
  for (let i = 1; i < stops.length; i++) total += riverCrossings(stations.get(stops[i - 1]), stations.get(stops[i]));
  if (loop && stops.length > 2) total += riverCrossings(stations.get(stops.at(-1)), stations.get(stops[0]));
  return total;
}

export function previewEdit(state, routeId, fromId, toId, options = {}) {
  const route = getRoute(state, routeId);
  const fail = (reason, tunnels = 0) => result(false, reason, { tunnels, kind: null });
  if (state.status !== "playing") return fail("game-over");
  if (!route) return fail("route-not-found");
  if (fromId === toId || !getStation(state, fromId) || !getStation(state, toId)) return fail("station-not-found");
  let stops = [...route.stops], loop = route.loop, kind;
  const from = stops.indexOf(fromId), to = stops.indexOf(toId), last = stops.length - 1;
  const reverseEndpoints = (from === 0 && to === last) || (from === last && to === 0);

  if (!stops.length) {
    stops = [fromId, toId];
    kind = "new";
  } else if (route.loop && reverseEndpoints) {
    loop = false;
    kind = "open";
  } else if (!route.loop && (from === 0 && to === 1 || from === last && to === last - 1)) {
    if (from === 0) stops.shift();
    else stops.pop();
    if (stops.length < 2) stops = [];
    kind = "retract";
  } else if (!route.loop && reverseEndpoints && stops.length >= 3) {
    loop = true;
    kind = "close";
  } else if (to < 0 && from >= 0) {
    const after = options.insertAfter === undefined ? null : stops.indexOf(options.insertAfter);
    if (after === -1 || (after !== null && after === last && !loop)) return fail("unsupported-edit");
    if (after !== null) {
      stops.splice(after + 1, 0, toId);
      kind = "insert";
    } else if (!loop && from === 0) {
      stops.unshift(toId);
      kind = "extend";
    } else if (!loop && from === last) {
      stops.push(toId);
      kind = "extend";
    } else {
      stops.splice(from + 1, 0, toId);
      kind = "insert";
    }
  } else return fail("unsupported-edit");
  const tunnels = routeTunnelCost(state, stops, loop) - routeTunnelCost(state, route.stops, route.loop);
  if (tunnels > state.availableTunnels) return fail("no-tunnels", tunnels);
  return result(true, null, { stops, loop, tunnels, kind });
}

function directionsFor(route, index) {
  if (route.loop) return index >= 0 ? [1] : [];
  return [1, -1].filter(dir => index + dir >= 0 && index + dir < route.stops.length);
}
function nextIndex(route, index, direction) {
  return route.loop ? (index + direction + route.stops.length) % route.stops.length : index + direction;
}
function walkStops(route, origin, stations) {
  const index = route.stops.indexOf(origin), steps = [];
  if (index < 0) return steps;
  for (const direction of directionsFor(route, index)) {
    let last = index, cost = 0;
    for (let step = 1; step < route.stops.length; step++) {
      const next = nextIndex(route, last, direction);
      if (next < 0 || next >= route.stops.length || next === index) break;
      const id = route.stops[next];
      cost += distance(stations.get(route.stops[last]), stations.get(id)) / LINE_SPEED + STOP_DWELL;
      steps.push({ id, direction, cost });
      last = next;
    }
  }
  return steps;
}

// A leg is always reachable in the motion direction of a train. At most one
// change of line per journey. Recovered passengers can begin a fresh journey.
export function findJourney(state, startId, shape, rider = {}) {
  const stations = stateLookup(state);
  const running = state.routes.filter(route => route.stops.length >= 2 && route.trains.length);
  let best;
  const consider = candidate => {
    if (!best || candidate.cost < best.cost - 1e-9) best = candidate;
  };
  for (const first of running) {
    const firstTransfers = (rider.transfers || 0) + Number(!!rider.lastLine && rider.lastLine !== first.id);
    if (firstTransfers > 1) continue;
    for (const one of walkStops(first, startId, stations)) {
      if (stations.get(one.id).shape === shape) {
        consider({ lineId: first.id, direction: one.direction, alightAt: one.id, destination: one.id, cost: one.cost });
        continue;
      }
      if (firstTransfers) continue;
      for (const second of running) {
        if (second === first) continue;
        for (const two of walkStops(second, one.id, stations)) {
          if (stations.get(two.id).shape !== shape || two.id === startId) continue;
          consider({
            lineId: first.id, direction: one.direction, alightAt: one.id,
            secondLineId: second.id, destination: two.id, cost: one.cost + two.cost + 2.25,
          });
        }
      }
    }
  }
  return best ?? null;
}

function deliver(state, passenger, station) {
  state.delivered++;
  emit(state, "delivered", { passengerId: passenger.id, stationId: station.id, age: state.elapsed - passenger.born });
}

function serve(state, route, train, at) {
  const station = getStation(state, at);
  const onboard = [];
  for (const rider of train.passengers) {
    if (rider.shape === station.shape) deliver(state, rider, station);
    else if (rider.alightAt === at) {
      rider.alightAt = null;
      rider.boardedAt = null;
      station.waiting.push(rider);
      station.peak = Math.max(station.peak, station.waiting.length);
    } else onboard.push(rider);
  }
  train.passengers = onboard;
  let boarding = 0;
  const left = [];
  for (const rider of station.waiting) {
    if (rider.shape === station.shape) { deliver(state, rider, station); continue; }
    const plan = train.passengers.length < LOAD_LIMIT + state.carriageBonus ? findJourney(state, at, rider.shape, rider) : null;
    if (plan?.lineId !== route.id || plan.direction !== train.direction) { left.push(rider); continue; }
    if (rider.lastLine && rider.lastLine !== route.id) { rider.transfers++; state.transfers++; }
    rider.lastLine = route.id;
    rider.alightAt = plan.alightAt;
    rider.boardedAt = state.elapsed;
    train.passengers.push(rider);
    boarding++;
  }
  station.waiting = left;
  if (boarding) emit(state, "board", { stationId: at, count: boarding });
}

function configureLeg(route, train, stationId) {
  const index = route.stops.indexOf(stationId);
  if (route.loop) train.direction = 1;
  else if (index === 0) train.direction = 1;
  else if (index === route.stops.length - 1) train.direction = -1;
  train.from = stationId;
  train.to = route.stops[nextIndex(route, index, train.direction)];
  train.progress = 0;
  train.dwell = STOP_DWELL;
}

function deploymentPosition(state, route) {
  if (!route.trains.length) return { index: 0, direction: 1 };
  // Spread trains around their true cycle rather than deploying every extra
  // train at one end. Opposite directions on the same track are distinct.
  const stations = stateLookup(state);
  const duration = (a, b) => distance(stations.get(a), stations.get(b)) / LINE_SPEED + STOP_DWELL;
  const phases = [0];
  for (let i = 1; i < route.stops.length; i++) phases.push(phases[i - 1] + duration(route.stops[i - 1], route.stops[i]));
  const cycle = route.loop ? phases.at(-1) + duration(route.stops.at(-1), route.stops[0]) : phases.at(-1) * 2;
  const phase = (index, direction) => direction === 1 ? phases[index] : (cycle - phases[index]) % cycle;
  const occupied = route.trains.map(t => (phase(route.stops.indexOf(t.from), t.direction) + t.progress * duration(t.from, t.to)) % cycle);
  let best, largestGap = -1;
  for (let i = 0; i < route.stops.length; i++) {
    for (const direction of directionsFor(route, i)) {
      const at = phase(i, direction);
      const gap = Math.min(...occupied.map(slot => {
        const d = Math.abs(slot - at);
        return Math.min(d, cycle - d);
      }));
      if (gap > largestGap) { largestGap = gap; best = { index: i, direction }; }
    }
  }
  return best;
}

function newTrain(state, route) {
  const { index, direction } = deploymentPosition(state, route);
  const train = { id: "t" + state.nextTrain++, direction, passengers: [], from: null, to: null, progress: 0, dwell: 0 };
  configureLeg(route, train, route.stops[index]);
  route.trains.push(train);
  state.reserveTrains--;
  serve(state, route, train, train.from);
  return train;
}

function stationNearestTrain(train) {
  return train.progress < .5 ? train.from : train.to;
}

function restoreRiders(state, train) {
  const station = getStation(state, stationNearestTrain(train));
  if (station) {
    for (const rider of train.passengers) {
      if (rider.shape === station.shape) deliver(state, rider, station);
      else {
        rider.lastLine = null;
        rider.transfers = 0;
        rider.alightAt = null;
        rider.boardedAt = null;
        rider.replans++;
        station.waiting.push(rider);
        station.peak = Math.max(station.peak, station.waiting.length);
        state.recovered++;
      }
    }
  }
  train.passengers = [];
  return station;
}

function resetImpossibleTransfers(state) {
  for (const station of state.stations) {
    for (const rider of station.waiting) {
      if (rider.lastLine && !findJourney(state, station.id, rider.shape, rider)
          && findJourney(state, station.id, rider.shape)) {
        rider.lastLine = null;
        rider.transfers = 0;
        rider.replans++;
      }
    }
  }
}

function routeCanReach(route, train, stationId, stations) {
  // The active segment direction can change only when this train reaches its next stop.
  // For a retained segment, inspect both parts of the ongoing trip.
  return train.to === stationId || walkStops(route, train.to, stations).some(step => step.id === stationId);
}

function rehomeUnreachableRiders(state, route, train) {
  const stations = stateLookup(state);
  // A retained train can still complete unaffected journeys, but a removed
  // transfer stop or retired segment must not leave anybody permanently aboard.
  if (train.passengers.some(rider => !routeCanReach(route, train, rider.alightAt, stations))) {
    restoreRiders(state, train);
  }
}

export function editRoute(state, routeId, fromId, toId, options = {}) {
  const preview = previewEdit(state, routeId, fromId, toId, options);
  if (!preview.ok) return preview;
  const route = getRoute(state, routeId);
  const destructive = preview.kind === "retract" || preview.kind === "open";
  const stationsBefore = route.stops.length;
  route.stops = preview.stops;
  route.loop = preview.loop;
  state.availableTunnels -= preview.tunnels;
  state.edits++;
  if (destructive) {
    for (const train of route.trains) restoreRiders(state, train);
    state.reserveTrains += route.trains.length;
    route.trains = [];
  } else {
    for (const train of route.trains) {
      const from = route.stops.indexOf(train.from), to = route.stops.indexOf(train.to);
      // The retained leg must still exist and agree with clockwise loop motion.
      if (nextIndex(route, from, route.loop ? 1 : train.direction) !== to) {
        const station = restoreRiders(state, train);
        configureLeg(route, train, station.id);
        serve(state, route, train, station.id);
      } else rehomeUnreachableRiders(state, route, train);
    }
    if (!stationsBefore && state.reserveTrains) newTrain(state, route);
  }
  resetImpossibleTransfers(state);
  return preview;
}

export function addTrain(state, routeId) {
  const route = getRoute(state, routeId);
  if (state.status !== "playing") return result(false, "game-over");
  if (!route || route.stops.length < 2) return result(false, "route-empty");
  if (!state.reserveTrains) return result(false, "no-trains");
  return result(true, null, { trainId: newTrain(state, route).id });
}
export function removeTrain(state, routeId) {
  const route = getRoute(state, routeId);
  if (state.status !== "playing") return result(false, "game-over");
  if (!route?.trains.length) return result(false, "route-no-trains");
  const train = route.trains.pop();
  restoreRiders(state, train);
  state.reserveTrains++;
  resetImpossibleTransfers(state);
  return result(true);
}
export function deleteLine(state, routeId) {
  const route = getRoute(state, routeId);
  if (state.status !== "playing") return result(false, "game-over");
  if (!route?.stops.length) return result(false, "route-empty");
  state.availableTunnels += routeTunnelCost(state, route.stops, route.loop);
  for (const train of route.trains) restoreRiders(state, train);
  state.reserveTrains += route.trains.length;
  route.stops = [];
  route.loop = false;
  route.trains = [];
  resetImpossibleTransfers(state);
  return result(true);
}

export function trainPosition(state, train) {
  const a = getStation(state, train.from), b = getStation(state, train.to);
  return a && b ? { x: a.x + (b.x - a.x) * train.progress, y: a.y + (b.y - a.y) * train.progress } : null;
}

function moveTrain(state, route, train, dt) {
  if (train.dwell > 0) {
    train.dwell -= dt;
    return;
  }
  const from = getStation(state, train.from), to = getStation(state, train.to);
  train.progress += dt * LINE_SPEED / distance(from, to);
  if (train.progress >= 1) {
    const at = train.to;
    configureLeg(route, train, at);
    serve(state, route, train, at);
  }
}

const UPGRADE_PAIRS = [
  ["train", "tunnel"],
  ["line", "carriage"],
  ["tunnel", "station"],
  ["train", "line"],
  ["carriage", "station"],
];
function offerUpgrades(state) {
  const pair = UPGRADE_PAIRS[(state.week - 1) % UPGRADE_PAIRS.length];
  const options = pair.map(id => id === "line" && state.routes.length >= LINE_STYLES.length ? "train" : id);
  if (options[0] === options[1]) options[1] = "tunnel";
  state.pendingUpgrades = options.map(id => ({ id }));
  emit(state, "upgrade", { week: state.week });
}
export function chooseUpgrade(state, id) {
  if (!state.pendingUpgrades.some(option => option.id === id)) return result(false, "upgrade-unavailable");
  switch (id) {
    case "train": state.trainTotal++; state.reserveTrains++; break;
    case "tunnel": state.tunnelTotal++; state.availableTunnels++; break;
    case "line": state.routes.push(nextLine(state.routes.length)); break;
    case "carriage": state.carriageBonus += 2; break;
    case "station": state.threshold += 2; break;
  }
  state.pendingUpgrades = [];
  state.week++;
  state.day++;
  state.year = state.week >= 6 ? 2045 : state.week >= 4 ? 2035 : state.week >= 2 ? 2030 : 2026;
  spawnDueStations(state);
  return result(true);
}

function tick(state) {
  state.ticks++;
  state.elapsed = state.ticks * STEP;
  state.day = Math.min(Math.floor(state.elapsed / DAY_LENGTH) + 1, state.week * 7);
  spawnDueStations(state);
  updateRush(state);
  if (state.demandEnabled && state.elapsed >= state.nextSpawn) {
    spawnPassenger(state);
    // Smooth growth, not a cliff at a calendar boundary.
    state.nextSpawn += Math.max(.72, 2.07 - state.elapsed * .0061) * (.85 + random(state) * .3);
  }
  for (const route of state.routes) for (const train of route.trains) moveTrain(state, route, train, STEP);
  for (const station of state.stations) {
    if (station.waiting.length <= state.threshold || state.elapsed < 14) {
      station.overload = Math.max(0, station.overload - STEP * 2.75);
      continue;
    }
    if (!station.overload) emit(state, "overload", { stationId: station.id });
    station.overload = Math.min(state.overloadLimit, station.overload + STEP);
    if (station.overload >= state.overloadLimit && state.mode === "classic") {
      state.status = "gameover";
      state.failedStation = station.id;
      endRush(state);
      emit(state, "gameover", { stationId: station.id });
      return;
    }
  }
  if (state.ticks >= state.week * WEEK_LENGTH / STEP) offerUpgrades(state);
}

export function advance(state, dt) {
  if (state.status !== "playing" || state.pendingUpgrades.length || !Number.isFinite(dt) || dt <= 0) return state;
  state.accumulator += Math.min(dt, MAX_FRAME_DT);
  while (state.accumulator + 1e-9 >= STEP && state.status === "playing" && !state.pendingUpgrades.length) {
    state.accumulator = Math.max(0, state.accumulator - STEP);
    tick(state);
  }
  if (state.status !== "playing" || state.pendingUpgrades.length) state.accumulator = 0;
  return state;
}

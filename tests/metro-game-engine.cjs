const { test } = require("node:test");
const assert = require("node:assert/strict");

const engine = import("../game/engine.mjs");
const world = import("../game/world.mjs");
const B = "ben-thanh", T = "thao-dien", S = "ben-xe-suoi-tien";
const A = "ba-son", C = "tan-cang", F = "tan-son-nhat";
const station = (state, id) => state.stations.find(s => s.id === id);
const update = (e, state, id = state.pendingUpgrades[0]?.id) => {
  if (!id) return;
  assert.equal(e.chooseUpgrade(state, id).ok, true);
};
function advanceTo(e, state, elapsed, upgrade) {
  let attempts = Math.ceil((elapsed - state.elapsed + 1) * 8) + 20;
  while (state.status === "playing" && state.elapsed + 1e-8 < elapsed && attempts > 0) {
    attempts--;
    if (state.pendingUpgrades.length) update(e, state, upgrade?.(state));
    e.advance(state, .125);
  }
  assert.ok(attempts > 0, "clock progressed or safely ended");
}
function audit(e, s) {
  const waiting = s.stations.flatMap(station => station.waiting);
  const boarded = s.routes.flatMap(route => route.trains.flatMap(train => train.passengers));
  const people = [...waiting, ...boarded];
  assert.equal(people.length + s.delivered, s.spawned, "every spawned rider accounted for");
  assert.equal(new Set(people.map(rider => rider.id)).size, people.length, "no active rider duplicated");
  assert.ok(people.every(rider => rider.born <= s.elapsed && rider.born >= 0 && rider.transfers <= 1));
  assert.ok(waiting.every(rider => rider.boardedAt === null && rider.alightAt === null));
  for (const route of s.routes) {
    for (const train of route.trains) {
      assert.ok(route.stops.includes(train.from) && route.stops.includes(train.to));
      assert.notEqual(train.from, train.to);
      const position = e.trainPosition(s, train);
      assert.ok(Number.isFinite(position.x) && Number.isFinite(position.y));
      assert.ok(train.progress >= 0 && train.progress < 1);
      for (const rider of train.passengers) {
        assert.ok(route.stops.includes(rider.alightAt), "boarded rider always has a reachable stop on their route");
        assert.ok(s.elapsed - rider.boardedAt <= 50, "connected services do not strand anyone onboard");
      }
    }
  }
  assert.equal(s.reserveTrains + s.routes.flatMap(route => route.trains).length, s.trainTotal);
  assert.equal(s.availableTunnels + s.routes.reduce((sum, route) => sum + e.routeTunnelCost(s, route.stops, route.loop), 0), s.tunnelTotal);
  assert.ok(s.reserveTrains >= 0 && s.availableTunnels >= 0);
  assert.ok(!JSON.stringify(s).includes("NaN"));
}

test("curated world stays on land, clear of edges and safely spaced at every stage", async () => {
  const { STATIONS, RIVER, CANALS, STAGE_BOUNDS, riverCrossings, validateWorld, pointInPolygon, MIN_STATION_SPACING } = await world;
  assert.deepEqual(validateWorld(), []);
  assert.equal(STATIONS.filter(s => s.appears === 0).length, 3);
  assert.deepEqual(new Set(STATIONS.filter(s => s.appears === 0).map(s => s.shape)), new Set(["circle", "triangle", "square"]));
  for (const a of STATIONS) {
    for (const b of STATIONS) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= MIN_STATION_SPACING);
    assert.equal(pointInPolygon(a, RIVER), false);
    assert.ok(CANALS.every(canal => !pointInPolygon(a, canal)));
    const year = a.appears >= 210 ? 2045 : a.appears >= 126 ? 2035 : a.appears >= 42 ? 2030 : 2026;
    const [left, top, right, bottom] = STAGE_BOUNDS[year];
    assert.ok(a.x - left >= .035 && right - a.x >= .035 && a.y - top >= .022 && bottom - a.y >= .035, a.id + " is inside its safe stage projection");
  }
  const b = STATIONS.find(s => s.id === B), t = STATIONS.find(s => s.id === T), s = STATIONS.find(s => s.id === S);
  assert.equal(riverCrossings(b, t), 1);
  assert.equal(riverCrossings(t, b), 1);
  assert.equal(riverCrossings(t, s), 0);
  assert.equal(riverCrossings(b, b), 0);
});

test("rounded river and both canal ribbons share water at their mouths, with exact game colors", async () => {
  const { RIVER_PATH, CANAL_PATHS, RIVER, CANALS, LINE_STYLES, pointInPolygon } = await world;
  assert.equal(CANAL_PATHS.length, 2);
  assert.equal(RIVER_PATH[0][0], "M");
  assert.equal(RIVER_PATH.at(-1)[0], "Z");
  assert.ok(RIVER_PATH.slice(1, -1).every(command => command[0] === "C" && command.length === 7));
  for (const outline of CANALS) {
    const inside = outline.filter(([x, y]) => pointInPolygon({ x, y }, RIVER));
    assert.ok(inside.length >= 8, "not merely a tangent join");
    assert.ok(inside.length < outline.length / 2, "canal mostly lies outside river");
    assert.ok(!pointInPolygon({ x: outline[0][0], y: outline[0][1] }, RIVER));
  }
  assert.deepEqual(LINE_STYLES.map(line => line.color), [
    "#007AFF", "#FF3B30", "#FF9500", "#AF52DE", "#34C759", "#FF2D55",
  ]);
});

test("instant starter payoff, validated destinations, no early airport or special riders", async () => {
  const e = await engine;
  const s = e.createGame({ mode: "zen" });
  assert.equal(s.reserveTrains, 3);
  assert.equal(s.routes.length, 3);
  assert.equal(s.availableTunnels, 2);
  assert.ok(s.stations.every(station => station.waiting.length === 1));
  for (let i = 0; i < 180; i++) {
    e.advance(s, .25);
    for (const station of s.stations) {
      assert.ok(station.waiting.every(rider => e.destinationShapes(s, rider.origin).includes(rider.shape)));
      assert.ok(station.waiting.every(rider => !["diamond", "star"].includes(rider.shape) || s.week >= 2));
    }
    if (s.pendingUpgrades.length) {
      assert.equal(s.elapsed, 42);
      assert.equal(station(s, F), undefined);
      update(e, s);
      assert.equal(s.week, 2);
      assert.equal(s.year, 2030);
      assert.equal(station(s, F).shape, "diamond");
    }
  }
  audit(e, s);
});

test("direct trip and same-station transfer consume no more than one line change", async () => {
  const e = await engine;
  const s = e.createGame({ mode: "zen", seed: 2026 });
  assert.equal(e.editRoute(s, "m1", B, T).ok, true);
  assert.equal(e.editRoute(s, "m2", T, S).ok, true);
  assert.equal(e.findJourney(s, B, "circle").destination, T);
  const via = e.findJourney(s, B, "square");
  assert.deepEqual([via.lineId, via.alightAt, via.secondLineId, via.destination], ["m1", T, "m2", S]);
  assert.equal(e.findJourney(s, B, "square", { transfers: 1, lastLine: "m1" }), null);
  advanceTo(e, s, 35);
  assert.ok(s.delivered >= 10);
  assert.ok(s.transfers >= 1);
  audit(e, s);
});

test("parallel tunnels price per route, insufficient preview/edit atomicity and refund", async () => {
  const e = await engine;
  const s = e.createGame({ mode: "zen" });
  const before = JSON.stringify(s);
  const preview = e.previewEdit(s, "m1", B, T);
  assert.equal(preview.tunnels, 1);
  assert.equal(JSON.stringify(s), before, "preview is observational only");
  assert.equal(e.editRoute(s, "m1", B, T).tunnels, 1);
  assert.equal(e.editRoute(s, "m2", T, B).tunnels, 1);
  assert.equal(s.availableTunnels, 0);
  const full = JSON.stringify(s);
  assert.deepEqual(e.editRoute(s, "m3", B, T), { ok: false, reason: "no-tunnels", tunnels: 1, kind: null });
  assert.equal(JSON.stringify(s), full);
  assert.equal(e.deleteLine(s, "m2").ok, true);
  assert.equal(s.availableTunnels, 1);
  assert.equal(e.editRoute(s, "m3", B, T).ok, true);
  audit(e, s);
});

test("extend both ends, close/open a loop without duplicating an endpoint, insert and backtrack", async () => {
  const e = await engine;
  const s = e.createGame({ mode: "zen" });
  assert.equal(e.editRoute(s, "m1", B, T).ok, true);
  assert.equal(e.editRoute(s, "m1", T, S).kind, "extend");
  assert.equal(e.editRoute(s, "m1", S, B).kind, "close");
  const route = s.routes[0];
  assert.equal(route.loop, true);
  assert.deepEqual(route.stops, [B, T, S]);
  assert.equal(s.availableTunnels, 0);
  advanceTo(e, s, 18);
  assert.equal(e.editRoute(s, "m1", B, A, { insertAfter: B }).kind, "insert");
  assert.deepEqual(route.stops, [B, A, T, S]);
  assert.equal(e.editRoute(s, "m1", B, S).kind, "open");
  assert.equal(route.loop, false);
  assert.equal(route.trains.length, 0);
  assert.equal(s.availableTunnels, 1);
  assert.equal(e.addTrain(s, "m1").ok, true);
  assert.equal(e.editRoute(s, "m1", B, A).kind, "retract");
  assert.deepEqual(route.stops, [A, T, S]);
  assert.equal(s.reserveTrains, 3);
  assert.equal(e.editRoute(s, "m1", A, B).kind, "extend");
  assert.deepEqual(route.stops, [B, A, T, S]);
  audit(e, s);
});

test("route removal in motion accounts for every rider and restores the train to reserve", async () => {
  const e = await engine;
  const s = e.createGame({ mode: "zen" });
  e.editRoute(s, "m1", B, T);
  e.advance(s, .25);
  e.advance(s, .25);
  const train = s.routes[0].trains[0];
  const rider = train.passengers[0];
  assert.ok(rider);
  assert.ok(train.progress > 0 && train.progress < .5);
  const oldBorn = rider.born;
  assert.equal(e.deleteLine(s, "m1").ok, true);
  const returned = station(s, B).waiting.find(x => x.id === rider.id);
  assert.equal(returned.born, oldBorn);
  assert.equal(returned.replans, 1);
  assert.equal(s.availableTunnels, 2);
  assert.equal(s.reserveTrains, 3);
  assert.equal(e.editRoute(s, "m1", B, T).ok, true);
  assert.equal(s.routes[0].trains[0].passengers.some(x => x.id === rider.id), true);
  assert.equal(e.addTrain(s, "m1").ok, true);
  assert.equal(e.removeTrain(s, "m1").ok, true);
  advanceTo(e, s, 8);
  assert.ok(s.delivered > 0);
  audit(e, s);
});

test("deleting a transfer leg does not trap existing riders onboard", async () => {
  const e = await engine;
  const s = e.createGame({ mode: "zen" });
  e.editRoute(s, "m1", B, T);
  e.editRoute(s, "m2", T, S);
  advanceTo(e, s, 16);
  assert.equal(e.deleteLine(s, "m2").ok, true);
  audit(e, s);
  assert.ok(e.editRoute(s, "m3", T, S).ok);
  advanceTo(e, s, 35);
  assert.ok(s.delivered > 8);
  audit(e, s);
});

test("frame clamping, weekly pause, classic loss and non-terminal zen", async () => {
  const e = await engine;
  const challenge = e.createGame(), zen = e.createGame({ mode: "zen" });
  const step = e.advance(challenge, Number.MAX_SAFE_INTEGER);
  assert.equal(step, challenge);
  assert.ok(challenge.elapsed <= e.MAX_FRAME_DT);
  e.advance(challenge, NaN);
  e.advance(challenge, -.8);
  for (let i = 0; i < 180; i++) e.advance(challenge, .25);
  assert.equal(challenge.elapsed, e.WEEK_LENGTH);
  assert.equal(challenge.day, 7);
  assert.deepEqual(challenge.pendingUpgrades, [{ id: "train" }, { id: "tunnel" }]);
  const frozen = challenge.ticks;
  e.advance(challenge, .2);
  assert.equal(challenge.ticks, frozen);
  assert.equal(e.chooseUpgrade(challenge, "bad").ok, false);
  update(e, challenge, "tunnel");
  assert.equal(challenge.availableTunnels, 3);
  advanceTo(e, challenge, 90);
  assert.equal(challenge.status, "gameover");
  const failed = station(challenge, challenge.failedStation);
  assert.ok(failed.waiting.length > challenge.threshold);
  assert.equal(failed.overload, challenge.overloadLimit);
  assert.ok(challenge.elapsed >= 42 && challenge.elapsed < 65);
  advanceTo(e, zen, 95);
  assert.equal(zen.status, "playing");
  assert.ok(zen.stations.some(station => station.overload >= zen.overloadLimit));
  audit(e, challenge);
  audit(e, zen);
});

test("weekly local rushes have an 18-second window, bounded additional demand, and valid local destinations", async () => {
  const e = await engine;
  const s = e.createGame({ mode: "zen", seed: 2026 });
  const starts = [], ends = [], tagged = new Map();
  e.editRoute(s, "m1", B, T);
  e.editRoute(s, "m2", T, S);
  for (let i = 0; i < 640; i++) {
    e.advance(s, .25);
    if (s.pendingUpgrades.length) update(e, s);
    if (station(s, F) && !s.routes[0].stops.includes(F)) {
      assert.ok(e.editRoute(s, "m1", B, F).ok);
    }
    for (const event of s.events.splice(0)) {
      if (event.type === "rush-start") {
        assert.ok(event.focusIds.every(id => station(s, id)), "rush may only point to unlocked places");
        starts.push(event);
      }
      if (event.type === "rush-end") ends.push([event.id, s.elapsed]);
    }
    for (const passenger of [...s.stations.flatMap(x => x.waiting), ...s.routes.flatMap(x => x.trains.flatMap(t => t.passengers))]) {
      if (!passenger.rushId || tagged.has(passenger.id)) continue;
      tagged.set(passenger.id, { ...passenger });
      assert.ok(e.destinationShapes(s, passenger.origin).includes(passenger.shape));
      if (passenger.rushId === "airport") assert.equal(passenger.origin, F);
      if (["commute", "fireworks"].includes(passenger.rushId)) assert.equal(passenger.shape, "triangle");
    }
  }
  assert.deepEqual(starts.map(event => [event.id, event.startsAt, event.endsAt]), [
    ["commute", 12, 30], ["rain", 54, 72], ["airport", 96, 114], ["fireworks", 138, 156],
  ]);
  assert.deepEqual(ends.map(([id, time]) => [id, Math.floor(time)]), [["commute", 30], ["rain", 72], ["airport", 114], ["fireworks", 156]]);
  assert.ok(s.rushBonus > 0 && s.rushBonus <= 6);
  assert.ok(s.rushBoosted > 4);
  assert.deepEqual(new Set([...tagged.values()].map(rider => rider.rushId)), new Set(starts.map(rush => rush.id)));
  audit(e, s);
});

test("airport and fireworks fall back to rain if associated stations haven't unlocked", async () => {
  const [e, w] = await Promise.all([engine, world]);
  const s = e.createGame({ mode: "zen" });
  s.nextStation = w.STATIONS.length; // Fixture: only the three starter stops can appear.
  const seen = [];
  for (let i = 0; i < 640; i++) {
    e.advance(s, .25);
    if (s.pendingUpgrades.length) update(e, s);
    seen.push(...s.events.splice(0).filter(event => event.type === "rush-start"));
  }
  assert.deepEqual(seen.map(event => event.id), ["commute", "rain", "rain", "rain"]);
  assert.ok(seen.every(event => event.focusIds.every(id => station(s, id))));
  audit(e, s);
});

test("additional trains enter separated positions instead of bunching at one end", async () => {
  const e = await engine;
  const s = e.createGame({ mode: "zen" });
  e.editRoute(s, "m1", B, T);
  e.editRoute(s, "m1", T, S);
  assert.ok(e.addTrain(s, "m1").ok);
  assert.ok(e.addTrain(s, "m1").ok);
  assert.equal(new Set(s.routes[0].trains.map(t => t.from + "|" + t.direction)).size, 3);
  advanceTo(e, s, 8);
  audit(e, s);
});

test("252-second expanding city converges for fixed seeds and drains all trips", async (t) => {
  const e = await engine;
  const run = (seed, mode, connect) => {
    const s = e.createGame({ mode, seed });
    const moves = connect ? [
      ["m1", B, T], ["m2", T, S], ["m1", B, A], ["m1", A, C], ["m1", C, F],
      ["m2", S, "dai-hoc-quoc-gia"], ["m3", T, "thu-thiem"], ["m1", F, "tham-luong"],
      ["m3", "thu-thiem", "rach-chiec"], ["m4", T, "quan-7"],
      ["m3", "rach-chiec", "binh-thai"], ["m3", "binh-thai", "can-gio"],
    ] : [];
    for (let i = 0; s.elapsed < 252 && s.status === "playing" && i < 1100; i++) {
      const [r, a, b] = moves[0] || [];
      if (station(s, a) && station(s, b) && s.routes.some(route => route.id === r)) {
        assert.ok(e.editRoute(s, r, a, b).ok, moves.shift().join(" / "));
      }
      e.advance(s, .25);
      if (s.pendingUpgrades.length) {
        const id = s.pendingUpgrades.find(x => x.id === "line")?.id || s.pendingUpgrades.find(x => x.id === "train")?.id || s.pendingUpgrades[0].id;
        update(e, s, id);
      }
      if (i % 12 === 0) audit(e, s);
    }
    audit(e, s);
    return s;
  };
  const a = run(2026, "zen", true), b = run(2026, "zen", true);
  assert.deepEqual(a, b, "same seed and actions replay identically");
  for (const seed of [2026, 2, 5]) {
    const zen = seed === 2026 ? a : run(seed, "zen", true);
    assert.equal(zen.elapsed, 252);
    assert.equal(zen.year, 2045);
    assert.equal(zen.stations.length, 13);
    assert.ok(zen.delivered >= 175);
    assert.ok(zen.transfers >= 50);
    assert.ok(zen.stations.every(station =>
      e.destinationShapes(zen, station.id).every(shape => shape === station.shape || e.findJourney(zen, station.id, shape))
    ), "every active station has a trip to each other rider shape in up to two lines");
    const played = zen.delivered, spawned = zen.spawned, transfers = zen.transfers;
    // Stop new demand (test only). All already-generated riders must arrive,
    // rather than being kept in an inaccessible queue or aboard forever.
    zen.demandEnabled = false;
    for (let i = 0; i < 400; i++) {
      e.advance(zen, .25);
      if (zen.pendingUpgrades.length) {
        const id = zen.pendingUpgrades.find(x => x.id === "train")?.id || zen.pendingUpgrades[0].id;
        update(e, zen, id);
        if (id === "train") assert.ok(e.addTrain(zen, "m1").ok);
      }
      if (i % 10 === 0) audit(e, zen);
    }
    assert.equal(zen.delivered, spawned);
    audit(e, zen);
    const idle = run(seed, "classic", false), network = run(seed, "classic", true);
    assert.equal(idle.status, "gameover");
    assert.equal(idle.delivered, 0);
    assert.ok(network.elapsed >= idle.elapsed * 3);
    assert.ok(network.delivered > 75);
    t.diagnostic("seed " + seed + ": " + played + "/" + spawned + " carried and " + transfers +
      " transfers at 252 s; all " + spawned + " cleared. Classic idle " +
      idle.elapsed.toFixed(2) + " s vs connected " + network.elapsed.toFixed(2) + " s");
  }
});

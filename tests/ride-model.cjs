const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const {
  STOPS, routeFromFeatures, createRideState, reduceRide, rideFrame,
} = require("../assets/metro-ride-model.js");

const stops = STOPS.map(({ code }) => code);
const bundle = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/metro-network-bundle.geojson"), "utf8"));

function close(a, b, epsilon = 1e-9) {
  assert.ok(Math.abs(a - b) < epsilon, a + " differs from " + b);
}
function coordinateClose(a, b) {
  assert.ok(a && b);
  close(a[0], b[0]);
  close(a[1], b[1]);
}

function fixture({ parts, stationLngs, stationOffset } = {}) {
  const lat = 10.77;
  const lngs = stationLngs || [106.702, 106.706, 106.713, 106.72];
  const line = [[106.7, lat], [106.71, lat], [106.73, lat]];
  return [{
    type: "Feature", properties: { project_code: "H.1a" },
    geometry: parts ? { type: "MultiLineString", coordinates: parts } : { type: "LineString", coordinates: line },
  }, ...STOPS.map(({ code }, i) => ({
    type: "Feature", properties: { project_code: "H.1a", station_code: code },
    geometry: { type: "Point", coordinates: [lngs[i], lat + (stationOffset ?? 0.0001)] },
  }))];
}
const frameAt = (route, code) => rideFrame(route, createRideState(code));
const step = (state, delta) => reduceRide(state, { type: "step", delta });
const tick = (state, elapsedMs) => reduceRide(state, { type: "tick", elapsedMs });
const play = (state) => reduceRide(state, { type: "play" });
const pause = (state) => reduceRide(state, { type: "pause" });
const seek = (state, code) => reduceRide(state, { type: "seek", code });
const speed = (state, value) => reduceRide(state, { type: "speed", value });

test("real bundle clips the four-stop cursor, leaves all source features unchanged", () => {
  const source = JSON.stringify(bundle);
  const route = routeFromFeatures(bundle);
  assert.equal(route.hasMapPath, true);
  assert.deepEqual(route.stops.map(({ code }) => code), ["L101", "L102", "L103", "L104"]);
  assert.deepEqual(route.stops.map(({ level }) => level), ["underground", "underground", "underground", "elevated"]);
  const begin = route.path[0][0];
  const end = route.path.at(-1).at(-1);
  coordinateClose(frameAt(route, "L101").latLng, begin);
  coordinateClose(frameAt(route, "L104").latLng, end);
  for (const code of stops) {
    const { latLng, atStationCode } = frameAt(route, code);
    assert.equal(atStationCode, code);
    assert.ok(latLng.every(Number.isFinite));
    assert.ok(latLng[0] >= begin[0] && latLng[0] <= end[0]);
  }
  assert.ok(end[0] < 10.81 && end[1] < 106.73, "no eastern extension after Văn Thánh");
  assert.equal(JSON.stringify(bundle), source);
});

test("station projections clip both tails; independent geographic pins are not snapped in place", () => {
  const features = fixture();
  const route = routeFromFeatures(features);
  assert.equal(route.hasMapPath, true);
  assert.equal(route.path.length, 1);
  coordinateClose(route.path[0][0], [10.77, 106.702]);
  coordinateClose(route.path[0].at(-1), [10.77, 106.72]);
  coordinateClose(frameAt(route, "L102").latLng, [10.77, 106.706]);
  coordinateClose(features[2].geometry.coordinates, [106.706, 10.7701]);
  const midFirst = rideFrame(route, tick(play(createRideState()), 2000));
  const midThird = rideFrame(route, tick(play(createRideState("L103")), 2000));
  coordinateClose(midFirst.latLng, [10.77, 106.704]);
  coordinateClose(midThird.latLng, [10.77, 106.7165]);
  assert.equal(midFirst.atStationCode, null);
  assert.equal(midFirst.nextStationCode, "L102");
});

test("two near-seam source parts stay separate, and reversed geometry preserves passenger direction", () => {
  const parts = [
    [[106.7, 10.77], [106.71, 10.77]],
    [[106.71001, 10.77001], [106.73, 10.77]],
  ];
  const features = fixture({ parts });
  const route = routeFromFeatures(features);
  const reverse = routeFromFeatures(fixture({ parts: parts.slice().reverse().map((p) => p.slice().reverse()) }));
  assert.equal(route.hasMapPath, true);
  assert.equal(reverse.hasMapPath, true);
  assert.equal(route.path.length, 2);
  assert.notDeepEqual(route.path[0].at(-1), route.path[1][0]);
  coordinateClose(route.path[0].at(-1), [10.77, 106.71]);
  coordinateClose(route.path[1][0], [10.77001, 106.71001]);
  for (const code of stops) coordinateClose(frameAt(route, code).latLng, frameAt(reverse, code).latLng);
});

test("handles excluded projects, unavailable/ambiguous shapes, and malformed points without geography", () => {
  const wrongScope = fixture().map((f) => ({ ...f, properties: { ...f.properties, project_code: "B.1" } }));
  const features = fixture();
  const malformedPin = fixture();
  malformedPin[2].geometry.coordinates = [Infinity, 10.77];
  const malformedLine = fixture();
  malformedLine[0].geometry.coordinates[1] = ["106.71", 10.77];
  const noTravel = fixture();
  noTravel[0].geometry.coordinates = [[106.7, 10.77], [106.7, 10.77]];
  for (const data of [null, {}, wrongScope, [features[0], ...features], features.slice(0, 4), [...features, features[2]], malformedPin, malformedLine, noTravel]) {
    const route = routeFromFeatures(data);
    assert.equal(route.hasMapPath, false);
    assert.deepEqual(route.path, []);
    assert.equal(route.stops.length, 4);
    assert.deepEqual(frameAt(route, "L103"), {
      fromCode: "L103", toCode: "L104", t: 0, atStationCode: "L103",
      nextStationCode: "L104", progress: 2 / 3, latLng: null,
      playing: false, speed: 1, ended: false,
    });
  }
  assert.equal(routeFromFeatures([...features, ...wrongScope]).hasMapPath, true);
});

test("fails closed on fake connectors, excessive off-line pins, and reordered station anchors", () => {
  assert.equal(routeFromFeatures(fixture({ parts: [
    [[106.7, 10.77], [106.709, 10.77]],
    [[106.71, 10.77], [106.73, 10.77]],
  ] })).reason, "line-gap");
  assert.equal(routeFromFeatures(fixture({ stationOffset: 0.003 })).reason, "station-offset");
  assert.equal(routeFromFeatures(fixture({ stationLngs: [106.702, 106.715, 106.709, 106.72] })).reason, "station-order");
});

test("steps in the chosen direction from paused or fractional positions, clamped to demo stops", () => {
  let state = createRideState();
  assert.equal(state.playing, false);
  assert.equal(rideFrame(null, step(state, -1)).atStationCode, "L101");
  state = tick(play(state), 2100);
  close(state.position, 0.525);
  const previous = step(state, -1);
  const next = step(state, 1);
  assert.equal(rideFrame(null, previous).atStationCode, "L101");
  assert.equal(rideFrame(null, next).atStationCode, "L102");
  assert.equal(previous.playing, false);
  assert.equal(next.playing, false);
  assert.equal(rideFrame(null, step(createRideState("L104"), 1)).atStationCode, "L104");
  assert.equal(seek(state, "L114"), state, "not the full operating line");
});

test("dwell, pause, resume, speed, terminal, and explicit replay are deterministic", () => {
  let state = play(createRideState());
  state = tick(state, 4000);
  assert.equal(rideFrame(null, state).atStationCode, "L102");
  const parked = pause(state);
  assert.equal(tick(parked, 500_000), parked, "paused clocks should not advance");
  state = tick(play(parked), 700);
  assert.equal(rideFrame(null, state).atStationCode, "L102");
  state = tick(speed(state, 2), 2000);
  assert.equal(rideFrame(null, state).atStationCode, "L103");
  state = tick(state, 500_000);
  assert.deepEqual(rideFrame(null, state), {
    fromCode: "L104", toCode: null, t: 0, atStationCode: "L104", nextStationCode: null,
    progress: 1, latLng: null, playing: false, speed: 2, ended: true,
  });
  assert.equal(tick(state, 10_000), state, "no loop at end");
  assert.deepEqual(play(state), { position: 0, playing: true, speed: 2, dwellMs: 0 });
  assert.deepEqual(reduceRide(state, { type: "restart" }), { position: 0, playing: false, speed: 2, dwellMs: 0 });
});

test("tick subdivision is invariant within floating tolerance; invalid actions have no effect", () => {
  for (const rate of [1, 2]) {
    let full = play(speed(createRideState(), rate));
    let sliced = full;
    const elapsed = 9929 / rate;
    full = tick(full, elapsed);
    let remaining = elapsed;
    while (remaining > 0) {
      const dt = Math.min(remaining, 17);
      sliced = tick(sliced, dt);
      remaining -= dt;
    }
    close(sliced.position, full.position);
    close(sliced.dwellMs, full.dwellMs);
    assert.equal(sliced.playing, full.playing);
    for (const invalid of [0, NaN, Infinity, -5, "1000"]) assert.equal(tick(sliced, invalid), sliced);
    assert.equal(speed(sliced, 0), sliced);
    assert.equal(step(sliced, 2), sliced);
  }
});

test("subdivided clocks arrive, dwell, and end on exact stop boundaries", () => {
  for (const rate of [1, 2]) {
    const baseline = play(speed(createRideState(), rate));
    for (const [total, station, dwell, playing] of [
      [4000, "L102", 700, true], [4700, "L102", 0, true],
      [8700, "L103", 700, true], [9400, "L103", 0, true],
      [13400, "L104", 0, false],
    ]) {
      for (const slice of [0.137, 8.3, 16.667, 17, 97, 2345.123]) {
        let elapsed = total / rate;
        let state = baseline;
        while (elapsed > 0) {
          const dt = Math.min(elapsed, slice);
          state = tick(state, dt);
          elapsed -= dt;
        }
        const current = rideFrame(null, state);
        assert.equal(current.atStationCode, station);
        assert.equal(current.playing, playing);
        close(state.dwellMs, dwell, 1e-6);
      }
    }
  }
});

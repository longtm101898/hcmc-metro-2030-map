const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const modelFile = require.resolve("../assets/metro-nearby-model.js");
const { normalizePoint, distanceMeters, findNearby } = require(modelFile);
const bundle = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/metro-network-bundle.geojson"), "utf8"));

const north = (meters) => [0, meters / 6371008.8 * 180 / Math.PI];
const opts = (overrides = {}) => ({
  point: [0, 0], radius: 500,
  isVisible: () => true,
  isOperating: ({ project_code }) => project_code === "H.1a",
  ...overrides,
});
const station = (code, point, props = {}) => ({
  type: "Feature",
  geometry: { type: "Point", coordinates: point },
  properties: { feature_type: "station", station_name: code, station_code: code, project_code: "H.1a", ...props },
});
const labels = (results) => results.map(({ feature }) => feature.properties.station_name);

test("validates longitude then latitude without coercion or swapping input", () => {
  const p = [106.69682, 10.77071];
  assert.deepEqual(normalizePoint(p), p);
  assert.notEqual(normalizePoint(p), p);
  assert.deepEqual(normalizePoint([-180, 90]), [-180, 90]);
  for (const invalid of [[10.77, 106.69], [181, 0], [0, -91], ["0", 0], [Infinity, 0], [0, NaN], [0], [0, 0, 0], null]) {
    assert.equal(normalizePoint(invalid), null);
    assert.throws(() => distanceMeters([0, 0], invalid), TypeError);
  }
  assert.throws(() => findNearby([], opts({ point: [0, 100] })), TypeError);
  assert.throws(() => findNearby([], opts({ radius: "500" })), TypeError);
  assert.throws(() => findNearby([], opts({ radius: 501 })), TypeError);
  assert.throws(() => findNearby([], opts({ isOperating: null })), TypeError);
  assert.equal(distanceMeters(p, p), 0);
  assert(distanceMeters([179.999, 0], [-179.999, 0]) < 223, "use the short arc across the date line");
});

test("includes precisely 500 m or 1000 m and excludes points beyond the unrounded radius", () => {
  const f = [499.999, 500, 500.001, 999.999, 1000, 1000.001].map((d) => station(String(d), north(d)));
  assert.equal(distanceMeters([0, 0], north(500)), 500);
  assert.equal(distanceMeters([0, 0], north(1000)), 1000);
  assert.deepEqual(labels(findNearby(f, opts()).operating), ["499.999", "500"]);
  assert.deepEqual(labels(findNearby(f.slice(3), opts({ radius: 1000 })).operating), ["999.999", "1000"]);
});

test("excludes invalid/unnamed/duplicate stable IDs without relying on source order", () => {
  const a = station("A", north(10));
  const duplicate = station("A", [999, 10]);
  const ok = station("B", north(12));
  const noName = station("C", north(15), { station_name: " " });
  const noIdentity = station("D", north(16), { station_code: null });
  const nonStation = station("E", north(17), { feature_type: "line" });
  const nonPoint = { ...station("F", north(18)), geometry: { type: "LineString", coordinates: [[0, 0], [1, 1]] } };
  const malformed = station("G", [0, Infinity]);
  const input = [a, duplicate, ok, noName, noIdentity, nonStation, nonPoint, malformed, null];
  assert.deepEqual(labels(findNearby(input, opts()).operating), ["B"]);
  assert.deepEqual(labels(findNearby(input.slice().reverse(), opts()).operating), ["B"]);
});

test("separates operating/planning; uses injected scope and caps deterministic ties to three", () => {
  const f = ["D", "B", "C", "A"].flatMap((code) => [
    station(code, north(30)),
    station(code, north(30), { project_code: "P.1" }),
  ]);
  const data = JSON.stringify(f);
  const out = findNearby(f, opts());
  assert.deepEqual(labels(out.operating), ["A", "B", "C"]);
  assert.deepEqual(labels(out.planning), ["A", "B", "C"]);
  assert.equal(new Set([...out.operating, ...out.planning].map(({ id }) => id)).size, 6, "co-located pins keep distinct project identities");
  assert.deepEqual(labels(findNearby(f.slice().reverse(), opts()).planning), ["A", "B", "C"]);
  assert.deepEqual(findNearby(f, opts({ isVisible: () => false })), { operating: [], planning: [] });
  assert.equal(JSON.stringify(f), data);
});

test("real 2030 pins: 500 to 1000 m transition and planned-only results stay separate", () => {
  const check = (point, radius, filter = ({ stage }) => stage === "2030") =>
    findNearby(bundle.features, opts({ point, radius, isVisible: filter }));
  const market = [106.69682, 10.77071];
  assert.deepEqual(check(market, 500).operating.map(({ feature }) => feature.properties.station_code), ["L101"]);
  assert.deepEqual(check(market, 1000).operating.map(({ feature }) => feature.properties.station_code), ["L101", "L102"]);
  const marketPlans = check(market, 500).planning;
  assert.deepEqual(marketPlans.map(({ feature }) => feature.properties.project_code), ["H.2a1"]);
  assert.deepEqual(marketPlans[0].members.map(({ properties }) => properties.project_code), ["H.2a1", "H.2a2"]);
  assert.equal(check(market, 500, ({ project_code }) => project_code === "H.2a2").planning[0].members, undefined);
  const thuThiem = check([106.74535, 10.78681], 1000, ({ project_code }) => ["H.2a2", "TT.LT"].includes(project_code));
  assert.equal(thuThiem.planning.filter(({ feature }) => feature.properties.station_name === "Ga Thủ Thiêm").length, 2);
  const taoDan = [106.68983, 10.77339];
  const planned = check(taoDan, 500);
  assert.equal(planned.operating.length, 0);
  assert.deepEqual(planned.planning.map(({ feature }) => feature.properties.project_code), ["B.2", "H.2a1"]);
  assert.deepEqual(check(taoDan, 500, ({ project_code }) => project_code === "H.1a"), { operating: [], planning: [] });
});

test("groups only the matching Bến Thành display location before retaining three slots", () => {
  const planning = (project_code, point, code, name) => station(code, point, {
    station_name: name, project_code, station_order: 1,
  });
  const name = "Ga Bến Thành";
  const west = planning("H.2a1", north(10), "West", name);
  const east = planning("H.2a2", north(10), "East", name.normalize("NFD"));
  const others = [
    planning("H.2a1", north(30), "TaoDan", "Ga Tao Đàn"),
    planning("H.2a1", north(40), "DanChu", "Ga Dân Chủ"),
  ];
  const input = [east, ...others, west];
  const grouped = findNearby(input, opts()).planning;
  assert.deepEqual(labels(grouped), [name, "Ga Tao Đàn", "Ga Dân Chủ"]);
  assert.deepEqual(grouped[0].members, [west, east]);
  assert.deepEqual(findNearby(input.slice().reverse(), opts()).planning, grouped);
  const moved = { ...east, geometry: { type: "Point", coordinates: north(11) } };
  assert.equal(findNearby([west, moved, ...others], opts()).planning[0].members, undefined);
});

test("classic browser script exposes the same model without module loading", () => {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(modelFile, "utf8"), context);
  assert.equal(typeof context.window.MetroNearbyModel.findNearby, "function");
});

test("optional walking reference converts straight-line metres using 60 m/min only", () => {
  const { walkingReferenceMinutes } = require(modelFile);
  for (const [meters, minutes] of [[0,1], [1,1], [60,1], [60.01,2], [299.99,5], [500,9], [1000,17]]) {
    assert.equal(walkingReferenceMinutes(meters), minutes);
  }
  for (const invalid of [NaN, Infinity, -1, null, undefined, "420"]) {
    assert.equal(walkingReferenceMinutes(invalid), null);
  }
});

const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const html = fs.readFileSync(path.join(__dirname, "../index.html"), "utf8");
const blocks = [...html.matchAll(/<script\b(?=[^>]*\s+id="metro-destination-data")(?=[^>]*\s+type="application\/json")[^>]*>([\s\S]*?)<\/script>/g)];
assert.equal(blocks.length, 1, "one canonical inert JSON script in index.html");
const data = JSON.parse(blocks[0][1]);

const bundle = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/metro-network-bundle.geojson"), "utf8"));
const [market, park, airport] = data.cards;

test("static pilot exposes curated cards with dated sources", () => {
  assert.deepEqual(data.cards.map(({ id }) => id), ["ben-thanh-market", "suoi-tien-park", "tan-son-nhat-airport", "union-square"]);
  const aliases = data.cards.flatMap(({ aliases }) => aliases);
  assert.equal(new Set(aliases).size, aliases.length);
  assert(aliases.every((alias) => /^[a-z ]+$/.test(alias) && alias.trim() === alias));
  for (const card of data.cards) {
    assert.match(card.checkedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(card.sourceUrl, card.sources[0].url);
    assert(card.sources.every(({ url }) => new URL(url).protocol === "https:"));
    assert(!Object.hasOwn(card, "coordinates"));
  }
});

test("market and park point to unique operating bundle stations, not invented pins", () => {
  for (const [card, expected] of [[market, "L101"], [park, "L113"]]) {
    assert.equal(card.projectCode, "H.1a");
    assert.equal(card.stationCode, expected);
    const features = bundle.features.filter(({ properties }) =>
      properties.feature_type === "station" &&
      properties.project_code === card.projectCode && properties.station_code === card.stationCode);
    assert.equal(features.length, 1);
    assert.equal(features[0].geometry.type, "Point");
  }
  assert.match(market.exitLabel, /3.*Phan Chu Trinh/);
  assert.doesNotMatch(market.exitLabel + market.body, /thang máy/);
  assert.match(park.exitLabel, /cầu bộ hành/);
  assert.doesNotMatch(park.exitLabel, /\d/);
});

test("bare Suoi Tien is ambiguous and terminal L114 remains a distinct operating station", () => {
  assert.deepEqual(data.ambiguousQueries, ["suoi tien"]);
  assert(!park.aliases.includes("suoi tien"));
  assert(park.aliases.includes("suoi tien theme park"));
  const terminal = bundle.features.find(({ properties }) =>
    properties.project_code === "H.1a" && properties.station_code === "L114");
  assert(terminal);
  assert.notEqual(terminal.properties.station_code, park.stationCode);
});

test("airport has no operating station and keeps the planned source separate", () => {
  assert.equal(airport.projectCode, null);
  assert.equal(airport.stationCode, null);
  assert.equal(airport.stationLabel, null);
  assert.equal(airport.exitLabel, null);
  assert.equal(airport.plannedProjectCode, "H.6a");
  assert(bundle.metadata.projects.some(({ code, stage }) => code === "H.6a" && stage === "2030"));
  assert.equal(airport.sources.length, 2);
  assert.doesNotMatch(airport.body, /\d{4}|dự kiến|khởi công/i);
});

test("approximate landmark points have their own sources, not rail entrances", () => {
  assert.deepEqual(data.points.map(({ id }) => id), ["landmark-81", "independence-palace", "opera-house", "central-post-office"]);
  const aliases = data.points.flatMap(({ aliases }) => aliases);
  assert.equal(new Set([...data.cards.flatMap(({ aliases }) => aliases), ...aliases]).size,
    data.cards.flatMap(({ aliases }) => aliases).length + aliases.length);
  for (const point of data.points) {
    assert(point.lat >= 10.6 && point.lat <= 11.2 && point.lng >= 106.3 && point.lng <= 107.1);
    assert.equal(new URL(point.sourceUrl).protocol, "https:");
    assert(!Object.hasOwn(point, "exitLabel"));
    assert(!bundle.features.some(({ geometry, properties }) => properties.feature_type === "station" &&
      geometry.coordinates[0] === point.lng && geometry.coordinates[1] === point.lat));
  }
  assert.equal(data.points[1].venueUrl, "https://dinhdoclap.gov.vn/di-tich-lich-su-dinh-doc-lap/");
});

test("pilot does not fetch or retain a second dataset", () => {
  assert.equal(fs.existsSync(path.join(__dirname, "../assets/metro-destination-data.js")), false);
});

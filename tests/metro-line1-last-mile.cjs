const { test } = require("node:test");
const assert = require("node:assert/strict");
const { checkedAt, categories, sources, codes, forStation, walkingLinks } = require("../assets/metro-line1-last-mile.js");

test("all 14 unique operating stations expose three independently sourced or unknown categories", () => {
  assert.match(checkedAt, /^2026-12-/);
  assert.deepEqual(codes, Array.from({ length: 14 }, (_, i) => "L" + (101 + i)));
  const byCategory = { exits: 0, parking: 0, bus: 0 };
  for (const stationCode of codes) {
    const entry = forStation({ projectCode: "H.1a", stationCode });
    assert.deepEqual(Object.keys(entry), Object.keys(categories));
    for (const [key, data] of Object.entries(entry)) {
      if (data.status === "unknown") {
        assert.equal(data.text, "");
        assert.deepEqual(data.sourceIds, []);
      } else {
        assert.equal(data.status, "partial");
        assert.ok(data.text && data.sourceIds.length);
        byCategory[key] += 1;
        for (const id of data.sourceIds) {
          const source = sources[id];
          assert.match(source.url, /^https:\/\//);
          assert.ok(source.published === null || source.published <= checkedAt);
        }
      }
    }
    assert.equal(forStation({ projectCode: "H.2a2", stationCode }), null);
  }
  assert.deepEqual(byCategory, { exits: 11, parking: 10, bus: 3 });
  assert.equal(forStation({ projectCode: "H.1a", stationCode: "L115" }), null);
  assert.equal(forStation({ projectCode: "H.1a", stationCode: "__proto__" }), null);
});

test("theme-park pedestrian bridge and terminal corridor belong to distinct operating stations", () => {
  const lookup = stationCode => forStation({ projectCode: "H.1a", stationCode }).exits;
  assert.match(lookup("L113").text, /cầu bộ hành.*Khu du lịch Suối Tiên/);
  assert.doesNotMatch(lookup("L113").text, /Miền Đông/);
  assert.match(lookup("L114").text, /hành lang bộ hành.*Bến xe Miền Đông mới/);
  assert.match(lookup("L114").text, /Đại học Quốc gia \(L113\)/);
});

test("walking app links use exact public station coordinates only; malformed points get no links", () => {
  const targets = walkingLinks([106.698115, 10.770702]);
  const [google, apple] = targets.map(([, href]) => new URL(href));
  assert.equal(google.hostname, "www.google.com");
  assert.deepEqual(Object.fromEntries(google.searchParams), {
    api: "1", destination: "10.770702,106.698115", travelmode: "walking",
  });
  assert.equal(apple.hostname, "maps.apple.com");
  assert.equal(apple.pathname, "/directions");
  assert.deepEqual(Object.fromEntries(apple.searchParams), { destination: "10.770702,106.698115", mode: "walking" });
  for (const bad of [null, {}, [106], ["106.7", 10.77], [181, 10], [106, -92], [Infinity, 10]]) {
    assert.deepEqual(walkingLinks(bad), []);
  }
});

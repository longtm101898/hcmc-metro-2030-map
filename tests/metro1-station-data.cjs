const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { test } = require('node:test');

const read = path => readFileSync(resolve(__dirname, '..', path), 'utf8');
const path = 'data/metro-network-bundle.geojson';
const payload = read(path);
const reference = JSON.parse(read('data/h1a-station-reference.json'));
const bundle = JSON.parse(payload);
const originalStations = JSON.parse(read('data/h1a-stations-osm-supplement.geojson')).features;
const stationFeatures = bundle.features.filter(({ properties }) =>
  properties.feature_type === 'station' && properties.project_code === 'H.1a');

test('operating Metro 1 station structures are cited without changing position provenance', () => {
  assert.equal(stationFeatures.length, 14);
  assert.equal(new Set(stationFeatures.map(({ properties }) => properties.station_code)).size, 14);
  for (const { properties, geometry } of stationFeatures) {
    const code = properties.station_code;
    const original = originalStations.find(({ properties }) => properties.station_code === code);
    assert.ok(original, code);
    assert.equal(properties.station_name, original.properties.station_name, code);
    assert.equal(properties.station_structure, ['L101', 'L102', 'L103'].includes(code) ? 'Ngầm' : 'Trên cao', code);
    assert.equal(properties.source, original.properties.source, code);
    assert.equal(properties.position_method, original.properties.position_method, code);
    assert.deepEqual(geometry.coordinates, original.geometry.coordinates.map(coord => Number(coord.toFixed(5))), code);
    assert.equal(properties.station_structure_source_url, reference.station_structure_source_url, code);
    assert.equal(properties.route_operation_decision, '5558/QĐ-UBND', code);
    assert.equal(properties.route_operation_decision_source_url, reference.route_operation_decision_source_url, code);
    assert.equal(properties.approval_decision, undefined, code);
  }
  assert.equal(bundle.features.filter(({ properties }) =>
    properties.project_code !== 'H.1a' && properties.route_operation_decision).length, 0);
});

test('runtime URL identifies the regenerated data bytes', () => {
  const digest = createHash('sha256').update(payload).digest('hex').slice(0, 12);
  assert.ok(read('index.html').includes('./' + path + '?v=' + digest));
});

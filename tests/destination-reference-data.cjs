const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const points = require('../assets/metro-destination-reference.js');

test('destination references have distinct checked objects, independent sources and city coordinates', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  const { cards, points: original } = JSON.parse(html.match(/id="metro-destination-data">([\s\S]+?)<\/script>/)[1]);
  assert(cards.length + original.length + points.length >= 40);
  assert(cards.length + original.length + points.length <= 60);
  assert(cards.some(card => card.id === 'tan-son-nhat-airport' && card.stationCode === null));
  assert(cards.some(card => card.id === 'suoi-tien-park' && card.stationCode === 'L113'));
  assert.equal(new Set([...cards, ...original, ...points].map(({ id }) => id)).size,
    cards.length + original.length + points.length);
  assert.equal(new Set(points.map(point => point.sourceUrl)).size, points.length);
  assert.equal(new Set(points.map(point => [point.lat, point.lng].join(','))).size, points.length);
  assert.deepEqual(new Set(points.map(point => point.category)),
    new Set(['transport', 'campus', 'hospital', 'shopping', 'landmark']));
  for (const point of points) {
    assert.match(point.sourceUrl, /^https:\/\/www\.openstreetmap\.org\/(?:node|way|relation)\/\d+$/);
    assert.notEqual(new URL(point.venueUrl).hostname, new URL(point.sourceUrl).hostname);
    assert.equal(new URL(point.venueUrl).protocol, 'https:');
    assert(point.lat > 10.62 && point.lat < 10.94 && point.lng > 106.53 && point.lng < 106.88);
    assert(point.label && point.address && point.aliases.every(Boolean));
    assert.match(point.checkedAt, /^2026-12-16$/);
    assert.equal(point.reference, true);
    assert.equal(point.stationCode, undefined);
  }
  assert.match(html, /metro-destination-reference\.js/);
  for (const shared of ['bến xe miền đông', 'bệnh viện ung bướu', 'đại học bách khoa']) {
    assert.equal(points.filter(({ aliases }) => aliases.includes(shared)).length, 2);
  }
});

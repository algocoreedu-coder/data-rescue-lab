'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../model.js');

test('8-bit carry and signed overflow are independent', () => {
  const positive = model.bitTrace(82, 69);
  assert.equal(positive.signedResult, -105);
  assert.equal(positive.carry, 0);
  assert.equal(positive.overflow, true);
  const cancel = model.bitTrace(-1, 1);
  assert.equal(cancel.signedResult, 0);
  assert.equal(cancel.carry, 1);
  assert.equal(cancel.overflow, false);
  assert.equal(model.bitMissions[0].expected, '111110010011');
});

test('the first RLE run crosses the row boundary and every grid round-trips', () => {
  const first = model.encodeRle(model.pixelMissions[0].rows);
  assert.deepEqual(first.slice(0, 3), [{ count: 9, value: 1 }, { count: 6, value: 0 }, { count: 2, value: 1 }]);
  assert.equal(first.length, 15);
  for (const { rows } of model.pixelMissions) {
    assert.equal(model.decodeRle(model.encodeRle(rows)), rows.join(''));
    assert.equal(rows.join('').length, 64);
  }
});

test('sampling schedule and quantization depth are separate', () => {
  const a = model.samples(8, 2);
  const b = model.samples(8, 6);
  const c = model.samples(16, 6);
  assert.deepEqual(a.map(s => [s.time, s.measured]), b.map(s => [s.time, s.measured]));
  assert.notDeepEqual(a.map(s => s.quantized), b.map(s => s.quantized));
  assert.equal(c.length, 16);
  assert.ok([...a, ...b, ...c].every(s => s.time < 1 && s.quantized >= 0 && s.quantized <= 1));
  assert.equal(model.audioBytes(16, 4), 8);
});

test('each audio and video delivery brief has a possible solution', () => {
  for (const m of model.audioMissions) {
    assert.ok(model.rates.some(r => model.depths.some(d => (m.lock !== 'rate' || r === m.rate)
      && (m.lock !== 'depth' || d === m.depth) && r >= m.minRate && d >= m.minDepth && model.audioBytes(r, d) <= m.budget)), m.label);
  }
  for (const m of model.videoMissions) {
    assert.ok(model.resolutions.some((res, i) => [8,16,24].some(d => [15,25,30,60].some(f =>
      i >= m.minRes && d >= m.minDepth && f >= m.minFps && model.videoSize(...res,d,f,m.seconds).mb <= m.budget))), m.label);
  }
  assert.deepEqual(model.videoSize(1600, 900, 24, 25, 2),
    { frameBytes: 4_320_000, frames: 50, bytes: 216_000_000, mb: 216 });
});
\n

const {test} = require('node:test');
const assert = require('node:assert/strict');
const {createDecks, grid, snap, align} = require('../docs/decks.js');
const a = {fs: 256, duration: 30}, b = {fs: 250, duration: 20};
const close = (x, y, e = 1e-8) => assert.ok(Math.abs(x - y) <= e, x + ' vs ' + y);
const wave = (fs, seconds, f) => Float64Array.from({length: fs * seconds}, (_, i) => f(i / fs));
const tone = (hz, t) => Math.sin(2 * Math.PI * hz * t);

test('empty decks, replace a recording and leave the other independent', () => {
  const d = createDecks();
  d.play('A', true); d.loop('B', 1); d.roll('A', 2); d.tick(1);
  assert.equal(d.A.time, 0); assert.equal(d.B.loop, null); assert.equal(d.sync(), false);
  d.load('A', a); d.load('B', b);
  d.play('A'); d.tick(2); d.play('B'); d.tick(1);
  assert.equal(d.A.time, 3); assert.equal(d.B.time, 1);
  d.load('B', null); d.tick(1);
  assert.equal(d.A.time, 4); assert.equal(d.B.time, 0); assert.equal(d.B.playing, false);
});

test('fractional frames, sub-sample rate, sample jog and end sentinel', () => {
  const d = createDecks(a, b);
  d.play('A'); d.play('B'); d.speed('A', 0.1); d.speed('B', 5);
  assert.equal(d.A.rate, 0.25); assert.equal(d.B.rate, 2);
  for (let i = 0; i < 180; i++) d.tick(1/60);
  assert.equal(d.A.sample, 192); assert.equal(d.B.sample, 1500);
  d.play('B', false); d.tick(1);
  assert.equal(d.B.time, 6); d.jog('B', -1); assert.equal(d.B.sample, 1499);
  d.seek('B', 0.0024); assert.equal(d.B.sample, 1);
  d.jog('B', -10); assert.equal(d.B.sample, 0);
  d.tick(-10); d.tick(NaN); d.seek('A', NaN); assert.equal(d.A.time, 1);
  d.tick(1000); assert.equal(d.A.time, a.duration); assert.equal(d.A.playing, false);
  d.play('A'); assert.equal(d.A.sample, 0);
});

test('a long clock does not lose a sample to frame rounding', () => {
  const d = createDecks({fs: 512, duration: 7200});
  d.play('A'); d.speed('A', 1.25);
  for (let i = 0; i < 3600 * 60; i++) d.tick(1/60);
  assert.equal(d.A.sample, 4500 * 512);
});

test('half-open loops cover multiple wraps, boundary jog and explicit seek', () => {
  const d = createDecks(a);
  d.play('A');
  for (const length of [0.5, 1, 2, 4, 8]) {
    d.loop('A', length, 4);
    d.tick(23 * length); assert.equal(d.A.time, 4);
    d.jog('A', -1); assert.equal(d.A.sample, (4 + length) * a.fs - 1);
    d.tick(1 / a.fs); assert.equal(d.A.time, 4);
    d.loop('A', 0); assert.equal(d.A.loop, null);
  }
  d.loop('A', 8, 29); assert.equal(d.A.loop.end, 30);
  d.seek('A', 5); assert.equal(d.A.loop, null);
  d.loop('A', 100); assert.equal(d.A.loop.length, 30);
});

test('Roll releases to the virtual or audible playhead and freezes while paused', () => {
  for (const slip of [true, false]) {
    const d = createDecks(a);
    d.seek('A', 7); d.speed('A', 1.5); d.play('A');
    d.roll('A', 0.5, slip); d.tick(1.5);
    assert.equal(d.A.time, 7.25); assert.equal(d.A.roll.virtual, 9.25);
    d.play('A', false); d.tick(10); d.roll('A', 0);
    assert.equal(d.A.time, slip ? 9.25 : 7.25); assert.equal(d.A.roll, null);
    assert.equal(d.A.playing, false);
  }
});

test('Roll over a regular loop, resizing and Slip beyond file end', () => {
  const d = createDecks(a);
  d.loop('A', 4, 10); d.play('A'); d.roll('A', 1); d.tick(1.5);
  d.roll('A', 0.5); d.tick(5); d.roll('A', 0);
  assert.equal(d.A.time, 12.5); assert.equal(d.A.loop.start, 10);
  d.seek('A', 29); d.roll('A', 1); d.tick(2); d.roll('A', 0);
  assert.equal(d.A.time, 30); assert.equal(d.A.playing, false);
});

test('sync uses anchors and wall time across two sample rates and follows loop jumps', () => {
  const d = createDecks(a, b);
  d.seek('A', 4); d.play('A'); d.speed('A', 1.25);
  d.sync(2, 3.5);
  assert.equal(d.offset, 1.5); assert.equal(d.B.time, 5.5);
  for (let i = 0; i < 180; i++) d.tick(1/60);
  assert.equal(d.A.time, 7.75); close(d.B.time, 9.25, 1 / b.fs);
  d.loop('A', 1, 2); d.tick(4);
  assert.equal(d.B.time, 3.5);
  d.play('A', false); assert.equal(d.B.playing, false);
  d.sync(false); d.seek('A', 10); assert.equal(d.B.time, 3.5);
  d.sync(); d.jog('B', 1); assert.equal(d.synced, false);
  assert.equal(d.A.time, 10); assert.equal(d.B.sample, 876);
});

test('negative and positive anchor offsets clip at boundaries then resume in range', () => {
  const d = createDecks(a, b);
  d.sync(7, 5); d.play('A'); d.tick(1);
  assert.equal(d.B.sample, 0); assert.equal(d.B.playing, false);
  d.tick(2); assert.equal(d.B.time, 1); assert.equal(d.B.playing, true);
  d.seek('A', 24); assert.equal(d.B.time, 20); assert.equal(d.B.playing, false);
  d.seek('A', 5); assert.equal(d.B.time, 3);
});

test('peak grid tracks a changing frequency around 10 Hz without modifying source', () => {
  const x = wave(256, 10, t => 11 + tone(8 + 0.2 * t, t) + 0.8 * tone(30, t));
  const original = x.slice(), p = grid(x, 256, 10);
  assert.deepEqual(x, original);
  assert.ok(p.length >= 98 && p.length <= 102);
  assert.ok(p[20] - p[10] > p[90] - p[80] + 0.2);
  for (const t of p) assert.ok(Number.isInteger(t * 256));
});

test('no grid for DC, a lone impulse, an unrelated harmonic or an invalid frequency', () => {
  const x = new Float64Array(2000).fill(50);
  assert.equal(grid(x, 200, 10).length, 0);
  x[500] = 150; assert.equal(grid(x, 200, 10).length, 0);
  assert.equal(grid(wave(200, 4, t => tone(30, t)), 200, 10).length, 0);
  for (const hz of [0, -2, NaN, 100, 250]) assert.equal(grid(x, 200, hz).length, 0);
});

test('gaps and silent intervals do not generate an artificial periodic grid', () => {
  const x = wave(256, 10, t => t > 6 && t < 7 ? NaN : 100 + (t > 2 && t < 4 ? tone(10, t) : 0));
  const p = grid(x, 256, 10);
  assert.equal(p.length, 20); assert.ok(p.every(t => t > 2 && t < 4));
});

test('hot cue snapping and cross-deck phase alignment use measured peaks', () => {
  const p = grid(wave(256, 4, t => tone(10, t)), 256, 10);
  const q = grid(wave(250, 4, t => tone(10, t - 0.02)), 250, 10);
  close(snap(p, 1.01), 1.025, 1 / 256);
  assert.equal(snap([], 2), 2); assert.equal(snap(p, 8, 0.05), 8);
  const r = align(p, 1.03, q, 2.03);
  close(r.offset, 1.02, 1/250);
  const d = createDecks(a, b); d.seek('A', r.a); d.sync(r.a, r.b);
  assert.equal(d.B.time, r.b);
});

test('browser script exports the same API without any imports or timers', () => {
  const vm = require('node:vm'), fs = require('node:fs');
  const context = {window: {}};
  vm.runInNewContext(fs.readFileSync(require.resolve('../docs/decks.js'), 'utf8'), context);
  const api = context.window.NeuroDecks;
  for (const k of ['createDecks', 'grid', 'snap', 'align']) assert.equal(typeof api[k], 'function');
  const d = api.createDecks(a, b);
  d.play('A'); d.tick(1); assert.equal(d.A.sample, a.fs);
});

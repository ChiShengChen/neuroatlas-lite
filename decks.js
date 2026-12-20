/* Two EEG transports. All public times are seconds. No timers, audio or mutation of recordings. */
const NeuroDecks = (() => {
  'use strict';
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const finite = Number.isFinite;
  const cursor = (p = 0) => ({p, error: 0});
  // Preserve sub-sample progress between animation frames, even across loop boundaries.
  function advance(c, samples, region, count) {
    const add = samples - c.error, next = c.p + add;
    c.error = (next - c.p) - add;
    c.p = next;
    if (Math.abs(next - Math.round(next)) <= Number.EPSILON * 8 * Math.max(1, next)) {
      c.p = Math.round(next);
      c.error = 0;
    }
    if (region && c.p >= region.hi) c.p = region.lo + (c.p - region.lo) % (region.hi - region.lo);
    if (c.p >= count) { c.p = count; c.error = 0; }
  }

  class Deck {
    constructor(record) { this.load(record); }
    load(record) {
      const fs = record?.fs, count = Math.round(fs * record?.duration);
      this.count = finite(fs) && fs > 0 && Number.isSafeInteger(count) && count > 0 ? count : 0;
      this.fs = this.count ? fs : 0;
      this.duration = this.count ? this.count / fs : 0;
      this.playing = false;
      this.rate = 1;
      this.loop = this.roll = null;
      this._clock = cursor();
    }
    get sample() { return Math.floor(this._clock.p); } // count denotes the end boundary.
    get time() { return this.fs ? this.sample / this.fs : 0; }
    region(length, start) {
      const n = clamp(Math.round(length * this.fs), 1, this.count);
      const lo = clamp(finite(start) ? Math.round(start * this.fs) : this.sample, 0, this.count - n);
      return {lo, hi: lo + n, start: lo / this.fs, end: (lo + n) / this.fs, length: n / this.fs};
    }
    step(seconds) {
      if (!this.playing) return;
      const samples = seconds * this.rate * this.fs;
      if (!finite(samples)) return;
      if (this.roll) {
        // The virtual head continues the underlying transport, including its original loop.
        advance(this.roll._clock, samples, this.loop, this.count);
        this.roll.virtual = Math.floor(this.roll._clock.p) / this.fs;
      }
      advance(this._clock, samples, this.roll || this.loop, this.count);
      if (this.sample === this.count) this.playing = false;
    }
    release() {
      if (!this.roll) return;
      if (this.roll.slip) this._clock = this.roll._clock;
      this.roll = null;
      this.checkBounds();
    }
    checkBounds() {
      if (this.loop && (this.sample < this.loop.lo || this.sample >= this.loop.hi)) this.loop = null;
      if (this.sample === this.count) this.playing = false;
    }
  }

  function createDecks(a, b) {
    const A = new Deck(a), B = new Deck(b);
    let synced = false, offset = 0;

    function follow() {
      if (!synced) return;
      // Derive B afresh to avoid accumulating drift across different sample rates.
      const t = A._clock.p / A.fs + offset;
      B._clock = cursor(clamp(Math.round(t * B.fs), 0, B.count));
      B.playing = A.playing && t >= 0 && B.sample < B.count;
      B.rate = A.rate;
    }
    function edit(id, fn) {
      const deck = id === 'A' ? A : id === 'B' ? B : null;
      if (!deck) throw new RangeError('Unknown deck');
      if (deck === B && synced) { synced = false; offset = 0; }
      fn(deck);
      follow();
      return deck;
    }

    return {
      A, B,
      get synced() { return synced; },
      get offset() { return offset; },
      load(id, record) {
        synced = false; offset = 0;
        return edit(id, d => d.load(record));
      },
      tick(seconds) {
        if (!finite(seconds) || seconds <= 0) return;
        A.step(seconds);
        if (synced) follow(); else B.step(seconds);
      },
      play(id, on) {
        return edit(id, d => {
          d.playing = d.count > 0 && (on == null ? !d.playing : !!on);
          if (d.playing && d.sample === d.count) d._clock = cursor();
        });
      },
      speed(id, rate) {
        return edit(id, d => { if (finite(rate)) d.rate = clamp(rate, 0.25, 2); });
      },
      seek(id, seconds) {
        return edit(id, d => {
          if (!finite(seconds)) return;
          d.roll = null;
          d._clock = cursor(clamp(Math.round(seconds * d.fs), 0, d.count));
          d.checkBounds();
        });
      },
      jog(id, samples) {
        return edit(id, d => {
          if (!finite(samples)) return;
          const p = d.sample + Math.trunc(samples), r = d.roll || d.loop;
          const n = r ? r.hi - r.lo : 0;
          d._clock = cursor(r ? r.lo + ((p - r.lo) % n + n) % n : clamp(p, 0, d.count));
          if (!r) d.checkBounds();
        });
      },
      loop(id, length, start) {
        return edit(id, d => {
          d.release();
          d.loop = d.count && finite(length) && length > 0 ? d.region(length, start) : null;
          if (d.loop) d._clock = cursor(d.loop.lo);
        });
      },
      roll(id, length, slip = true, start) {
        return edit(id, d => {
          if (!d.count || !finite(length) || length <= 0) { d.release(); return; }
          const forward = d.roll ? d.roll._clock : d._clock;
          d.roll = {...d.region(length, start), slip: !!slip, _clock: forward,
            virtual: Math.floor(forward.p) / d.fs};
          d._clock = cursor(d.roll.lo);
        });
      },
      sync(anchorA = A.time, anchorB = B.time) {
        synced = !!(A.count && B.count && finite(anchorA) && finite(anchorB));
        offset = synced ? clamp(anchorB, 0, B.duration) - clamp(anchorA, 0, A.duration) : 0;
        if (synced) { B.loop = B.roll = null; follow(); }
        return synced;
      }
    };
  }

  // Symmetric six-cycle Hann-windowed cosine projection. Three sliding Fourier sums
  // evaluate the centered FIR in O(n) time with constant scratch space. Gaps split runs.
  function grid(x, fs, hz) {
    const peaks = [];
    if (!x?.length || !finite(fs) || !finite(hz) || hz <= 0 || hz >= fs / 2) return new Float64Array();
    const period = fs / hz, radius = Math.round(3 * period), w = 2 * Math.PI / period;
    const bins = [w, w - Math.PI / radius, w + Math.PI / radius].map(k => ({
      c: Math.cos(k), s: Math.sin(k),
      inR: Math.cos(k * radius), inI: -Math.sin(k * radius),
      outR: Math.cos(k * (radius + 1)), outI: Math.sin(k * (radius + 1)),
      re: 0, im: 0
    }));
    function run(start, end, mean) {
      // A finite filter can ring near a burst or impulse. Ignore flat source samples there.
      const span = Math.max(1, Math.round(period / 6));
      function active(at) {
        const left = Math.max(start, at - span), right = Math.min(end - 1, at + span);
        for (let j = left; j <= right; j++) if (x[j] !== x[at]) return true;
        return false;
      }
      for (const b of bins) b.re = b.im = 0;
      let power = 0, older = 0, prev = 0, gate = 0, pending = -Infinity, accepted = false;
      for (let i = start - radius; i < end; i++) {
        const incoming = i + radius < end ? x[i + radius] - mean : 0;
        const outgoing = i - radius - 1 >= start ? x[i - radius - 1] - mean : 0;
        power += incoming * incoming - outgoing * outgoing;
        for (const b of bins) {
          const re = b.c * b.re - b.s * b.im + incoming * b.inR - outgoing * b.outR;
          b.im = b.s * b.re + b.c * b.im + incoming * b.inI - outgoing * b.outI;
          b.re = re;
        }
        if (i < start) continue;
        const y = (bins[0].re + 0.5 * (bins[1].re + bins[2].re)) / radius;
        // Reject weak leakage and isolated extrema. Keep actual sample indices.
        if (i >= start + 2 && prev > older && prev >= y && prev > 0 && prev * prev > gate && active(i - 1)) {
          const at = i - 1, gap = at - pending;
          if (gap >= 0.65 * period && gap <= 1.4 * period) {
            if (!accepted) peaks.push(pending / fs);
            peaks.push(at / fs);
            accepted = true;
          } else accepted = false;
          pending = at;
        }
        older = prev; prev = y;
        gate = 0.04 * Math.max(0, power) / (2 * radius + 1);
      }
    }
    for (let i = 0; i < x.length;) {
      if (!finite(x[i])) { i++; continue; }
      const start = i;
      let mean = 0;
      while (i < x.length && finite(x[i])) {
        mean += (x[i] - mean) / (i - start + 1);
        i++;
      }
      if (i - start >= 2 * period) run(start, i, mean);
    }
    return Float64Array.from(peaks);
  }

  function snap(peaks, time, maxDistance = Infinity) {
    if (!peaks?.length || !finite(time)) return time;
    let lo = 0, hi = peaks.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (peaks[mid] < time) lo = mid + 1; else hi = mid;
    }
    const a = peaks[Math.max(0, lo - 1)], b = peaks[Math.min(peaks.length - 1, lo)];
    const best = time - a <= b - time ? a : b;
    return Math.abs(time - best) <= maxDistance ? best : time;
  }
  function align(peaksA, timeA, peaksB, timeB) {
    const a = snap(peaksA, timeA), b = snap(peaksB, timeB);
    return {a, b, offset: b - a};
  }

  return {createDecks, grid, snap, align};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = NeuroDecks;
else if (typeof window !== 'undefined') window.NeuroDecks = NeuroDecks;

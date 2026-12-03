// Hexfield's band, on the audio thread. The composition (a band on a torus: keys, calls and answers, each layer's own
// line) and the synthesis both run here, so the page being busy (a fast sim, many particles) or hidden (screen off,
// another tab, where timers slow to a crawl) can't make it stumble. The page only sends what the field does: plucks
// when a layer draws, discoveries, bans and rule changes, and which voices the picture has covered.
// Voices come from a fixed pool (the oldest give way when it's full); a light algorithmic reverb replaces the
// convolution one; a soft limiter last, so a pile of notes can't clip.
// tuned to A = 420 Hz (A2 = 105 Hz), and the tempo locked, section by section, to the ones that divide both the 50 Hz
// mains and A = 420 into whole cycles a beat: 150, 120, 100 and 84 BPM (a bar is four beats). A polytempo layer runs
// against each (150 over 120 is 5:4, 105 over 120 is 8:7, 100 over 150 is 2:3, 105 over 84 is 5:4), phase-locked to the
// section's start so the two land together on its downbeat; and a sub layer plays 50 Hz against 50 Hz plus the beat
// rate, so the two physically beat at the tempo (150 BPM: 52.5 Hz, which is A1, against the mains).
const BASE = 105, TEMPI = [150, 120, 100, 84], POLY = { 150: [100, 120], 120: [150, 105], 100: [150], 84: [105] };
let BAR = 2.0, SX = BAR / 16;
const TIMBRE = [{ type: 0, fm: 2, d: 1.5, g: 0.05 }, { type: 1, d: 1.1, lp: 2600, g: 0.05 }, { type: 0, fm: 3.5, d: 1.9, g: 0.045 }, { type: 2, lp: 1100, d: 0.9, g: 0.022 }];
const CHORD = [[0], [0, 4], [0, 2], [0, 2, 4], [0, 1, 4], [0, 2, 4, 6], [0, 3, 5], [-3, 0], [-3, -1]];
const SETS = { major: [0, 2, 4, 5, 7, 9, 11], harm: [0, 2, 3, 5, 7, 8, 11], mel: [0, 2, 3, 5, 7, 9, 11] };
const KEYN = { major: "major", harm: "harmonic minor", mel: "melodic minor" };
const NAMES = { major: ["ionian", "dorian", "phrygian", "lydian", "mixolydian", "aeolian", "locrian"],
  harm: ["harmonic minor", "locrian ♮6", "ionian ♯5", "dorian ♯4", "phrygian dominant", "lydian ♯2", "ultralocrian"],
  mel: ["melodic minor", "dorian ♭2", "lydian augmented", "lydian dominant", "mixolydian ♭6", "locrian ♮2", "altered"] };
const NOTE = ["A", "A♯", "B", "C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯"];
const PLAN = [["major", 3, 5], ["harm", 0, 0], ["major", 3, 0], ["major", 8, 0], ["major", 10, 0], ["mel", 0, 0], ["major", 0, 0]];
const CALLS = [0, 3, 5, 4];
const VOICINGS = [[0, 2, 4, 6], [0, 4, 6, 9], [0, 6, 9], [0, 4, 9, 13], [0, 3, 6, 9], [0, 2, 4, 8]];
const PARTS = [[[0, 0], [4, 1, 2], [10, 3]], [[0, 0], [6, 2], [8, 1], [12, 3]], [[0, 0, 1], [8, 2, 3]], [[0, 0], [3, 1], [6, 2], [11, 3]]];
const ROLE = ["shift", "mirror", "turn", "mirror"];
const TU = [], TV = []; for (let u = 0; u < 3; u++) for (let v = 0; v < 4; v++) { const p = (4 * u + 3 * v) % 12; TU[p] = u; TV[p] = v; }
const wrap = (x, n) => { x = ((x % n) + n) % n; return x > n / 2 ? x - n : x; };
const tpc = (u, v) => (((4 * u + 3 * v) % 12) + 12) % 12;
const tmove = (a, b) => [wrap(TU[b] - TU[a], 3), wrap(TV[b] - TV[a], 4)];
const tdist = (a, b) => { const m = tmove(a, b); return Math.abs(m[0]) + Math.abs(m[1]); };
const fq = n => BASE * Math.pow(2, n / 12), pcOf = n => ((n % 12) + 12) % 12;
const near = (n, around) => n + 12 * Math.round((around - n) / 12);
const semi = (K, d, k) => { const x = d + k; return K.pc + K.S[((x % 7) + 7) % 7] + 12 * Math.floor(x / 7); };
const tonic = (K, d) => pcOf(semi(K, d, 0));
const modeName = (K, d) => `${NOTE[tonic(K, d)]} ${NAMES[K.set][((d % 7) + 7) % 7]}`;
const mulberry32 = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const MAXV = 40;
// a sine table, read with linear interpolation: far cheaper than Math.sin per voice per sample
const SN = 4096, SIN = new Float32Array(SN + 1); for (let i = 0; i <= SN; i++) SIN[i] = Math.sin(2 * Math.PI * i / SN);
const sine = ph => { const x = ph * SN, i = x | 0; return SIN[i] + (SIN[i + 1] - SIN[i]) * (x - i); };

class Band extends AudioWorkletProcessor {
  constructor() {
    super();
    this.on = false; this.master = 0; this.q = []; this.v = []; this.st = null; this.seed = 0; this.T = 0; this.layers = 3; this.gates = []; this.levels = []; this.recent = []; this.lastPluck = -99; this.slots = new Map(); this.lanes = [];
    // the drone: two detuned saws and a fifth, low-passed, following each section's home
    this.dr = { f: [fq(-12), fq(-12) * 1.0045, fq(-5)], ft: [fq(-12), fq(-12) * 1.0045, fq(-5)], ph: [0, 0, 0], lp: 420, lpT: 420, y: 0, g: 0, mainsF: 52, secT: 0, pend: null };
    // reverb: four combs and two allpasses, a little longer on the right
    const S = sampleRate / 44100, mk = n => ({ b: new Float32Array(Math.round(n * S)), i: 0, f: 0 });
    this.rv = { cl: [1116, 1188, 1277, 1356].map(mk), cr: [1139, 1211, 1300, 1379].map(mk), al: [556, 441].map(mk), ar: [579, 464].map(mk), wet: 0.32, wetT: 0.32 };
    this.lim = 1; this.meter = { n: 0, pk: 0, minLim: 1, maxV: 0 };
    this.port.onmessage = e => this.msg(e.data);
  }
  msg(d) {
    if (d.t === "on") this.on = d.v;
    else if (d.t === "seed") { if (d.h !== this.seed) { this.seed = d.h; this.T = d.h % 12; this.st = null; } }
    else if (d.t === "layers") this.layers = d.n;
    else if (d.t === "resume") this.resumeAt = Math.max(0, d.bar | 0);
    else if (d.t === "gate") this.gates[d.i] = d.v;
    else if (d.t === "level") this.levels[d.i] = d.v;
    else if (d.t === "jump") { if (this.st) this.st.jump = true; }
    else if (d.t === "room") this.rv.wetT = 0.25 + 0.17 * d.a;
    else if (d.t === "div") this.dr.lpT = 260 + 900 * d.v;
    else if (d.t === "pluck") this.pluck(d);
    else if (d.t === "stat") this.stat(d);
  }
  // ----- notes: queued with their start time, started on the exact sample
  tone(t, f, o) {
    o = o || {}; this.q.push({ t, f, type: o.type || 0, a: o.a || 0.004, d: o.d || 1, g: o.g || 0.05, fm: o.fm || 0, fmi: o.fmi || 1.2, lp: o.lp || 5000, glide: o.glide || 0, pan: Math.max(-1, Math.min(1, o.pan || 0)) });
  }
  start(n) {
    if (this.v.length >= MAXV) { let k = 0; for (let i = 1; i < this.v.length; i++) if (this.v[i].n > this.v[k].n) k = i; this.v.splice(k, 1); }   // the oldest gives way
    const p = (n.pan + 1) * Math.PI / 4;
    // envelopes, the FM depth and the glide all run as per-sample multipliers, so nothing costly happens per sample
    const sr = sampleRate, an = Math.max(1, Math.round(n.a * sr));
    this.v.push({ f: n.f, type: n.type, fm: n.fm, ph: 0, mph: 0, n: 0, an, ai: n.g / an, env: 0, dec: Math.exp(-6.9 / (n.d * sr)), idx: n.f * n.fmi, idec: Math.exp(-4 / ((n.a + n.d) * sr)),
      gf: n.glide ? Math.pow(n.glide, 1 / ((n.a + n.d) * sr)) : 1, y: 0, k: 1 - Math.exp(-2 * Math.PI * Math.min(n.lp, sr * 0.45) / sr), gl: Math.cos(p), gr: Math.sin(p), end: Math.round((n.a + n.d + 0.05) * sr) });
  }
  // ----- the composition (as on the page before, now here)
  newMotif(rnd) {
    const src = this.recent.length >= 4 ? this.recent.slice(-8) : Array.from({ length: 8 }, () => Math.floor(rnd() * 12));
    const MOVE = [-2, -1, 1, 2, 3, -3, 1, -1, 2, -2, 4, 0], slots = [2, 3, 4, 6, 7, 8, 10, 11, 12, 14];
    for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
    const n = 4 + Math.floor(rnd() * 3), ts = [0].concat(slots.slice(0, n - 1).sort((a, b) => a - b)); let k = [0, 2, 4][src[0] % 3];
    const m = ts.map((t, i) => { if (i) k = Math.max(-3, Math.min(7, k + MOVE[pcOf(src[i % src.length] - src[(i - 1) % src.length])])); return { t, len: (ts[i + 1] || 16) - t, k }; });
    m[m.length - 1].k = rnd() < 0.5 ? 1 : 4; return m;
  }
  shape(pcs, anc) { let wind = 0, diag = 0; for (let i = 1; i < pcs.length; i++) { const m = tmove(pcs[i - 1], pcs[i]); if (m[0] && m[1]) diag++; const a = tmove(anc, pcs[i - 1]), b = tmove(anc, pcs[i]); wind += a[0] * b[1] - a[1] * b[0]; } return { wind, diag: diag / Math.max(1, pcs.length - 1) }; }
  turned(pcs, anc, how) {
    const T = how === "mirror" ? ([a, b]) => [-a, b] : how === "turn" ? ([a, b]) => [-b, a] : ([a, b]) => [a, b], R = how === "shift" ? ([a, b]) => [-a, -b] : T;
    const r0 = R(tmove(anc, pcs[0])); let u = TU[anc] + r0[0], v = TV[anc] + r0[1]; const o = [tpc(u, v)];
    for (let i = 1; i < pcs.length; i++) { const m = T(tmove(pcs[i - 1], pcs[i])); u += m[0]; v += m[1]; o.push(tpc(u, v)); } return o;
  }
  realise(pcs, ref, K, chroma, around) {
    const inKey = new Set(K.S.map(s => (K.pc + s) % 12)), o = [];
    for (let i = 0; i < pcs.length; i++) { let p = pcs[i]; const step = i ? ref[i] - ref[i - 1] : 0, dir = step < 0 ? -1 : 1;
      if (!inKey.has(p) && !(chroma && i % 2 === 1)) p = inKey.has(pcOf(p + dir)) ? pcOf(p + dir) : pcOf(p - dir);
      let n = i ? p + 12 * Math.round((o[i - 1] + step - p) / 12) : near(p, around); if (n > around + 14) n -= 12; if (n < around - 12) n += 12; o.push(n); }
    return o;
  }
  lineFor(i, B) { if (B.lines[i]) return B.lines[i]; const anc = tonic(B.K, B.K.home), pcs = B.notes.map(pcOf), around = [12, 19, 24, 16][i % 4]; return (B.lines[i] = this.realise(this.turned(pcs, anc, ROLE[i % 4]), B.notes, B.K, false, near(semi(B.K, B.d, 0), around))); }
  retune(K) { const h = near(semi(K, K.home, 0), -10), fifth = h + semi(K, K.home, 4) - semi(K, K.home, 0); this.dr.ft = [fq(h), fq(h) * 1.0045, fq(fifth)]; }
  playBar(t) {
    const st = this.st;
    if (st.jump) { st.jump = false; st.bar = (Math.floor(st.bar / 8) + 1) * 8; }
    const b = st.bar % 8, sec = Math.floor(st.bar / 8);
    if (b === 0 || !st.K) {
      // every time the plan comes round, the whole journey moves up a fourth, so the keys keep going somewhere new
      const [set, off, home] = PLAN[sec % PLAN.length], cyc = Math.floor(sec / PLAN.length); st.K = { set, S: SETS[set], pc: (this.T + off + 5 * cyc) % 12, home }; st.rnd = mulberry32((this.seed + sec * 7919) >>> 0); st.motif = this.newMotif(st.rnd); st.ansD = null; st.call = null; this.retune(st.K);
      st.bpm = TEMPI[(this.seed + sec * 3 + (sec >> 2)) % 4]; const pl = POLY[st.bpm]; st.poly = st.rnd() < 0.6 ? pl[(st.rnd() * pl.length) | 0] : 0; st.polyNext = t; st.secT = t;
      this.dr.pend = { at: t, F: 50 + st.bpm / 60 };   // switches when this section actually starts
    }
    BAR = 240 / st.bpm; SX = BAR / 16;
    const K = st.K, M = st.motif, call = !(b & 1) || !st.call, anc = tonic(K, K.home); let d, notes, how;
    if (call) {
      d = K.home + CALLS[(b >> 1) % 4]; const top = near(semi(K, d, 0), 24), ks = M.map(m => m.k + (b === 6 ? 1 : 0));
      notes = b === 4 ? ks.map(k => top + k) : ks.map(k => semi(K, d, k) + top - semi(K, d, 0));
      how = b === 4 ? "the motif counted in semitones" : b === 6 ? "the motif a step higher" : b === 2 ? "the motif, thirds stacked on its strong notes" : "the motif"; st.call = { d, notes, b };
    } else {
      const c = st.call, pcs = c.notes.map(pcOf), sp = this.shape(pcs, anc), rule = Math.abs(sp.wind) >= 2 ? "mirror" : sp.diag >= 0.5 ? "turn" : "shift";
      const ap = this.turned(pcs, anc, rule), end = ap[ap.length - 1];
      if (b === 7) d = K.home; else d = [4, 3, 5].map(x => c.d + x).filter(x => st.ansD == null || (((x - st.ansD) % 7) + 7) % 7).sort((x, y) => tdist(tonic(K, x), end) - tdist(tonic(K, y), end))[0];
      st.ansD = d; ap[ap.length - 1] = tonic(K, d); notes = this.realise(ap, c.notes, K, b === 3, near(semi(K, d, 0), 24));
      how = rule === "mirror" ? `the call wound ${sp.wind > 0 ? "counter-clockwise" : "clockwise"} round ${NOTE[anc]}, so the answer winds back the other way` : rule === "turn" ? `the call ran diagonal, so the answer turns a quarter round ${NOTE[anc]}` : `the call's moves, made again from the far side of ${NOTE[anc]}`;
    }
    const B = { t, K, d, notes, lines: [], call, n: st.bar, chord: [0, 2, 4].map(k => pcOf(semi(K, d, k))), SX };
    st.bars.push(B); while (st.bars.length > 3) st.bars.shift(); st.cur = B;
    this.port.postMessage({ t: "bar", t0: t, n: st.bar, BAR, bpm: st.bpm, poly: st.poly, call, pc: tonic(K, d), chord: B.chord, key: pcOf(K.pc + K.S[K.home]), log: { bar: st.bar, key: `${NOTE[K.pc]} ${KEYN[K.set]}`, role: call ? "call" : "answer", mode: modeName(K, d), how, notes: notes.map(n => NOTE[pcOf(n)]).join(" ") } });
    const pan = call ? -0.3 : 0.3, alt = sec % 2 === 1;
    // the polytempo: bright short ticks high up, on their own grid from the section's start
    if (st.poly) { const iv = 60 / st.poly; while (st.polyNext < t + BAR - 1e-6) { if (st.polyNext >= t - 1e-6) this.tone(st.polyNext, this.here(4 + (Math.round((st.polyNext - st.secT) / iv) % 3) * 2, 36), { type: 2, d: 0.06, g: 0.012, lp: 3800, pan: 0.6 }); st.polyNext += iv; } }
    // when the field isn't drawing (paused, hidden, between fields), the layers play their own lines on a rhythm
    if (t - this.lastPluck > 2.5) {
      const AUTO = [[0, 4, 8, 12], [2, 6, 10, 14], [0, 3, 6, 11], [1, 5, 9, 13]], nl = Math.min(3, this.layers);
      for (let i = 0; i < nl; i++) { if (this.gates[i] === false) continue; const line = this.lineFor(i, B), tb = TIMBRE[i % 4]; AUTO[i].forEach((pos, k) => this.tone(t + pos * SX, fq(line[k % line.length]), { ...tb, g: tb.g * 0.75 * (this.levels[i] ?? 1), pan: (i - 1) * 0.5 })); }
    }
    M.forEach((m, i) => {
      const n = notes[i]; if (n == null) return; const at = t + m.t * SX;
      this.tone(at, fq(n), { type: 0, fm: 2, fmi: 0.6, a: 0.006, d: Math.max(0.3, m.len * SX * 1.5), g: 0.034, pan });
      if (m.t % 8 === 0 && (b === 2 || b === 5 || b === 6)) { const j = K.S.indexOf(pcOf(n - K.pc)); if (j >= 0) ((b === 5) !== alt ? [1, 3, 5] : [2, 4, 6]).forEach((s, q) => this.tone(at + 0.035 * (q + 1), fq(n + semi(K, j, s) - semi(K, j, 0)), { type: 1, d: 0.9, g: 0.016, lp: 3000, pan: pan * 1.5 })); }
      if (b === 3 && i && m.t % 4 === 0) this.tone(at - SX * 0.5, fq(n - 1), { type: 0, fm: 2, fmi: 0.4, d: 0.18, g: 0.016, pan });
    });
    // the chord in parts, voice-led from the last
    const V = VOICINGS[(sec * 3 + b) % VOICINGS.length], P = PARTS[(sec + b) % PARTS.length];
    let ns = V.map(s => semi(K, d, s)); const mean = ns.reduce((a, x) => a + x, 0) / ns.length;
    const sh = [-24, -12, 0, 12, 24].sort((x, y) => Math.abs(mean + x - st.vm) - Math.abs(mean + y - st.vm))[0]; ns = ns.map(n => n + sh); st.vm = 0.7 * (mean + sh) + 0.3 * 12;
    const bass = near(semi(K, d, 0), -6);
    this.tone(t, fq(bass), { type: 1, d: BAR * 0.5, g: 0.075, lp: 520 }); this.tone(t + 8 * SX, fq(bass + 12), { type: 1, d: BAR * 0.3, g: 0.035, lp: 700 });
    for (const [pos, ...idx] of P) idx.forEach((j, q) => { if (j < ns.length) this.tone(t + pos * SX + q * 0.014, fq(ns[j]), { type: 1, a: 0.01, d: Math.max(0.4, (16 - pos) * SX), g: 0.02, lp: 2400, pan: (j - 1.5) * 0.25 }); });
  }
  // a layer's light: the next note of its line, on the bar's next sixteenth, at most two a sixteenth
  pluck(p) {
    this.recent.push(p.c % 12); if (this.recent.length > 32) this.recent.shift();
    const st = this.st; if (!st) return; this.lastPluck = currentTime; if (this.gates[p.i] === false) return;
    const q = currentTime + 0.04, B = st.bars.filter(x => x.t <= q).pop() || st.bars[0]; if (!B) return;
    const at = q <= B.t ? B.t : B.t + Math.ceil((q - B.t) / B.SX) * B.SX, slot = Math.round(at / B.SX);
    if ((this.slots.get(slot) || 0) >= 2) return; this.slots.set(slot, (this.slots.get(slot) || 0) + 1);
    if (this.slots.size > 64) for (const k of this.slots.keys()) if (k < slot - 32) this.slots.delete(k);
    const ln = this.lanes[p.i] || (this.lanes[p.i] = { ai: 0 }), line = this.lineFor(p.i, B); let n = line[ln.ai++ % line.length];
    if (Math.random() < 0.2) { const k = B.K.S.indexOf(pcOf(n - B.K.pc)); if (k >= 0) n += semi(B.K, k, Math.random() < 0.5 ? 1 : -1) - semi(B.K, k, 0); }
    const tb = TIMBRE[p.i % 4];
    this.tone(at, fq(n), { ...tb, pan: p.pan, g: tb.g * (1 - 0.6 * p.far) * (this.levels[p.i] ?? 1), lp: (tb.lp || 5000) * (1 - 0.7 * p.far) });
  }
  here(k, around) { const c = this.st && this.st.cur; if (!c) return fq(around + [0, 2, 3, 5, 7, 8, 10][((k % 7) + 7) % 7] + 12 * Math.floor(k / 7)); return fq(semi(c.K, c.d, k) + near(semi(c.K, c.d, 0), around) - semi(c.K, c.d, 0)); }
  // what the field did: discoveries ring a chord, bans thud, rule changes run up the mode, a shared find swells
  stat(s) {
    const t = currentTime + 0.02;
    for (const e of s.ev) {
      if (e.k === "disc") (CHORD[e.kind] || [0]).forEach(step => this.tone(t + Math.max(0, step) * 0.03, this.here(step, 31), { type: 0, fm: 2.76, fmi: 0.8, a: 0.003, d: e.kind === 0 ? 1.6 : 3.2, g: e.kind === 0 ? 0.035 : 0.07, pan: e.pan }));
      else if (e.k === "ban") this.tone(t + 0.05, 92, { type: 0, glide: 0.5, d: 0.45, g: 0.16, lp: 400, pan: e.pan });
      else if (e.k === "evo") for (let k = 0; k < 7; k++) this.tone(t + k * 0.075, this.here(k, 14), { type: 1, d: 1.4, g: 0.045, lp: 3200, pan: e.pan + (k - 3) * 0.1 });
      else if (e.k === "shared") e.who.forEach((i, q) => { for (const k of [0, 2, 4]) this.tone(t + q * 0.12, this.here(k + 2 * (i % 3), 14), { type: 1, a: 0.5, d: 4.5, g: 0.04, lp: 1900, pan: (q - e.who.length / 2) * 0.4 }); });
    }
  }
  process(inputs, outputs) {
    const out = outputs[0], L = out[0], R = out[1] || out[0], n = L.length, sr = sampleRate, t0 = currentTime;
    if (!this.on && this.master < 1e-4 && !this.v.length) { L.fill(0); if (R !== L) R.fill(0); return true; }
    // compose half a second ahead
    if (this.on) {
      if (!this.st) { const b0 = this.resumeAt ? Math.floor(this.resumeAt / 8) * 8 : 0; this.st = { bar: b0, next: t0 + 0.15, bars: [], vm: 12, K: null, cur: null, call: null, bpm: 120 }; }
      if (this.st.next < t0) this.st.next = t0 + 0.1;
      while (this.st.next < t0 + 0.5) { this.playBar(this.st.next); this.st.bar++; this.st.next += BAR; }   // BAR is the bar just played
    }
    // notes due in this block start now (at their sample); the rest wait
    const due = []; const keep = []; for (const q of this.q) (q.t < t0 + n / sr ? due : keep).push(q); this.q = keep;
    const starts = due.map(q => ({ q, at: Math.max(0, Math.min(n - 1, Math.round((q.t - t0) * sr))) })).sort((a, b) => a.at - b.at); let si = 0;
    const dt = 1 / sr, mT = this.on ? 0.9 : 0, dr = this.dr, rv = this.rv;
    for (let i = 0; i < n; i++) {
      while (si < starts.length && starts[si].at <= i) this.start(starts[si++].q);
      this.master += (mT - this.master) * 0.0004;
      let l = 0, r = 0;
      for (let k = this.v.length - 1; k >= 0; k--) {
        const v = this.v[k]; if (v.n > v.end) { this.v.splice(k, 1); continue; }
        if (v.n < v.an) v.env += v.ai; else v.env *= v.dec;
        if (v.gf !== 1) v.f *= v.gf;
        let f = v.f;
        if (v.fm) { v.mph += f * v.fm * dt; v.mph -= v.mph | 0; f += sine(v.mph) * v.idx; v.idx *= v.idec; }
        v.ph += f * dt; v.ph -= Math.floor(v.ph);
        const ph = v.ph, x = v.type === 0 ? sine(ph) : v.type === 1 ? 1 - 4 * Math.abs(ph - 0.5) : v.type === 2 ? (ph < 0.5 ? 0.8 : -0.8) : 2 * ph - 1;
        v.y += (x - v.y) * v.k; const s = v.y * v.env; l += s * v.gl; r += s * v.gr; v.n++;
      }
      // the drone
      dr.g += ((this.on ? 0.018 : 0) - dr.g) * 0.0002; let dsum = 0;
      // mains against mains-plus-the-beat: their sum swells and fades at exactly the tempo, peaking on the downbeat
      const now = t0 + i * dt; if (dr.pend && now >= dr.pend.at) { dr.secT = dr.pend.at; dr.mainsF = dr.pend.F; dr.pend = null; }
      if (dr.g > 1e-5) { const tt = now - dr.secT, p1 = 50 * tt, p2 = dr.mainsF * tt, m = (sine(p1 - Math.floor(p1)) + sine(p2 - Math.floor(p2))) * dr.g * 0.6; l += m; r += m; }
      if (dr.g > 1e-5) { for (let j = 0; j < 3; j++) { dr.f[j] += (dr.ft[j] - dr.f[j]) * 0.00002; dr.ph[j] += dr.f[j] * dt; dr.ph[j] -= Math.floor(dr.ph[j]); dsum += 2 * dr.ph[j] - 1; } dr.lp += (dr.lpT - dr.lp) * 0.00002; dr.y += (dsum - dr.y) * (1 - Math.exp(-2 * Math.PI * dr.lp / sr)); l += dr.y * dr.g; r += dr.y * dr.g; }
      // reverb on the sum
      rv.wet += (rv.wetT - rv.wet) * 0.00005; const inp = (l + r) * 0.5 * 0.2; let wl = 0, wr = 0;
      for (const c of rv.cl) { const o = c.b[c.i]; c.f = o * 0.8 + c.f * 0.2; c.b[c.i] = inp + c.f * 0.84; c.i = (c.i + 1) % c.b.length; wl += o; }
      for (const c of rv.cr) { const o = c.b[c.i]; c.f = o * 0.8 + c.f * 0.2; c.b[c.i] = inp + c.f * 0.84; c.i = (c.i + 1) % c.b.length; wr += o; }
      for (const a of rv.al) { const o = a.b[a.i]; a.b[a.i] = wl + o * 0.5; a.i = (a.i + 1) % a.b.length; wl = o - wl; }
      for (const a of rv.ar) { const o = a.b[a.i]; a.b[a.i] = wr + o * 0.5; a.i = (a.i + 1) % a.b.length; wr = o - wr; }
      l = (l + wl * rv.wet) * 2.4 * this.master; r = (r + wr * rv.wet) * 2.4 * this.master;
      // the limiter: fast down, slow up, then a soft knee so nothing clips
      const pk = Math.max(Math.abs(l), Math.abs(r)), want = pk > 0.8 ? 0.8 / pk : 1; this.lim = want < this.lim ? want : this.lim + (1 - this.lim) * 0.0002;
      l *= this.lim; r *= this.lim; L[i] = Math.tanh(l * 1.1) * 0.92; if (R !== L) R[i] = Math.tanh(r * 1.1) * 0.92;
      const M = this.meter; if (pk > M.pk) M.pk = pk; if (this.lim < M.minLim) M.minLim = this.lim;
    }
    // a meter for the page every two seconds: voices, the loudest moment before the limiter, how hard it limited
    const M = this.meter; M.maxV = Math.max(M.maxV, this.v.length); M.n += n;
    if (M.n >= sampleRate * 2) { this.port.postMessage({ t: "meter", voices: M.maxV, pk: +M.pk.toFixed(3), lim: +M.minLim.toFixed(3), q: this.q.length }); this.meter = { n: 0, pk: 0, minLim: 1, maxV: 0 }; }
    return true;
  }
}
registerProcessor("hexband", Band);

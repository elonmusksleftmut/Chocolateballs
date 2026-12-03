// Hexfield's band, on the audio thread. The composition (a band on a torus: keys, calls and answers, each layer's own
// line) and the synthesis both run here, so the page being busy (a fast sim, many particles) or hidden (screen off,
// another tab, where timers slow to a crawl) can't make it stumble. The page only sends what the field does: plucks
// when a layer draws, discoveries, bans and rule changes, and which voices the picture has covered.
// The sound: lofi keys for the chords (two detuned saws, wobbling on a tape's wow and flutter), soft keys for the tune,
// arpeggio plucks (a saw through a filter that closes fast), a Reese for the constant (two saws whose detune breathes,
// through a resonant low-pass that sweeps, saturated, ducked by the kick, gliding along the bass line), lofi drums,
// vinyl crackle and a dark master. What the field is doing steers it: how complex it is, how alive, how stuck.
// What the band learns (its two dampers' habits) is shared by every field and everyone, through the page.
// Voices come from a fixed pool (the oldest give way when it's full); a light algorithmic reverb replaces the
// convolution one; a soft limiter last, so a pile of notes can't clip.
// tuned to A = 420 Hz (A2 = 105 Hz), and the tempo locked, section by section, to the ones that divide both the 50 Hz
// mains and A = 420 into whole cycles a beat: 150, 120, 100 and 84 BPM (a bar is four beats). A polytempo layer runs
// against each (150 over 120 is 5:4, 105 over 120 is 8:7, 100 over 150 is 2:3, 105 over 84 is 5:4), phase-locked to the
// section's start so the two land together on its downbeat; and a sub layer plays 50 Hz against 50 Hz plus the beat
// rate, so the two physically beat at the tempo (150 BPM: 52.5 Hz, which is A1, against the mains).
const BASE = 105, TEMPI = [150, 120, 100, 84], POLY = { 150: [100, 120], 120: [150, 105], 100: [150], 84: [105] };
let BAR = 2.0, SX = BAR / 16;
const PR = [0.5, 1, 2, 4, 8], PW = [0.08, 0.1, 0.12, 0.14, 0.1];   // the press LFOs: cycles a bar, and depth
// no bells: the layers' voices are soft keys (a sine with its 2nd and 3rd harmonics), a filter pluck, lofi keys and a reedy square
const TIMBRE = [{ type: 4, d: 1.1, lp: 2400, g: 0.07 }, { type: 6, d: 0.9, lp: 3600, g: 0.07, close: 0.06 }, { type: 5, d: 0.9, lp: 1500, g: 0.06, det: 0.005 }, { type: 2, lp: 1100, d: 0.9, g: 0.03 }];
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
const MAXV = 56;
// ----- the counterweight damper, for order against chaos. A model learns what the band itself plays (which choice
// tends to follow which). Each time, the candidates are ranked by how predictable they are, and a fact checker throws out
// any that would leave the context. Of the rest it plays the one at its rank, which leans home to 1: the second most
// predictable thing. A chaos meter (the surprise of what it plays, in bits, smoothed) is the counterweight: while it's
// calm the rank creeps up, pushing variation; when it runs off past the target, the rank is pulled back hard. Two things
// come out of it: the edge (how far up the ranks variation got before it ran off) and the self-chaos (how surprising the
// home rule, always the second most predictable, becomes as the model keeps learning its own output).
class Damper {
  constructor(n, prior, target) { this.n = n; this.T = new Float32Array(n * n); for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) this.T[a * n + b] = prior(a, b); this.rank = 1; this.chaos = 0; this.target = target; this.edge = 1; this.self = 0; }
  choose(prev, ok, rnd) {
    const n = this.n, row = prev * n;
    const order = [...Array(n).keys()].sort((a, b) => (this.T[row + b] - this.T[row + a]) || (rnd() - 0.5)), legal = order.filter(ok), L = legal.length ? legal : order;
    // surprise is measured among what the context allows, not against choices the fact checker already ruled out
    let tot = 0; for (const c of L) tot += this.T[row + c];
    const r = Math.min(L.length - 1, Math.max(0, Math.round(this.rank))), pick = L[r], sur = -Math.log2(this.T[row + pick] / tot);
    this.chaos = this.chaos * 0.85 + sur * 0.15; if (r === 1) this.self = this.self * 0.9 + sur * 0.1;
    for (let i = 0; i < n; i++) this.T[row + i] *= 0.98; this.T[row + pick] += 1;   // it learns what it played, and slowly forgets
    if (this.chaos < this.target) this.rank += 0.25; else { this.edge = this.edge * 0.8 + this.rank * 0.2; this.rank -= 0.6; }
    this.rank += (1 - this.rank) * 0.05; this.rank = Math.max(0, Math.min(n - 1, this.rank));
    return pick;
  }
}
// the twelve notes' first guess: by fifths (the nearer round the circle, the likelier), scrambled a little
const FIFTHS = pc => (pc * 7) % 12, circ = (a, b) => { const d = Math.abs(FIFTHS(a) - FIFTHS(b)) % 12; return Math.min(d, 12 - d); };
// drum patterns on sixteen steps: k kick, s snare, h hat, o open hat, g ghost snare
const DRUMS = [
  ["straight", { k: [0, 8], s: [4, 12], h: [0, 2, 4, 6, 8, 10, 12, 14] }],
  ["ghosts", { k: [0, 8, 10], s: [4, 12], g: [7, 15], h: [0, 2, 4, 6, 8, 10, 12, 14] }],
  ["half-time", { k: [0], s: [8], h: [0, 2, 4, 6, 8, 10, 12, 14] }],
  ["running hats", { k: [0, 8], s: [4, 12], h: [...Array(16).keys()] }],
  ["offbeat", { k: [0, 6, 10], s: [4, 12], o: [2, 6, 10, 14] }],
  ["fill", { k: [0, 8], s: [4, 12, 13, 14, 15], h: [0, 2, 4, 6, 8, 10] }],
  ["poly hats", { k: [0, 8], s: [4, 12], poly: true }],
  ["sparse", { k: [0], s: [12], h: [4, 8] }],
];
// arpeggio patterns: up, down, up and down, from the outside in, and a walk that steps one either way
const ARP = [(k, n) => k, (k, n) => n - 1 - k, (k, n) => { const m = Math.max(1, 2 * n - 2); const x = k % m; return x < n ? x : m - x; },
  (k, n) => (k % 2 ? n - 1 - (k >> 1) : k >> 1), (k, n, r, w) => w + (r() < 0.5 ? -1 : 1)];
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
    const pr = mulberry32(77); this.mel = new Damper(12, (a, b) => 1 + (6 - circ(a, b)) * 0.35 + pr() * 0.4, 1.8); this.drum = new Damper(8, (a, b) => 1 + (b === 0 ? 1.5 : 0) + pr() * 0.3, 1.5); this.dvar = 0; this.lastMel = null;
    this.dv = [];
    // the Reese, the constant: its own oscillators and filter; the bass line is queued as glide targets
    this.rz = { f: fq(-12), ft: fq(-12), p1: 0, p2: 0, p3: 0, lph: 0, fph: 0, low: 0, band: 0, duck: 1, g: 0, base: 520, rq: [] };
    // what the field is doing, from the page: complexity, live structures, how different the layers are, how stuck, the
    // kind of structure most found
    this.sim = { cx: 0.5, live: 12, div: 0.6, stuck: 0, kind: 0, seen: false };
    this.wow = { a: 0, b: 0 }; this.lofi = { l: 0, r: 0, ck: 0 }; this.learnAt = 0;
    // the multiband delay: three bands, each echoing on its own beat-locked delay; the middle one's echo drives a resonant
    // filter over the live middle band, so the sound shapes its own formant
    const D = () => new Float32Array(Math.ceil(sampleRate * 2.2)); this.mb = { lo: 0, mi: 0, bl: D(), bm: D(), bh: D(), w: 0, env: 0, sl: 0, sb: 0 };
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
    else if (d.t === "div") this.sim.div = d.v;
    else if (d.t === "sim") { Object.assign(this.sim, d.s, { seen: true }); this.mel.target = 1.3 + 1.1 * this.sim.cx; this.drum.target = 1.1 + 0.9 * this.sim.cx; }
    else if (d.t === "brain") this.brain(d);
    else if (d.t === "pluck") this.pluck(d);
    else if (d.t === "stat") this.stat(d);
  }
  // ----- notes: queued with their start time, started on the exact sample
  // how hard the key is pressed, 0.15 to 1: LFOs on the bar's subdivisions (two bars, a bar, a half, a beat, an eighth;
  // sampled on the grid each one alternates hard and soft at its own speed), their depths drifting over eight bars and
  // each layer offset from the others, so the accents breathe instead of repeating
  press(t, layer) {
    const st = this.st; if (!st) return 0.7;
    const p = (t - (st.secT || 0)) / BAR, slow = p / 8; let v = 0.62;
    for (let k = 0; k < 5; k++) v += PW[k] * (0.7 + 0.3 * Math.sin(2 * Math.PI * (slow + layer * 0.17 + k * 0.23))) * Math.cos(2 * Math.PI * p * PR[k] + layer * 0.35 * k);
    return Math.max(0.15, Math.min(1, v));
  }
  // the press shapes the note before its volume, all as ratios of the note's own lengths: soft comes in slower, darker,
  // shorter and quieter; hard comes in at once with a click, brighter, and rings on
  tone(t, f, o) {
    o = o || {}; const vel = o.vel != null ? o.vel : this.press(t, o.layer || 0);
    this.q.push({ t, f, type: o.type || 0, a: (o.a || 0.004) * (0.6 + 3.4 * (1 - vel)), d: (o.d || 1) * (0.55 + 1.1 * vel), g: (o.g || 0.05) * (0.45 + 0.75 * vel), fm: o.fm || 0, fmi: o.fmi || 1.2, lp: (o.lp || 5000) * (0.45 + 0.9 * vel), glide: o.glide || 0, det: o.det || 0, close: o.close || 0, pan: Math.max(-1, Math.min(1, o.pan || 0)), hit: vel * vel * (o.hit != null ? o.hit : 1) });
  }
  // the shared habits arrive: each row of the global table is scaled to this band's own row and blended in, so what every
  // band has learnt nudges which choice counts as the most predictable here
  brain(d) { for (const [D, G] of [[this.mel, d.mel], [this.drum, d.drum]]) { if (!G || G.length !== D.T.length) continue; const n = D.n;
    for (let a = 0; a < n; a++) { let st = 0, sg = 0; for (let b = 0; b < n; b++) { st += D.T[a * n + b]; sg += G[a * n + b]; } if (sg <= 0) continue; for (let b = 0; b < n; b++) D.T[a * n + b] = 0.7 * D.T[a * n + b] + 0.3 * G[a * n + b] * st / sg; } } }
  drumAt(t, kind, vel) { const p = this.press(t, 4 + "kshog".indexOf(kind)); this.q.push({ t, drum: kind, vel: vel * (0.55 + 0.6 * p), dr: 0.6 + 0.8 * p }); }
  start(n) {
    if (n.drum) { if (n.drum === "k") this.rz.duck = 0.22 + 0.2 * (1 - n.vel); this.dv.push({ kind: n.drum, vel: n.vel, dr: n.dr || 1, a: 0, ph: 0, lp: 0, x1: 0 }); if (this.dv.length > 24) this.dv.shift(); return; }
    if (this.v.length >= MAXV) { let k = 0, lo = Infinity; for (let i = 0; i < this.v.length; i++) { const w = this.v[i], q = w.n < w.an ? Infinity : w.env; if (q < lo) { lo = q; k = i; } } this.v.splice(k, 1); }   // the quietest that has finished its attack gives way, so no loud note is cut off
    const p = (n.pan + 1) * Math.PI / 4;
    // envelopes, the FM depth and the glide all run as per-sample multipliers, so nothing costly happens per sample
    const sr = sampleRate, an = Math.max(1, Math.round(n.a * sr));
    this.v.push({ f: n.f, type: n.type, fm: n.fm, ph: 0, mph: 0, n: 0, an, ai: n.g / an, env: 0, dec: Math.exp(-6.9 / (n.d * sr)), idx: n.f * n.fmi, idec: Math.exp(-4 / ((n.a + n.d) * sr)),
      gf: n.glide ? Math.pow(n.glide, 1 / ((n.a + n.d) * sr)) : 1, y: 0, k: 1 - Math.exp(-2 * Math.PI * Math.min(n.lp, sr * 0.45) / sr), ph2: Math.random(), det: 1 + (n.det || 0), kd: n.close ? Math.exp(-1 / (n.close * sr)) : 1, kmin: 1 - Math.exp(-2 * Math.PI * 140 / sr), gl: Math.cos(p), gr: Math.sin(p), ck: n.hit * n.g * 0.9, ckd: Math.exp(-1 / (0.0035 * sr)), zp: 0, end: Math.round((n.a + n.d + 0.05) * sr) });
  }
  // ----- the composition (as on the page before, now here)
  // the motif's rhythm, its notes chosen one at a time through the damper. The fact checker: a strong beat must be a tone of
  // the chord; anything off the key must step back into it by a semitone next (looking one ahead); no leap past a sixth;
  // no repeating the last note
  damperLine(K, d, M, top) {
    const inKey = new Set(K.S.map(x => (K.pc + x) % 12)), chord = [0, 2, 4].map(k => pcOf(semi(K, d, k))), out = [], rnd = this.st.rnd;
    let pn = this.lastMel != null && Math.abs(this.lastMel - top) < 14 ? this.lastMel : top, prev = pcOf(pn);
    const place = (c, from) => { let x = c + 12 * Math.round((from - c) / 12); while (x > top + 14) x -= 12; while (x < top - 7) x += 12; return x; };
    for (const m of M) {
      const strong = m.t % 8 === 0, owe = !inKey.has(prev);
      const ok = c => { if (c === prev) return false; if (Math.abs(place(c, pn) - pn) > 9) return false; if (owe) return inKey.has(c) && Math.min((c - prev + 12) % 12, (prev - c + 12) % 12) === 1;
        if (strong) return chord.includes(c); return inKey.has(c) || inKey.has((c + 1) % 12) || inKey.has((c + 11) % 12); };
      const c = this.mel.choose(prev, ok, rnd), x = place(c, pn); out.push(x); pn = x; prev = c;
    }
    this.lastMel = pn; return out;
  }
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
  retune(K) { const h = near(semi(K, K.home, 0), -10); this.rz.ft = fq(h); this.rz.glk = 0.0005; }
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
      how = b === 4 ? "the motif counted in semitones" : b === 6 ? "the motif a step higher" : b === 2 ? "the motif, thirds stacked on its strong notes" : "the motif";
      if (b === 0 || b === 2) { notes = this.damperLine(K, d, M, top); how = `the damper: rank ${this.mel.rank.toFixed(1)}, chaos ${this.mel.chaos.toFixed(2)} bits`; } st.call = { d, notes, b };
    } else {
      const c = st.call, pcs = c.notes.map(pcOf), sp = this.shape(pcs, anc), rule = Math.abs(sp.wind) >= 2 ? "mirror" : sp.diag >= 0.5 ? "turn" : "shift";
      const ap = this.turned(pcs, anc, rule), end = ap[ap.length - 1];
      if (b === 7) d = K.home; else d = [4, 3, 5].map(x => c.d + x).filter(x => st.ansD == null || (((x - st.ansD) % 7) + 7) % 7).sort((x, y) => tdist(tonic(K, x), end) - tdist(tonic(K, y), end))[0];
      st.ansD = d; ap[ap.length - 1] = tonic(K, d); notes = this.realise(ap, c.notes, K, b === 3, near(semi(K, d, 0), 24));
      how = rule === "mirror" ? `the call wound ${sp.wind > 0 ? "counter-clockwise" : "clockwise"} round ${NOTE[anc]}, so the answer winds back the other way` : rule === "turn" ? `the call ran diagonal, so the answer turns a quarter round ${NOTE[anc]}` : `the call's moves, made again from the far side of ${NOTE[anc]}`;
    }
    const B = { t, K, d, notes, lines: [], call, n: st.bar, chord: [0, 2, 4].map(k => pcOf(semi(K, d, k))), SX };
    st.bars.push(B); while (st.bars.length > 3) st.bars.shift(); st.cur = B;
    // the drums: a pattern a bar, chosen through the damper too (a fill only at a section's end, half-time only when it's
    // quick, poly hats only when there's a polytempo running)
    const dk = this.drum.choose(this.dvar, v => (v !== 5 || b === 7) && (v !== 2 || st.bpm >= 120) && (v !== 6 || !!st.poly) && (v !== 7 || b === 0), st.rnd); this.dvar = dk;
    const DP = DRUMS[dk][1]; st.drumName = DRUMS[dk][0];
    for (const [kind, steps] of Object.entries(DP)) if (Array.isArray(steps)) for (const p of steps) this.drumAt(t + p * SX, kind, kind === "g" ? 0.35 : kind === "h" ? (p % 4 === 0 ? 0.9 : 0.6) : 1);
    if (DP.poly && st.poly) { const iv = 60 / st.poly; let x = st.secT + Math.ceil((t - st.secT) / iv - 1e-6) * iv; for (; x < t + BAR - 1e-6; x += iv) this.drumAt(x, "h", 0.8); }
    this.port.postMessage({ t: "bar", t0: t, n: st.bar, BAR, bpm: st.bpm, poly: st.poly, drums: st.drumName, damper: { rank: +this.mel.rank.toFixed(2), chaos: +this.mel.chaos.toFixed(2), edge: +this.mel.edge.toFixed(2), self: +this.mel.self.toFixed(2), drumRank: +this.drum.rank.toFixed(2) }, call, pc: tonic(K, d), chord: B.chord, key: pcOf(K.pc + K.S[K.home]), log: { bar: st.bar, key: `${NOTE[K.pc]} ${KEYN[K.set]}`, role: call ? "call" : "answer", mode: modeName(K, d), how, notes: notes.map(n => NOTE[pcOf(n)]).join(" ") } });
    const pan = call ? -0.3 : 0.3, alt = sec % 2 === 1;
    // the polytempo: bright short ticks high up, on their own grid from the section's start
    if (st.poly) { const iv = 60 / st.poly; while (st.polyNext < t + BAR - 1e-6) { if (st.polyNext >= t - 1e-6) this.tone(st.polyNext, this.here(4 + (Math.round((st.polyNext - st.secT) / iv) % 3) * 2, 36), { type: 2, d: 0.06, g: 0.012, lp: 3800, pan: 0.6, layer: 9 }); st.polyNext += iv; } }
    // when the field isn't drawing (paused, hidden, between fields), the layers play their own lines on a rhythm
    if (t - this.lastPluck > 2.5) {
      const AUTO = [[0, 4, 8, 12], [2, 6, 10, 14], [0, 3, 6, 11], [1, 5, 9, 13]], nl = Math.min(3, this.layers);
      for (let i = 0; i < nl; i++) { if (this.gates[i] === false) continue; const line = this.lineFor(i, B), tb = TIMBRE[i % 4]; AUTO[i].forEach((pos, k) => this.tone(t + pos * SX, fq(line[k % line.length]), { ...tb, g: tb.g * 0.75 * (this.levels[i] ?? 1), pan: (i - 1) * 0.5, layer: i })); }
    }
    M.forEach((m, i) => {
      const n = notes[i]; if (n == null) return; const at = t + m.t * SX;
      this.tone(at, fq(n), { type: 4, a: 0.006, d: Math.max(0.3, m.len * SX * 1.5), g: 0.1, lp: 2800, pan, layer: 5 });
      if (m.t % 8 === 0 && (b === 2 || b === 5 || b === 6)) { const j = K.S.indexOf(pcOf(n - K.pc)); if (j >= 0) ((b === 5) !== alt ? [1, 3, 5] : [2, 4, 6]).forEach((s, q) => this.tone(at + 0.035 * (q + 1), fq(n + semi(K, j, s) - semi(K, j, 0)), { type: 1, d: 0.9, g: 0.016, lp: 3000, pan: pan * 1.5, layer: 6 })); }
      if (b === 3 && i && m.t % 4 === 0) this.tone(at - SX * 0.5, fq(n - 1), { type: 4, d: 0.18, g: 0.016, lp: 2000, pan, layer: 5 });
    });
    // the chord in parts, voice-led from the last
    const V = VOICINGS[(sec * 3 + b) % VOICINGS.length], P = PARTS[(sec + b) % PARTS.length];
    let ns = V.map(s => semi(K, d, s)); const mean = ns.reduce((a, x) => a + x, 0) / ns.length;
    const sh = [-24, -12, 0, 12, 24].sort((x, y) => Math.abs(mean + x - st.vm) - Math.abs(mean + y - st.vm))[0]; ns = ns.map(n => n + sh); st.vm = 0.7 * (mean + sh) + 0.3 * 12;
    const bass = near(semi(K, d, 0), -6);
    // the bass: root, root up an octave, the fifth, and a step into the next bar
    const fifth = bass + semi(K, d, 4) - semi(K, d, 0);
    // the Reese plays it, gliding from note to note (a slow slide into the bar, quick ones inside it); the line's shape
    // comes from the field: alive fields walk more, stuck ones sit on the root
    const S = this.sim, walk = S.live > 20 || S.cx > 0.6, line = walk ? [[0, bass], [6, bass + 12], [8, fifth], [11, bass], [14, bass + (st.rnd() < 0.5 ? -1 : 2)]] : S.stuck > 0.5 ? [[0, bass], [8, bass]] : [[0, bass], [8, fifth], [14, bass + (st.rnd() < 0.5 ? -1 : 2)]];
    for (const [p, nn] of line) this.rz.rq.push({ t: t + p * SX, f: fq(nn), gl: p ? 0.004 : 0.0012 });
    this.rz.rq.sort((x, y) => x.t - y.t);
    this.tone(t, fq(bass + 12), { type: 6, a: 0.002, d: SX * 3, g: 0.055, lp: 1400, close: 0.05, layer: 7 });
    for (const [pos, ...idx] of P) idx.forEach((j, q) => { if (j < ns.length) this.tone(t + pos * SX + q * 0.018, fq(ns[j]), { type: 5, a: 0.025, d: Math.max(0.6, (16 - pos) * SX * 1.3), g: 0.12, lp: 1500, det: 0.006, pan: (j - 1.5) * 0.3, layer: 8 }); });
    // the arpeggio: the chord's tones (with its seventh when the field is complex) over one to three octaves, in a
    // pattern set by the kind of structure the field finds most, as dense as the field is alive; triplets over a polytempo
    { const k7 = S.cx > 0.5 ? [0, 2, 4, 6] : [0, 2, 4], base = near(semi(K, d, 0), 26) - semi(K, d, 0), oct = 1 + Math.round(2 * Math.min(1, S.cx)), tones = [];
      for (let o = 0; o < oct; o++) for (const k of k7) tones.push(base + semi(K, d, k) + 12 * o);
      const n = tones.length, rate = st.poly && S.kind % 2 ? 12 : 16, dens = 0.35 + 0.6 * Math.min(1, S.live / 30), pat = ARP[S.kind % ARP.length]; let w = 0;
      for (let k = 0; k < rate; k++) { if (st.rnd() > dens && k % 4) continue; const idx = pat(k, n, st.rnd, w); w = idx;
        this.tone(t + k * BAR / rate, fq(tones[((idx % n) + n) % n]), { type: 6, a: 0.002, d: BAR / rate * 2.5, g: 0.09, lp: 5200, close: 0.03 + 0.05 * S.cx, pan: 0.55 * Math.sin(2 * Math.PI * k / rate), layer: 10 }); } }
    // every eight bars the band hands what it has learnt to the page, to be pooled with every other band
    if (b === 7) this.port.postMessage({ t: "learnt", mel: Array.from(this.mel.T), drum: Array.from(this.drum.T), bar: st.bar });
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
    this.tone(at, fq(n), { ...tb, pan: p.pan, g: tb.g * (1 - 0.6 * p.far) * (this.levels[p.i] ?? 1), lp: (tb.lp || 5000) * (1 - 0.7 * p.far), layer: p.i });
  }
  here(k, around) { const c = this.st && this.st.cur; if (!c) return fq(around + [0, 2, 3, 5, 7, 8, 10][((k % 7) + 7) % 7] + 12 * Math.floor(k / 7)); return fq(semi(c.K, c.d, k) + near(semi(c.K, c.d, 0), around) - semi(c.K, c.d, 0)); }
  // what the field did: discoveries ring a chord, bans thud, rule changes run up the mode, a shared find swells
  stat(s) {
    const t = currentTime + 0.02;
    for (const e of s.ev) {
      if (e.k === "disc") (CHORD[e.kind] || [0]).forEach(step => this.tone(t + Math.max(0, step) * 0.03, this.here(step, 31), { type: 1, a: 0.003, d: e.kind === 0 ? 1.2 : 2.4, g: e.kind === 0 ? 0.035 : 0.06, lp: 2400, pan: e.pan, vel: 0.55 + 0.4 * Math.random() }));
      else if (e.k === "ban") this.tone(t + 0.05, 92, { type: 0, glide: 0.5, d: 0.45, g: 0.16, lp: 400, pan: e.pan });
      else if (e.k === "evo") for (let k = 0; k < 7; k++) this.tone(t + k * 0.075, this.here(k, 14), { type: 1, d: 1.4, g: 0.045, lp: 3200, pan: e.pan + (k - 3) * 0.1, layer: 3 });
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
    const dt = 1 / sr, mT = this.on ? 0.9 : 0, dr = this.dr, rv = this.rv, rz = this.rz, W = this.wow, S = this.sim, lo = this.lofi;
    const wowD = 0.0016 + 0.004 * S.stuck;   // tape wow: deeper when the field is stuck
    for (let i = 0; i < n; i++) {
      while (si < starts.length && starts[si].at <= i) this.start(starts[si++].q);
      this.master += (mT - this.master) * 0.0004;
      W.a += 0.55 * dt; W.a -= W.a | 0; W.b += 6.3 * dt; W.b -= W.b | 0; const wowF = 1 + wowD * sine(W.a) + 0.0005 * sine(W.b);
      let l = 0, r = 0;
      for (let k = this.v.length - 1; k >= 0; k--) {
        const v = this.v[k]; if (v.n > v.end || (v.n > v.an && v.env < 2e-5 && v.ck < 1e-6)) { this.v.splice(k, 1); continue; }   // gone below hearing: let it go early
        if (v.n < v.an) v.env += v.ai; else v.env *= v.dec;
        if (v.gf !== 1) v.f *= v.gf;
        let f = v.f * wowF;
        if (v.fm) { v.mph += f * v.fm * dt; v.mph -= v.mph | 0; f += sine(v.mph) * v.idx; v.idx *= v.idec; }
        v.ph += f * dt; v.ph -= Math.floor(v.ph);
        const ph = v.ph; let x; if (v.type === 5) { v.ph2 += f * v.det * dt; v.ph2 -= Math.floor(v.ph2); x = (ph + v.ph2 - 1) * 0.55 + 0.35 * sine(ph); }
        else if (v.type === 6) { x = 2 * ph - 1; if (v.k > v.kmin) v.k *= v.kd; }
        else if (v.type === 4) { const p2 = 2 * ph, p3 = 3 * ph; x = (sine(ph) + 0.3 * sine(p2 - (p2 | 0)) + 0.1 * sine(p3 - (p3 | 0))) * 0.8; } else x = v.type === 0 ? sine(ph) : v.type === 1 ? 1 - 4 * Math.abs(ph - 0.5) : v.type === 2 ? (ph < 0.5 ? 0.8 : -0.8) : 2 * ph - 1;
        v.y += (x - v.y) * v.k; let s = v.y * v.env;
        if (v.ck > 1e-6) { const z = Math.random() * 2 - 1; s += (z - v.zp) * v.ck; v.zp = z; v.ck *= v.ckd; }   l += s * v.gl; r += s * v.gr; v.n++;   // the key's click, as hard as the press
      }
      // the drums
      for (let k = this.dv.length - 1; k >= 0; k--) {
        const D = this.dv[k], a = D.a * dt; let s2 = 0;
        if (D.kind === "k") { const f = 46 + 115 * Math.exp(-a / 0.035); D.ph += f * dt; D.ph -= Math.floor(D.ph); s2 = sine(D.ph) * Math.exp(-a / (0.24 * D.dr)) * 0.15 + (a < 0.003 ? (Math.random() * 2 - 1) * 0.06 * D.vel : 0); if (a > 0.9 * D.dr) { this.dv.splice(k, 1); continue; } l += s2 * D.vel; r += s2 * D.vel; }
        else { const nz = Math.random() * 2 - 1, hp = nz - D.x1; D.x1 = nz;
          if (D.kind === "s" || D.kind === "g") { D.ph += 185 * dt; D.ph -= Math.floor(D.ph); D.lp += (nz - D.lp) * 0.35; s2 = (D.lp - nz * 0.3) * Math.exp(-a / (0.12 * D.dr)) * 0.065 + sine(D.ph) * Math.exp(-a / 0.05) * 0.05; if (a > 0.5 * D.dr) { this.dv.splice(k, 1); continue; } l += s2 * D.vel * 1.1; r += s2 * D.vel * 0.9; }
          else { D.lp += (hp - D.lp) * 0.55; s2 = D.lp * Math.exp(-a / ((D.kind === "o" ? 0.12 : 0.028) * D.dr)) * 0.04; if (a > 0.4 * D.dr) { this.dv.splice(k, 1); continue; } l += s2 * D.vel * 0.8; r += s2 * D.vel * 1.2; } }
        D.a++;
      }
      // the multiband delay: low, middle and high bands, each echoing on its own beat-locked time (a beat, a dotted
      // eighth, an eighth-note triplet); the middle echo's loudness sweeps a resonant filter over the live middle band
      { const M = this.mb, x = (l + r) * 0.5, beat = BAR / 4, L = M.bl.length; M.lo += (x - M.lo) * 0.028; M.mi += (x - M.mi) * 0.3;
        const lo = M.lo, hi = x - M.mi, mid = M.mi - M.lo, rd = (buf, sec) => buf[(M.w - Math.min(L - 1, Math.round(sec * sampleRate)) + L) % L];
        const yl = rd(M.bl, beat), ym = rd(M.bm, beat * 0.75), yh = rd(M.bh, beat / 3);
        M.bl[M.w] = lo * 0.5 + yl * 0.25; M.bm[M.w] = mid + ym * 0.42; M.bh[M.w] = hi + yh * 0.38; M.w = (M.w + 1) % L;
        M.env += (Math.abs(ym) - M.env) * 0.0015; const fc = 350 + 2600 * Math.min(1, M.env * 14), F = 2 * Math.sin(Math.PI * Math.min(fc, sampleRate / 6) / sampleRate);
        M.sl += F * M.sb; const shp = mid - M.sl - 0.35 * M.sb; M.sb += F * shp;
        l += ym * 0.2 + yl * 0.12 + M.sb * 0.22; r += yh * 0.22 + yl * 0.12 + M.sb * 0.22; }
      // the Reese, the constant
      rz.g += ((this.on ? 1 : 0) - rz.g) * 0.0002; const now = t0 + i * dt;
      while (rz.rq.length && rz.rq[0].t <= now) { const e = rz.rq.shift(); rz.ft = e.f; rz.glk = e.gl; }
      if (rz.g > 1e-4) {
        rz.f += (rz.ft - rz.f) * (rz.glk || 0.002); rz.lph += dt / (BAR * 2); rz.lph -= rz.lph | 0; rz.fph += dt / (BAR * (S.cx > 0.6 ? 1 : 2)); rz.fph -= rz.fph | 0;
        const det = (0.002 + 0.009 * S.div) * (0.55 + 0.45 * sine(rz.lph));   // the detune breathes over two bars: the beating slows and quickens
        rz.p1 += rz.f * (1 - det) * dt; rz.p1 -= rz.p1 | 0; rz.p2 += rz.f * (1 + det) * dt; rz.p2 -= rz.p2 | 0; rz.p3 += rz.f * 0.5 * dt; rz.p3 -= rz.p3 | 0;
        const x = (2 * rz.p1 - 1) + (2 * rz.p2 - 1), fc = rz.base * (1 - 0.35 * S.stuck) * (1 + (0.8 + 2.2 * S.cx) * (0.5 - 0.5 * Math.cos(2 * Math.PI * rz.fph))), F = 2 * Math.sin(Math.PI * Math.min(fc, sr / 7) / sr);
        rz.low += F * rz.band; const hi = x - rz.low - 0.45 * rz.band; rz.band += F * hi;
        rz.duck += (1 - rz.duck) * (1 - Math.exp(-dt / (BAR / 10)));
        const out = (Math.tanh(rz.low * 1.6) * 0.04 + sine(rz.p3) * 0.022) * rz.g * rz.duck; l += out * (1 + 0.15 * (2 * rz.p1 - 1)); r += out * (1 + 0.15 * (2 * rz.p2 - 1));
      }
      dr.g += ((this.on ? 0.006 : 0) - dr.g) * 0.0002; let dsum = 0;
      // mains against mains-plus-the-beat: their sum swells and fades at exactly the tempo, peaking on the downbeat
      if (dr.pend && now >= dr.pend.at) { dr.secT = dr.pend.at; dr.mainsF = dr.pend.F; dr.pend = null; }
      if (dr.g > 1e-5) { const tt = now - dr.secT, p1 = 50 * tt, p2 = dr.mainsF * tt, m = (sine(p1 - Math.floor(p1)) + sine(p2 - Math.floor(p2))) * dr.g * 0.6; l += m; r += m; }
      // reverb on the sum
      rv.wet += (rv.wetT - rv.wet) * 0.00005; const inp = (l + r) * 0.5 * 0.2; let wl = 0, wr = 0;
      for (const c of rv.cl) { const o = c.b[c.i]; c.f = o * 0.8 + c.f * 0.2; c.b[c.i] = inp + c.f * 0.84; c.i = (c.i + 1) % c.b.length; wl += o; }
      for (const c of rv.cr) { const o = c.b[c.i]; c.f = o * 0.8 + c.f * 0.2; c.b[c.i] = inp + c.f * 0.84; c.i = (c.i + 1) % c.b.length; wr += o; }
      for (const a of rv.al) { const o = a.b[a.i]; a.b[a.i] = wl + o * 0.5; a.i = (a.i + 1) % a.b.length; wl = o - wl; }
      for (const a of rv.ar) { const o = a.b[a.i]; a.b[a.i] = wr + o * 0.5; a.i = (a.i + 1) % a.b.length; wr = o - wr; }
      l = (l + wl * rv.wet) * 1.7 * this.master; r = (r + wr * rv.wet) * 1.7 * this.master;
      // lofi: a dark master (about 7 kHz) and vinyl crackle
      lo.l += (l - lo.l) * 0.6; lo.r += (r - lo.r) * 0.6; l = lo.l; r = lo.r;
      if (this.master > 0.01) { if (Math.random() < 3 / sr) lo.ck = (Math.random() * 0.5 + 0.5) * 0.05; if (lo.ck > 1e-4) { const c = lo.ck * (Math.random() * 2 - 1); l += c * this.master; r += c * this.master * 0.8; lo.ck *= 0.93; } }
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

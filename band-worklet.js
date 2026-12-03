// Hexfield's band, on the audio thread. The composition (a band on a torus: keys, calls and answers, each layer's own
// line) and the synthesis both run here, so the page being busy (a fast sim, many particles) or hidden (screen off,
// another tab, where timers slow to a crawl) can't make it stumble. The page only sends what the field does: plucks
// when a layer draws, discoveries, bans and rule changes, and which voices the picture has covered.
// The sound: every instrument cycles through families of sounds that evolve live (see the sound section below), each
// bus through its own evolving effects chain; tape wow and flutter, vinyl crackle and a dark master over it all. The
// Reese is one of the bass's families: it plays the bass line gliding, its detune breathing and its filter sweeping.
// What the field is doing steers it: how complex it is, how alive, how stuck.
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
const PR = [3, 7, 14, 28, 56], PW = [0.08, 0.1, 0.12, 0.14, 0.1];   // the press LFOs: cycles per seven-bar turn of the global clock, and depth
// the layers' levels and lengths (their sounds are the layer roles' families)
const TIMBRE = [{ d: 1.1, g: 0.07 }, { d: 0.9, g: 0.07 }, { d: 0.9, g: 0.06 }, { d: 0.9, g: 0.05 }];
const CHORD = [[0], [0, 4], [0, 2], [0, 2, 4], [0, 1, 4], [0, 2, 4, 6], [0, 3, 5], [-3, 0], [-3, -1]];
const SETS = { major: [0, 2, 4, 5, 7, 9, 11], harm: [0, 2, 3, 5, 7, 8, 11], mel: [0, 2, 3, 5, 7, 9, 11] };
const KEYN = { major: "major", harm: "harmonic minor", mel: "melodic minor" };
const NAMES = { major: ["ionian", "dorian", "phrygian", "lydian", "mixolydian", "aeolian", "locrian"],
  harm: ["harmonic minor", "locrian ♮6", "ionian ♯5", "dorian ♯4", "phrygian dominant", "lydian ♯2", "ultralocrian"],
  mel: ["melodic minor", "dorian ♭2", "lydian augmented", "lydian dominant", "mixolydian ♭6", "locrian ♮2", "altered"] };
const NOTE = ["A", "A♯", "B", "C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯"];
const PLAN = [["major", 3, 5], ["harm", 0, 0], ["major", 3, 0], ["major", 8, 0], ["major", 10, 0], ["mel", 0, 0], ["major", 0, 0]];
const CALLS = [0, 3, 5, 4];
// ----- invented scales. The octave's twelve semitones are cut into seven steps of one, two or three semitones, with no
// two semitones side by side (round the octave too) and a perfect fifth above the home note. That gives the seven
// diatonic modes, the modes of melodic minor, harmonic minor and harmonic major, and others with no common name; each
// song picks one, and the ones without a name are named by their steps (2·1·3·1·2·1·2).
const SCALES7 = (() => { const out = [], seen = new Set();
  const rec = st => { if (st.length === 7) { if (st.reduce((a, x) => a + x, 0) !== 12) return; for (let i = 0; i < 7; i++) if (st[i] === 1 && st[(i + 1) % 7] === 1) return;
      const S = [0]; for (let i = 0; i < 6; i++) S.push(S[i] + st[i]); if (!S.includes(7)) return; const k = S.join(","); if (!seen.has(k)) { seen.add(k); out.push(S); } return; }
    for (const x of [1, 2, 3]) rec(st.concat(x)); };
  rec([]); return out; })();
const SCALE_NAME = (() => { const m = {}; for (const [set, S] of Object.entries(SETS)) for (let r = 0; r < 7; r++) { const R = S.map((_, i) => (S[(i + r) % 7] - S[r] + 12) % 12); m[R.join(",")] = NAMES[set][r]; } const HM = [0, 2, 4, 5, 7, 8, 11], HMN = ["harmonic major", "dorian ♭5", "phrygian ♭4", "lydian ♭3", "mixolydian ♭2", "lydian augmented ♯2", "locrian ♭♭7"];
  for (let r = 0; r < 7; r++) m[HM.map((_, i) => (HM[(i + r) % 7] - HM[r] + 12) % 12).join(",")] = HMN[r]; return m; })();
const stepsOf = S => S.map((x, i) => ((S[(i + 1) % 7] - x) + 12) % 12).join("·");
const scaleName = S => SCALE_NAME[S.join(",")] || `invented ${stepsOf(S)}`;
// the name of each mode (rotation) of a scale
const modeNames = S => S.map((_, r) => { const R = S.map((__, i) => (S[(i + r) % 7] - S[r] + 12) % 12); return SCALE_NAME[R.join(",")] || `${scaleName(S)}, mode ${r + 1}`; });
// a song's shape: which part each eight-bar section is
const SONG_FORMS = [
  ["intro", "groove", "verse", "build", "full", "break", "build", "full", "outro"],
  ["intro", "verse", "groove", "build", "full", "verse", "build", "full", "full", "outro"],
  ["intro", "groove", "verse", "break", "verse", "build", "full", "outro"],
  ["intro", "groove", "build", "full", "break", "verse", "build", "full", "outro"],
];
// the parts whose melodies keep to the song's pentatonic (its scale with two notes taken out), and the register the
// lead sings in for each part (low in the calm parts, an octave up in the loud ones)
const PENT_PARTS = new Set(["intro", "groove", "break", "outro"]), LEAD_REG = { intro: 12, groove: 12, verse: 12, build: 19, full: 24, break: 12, outro: 12 };
const snapTo = (n, P) => { for (const o of [0, -1, 1, -2, 2]) if (P.has(pcOf(n + o))) return n + o; return n; };
// ----- the song's form: each eight-bar section is a part, and the parts follow each other like a song's do, so the band
// breathes instead of everyone playing every bar. Each part sets how much of each instrument plays: lead, keys, arp
// (a share of the gears' pegs), bass, and drums (0 none, 1 kick and hats, 2 the pattern, 3 the pattern and open hats).
// How the song goes on is up to the field: a busy, changing field pushes it up to builds and drops, a stuck one lets it
// settle into grooves and breaks.
const FORM = {
  intro: { lead: 0, keys: 0.8, arp: 0.5, bass: 0, dr: 0, next: ["groove"] },
  groove: { lead: 0.55, keys: 0.9, arp: 0.8, bass: 1, dr: 1, next: ["build", "verse"] },
  verse: { lead: 1, keys: 1, arp: 0.9, bass: 1, dr: 2, next: ["build", "groove"] },
  build: { lead: 1, keys: 0.9, arp: 1.2, bass: 1, dr: 2, next: ["full"] },
  full: { lead: 1, keys: 1, arp: 1.3, bass: 1, dr: 3, next: ["verse", "break"] },
  break: { lead: 0.6, keys: 1.1, arp: 0.35, bass: 0, dr: 0, next: ["build", "groove"] },
  outro: { lead: 0.6, keys: 0.9, arp: 0.4, bass: 1, dr: 1, next: ["intro"] },
};
// big chords: 6 to 10 notes, spread wide. Each ladder lists scale steps above the chord's root, lowest first; a chord of
// n notes takes the first n. Thirds: root, fifth, third, seventh, ninth, fifth, thirteenth, root, third, eleventh (the
// eleventh comes last because it rubs against the third). Fourths: the same seven tones stacked by fourths, for builds
const LADDERS = [[0, 4, 9, 13, 15, 18, 19, 21, 23, 24], [0, 3, 7, 10, 13, 16, 18, 21, 24, 26], [0, 4, 7, 9, 13, 15, 18, 20, 22, 25]];
// the chord's name, from its own stacked thirds in this scale: quality from the third, fifth and seventh, the top
// extension from how many notes it has (6: the ninth, 7 or more: the thirteenth, 10: the eleventh too)
function chordName(K, d, n) {
  const r = tonic(K, d), iv = k => (((semi(K, d, k) - semi(K, d, 0)) % 12) + 12) % 12, q3 = iv(2), q5 = iv(4), q7 = iv(6), ext = n >= 7 ? "13" : "9";
  let nm;
  if (q3 === 4 && q5 === 7) nm = q7 === 11 ? "maj" + ext : q7 === 10 ? ext : "6/9";
  else if (q3 === 3 && q5 === 7) nm = q7 === 10 ? "m" + ext : q7 === 11 ? "m(maj" + ext + ")" : "m6/9";
  else if (q3 === 3 && q5 === 6) nm = q7 === 10 ? "ø" + ext : "°" + ext;
  else if (q3 === 4 && q5 === 8) nm = "+" + (q7 === 11 ? "maj" : "") + ext;
  else if (q5 === 7 && (q3 === 2 || q3 === 5)) nm = (q7 === 11 ? "maj" : "") + ext + "sus" + (q3 === 2 ? "2" : "4");
  else nm = `(${[q3, q5, q7].join("·")})`;   // an invented scale's chord that has no usual name: its intervals in semitones
  return NOTE[r] + nm + (n >= 10 ? "(11)" : "");
}
const CHORD_N = { intro: 6, groove: 7, verse: 8, build: 9, full: 10, break: 6, outro: 6 };
// how the chord is struck: positions in sixteenths, and which notes ("a" all, "t" the top half, "l" the bottom half)
const STRIKES = [[[0, "a"], [10, "t"]], [[0, "a"], [6, "t"], [12, "t"]], [[0, "a"], [8, "a"]], [[0, "a"], [3, "t"], [11, "l"]]];
// the pedals, per part: the sustain pedal holds every note of the chord until the chord changes and then lifts (the
// notes are damped, not cut); the mute pedal lays felt on the strings: short, dark, dry notes
const PEDAL = { intro: "sustain", groove: "mute", verse: "mute", build: "off", full: "sustain", break: "sustain", outro: "sustain" };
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
const modeName = (K, d) => `${NOTE[tonic(K, d)]} ${K.nm[((d % 7) + 7) % 7]}`;
const mulberry32 = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const MAXV = 56;
// the load governor's steps: voices, effects across the buses, and whether the sound evolves (a phone that can't keep up
// gets fewer of each rather than dropouts)
const LITE_V = [56, 36, 24, 16], LITE_FX = [8, 5, 3, 0], LITE_EVO = [1, 1, 0, 0];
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
// ----- the gears: a gear train under the band. The master has 5040 teeth (7!) and turns once every 7 bars, 720 teeth
// a bar, so every usual cut of the bar (halves, thirds, quarters, fifths, sixths, eighths, ninths, tenths, twelfths,
// sixteenths) lands on a tooth. A gear meshed with it whose teeth divide 5040 turns a whole number of times every 7
// bars: 240 is three a bar, 144 five a bar, 1008 five every seven bars, 560 nine every seven. One gear has 137 teeth:
// 137 is prime, so its pegs never sit still against the beat (a dotted eighth that slips two teeth a turn) and the
// whole train comes back to where it started only after 137 turns of the master: 959 bars. Pegs on the teeth play
// notes as they pass the mesh. The master's pegs are the arpeggio's rhythm, seven bars of it; the others play the
// gears' own voice. How alive and how complex the field is engages and disengages the gears like clutches.
const MASTER = 5040, PERBAR = 720, DRIFT = 137, WHEELS = [240, 144, 560, 1008, 630, 840, 360];
function cutGears(seed) {
  const r = mulberry32((seed * 2246822519 + 7) >>> 0), pegs = [];
  for (let j = 0; j < 7; j++) { const k = 5 + ((r() * 6) | 0), rot = (r() * 16) | 0;
    for (let i = 0; i < 16; i++) if ((((i + rot) % 16) * k) % 16 < k) { const at = j * PERBAR + i * 45; if (!pegs.some(p => p.at === at)) pegs.push({ at, h: i % 4 === 0 ? 0 : r() }); } }
  pegs.sort((a, b) => a.at - b.at);
  const wt = WHEELS[(r() * WHEELS.length) | 0], wn = 1 + ((r() * 3) | 0), wheel = Array.from({ length: wn }, (_, i) => Math.round(i * wt / wn));
  const drift = [0];
  return [{ T: MASTER, pegs: pegs.map(p => p.at), h: pegs.map(p => p.h), name: "master" }, { T: wt, pegs: wheel, name: "wheel" }, { T: DRIFT, pegs: drift, name: "drift" }];
}
// the ticks in [p0, p0 + len) where a peg of a gear with T teeth passes the mesh
function pegHits(T, pegs, p0, len, out) { for (let q = 0; q < pegs.length; q++) { let p = p0 + ((((pegs[q] - p0) % T) + T) % T); for (; p < p0 + len; p += T) out.push([p, q]); } return out; }
const ARP = [(k, n) => k, (k, n) => n - 1 - k, (k, n) => { const m = Math.max(1, 2 * n - 2); const x = k % m; return x < n ? x : m - x; },
  (k, n) => (k % 2 ? n - 1 - (k >> 1) : k >> 1), (k, n, r, w) => w + (r() < 0.5 ? -1 : 1)];
// a sine table, read with linear interpolation: far cheaper than Math.sin per voice per sample
const SN = 4096, SIN = new Float32Array(SN + 1); for (let i = 0; i <= SN; i++) SIN[i] = Math.sin(2 * Math.PI * i / SN);
const sine = ph => { const x = ph * SN, i = x | 0; return SIN[i] + (SIN[i + 1] - SIN[i]) * (x - i); };
// the plain shapes, for a note's two detuned fundamentals (the middle one is drawn inline, as before)
const wave = (ty, ph) => { if (ty === 0) return sine(ph); if (ty === 1) return 1 - 4 * Math.abs(ph - 0.5); if (ty === 2) return ph < 0.5 ? 0.8 : -0.8;
  if (ty === 4) { const p2 = 2 * ph, p3 = 3 * ph; return (sine(ph) + 0.3 * sine(p2 - (p2 | 0)) + 0.1 * sine(p3 - (p3 | 0))) * 0.8; } return 2 * ph - 1; };
// ===================== the sound: every instrument a genome, in families, evolving live =====================
// Each instrument (a role) plays one family at a time (soft keys, organ, pad, pluck, sub bass, Reese and so on) and moves
// on to another every 16 to 22 bars, the least recently heard first, so nothing (the Reese included) is there all the
// time. Inside a family the sound evolves: a genome of 16 harmonic amplitudes, two free (inharmonic) partials, an
// envelope, a filter (with how fast it closes), detune and a click. Every half bar one instrument tries eight variants,
// scored against the notes that actually sounded with it over the last few seconds:
//   roughness: how much two whole tones, each with many partials, beat against each other (Sethares' sum of
//     Plomp-Levelt curves over every pair of partials, weighted by the quieter of each pair): lower is better;
//   staying in its family's character: its brightness (the amplitude-weighted harmonic number) and how its energy
//     spreads over its partials, near the family's own, brighter when the field is complex;
//   standing apart: unlike the other instruments' spectra, so each is heard as its own stream.
// The best replaces the current sound only if it beats it, and it's applied to new notes only, so nothing jumps.
// The scoring is spread over the audio blocks, one variant a block, so it never holds up the sound.
// Effects chains evolve by listening: each bus (lead, keys, arp, layers, drums, bass) has up to three effects. Every two
// bars one bus tries a change (a nudged setting, an effect added, removed, or its level) for two bars, and keeps it if
// the measured result scores better: its share of the loudness near its target, little overlap with the other buses in
// low, middle and high (masking), not squashed, and as much motion (chorus, phaser, sweeps, echoes) and lofi (crush,
// drive) as the field asks for. Otherwise it goes back. The drums' kit (how the kick, snare and hats are made) evolves
// the same way, in its own families. The best sounds, chains and kits go to the shared pool, so every band learns them.
const NH = 16, TL = 2048;
const ROLES = ["lead", "keys", "arp", "layer0", "layer1", "layer2", "layer3", "tick", "bass", "gears"];
const R_LEAD = 0, R_KEYS = 1, R_ARP = 2, R_TICK = 7, R_BASS = 8, R_GEARS = 9;
const ROLE_BUS = [0, 1, 2, 3, 3, 3, 3, 3, 5, 2];
const roleName = r => ROLES[r].replace(/layer(\d)/, (m, d) => "layer " + (+d + 1));
const BUSES = ["lead", "keys", "arp", "layers", "drums", "bass"];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const H = f => Array.from({ length: NH }, (_, i) => +f(i + 1).toFixed(4));
const odd = k => (k % 2 ? 1 / k : 0);
// the families: a starting genome each (h harmonics, i free partials [ratio, amp], a attack, dm decay multiplier, lp filter
// as a multiple of the note's frequency, cl how fast the filter closes, det detune, hit click)
const FAM = {
  "soft keys": { h: H(k => Math.exp(-(k - 1) * 1.1)), a: 0.006, dm: 1, lp: 6, cl: 0, det: 0, hit: 0.5 },
  "saw lead": { h: H(k => 1 / k), a: 0.008, dm: 1.1, lp: 5, cl: 0, det: 0.004, hit: 0.3 },
  "hollow": { h: H(odd), a: 0.01, dm: 1, lp: 7, cl: 0, det: 0, hit: 0.3 },
  "flute": { h: H(k => [1, 0.22, 0.07, 0.03][k - 1] || 0), a: 0.06, dm: 1.3, lp: 6, cl: 0, det: 0.001, hit: 0.15 },
  "sine blip": { h: H(k => (k === 1 ? 1 : k === 2 ? 0.15 : 0)), a: 0.003, dm: 0.6, lp: 8, cl: 0, det: 0, hit: 0.4 },
  "lofi EP": { h: H(k => (k === 1 ? 1 : 0.5 / Math.pow(k, 1.25))), a: 0.012, dm: 1.2, lp: 5, cl: 0.25, det: 0.005, hit: 0.4 },
  "organ": { h: H(k => ({ 1: 1, 2: 0.8, 3: 0.5, 4: 0.55, 6: 0.3, 8: 0.35 })[k] || 0), a: 0.01, dm: 2.2, lp: 12, cl: 0, det: 0.002, hit: 0.7 },
  "pad": { h: H(k => 1 / k), a: 0.35, dm: 2.2, lp: 2.6, cl: 0, det: 0.008, hit: 0 },
  "muted piano": { h: H(k => Math.exp(-(k - 1) * 0.15) / k), a: 0.003, dm: 0.6, lp: 9, cl: 0.06, det: 0.001, hit: 0.6 },
  "pluck": { h: H(k => 1 / k), a: 0.003, dm: 1, lp: 8, cl: 0.035, det: 0, hit: 0.8 },
  "square pluck": { h: H(odd), a: 0.002, dm: 0.8, lp: 10, cl: 0.05, det: 0, hit: 0.7 },
  "wood": { h: H(k => ({ 1: 1, 4: 0.25, 9: 0.05 })[k] || 0), a: 0.002, dm: 0.45, lp: 9, cl: 0, det: 0, hit: 0.6 },
  "sub": { h: H(k => (k === 1 ? 1 : k === 2 ? 0.2 : 0)), a: 0.01, dm: 1.2, lp: 4, cl: 0, det: 0, hit: 0.2 },
  "pluck bass": { h: H(k => 1 / k), a: 0.003, dm: 0.9, lp: 6, cl: 0.08, det: 0, hit: 0.6 },
  "mono square": { h: H(odd), a: 0.005, dm: 1, lp: 3.5, cl: 0.12, det: 0, hit: 0.4 },
  "round bass": { h: H(k => (k % 2 ? 1 / (k * k) : 0)), a: 0.006, dm: 1.1, lp: 5, cl: 0, det: 0, hit: 0.3 },
  "reese": { h: H(k => 1 / k), a: 0.01, dm: 1, lp: 4, cl: 0, det: 0.006, hit: 0, reese: true },
  // the warm ones, skin on skin: soft tops, slower attacks, a breath of filtered noise under the tone (br)
  "felt": { h: H(k => Math.exp(-(k - 1) * 0.9) / k), a: 0.012, dm: 1.1, lp: 3.5, cl: 0.02, det: 0.002, hit: 0.25, br: 0.04 },
  "breath reed": { h: H(k => 1 / Math.pow(k, 1.6)), a: 0.05, dm: 1.2, lp: 3, cl: 0, det: 0.003, hit: 0.05, br: 0.12 },
  "skin": { h: H(k => (k === 1 ? 1 : k === 2 ? 0.12 : 0)), i: [[1.59, 0.45], [2.14, 0.25]], a: 0.002, dm: 0.4, lp: 3, cl: 0.04, det: 0, hit: 0.35, br: 0.18 },
  "hum": { h: H(k => [1, 0.6, 0.35, 0.4, 0.15, 0.08][k - 1] || 0), a: 0.04, dm: 1.2, lp: 3.2, cl: 0, det: 0.003, hit: 0.05, br: 0.08 },
  "warm bass": { h: H(k => 1 / (k * k)), a: 0.008, dm: 1.1, lp: 2.5, cl: 0.03, det: 0, hit: 0.15, br: 0.03 },
};
for (const k in FAM) FAM[k].i = FAM[k].i || [[3, 0], [5, 0]];
const ROLE_FAMS = [   // the square, blip, hollow, organ and saw sounds are retired: too cartoon-bright
  ["soft keys", "hum", "breath reed", "flute", "felt"],
  ["lofi EP", "felt", "pad", "muted piano"],
  ["pluck", "skin", "wood", "felt", "muted piano"],
  ["soft keys", "pluck", "lofi EP", "breath reed", "flute", "wood"],
  ["pluck", "lofi EP", "breath reed", "flute", "wood", "soft keys"],
  ["lofi EP", "breath reed", "flute", "wood", "soft keys", "pluck"],
  ["breath reed", "flute", "wood", "soft keys", "pluck", "lofi EP"],
  ["wood", "skin", "felt"],
  ["sub", "reese", "pluck bass", "warm bass", "round bass"],
  ["wood", "pluck", "soft keys", "felt", "skin"],
];
// a genome from anywhere (the pool is written by everyone) is made safe before it's used
function patchSafe(g, fam) {
  const F = FAM[fam] || FAM["soft keys"], n = (x, a, b, d) => (typeof x === "number" && isFinite(x) ? clamp(x, a, b) : d);
  const h = Array.from({ length: NH }, (_, i) => n(g && g.h && g.h[i], 0, 1, F.h[i])); h[0] = Math.max(h[0], 0.3, 0.6 * Math.max(...h.slice(1)));   // the fundamental stays near the loudest, so the pitch stays the note
  const i = [0, 1].map(j => [n(g && g.i && g.i[j] && g.i[j][0], 0.5, 9, F.i[j][0]), n(g && g.i && g.i[j] && g.i[j][1], 0, 0.35, 0)]);
  return { h, i, a: n(g && g.a, 0.001, 0.6, F.a), dm: n(g && g.dm, 0.25, 3, F.dm), lp: n(g && g.lp, 1.2, 24, F.lp), cl: n(g && g.cl, 0, 0.4, F.cl), det: n(g && g.det, 0, 0.012, F.det), hit: n(g && g.hit, 0, 1, F.hit) };
}
// the genome as wavetables: four of them, with 16, 8, 4 and 2 harmonics, so high notes don't alias
function tables(g) {
  const mips = [], SNm = SN - 1;
  for (let m = 0; m < 4; m++) { const nh = NH >> m, tb = new Float32Array(TL + 1); let mx = 1e-9;
    for (let i = 0; i < TL; i++) { let s = 0; for (let k = 1; k <= nh; k++) { const a = g.h[k - 1]; if (a > 0.003) s += a * SIN[(2 * k * i) & SNm]; } tb[i] = s; if (Math.abs(s) > mx) mx = Math.abs(s); }
    for (let i = 0; i < TL; i++) tb[i] /= mx; tb[TL] = tb[0]; mips.push(tb); }
  let sum = 0; for (const a of g.h) sum += a; return { mips, ia: g.i.map(([r, a]) => [r, a / Math.max(0.3, sum) * 1.6]) };
}
// a genome's spectrum at a pitch: its partials after the filter, amplitudes summing to 1
function spectrum(g, f, out) {
  const fc = clamp(g.lp * f, 150, 14000), ny = sampleRate * 0.45; let n = 0, tot = 0;
  for (let k = 1; k <= NH; k++) { const fr = k * f; if (fr > ny) break; const a = g.h[k - 1] / Math.sqrt(1 + (fr / fc) * (fr / fc)); if (a < 0.008) continue; out.f[n] = fr; out.a[n] = a; tot += a; n++; }
  for (const [r, a0] of g.i) { if (a0 < 0.008) continue; const fr = r * f; if (fr > ny) continue; const a = a0 / Math.sqrt(1 + (fr / fc) * (fr / fc)); out.f[n] = fr; out.a[n] = a; tot += a; n++; }
  for (let i = 0; i < n; i++) out.a[i] /= tot || 1; out.n = n; return out;
}
const specBuf = () => ({ f: new Float64Array(NH + 2), a: new Float64Array(NH + 2), n: 0 });
// roughness between two whole tones (Sethares, after Plomp and Levelt)
function roughness(A, B) {
  let d = 0;
  for (let i = 0; i < A.n; i++) { const fi = A.f[i], ai = A.a[i];
    for (let j = 0; j < B.n; j++) { const fj = B.f[j], fm = fi < fj ? fi : fj, x = 0.24 / (0.0207 * fm + 18.96) * Math.abs(fi - fj); if (x > 1.8) continue;
      d += (ai < B.a[j] ? ai : B.a[j]) * (Math.exp(-3.51 * x) - Math.exp(-5.75 * x)); } }
  return d;
}
// brightness (amplitude-weighted harmonic number) and spread (normalised entropy) of a spectrum at pitch f
function shape(S, f) { let c = 0, e = 0; for (let i = 0; i < S.n; i++) { c += S.f[i] / f * S.a[i]; e -= S.a[i] * Math.log(S.a[i] + 1e-9); } return [c, S.n > 1 ? e / Math.log(S.n) : 0]; }
function gauss(r) { return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); }
function mutatePatch(g, r, step) {
  const m = { h: g.h.slice(), i: g.i.map(x => x.slice()), a: g.a, dm: g.dm, lp: g.lp, cl: g.cl, det: g.det, hit: g.hit };
  for (let k = 0; k < NH; k++) { if (r() < 0.3) m.h[k] = clamp((m.h[k] + 0.01) * Math.exp(gauss(r) * 0.45 * step) - 0.01, 0, 1); if (r() < 0.03 * step) m.h[k] = m.h[k] > 0.02 ? 0 : 0.05 + 0.25 * r(); }
  m.h[0] = Math.max(0.3, m.h[0], 0.6 * Math.max(...m.h.slice(1)));
  for (const p of m.i) { if (r() < 0.25) p[0] = clamp(p[0] + gauss(r) * 0.35 * step, 0.5, 9); if (r() < 0.2) p[1] = clamp(p[1] + gauss(r) * 0.06 * step, 0, 0.35); }
  if (r() < 0.3) m.a = clamp(m.a * Math.exp(gauss(r) * 0.3 * step), 0.001, 0.6); if (r() < 0.3) m.dm = clamp(m.dm * Math.exp(gauss(r) * 0.2 * step), 0.25, 3);
  if (r() < 0.4) m.lp = clamp(m.lp * Math.exp(gauss(r) * 0.25 * step), 1.2, 24); if (r() < 0.25) m.cl = clamp(m.cl + gauss(r) * 0.02 * step, 0, 0.4);
  if (r() < 0.2) m.det = clamp(m.det + gauss(r) * 0.0015 * step, 0, 0.012); if (r() < 0.2) m.hit = clamp(m.hit + gauss(r) * 0.12 * step, 0, 1);
  return m;
}
// no bells: a variant can't put more into a harmonic than its family's spectral slope allows there (a little over,
// and the gaps between can fill), and it can't grow inharmonic partials its family doesn't have
function envClamp(m, B) {
  for (let k = 1; k < NH; k++) { const e = Math.max(B.h[k] * 1.8, 0.5 * (B.h[k - 1] + (B.h[k + 1] || 0))) + 0.02 / k; m.h[k] = clamp(m.h[k], B.h[k] * 0.3, e); }   // within a family: each harmonic between 30% and 180% of the family's
  m.h[0] = Math.max(0.3, m.h[0], Math.max(...m.h.slice(1)));   // the fundamental the loudest: the pitch is the note
  m.i.forEach((p, j) => { p[1] = Math.min(p[1], B.i[j][1] * 1.5 + 0.03); });
  return m;
}
// ----- the drum kits, in families; the kick always lands on the key's root
const KITS = {
  "dusty": { kf0: 115, kpd: 0.035, kad: 0.24, kcl: 0.06, sf: 185, snz: 0.35, sd: 0.12, sb: 0.05, hd: 0.028, hbr: 0.55 },
  "punchy": { kf0: 160, kpd: 0.025, kad: 0.17, kcl: 0.1, sf: 205, snz: 0.7, sd: 0.1, sb: 0.06, hd: 0.02, hbr: 0.9 },
  "boom": { kf0: 90, kpd: 0.06, kad: 0.55, kcl: 0.03, sf: 170, snz: 0.3, sd: 0.15, sb: 0.04, hd: 0.035, hbr: 0.4 },
  "brushes": { kf0: 100, kpd: 0.04, kad: 0.14, kcl: 0.02, sf: 225, snz: 0.15, sd: 0.22, sb: 0.02, hd: 0.06, hbr: 0.3 },
};
const KIT_RANGE = { kf0: [70, 220], kpd: [0.012, 0.09], kad: [0.08, 0.7], kcl: [0, 0.15], sf: [140, 260], snz: [0.08, 0.9], sd: [0.06, 0.3], sb: [0, 0.09], hd: [0.012, 0.09], hbr: [0.2, 0.95] };
function kitSafe(g, fam) { const F = KITS[fam] || KITS.dusty, o = {}; for (const k in KIT_RANGE) { const x = g && g[k]; o[k] = typeof x === "number" && isFinite(x) ? clamp(x, ...KIT_RANGE[k]) : F[k]; } return o; }
// ----- effects: drive, crush, chorus, filter (with a two-bar sweep), echo (beat-locked, ping-pong), phaser, tremolo
// (beat-locked) and a comb tuned to the key's root, so its resonances sit on the harmony. Four settings each, 0 to 1
const FX = ["drive", "crush", "chorus", "filter", "echo", "phaser", "tremolo", "comb"];
const FX_DISC = [[], [0, 1], [], [0], [0], [], [0], [0]];
const BUS_FX = [[2, 3, 4, 5, 6, 0], [2, 3, 5, 6, 1, 0, 7], [4, 2, 3, 7, 1, 6], [5, 2, 4, 3, 7, 6], [1, 0, 3, 4], [0, 3, 1, 2]];
const FX_DELAYS = [0.5, 0.75, 1, 1.5, 2, 3], TREM_BEATS = [0.25, 0.5, 1, 2], COMB_MUL = [1, 2, 3, 4, 6, 8];
function fxState(t) {
  const n = Math.ceil(sampleRate * 2.2);
  switch (t) { case 1: return { c: 0, l: 0, r: 0 }; case 2: return { bl: new Float32Array(2048), br: new Float32Array(2048), i: 0, ph: 0 };
    case 3: return { l1: 0, b1: 0, l2: 0, b2: 0, ph: 0 }; case 4: return { bl: new Float32Array(n), br: new Float32Array(n), i: 0, fl: 0, fr: 0 };
    case 5: return { sl: new Float32Array(4), sr: new Float32Array(4), ph: 0, c: 0, a: 0, ol: 0, or: 0 }; case 6: return { ph: 0 }; case 7: return { bl: new Float32Array(2048), br: new Float32Array(2048), i: 0 }; default: return {}; }
}
function fxSlot(t, u, w) { const s = { t, u: u.slice(), us: u.slice(), w: w == null ? 0 : w, wT: 1, st: fxState(t), disc: FX_DISC[t] }; return s; }
function chainSafe(g, bus) {
  const ok = BUS_FX[bus], slots = []; if (g && Array.isArray(g.slots)) for (const s of g.slots.slice(0, 3)) { const t = s && s.t | 0; if (!ok.includes(t)) continue; const u = [0, 1, 2, 3].map(k => { const x = s.u && s.u[k]; return typeof x === "number" && isFinite(x) ? clamp(x, 0, 1) : 0.5; }); slots.push({ t, u }); }
  const gain = g && typeof g.gain === "number" && isFinite(g.gain) ? clamp(g.gain, 0.3, 2.5) : 1; return { slots, gain };
}
const NONE = [];
const FX_BUDGET = 8;   // effects across all six buses at once, so the chains can't eat a phone's CPU
const CHAIN0 = [
  { slots: [{ t: 2, u: [0.3, 0.45, 0.35, 0] }], gain: 1 },
  { slots: [{ t: 2, u: [0.25, 0.6, 0.5, 0] }, { t: 3, u: [0, 0.62, 0.15, 0.25] }], gain: 1 },
  { slots: [{ t: 4, u: [0.2, 0.35, 0.5, 0.45] }], gain: 1 },
  { slots: [{ t: 5, u: [0.3, 0.5, 0.3, 0.5] }], gain: 1 },
  { slots: [{ t: 1, u: [0.6, 0.2, 0, 0] }, { t: 0, u: [0.15, 0, 0, 0] }], gain: 1 },
  { slots: [{ t: 0, u: [0.2, 0, 0, 0] }], gain: 1 },
];
const BUS_SHARE = [0.2, 0.19, 0.15, 0.14, 0.18, 0.14];
// how much the chain moves (modulation) and how lofi it is, from its settings
function chainScores(C) { let mo = 0, lf = 0; for (const s of C.slots) { if (s.wT === 0) continue; const u = s.u;
  if (s.t === 2) mo += 0.6 * u[2] + 0.2 * u[1]; else if (s.t === 3) mo += 0.6 * u[3]; else if (s.t === 4) mo += 0.8 * u[3]; else if (s.t === 5) mo += 0.6 * u[3] * (0.5 + u[1]); else if (s.t === 6) mo += 0.7 * u[1];
  else if (s.t === 0) lf += 0.8 * u[0]; else if (s.t === 1) lf += 0.4 + 0.5 * (1 - u[0]); }
  return [mo, lf]; }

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
    // the effects chain after the mix: a phaser (six allpasses swept by an LFO, with feedback) into a granulator (grains
    // of the last two seconds, windowed and scattered), then the gated reverb. A listener sets their knobs: it hears the
    // band (or the room, through the mic) like a microphone in front of a speaker, finds its strongest rhythms, and
    // each rhythm drives a knob
    this.fxk = { phRate: 0.25, phDepth: 0.6, phFb: 0.35, phMix: 0.22, grSize: 0.09, grEvery: 0.125, grSpray: 0.4, grMix: 0.12, dFade: 3, dPitch: 0 };
    this.fxv = { ...this.fxk };
    this.ph = { lfo: 0, zl: new Float64Array(6), zr: new Float64Array(6), ol: 0, or: 0 };
    { const N = Math.round(2 * sampleRate); this.gr = { bl: new Float32Array(N), br: new Float32Array(N), w: 0, g: [], last: -1 }; }
    // the pitch delay: echoes of the lead (and a little of the arp), ping-ponging left and right. Its time is a division
    // of the global clock, its fade speed (how long the echoes take to die away) comes from the listener, and its
    // pitch shifts every repeat by the part's interval (none, an octave down, a fifth up, a fourth down), with a slow
    // wobble on the clock. Half the grains are cut from these echoes, at the delay's pitch
    { const N = Math.round(4 * sampleRate); this.pd = { bl: new Float32Array(N), br: new Float32Array(N), w: 0, phi: 0, dl: 0, dr: 0, D: 0.45, T: 3, fb: 0.4, ratio: 1, mix: 0.24 }; }
    this.leadHist = [];
    this.ear = { hop: Math.round(sampleRate / 100), k: 0, el: 0, eh: 0, lp: 0, lp2: 0, pl: 0, phh: 0, env: new Float32Array(600), w: 0, frames: 0, at: 0, rh: [], mic: false, said: false };
    this.gate = 1; this.div = { reverb: 7, gate: 28, swell: 1, phaser: 4, grains: 52, wow: 6, flutter: 71, delay: 20, pitch: 3 }; this.clk = null;
    const pr = mulberry32(77); this.mel = new Damper(12, (a, b) => 1 + (6 - circ(a, b)) * 0.35 + pr() * 0.4, 1.8); this.drum = new Damper(8, (a, b) => 1 + (b === 0 ? 1.5 : 0) + pr() * 0.3, 1.5); this.dvar = 0; this.lastMel = null;
    this.dv = [];
    // the Reese, the constant: its own oscillators and filter; the bass line is queued as glide targets
    this.rz = { f: fq(-12), ft: fq(-12), p1: 0, p2: 0, p3: 0, lph: 0, fph: 0, low: 0, band: 0, duck: 1, g: 0, gT: 0, base: 520, rq: [] };
    // what the field is doing, from the page: complexity, live structures, how different the layers are, how stuck, the
    // kind of structure most found
    this.sim = { cx: 0.5, live: 12, div: 0.6, stuck: 0, kind: 0, seen: false };
    this.wow = { a: 0, b: 0 }; this.lofi = { l: 0, r: 0, ck: 0 }; this.learnAt = 0;
    // the multiband delay: three bands, each echoing on its own beat-locked delay; the middle one's echo drives a resonant
    // filter over the live middle band, so the sound shapes its own formant
    const D = () => new Float32Array(Math.ceil(sampleRate * 2.2)); this.mb = { lo: 0, mi: 0, bl: D(), bm: D(), bh: D(), w: 0, env: 0, sl: 0, sb: 0 };
    this.initSound(); this.cap = []; this.lite = 0; this.ld = { ms: 0, blocks: 0, hot: 0, cool: 0 }; this.lv = new Float64Array(6); this.lvN = 0;
    this.port.onmessage = e => this.msg(e.data);
  }
  msg(d) {
    if (d.t === "on") this.on = d.v;
    else if (d.t === "seed") { if (d.h !== this.seed) this.reseed(d.h); }
    else if (d.t === "layers") this.layers = d.n;
    else if (d.t === "resume") this.resumeAt = Math.max(0, d.bar | 0);
    else if (d.t === "gate") this.gates[d.i] = d.v;
    else if (d.t === "level") this.levels[d.i] = d.v;
    else if (d.t === "jump") { if (this.st) this.st.fill = true; }   // the field found something: a fill, not a new section
    else if (d.t === "heat") { if (Array.isArray(d.h) && d.h.length === 12) { const first = !this.heat; this.heat = d.h.map(v => Math.max(0, Math.min(1, +v || 0))); if (first) { const hot = this.heat.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, i]) => NOTE[i]); this.say(`the memory's heat leans the band toward ${hot.join(", ")}`); } } }
    else if (d.t === "walk") { const pc = d.pc | 0; if (pc >= 0 && pc < 12) { const first = !this.walk; this.walk = { pc, at: currentTime }; if (first) this.say(`the field's motion walks the torus: the calls follow it (now on ${NOTE[pc]})`); } }
    else if (d.t === "play") { const ev = d.notes; if (!ev || ev.length < 6) return; let end = 0; for (let k = 0; k < ev.length; k += 6) end = Math.max(end, ev[k + 1] + ev[k + 3]);
      this.pb = { ev, i: 0, t0: currentTime + 0.35, end: end / 1000 }; this.q = []; this.rz.rq = []; this.say(`playing a shared song through this band's own sounds: ${String(d.title || "").slice(0, 80)}`); }
    else if (d.t === "stopplay") { if (this.pb) { this.pb = null; this.q = []; this.port.postMessage({ t: "played" }); } }
    else if (d.t === "mic") { this.ear.mic = !!d.on; this.say(d.on ? "the effects listen to the room now: the mic's rhythms set the phaser and the grains (the mic is only listened to, never played)" : "the effects listen to the band again"); }
    else if (d.t === "next") { if (this.st) { this.st.nextSong = true; } }
    else if (d.t === "room") this.rv.wetT = 0.25 + 0.17 * d.a;
    else if (d.t === "div") this.sim.div = d.v;
    else if (d.t === "sim") { Object.assign(this.sim, d.s, { seen: true }); this.mel.target = 1.3 + 1.1 * this.sim.cx; this.drum.target = 1.1 + 0.9 * this.sim.cx; }
    else if (d.t === "recall") { if (Array.isArray(d.pcs) && d.pcs.length <= 16) { (this.recall || (this.recall = {}))[d.n | 0] = d.pcs.filter(x => Array.isArray(x) && x[0] >= 0 && x[0] < 16 && x[1] >= 0 && x[1] < 12).map(x => [x[0] | 0, x[1] | 0]); for (const k in this.recall) if (+k < (d.n | 0) - 16) delete this.recall[k]; } }
    else if (d.t === "brain") { this.brain(d); this.soundsIn(d.sounds); }
    else if (d.t === "pluck") this.pluck(d);
    else if (d.t === "stat") this.stat(d);
  }
  // ----- notes: queued with their start time, started on the exact sample
  // how hard the key is pressed, 0.15 to 1: LFOs on the bar's subdivisions (two bars, a bar, a half, a beat, an eighth;
  // sampled on the grid each one alternates hard and soft at its own speed), their depths drifting over eight bars and
  // each layer offset from the others, so the accents breathe instead of repeating
  // ----- the global clock: every LFO in the band reads one phase, the seven-bar turn of the master gear (0 to 1), and
  // runs a whole number of cycles per turn. The reverb's breath runs 7 (once a bar), the gate 28 (once a beat), the
  // press accents 3, 7, 14, 28 and 56; the phaser, the grains, the tape's wow and flutter and the layers' swell get
  // counts 7 doesn't divide and no two share, so they drift through and across each other and all meet again on the
  // first beat of every seventh bar
  gclock(now) { const c = this.clk; if (!c) return 0; const g = (c.bar + (now - c.t) / BAR) / 7; return g - Math.floor(g); }
  pickDiv(m, used) { m = Math.max(1, Math.round(m)); while (m % 7 === 0 || used.has(m)) m++; used.add(m); return m; }
  tempoDivs() { const D = this.div, used = new Set([D.phaser, D.grains, D.swell, D.delay, D.pitch]); D.wow = this.pickDiv(0.55 * 7 * BAR, used); D.flutter = this.pickDiv(6.3 * 7 * BAR, used); }
  press(t, layer) {
    const st = this.st; if (!st) return 0.7;
    const G = this.gclock(t); let v = 0.62;
    for (let k = 0; k < 5; k++) v += PW[k] * (0.7 + 0.3 * Math.sin(2 * Math.PI * (G * this.div.swell + layer * 0.17 + k * 0.23))) * Math.cos(2 * Math.PI * G * PR[k] + layer * 0.35 * k);
    return Math.max(0.15, Math.min(1, v));
  }
  // the press shapes the note before its volume, all as ratios of the note's own lengths: soft comes in slower, darker,
  // shorter and quieter; hard comes in at once with a click, brighter, and rings on
  tone(t, f, o) {
    o = o || {}; const vel = o.vel != null ? o.vel : this.press(t, o.layer || 0);
    this.cap.length < 3000 && this.cap.push([o.role != null ? o.role : -1, t, f, o.d || 1, vel, o.lift || 0]);
    if (o.role === R_LEAD && (o.g || 0) > 0.05) { this.leadHist.push([t, 12 * Math.log2(f / BASE)]); if (this.leadHist.length > 24) this.leadHist.shift(); }
    // how surprising this note is after the last one in its part, read backwards through the melody's own transition
    // table (bits); the least surprising, most probable notes sit close and nearly in tune, the surprising ones spread
    let sp = 0.3; if (o.role != null && o.role !== R_TICK) { const pc = ((Math.round(12 * Math.log2(f / 420)) % 12) + 12) % 12, pr = this.lastPc[o.role];
      if (pr != null) { const T = this.mel.T, row = pr * 12; let tot = 0; for (let k = 0; k < 12; k++) tot += T[row + k]; sp = Math.max(0, Math.min(1, (-Math.log2(Math.max(1e-6, T[row + pc] / tot)) - 2) / 3.5)); }
      this.lastPc[o.role] = pc; }   // every note goes to the page too, for the song's MIDI
    // high notes: the filter follows the pitch less steeply above A 220 (so a high note isn't left wide open and fizzy),
    // they're a little quieter (the ear hears them as louder) and ring a little shorter, and their click is softer
    const hiF = f > 220 ? Math.pow(220 / f, 0.45) : 1, hiG = f > 600 ? Math.pow(600 / f, 0.35) : 1, hiD = f > 800 ? Math.pow(800 / f, 0.3) : 1, hiC = f > 500 ? 500 / f : 1;
    if (o.role != null) { const g = this.pat[o.role].g;
      this.q.push({ t, f, type: 7, role: o.role, a: Math.max(g.a, o.a || 0) * (0.6 + 3.4 * (1 - vel)), d: (o.d || 1) * g.dm * (0.55 + 1.1 * vel) * hiD, g: (o.g || 0.05) * (0.45 + 0.75 * vel) * hiG, lp: Math.min(9000, g.lp * f * hiF * (0.45 + 0.9 * vel) * (o.lpm || 1)), lift: o.lift || 0, sp, br: FAM[this.pat[o.role].fam].br || 0, glide: o.glide || 0, det: g.det, close: g.cl, pan: Math.max(-1, Math.min(1, o.pan || 0)), hit: vel * vel * g.hit * hiC });
      return; }
    this.q.push({ t, f, type: o.type || 0, a: (o.a || 0.004) * (0.6 + 3.4 * (1 - vel)), d: (o.d || 1) * (0.55 + 1.1 * vel) * hiD, g: (o.g || 0.05) * (0.45 + 0.75 * vel) * hiG, fm: o.fm || 0, fmi: o.fmi || 1.2, lp: Math.min(9000, (o.lp || 5000) * (0.45 + 0.9 * vel) * hiF), glide: o.glide || 0, det: o.det || 0, close: o.close || 0, pan: Math.max(-1, Math.min(1, o.pan || 0)), sp, hit: vel * vel * (o.hit != null ? o.hit : 1) * hiC });
  }
  // the shared habits arrive: each row of the global table is scaled to this band's own row and blended in, so what every
  // band has learnt nudges which choice counts as the most predictable here
  brain(d) { for (const [D, G] of [[this.mel, d.mel], [this.drum, d.drum]]) { if (!G || G.length !== D.T.length) continue; const n = D.n;
    for (let a = 0; a < n; a++) { let st = 0, sg = 0; for (let b = 0; b < n; b++) { st += D.T[a * n + b]; sg += G[a * n + b]; } if (sg <= 0) continue; for (let b = 0; b < n; b++) D.T[a * n + b] = 0.7 * D.T[a * n + b] + 0.3 * G[a * n + b] * st / sg; } } }
  drumAt(t, kind, vel) { const p = this.press(t, 4 + "kshog".indexOf(kind)); this.cap.length < 3000 && this.cap.push([-2, t, "kshog".indexOf(kind), 0, Math.min(1, vel * (0.55 + 0.6 * p)), 0]); this.q.push({ t, drum: kind, vel: vel * (0.55 + 0.6 * p), dr: 0.6 + 0.8 * p }); }
  start(n) {
    if (n.drum) { if (n.drum === "k") this.duck = 0.25 + 0.2 * (1 - n.vel); this.dv.push({ kind: n.drum, vel: n.vel, dr: n.dr || 1, a: 0, ph: 0, lp: 0, x1: 0 }); if (this.dv.length > 24) this.dv.shift(); return; }
    if (this.v.length >= LITE_V[this.lite]) { let k = 0, lo = Infinity; for (let i = 0; i < this.v.length; i++) { const w = this.v[i], q = w.n < w.an ? Infinity : w.env; if (q < lo) { lo = q; k = i; } } this.v.splice(k, 1); }   // the quietest that has finished its attack gives way, so no loud note is cut off
    const p = (n.pan + 1) * Math.PI / 4;
    // envelopes, the FM depth and the glide all run as per-sample multipliers, so nothing costly happens per sample
    const sr = sampleRate, an = Math.max(1, Math.round(n.a * sr));
    let P7 = null, tb = null, ia = null; if (n.type === 7) { P7 = this.pat[n.role]; let m = 0; while (m < 3 && (NH >> m) * n.f > sr * 0.45) m++; tb = P7.T.mips[m]; ia = P7.T.ia; this.heard(n.role, n.f, n.t, n.t + n.a + n.d * 0.45); }
    this.v.push({ bus: n.type === 7 ? ROLE_BUS[n.role] : 4, tb, ir1: ia ? ia[0][0] : 0, ia1: ia ? ia[0][1] : 0, ir2: ia ? ia[1][0] : 0, ia2: ia ? ia[1][1] : 0, q1: 0, q2: 0, iad: Math.exp(-1 / (0.35 * (n.a + n.d) * sr)), f: n.f, type: n.type, fm: n.fm, ph: 0, mph: 0, n: 0, an, ai: n.g / an, env: 0, dec: Math.exp(-6.9 / (n.d * sr)), idx: n.f * n.fmi, idec: Math.exp(-4 / ((n.a + n.d) * sr)),
      gf: n.glide ? Math.pow(n.glide, 1 / ((n.a + n.d) * sr)) : 1, y: 0, k: 1 - Math.exp(-2 * Math.PI * Math.min(n.lp, sr * 0.45) / sr), ph2: Math.random(), det: 1 + (n.det || 0), kd: n.close ? Math.exp(-1 / (n.close * sr)) : 1, kmin: 1 - Math.exp(-2 * Math.PI * 140 / sr), gl: Math.cos(p), gr: Math.sin(p), ck: n.hit * n.g * 0.9, ckd: Math.exp(-1 / (0.006 * sr)), zp: 0, end: Math.round((n.a + n.d + 0.05) * sr), cut: -1, damp: 1, br: (n.br || 0) * 0.5, bk: 1 - Math.exp(-2 * Math.PI * Math.min(n.f * 2.5, 3500) / sr), bz: 0, tri: 0, ma: 1, mb: 1, pa: 0, pb: 0, ya: 0, yb: 0, al: 0, ar: 0, bl: 0, br: 0, sc: 0, so: 0 });
    // three fundamentals: the note itself in the middle and two copies detuned either side, each at its own place in the
    // stereo field and its own depth in the reverb. A surprising note is detuned further (3 to 17 cents), spread wider
    // and sent further back; a struggling machine plays only the middle one
    if (n.type !== 5 && this.lite < 2) { const V = this.v[this.v.length - 1], sp = n.sp != null ? n.sp : 0.3, c = (3 + 14 * sp) * (n.f > 440 ? Math.sqrt(440 / n.f) : 1), w = 0.18 + 0.55 * sp, cl = x => Math.max(-1, Math.min(1, x));
      const pa = (cl(n.pan - w) + 1) * Math.PI / 4, pb = (cl(n.pan + w) + 1) * Math.PI / 4;
      V.tri = 1; V.ma = Math.pow(2, -c / 1200); V.mb = Math.pow(2, c / 1200); V.pa = Math.random(); V.pb = Math.random();
      V.gl *= 0.6; V.gr *= 0.6; V.al = 0.5 * Math.cos(pa); V.ar = 0.5 * Math.sin(pa); V.bl = 0.5 * Math.cos(pb); V.br = 0.5 * Math.sin(pb); V.sc = 0.04 + 0.2 * sp; V.so = 0.1 + 0.45 * sp; }
    // a lifted pedal: from that sample on the note dies away in a tenth of a second instead of ringing on
    if (n.lift > n.t) { const V = this.v[this.v.length - 1]; V.cut = Math.max(an, Math.round((n.lift - n.t) * sr)); V.damp = Math.exp(-6.9 / (0.1 * sr)); V.end = Math.min(V.end, V.cut + Math.round(0.15 * sr)); }
  }
  // a new field: a new band. The song starts over in a new key and tempo, every instrument gets the new seed's family,
  // the kit and chains start again and the gears are recut; what's already sounding rings out, what was queued is dropped
  reseed(h) {
    const first = !this.seed; this.seed = h >>> 0; this.T = this.seed % 12; this.st = null; this.q = []; this.rz.rq = [];
    const gs = this.gs, got = this.gotPool; this.initSound(); this.gs = gs; this.gotPool = got; this.sb0 = null;
    if (!first) this.say(`a new field: a new band (${ROLES.map((r, i) => this.pat[i].fam).filter((f, i, a) => a.indexOf(f) === i).join(", ")}; the ${this.kitFam} kit)`);
  }
  // ----- the sound's evolution (see the top of the sound section)
  initSound() {
    this.er = mulberry32((Math.random() * 4294967296) >>> 0);
    this.pat = ROLES.map((_, r) => null); this.famUse = ROLES.map(() => ({})); this.mine = {};
    ROLES.forEach((_, r) => this.setFam(r, ROLE_FAMS[r][(this.seed + r * 3) % ROLE_FAMS[r].length], 0, true));
    this.chains = CHAIN0.map((g, b) => ({ slots: g.slots.map(s => fxSlot(s.t, s.u, 1)), gain: g.gain, gs: g.gain }));
    this.kitFam = Object.keys(KITS)[this.seed % 4]; this.kit = kitSafe(null, this.kitFam); this.kitSince = 0;
    this.gears = cutGears(this.seed || 1); this.gearsSent = false;
    this.played = []; this.evo = null; this.evoRole = -1; this.trial = null; this.trialNext = 0; this.cfit = new Float32Array(6).fill(NaN); this.kitFit = NaN;
    this.acc = this.accNew(); this.winT = 0; this.duck = 1; this.keyF = 140; this.kickF = 50; this.gs = this.gs || {}; this.ccl = 0; this.ccr = 0;
    this.XL = Array.from({ length: 6 }, () => new Float32Array(128)); this.XR = Array.from({ length: 6 }, () => new Float32Array(128)); this.ML = new Float32Array(128); this.MR = new Float32Array(128); this.SL = new Float32Array(128); this.SR = new Float32Array(128); this.DLs = new Float32Array(128); this.DRs = new Float32Array(128); this.lastPc = {}; this.DK = new Float32Array(128); this.bLo = new Float64Array(6); this.bHi = new Float64Array(6);
  }
  accNew() { return { n: 0, ss: new Float64Array(6), pk: new Float64Array(6), lo: new Float64Array(6), hi: new Float64Array(6) }; }
  // a role moves to a family: the pool's best genome for it if there is one, else the family's own
  setFam(r, fam, bar, quiet) {
    const key = `${ROLES[r]}:${fam}`, mine = this.mine[key], pool = this.gs && this.gs[key], old = this.pat[r];
    if (mine) { this.pat[r] = mine; mine.since = bar; }   // a family it comes back to carries on from where it left off
    else { const g = patchSafe(pool && pool.g, fam); this.pat[r] = { fam, g, T: tables(g), fit: pool && typeof pool.f === "number" ? pool.f : -Infinity, since: bar, base: patchSafe(null, fam), step: 1 }; }
    this.famUse[r][fam] = bar;
    if (r === R_BASS) this.rz.gT = FAM[fam].reese ? 1 : 0;
    if (!quiet && old) this.say(`the ${roleName(r)} moves from ${old.fam} to ${fam}${pool ? " (the pool's best one)" : ""}`);
  }
  say(msg) { this.port.postMessage({ t: "evo", msg }); }
  // every bar: families change in turn (each role on its own clock), the kit every 32 bars
  // (now only when a new song starts, so a song keeps its sounds from start to end; the first song keeps the band's)
  soundBar(bar, newSong) {
    if (this.sb0 == null) { this.sb0 = bar; this.kitSince = bar; return; }
    if (!newSong) return;
    for (let r = 0; r < ROLES.length; r++) { const P = this.pat[r];
      const fams = ROLE_FAMS[r].filter(f => f !== P.fam), use = this.famUse[r]; fams.sort((a, b) => ((use[a] ?? -1e9) - (use[b] ?? -1e9)) || (this.er() - 0.5)); this.setFam(r, fams[0], bar); }
    { const ks = Object.keys(KITS).filter(k => k !== this.kitFam), k = ks[(this.er() * ks.length) | 0], pool = this.gs && this.gs[`kit:${k}`]; this.kitFam = k; this.kit = kitSafe(pool && pool.g, k); this.kitSince = bar; this.kitFit = pool && typeof pool.f === "number" ? pool.f : NaN; this.say(`the drums change kit to ${k}`); }
  }
  // what's sounding, for the roughness: each note's role, pitch and when it can be heard
  heard(role, f, t0, t1) { this.played.push({ role, f, t0, t1 }); if (this.played.length > 320) this.played.splice(0, 80); }
  // a genome stands in for the Reese (a saw through its filter) when the bass is the Reese
  genomeOf(r) { const P = this.pat[r]; if (r === R_BASS && FAM[P.fam].reese) return { h: FAM.reese.h, i: FAM.reese.i, lp: clamp(this.rz.base / Math.max(30, this.rz.f), 1.2, 24) }; return P.g; }
  // half a bar: one role gets a round: the pairs of notes it sounded with, and eight variants to score
  evoStart(now) {
    const r = this.evoRole = (this.evoRole + 1) % ROLES.length, P = this.pat[r]; if (FAM[P.fam].reese) return;
    const xs = this.played.filter(e => e.role === r && e.t1 > now - 12); if (xs.length < 2) return;
    const pairs = [];
    for (const x of xs) for (const y of this.played) if (y !== x && y.t0 < x.t1 && y.t1 > x.t0) pairs.push([x.f, y.role, y.f]);
    for (let i = pairs.length - 1; i > 0; i--) { const j = (this.er() * (i + 1)) | 0; [pairs[i], pairs[j]] = [pairs[j], pairs[i]]; }
    const use = pairs.slice(0, 40).map(([fx, ry, fy]) => ({ fx, o: spectrum(this.genomeOf(ry), fy, specBuf()) })); if (use.length < 3) return;
    const fref = xs.map(e => e.f).sort((a, b) => a - b)[xs.length >> 1], [ct, et] = shape(spectrum(P.base, fref, specBuf()), fref);
    // the others' spectra at this pitch, to stand apart from
    const sep = []; for (let q = 0; q < ROLES.length; q++) if (q !== r) sep.push(this.vec(this.genomeOf(q), fref));
    // sixteen variants: most near, a few far, the step growing while it wins and shrinking while it doesn't
    const st = P.step || 1, cands = [P.g]; for (let k = 0; k < 16; k++) cands.push(envClamp(mutatePatch(P.g, this.er, st * (k < 11 ? 1 : k < 15 ? 2 : 3.5)), P.base));
    const E = this.evo = { r, use, fref, ct: ct * (0.85 + 0.3 * this.sim.cx), et, sep, cands, fits: [], i: 0, rough: [], d0: 1 };
    let d0 = 0; const S = this.sbuf || (this.sbuf = specBuf()); for (const p of use) d0 += roughness(spectrum(P.base, p.fx, S), p.o);
    E.d0 = Math.max(1e-4, d0 / use.length);   // measured against the family's own sound, so it settles rather than ratchets
  }
  vec(g, f) { const S = spectrum(g, f, specBuf()), v = new Float64Array(NH + 2); let m = 0; for (let i = 0; i < S.n; i++) { const k = Math.min(NH + 1, Math.round(S.f[i] / f) - 1); if (k >= 0) v[k] += S.a[i]; } for (const x of v) m += x * x; m = Math.sqrt(m) || 1; for (let i = 0; i < v.length; i++) v[i] /= m; return v; }
  fitPatch(g, E) {
    const S = this.sbuf || (this.sbuf = specBuf()); let d = 0; for (const p of E.use) d += roughness(spectrum(g, p.fx, S), p.o); d /= E.use.length;
    const [c, e] = shape(spectrum(g, E.fref, S), E.fref), v = this.vec(g, E.fref); let sim = 0; for (const o of E.sep) { let dot = 0; for (let i = 0; i < v.length; i++) dot += v[i] * o[i]; sim += dot; } sim /= Math.max(1, E.sep.length);
    let far = 0; const B = this.pat[E.r].base; for (let k = 0; k < NH; k++) far += (Math.sqrt(g.h[k]) - Math.sqrt(B.h[k])) ** 2;
    const q = d / E.d0, rq = q > 0.65 ? q : 0.65 + 0.15 * (q - 0.65);   // smoother pays until it's about a third smoother than its family; past that, character wins
    return { f: -3 * rq - 5 * ((c - E.ct) / E.ct) ** 2 - 3 * (e - E.et) ** 2 - 1.0 * far - 0.5 * sim, d };
  }
  // one variant a block; when all eight are in, the best wins if it beats what's playing
  evoStep() {
    const E = this.evo; if (!E) return;
    if (E.i < E.cands.length) { for (let k = 0; k < 2 && E.i < E.cands.length; k++) { const x = this.fitPatch(E.cands[E.i], E); E.fits.push(x.f); E.rough.push(x.d); E.i++; } return; }
    this.evo = null; let b = 0; for (let k = 1; k < E.fits.length; k++) if (E.fits[k] > E.fits[b]) b = k;
    const P = this.pat[E.r]; if (P.g !== E.cands[0]) return;   // the family changed meanwhile
    P.fit = E.fits[0];
    if (b > 0 && E.fits[b] > E.fits[0] + 0.03) { P.g = E.cands[b]; P.T = tables(P.g); P.fit = E.fits[b]; P.gain = (P.gain || 0) + 1; P.step = Math.min(1.5, (P.step || 1) * 1.15);
      P.rough0 = P.rough0 || E.rough[0]; P.rough = E.rough[b];
      if (P.gain % 5 === 1 && P.rough < 0.95 * P.rough0) this.say(`the ${roleName(E.r)}${/s$/.test(roleName(E.r)) ? "'" : "'s"} ${P.fam} evolves away from what it clashes with: roughness ${Math.round(100 * (1 - P.rough / P.rough0))}% lower`);
      this.mine[`${ROLES[E.r]}:${P.fam}`] = P; }
    else P.step = Math.max(0.35, (P.step || 1) * 0.9);
  }
  // ----- the effects, a block at a time on one bus (in place): each slot's settings move once a block, its mix glides
  // across the block, and each effect's loop runs on its own
  runChain(C, XL, XR, n, dt) {
    const sr = sampleRate, kw = 1 - Math.pow(1 - 0.0006, n), ku = 1 - Math.pow(1 - 0.0008, n);
    for (let q = 0; q < C.slots.length; q++) {
      const s = C.slots[q], w0 = s.w; s.w += (s.wT - s.w) * kw; if (s.wT === 0 && s.w < 1e-4) { C.slots.splice(q--, 1); continue; }
      const w1 = s.w, dw = (w1 - w0) / n, u = s.us; for (let k = 0; k < 4; k++) u[k] = s.disc.includes(k) ? s.u[k] : u[k] + (s.u[k] - u[k]) * ku;
      const S = s.st; let w = w0;
      switch (s.t) {
        case 0: { const G = 2 + 30 * u[0], c = (1 + 1.2 * u[0]) / G;
          for (let i = 0; i < n; i++, w += dw) { const xl = XL[i], xr = XR[i]; XL[i] = xl + (Math.tanh(xl * G) * c - xl) * w; XR[i] = xr + (Math.tanh(xr * G) * c - xr) * w; } break; }
        case 1: { const hold = 1 + Math.round(5 * u[1]), qn = 1 << (6 + Math.round(6 * u[0]));
          for (let i = 0; i < n; i++, w += dw) { const xl = XL[i], xr = XR[i]; if (++S.c >= hold) { S.c = 0; S.l = Math.round(xl * qn) / qn; S.r = Math.round(xr * qn) / qn; } XL[i] = xl + (S.l - xl) * w; XR[i] = xr + (S.r - xr) * w; } break; }
        case 2: { const dm = (1 + 7 * u[1]) * 0.001 * sr, dry = 1 - 0.5 * u[2], wet = 0.8 * u[2], bl = S.bl, br = S.br, p0 = S.ph;
          S.ph += n * dt * (0.1 + 2.9 * u[0] * u[0]); S.ph -= S.ph | 0; let q0 = p0 + 0.25, q1 = S.ph + 0.25; q0 -= q0 | 0; q1 -= q1 | 0;
          let dA = 1 + dm * (0.5 + 0.5 * sine(p0)), dB = 1 + dm * (0.5 + 0.5 * sine(q0)); const sA = (1 + dm * (0.5 + 0.5 * sine(S.ph)) - dA) / n, sB = (1 + dm * (0.5 + 0.5 * sine(q1)) - dB) / n;
          for (let i = 0; i < n; i++, w += dw, dA += sA, dB += sB) { const xl = XL[i], xr = XR[i], j = S.i;
            let p = j - dA, a = Math.floor(p), fr = p - a, i0 = (a + 4096) & 2047, i1 = (i0 + 1) & 2047; const dl = bl[i0] + (bl[i1] - bl[i0]) * fr;
            p = j - dB; a = Math.floor(p); fr = p - a; i0 = (a + 4096) & 2047; i1 = (i0 + 1) & 2047; const dR = br[i0] + (br[i1] - br[i0]) * fr;
            bl[j] = xl; br[j] = xr; S.i = (j + 1) & 2047;
            XL[i] = xl + (xl * dry + dl * wet - xl) * w; XR[i] = xr + (xr * dry + dR * wet - xr) * w; } break; }
        case 3: { S.ph += n * dt / (BAR * 2); S.ph -= S.ph | 0; const fc = 150 * Math.pow(2, 6 * u[1] + 2 * u[3] * sine(S.ph)), F = 2 * Math.sin(Math.PI * Math.min(fc, sr / 6) / sr), qd = 1 / (0.6 + 3.4 * u[2]), mode = Math.min(2, Math.floor(u[0] * 3));
          for (let i = 0; i < n; i++, w += dw) { const xl = XL[i], xr = XR[i];
            S.l1 += F * S.b1; const h1 = xl - S.l1 - qd * S.b1; S.b1 += F * h1; S.l2 += F * S.b2; const h2 = xr - S.l2 - qd * S.b2; S.b2 += F * h2;
            const yl = mode === 0 ? S.l1 : mode === 1 ? S.b1 : h1, yr = mode === 0 ? S.l2 : mode === 1 ? S.b2 : h2; XL[i] = xl + (yl - xl) * w; XR[i] = xr + (yr - xr) * w; } break; }
        case 4: { const bl = S.bl, br = S.br, N = bl.length, len = Math.min(N - 2, Math.round(FX_DELAYS[Math.min(5, Math.floor(u[0] * 6))] * BAR / 4 * sr)), tk = 0.1 + 0.8 * u[2], fb = 0.65 * u[1], wet = 0.7 * u[3];
          for (let i = 0; i < n; i++, w += dw) { const xl = XL[i], xr = XR[i]; let ri = S.i - len; if (ri < 0) ri += N; const dl = bl[ri], dR = br[ri];
            S.fl += (dR - S.fl) * tk; S.fr += (dl - S.fr) * tk; bl[S.i] = xl + S.fl * fb; br[S.i] = xr + S.fr * fb; if (++S.i >= N) S.i = 0;
            XL[i] = xl + dl * wet * w; XR[i] = xr + dR * wet * w; } break; }
        case 5: { S.ph += n * dt * (0.05 + 0.95 * u[0] * u[0]); S.ph -= S.ph | 0; const fc = 250 * Math.pow(2, 4 * u[1] * (0.5 + 0.5 * sine(S.ph))), tn = Math.tan(Math.PI * Math.min(fc, sr / 4) / sr), A = (1 - tn) / (1 + tn), fb = 0.7 * u[2], mx = u[3] * 1.6, sl = S.sl, sR = S.sr;
          for (let i = 0; i < n; i++, w += dw) { const xl = XL[i], xr = XR[i]; let zl = xl + S.ol * fb, zr = xr + S.or * fb;
            for (let k = 0; k < 4; k++) { const y1 = A * zl + sl[k]; sl[k] = zl - A * y1; zl = y1; const y2 = A * zr + sR[k]; sR[k] = zr - A * y2; zr = y2; }
            S.ol = zl; S.or = zr; XL[i] = xl + (0.5 * (xl + zl) - xl) * mx * w; XR[i] = xr + (0.5 * (xr + zr) - xr) * mx * w; } break; }
        case 6: { const inc = dt / (TREM_BEATS[Math.min(3, Math.floor(u[0] * 4))] * BAR / 4), dep = 0.6 * u[1];
          for (let i = 0; i < n; i++, w += dw) { S.ph += inc; S.ph -= S.ph | 0; const g = 1 - dep * (0.5 + 0.5 * sine(S.ph)), m = 1 + (g - 1) * w; XL[i] *= m; XR[i] *= m; } break; }
        case 7: { const len = Math.min(2040, sr / (this.keyF * COMB_MUL[Math.min(5, Math.floor(u[0] * 6))])), fb = 0.75 * u[1], wet = 0.6 * u[2], bl = S.bl, br = S.br;
          for (let i = 0; i < n; i++, w += dw) { const xl = XL[i], xr = XR[i], p = S.i - len, a = Math.floor(p), fr = p - a, i0 = (a + 4096) & 2047, i1 = (i0 + 1) & 2047;
            const cl = bl[i0] + (bl[i1] - bl[i0]) * fr, cr = br[i0] + (br[i1] - br[i0]) * fr; bl[S.i] = xl + cl * fb; br[S.i] = xr + cr * fb; S.i = (S.i + 1) & 2047;
            XL[i] = xl + cl * wet * w; XR[i] = xr + cr * wet * w; } break; }
      }
    }
    const g0 = C.gs; C.gs += (C.gain - C.gs) * (1 - Math.pow(1 - 0.0005, n)); const dg = (C.gs - g0) / n; let g = g0;
    for (let i = 0; i < n; i++, g += dg) { XL[i] *= g; XR[i] *= g; }
  }
  // two bars of listening: each bus's level share, its low/middle/high profile, its crest; the trial is judged
  busFit(b, A, tot) {
    const n = Math.max(1, A.n), rms = Math.sqrt(A.ss[b] / n); if (rms < 1e-4) return NaN;
    const share = rms / tot, lvl = Math.log(share / BUS_SHARE[b]);
    const prof = q => { const all = A.ss[q] / n + 1e-12, lo = A.lo[q] / n, hi = A.hi[q] / n; return [lo / all, Math.max(0, 1 - (lo + hi) / all), hi / all]; };
    const pb = prof(b); let mask = 0; for (let q = 0; q < 6; q++) { if (q === b) continue; const rq = Math.sqrt(A.ss[q] / n); if (rq < 1e-4) continue; const po = prof(q); const dot = pb[0] * po[0] + pb[1] * po[1] + pb[2] * po[2], m = Math.hypot(...pb) * Math.hypot(...po) || 1; mask += rq / tot * dot / m; }
    const crest = A.pk[b] / rms, S = this.sim, [mo, lf] = chainScores(this.chains[b]);
    const mT = [0.3, 0.45, 0.5, 0.55, 0.12, 0.2][b] * (0.6 + 0.8 * S.cx), lT = (b >= 4 ? 0.3 : 0.12) + 0.45 * S.stuck;
    return -lvl * lvl - 1.2 * mask - (crest < 2.2 ? (2.2 - crest) ** 2 * 0.5 : 0) - 0.8 * (mo - mT) ** 2 - 0.8 * (lf - lT) ** 2;
  }
  windowEnd() {
    const A = this.acc; this.acc = this.accNew(); if (A.n < sampleRate) return;
    let tot = 0; for (let b = 0; b < 6; b++) tot += Math.sqrt(A.ss[b] / A.n); if (tot < 1e-4) return;
    const F = Array.from({ length: 6 }, (_, b) => this.busFit(b, A, tot));
    const T = this.trial; this.trial = null;
    if (T) { const now = F[T.b], before = T.f0;
      if (isNaN(now) || now < before - 0.01) { this.revert(T); this.cfit[T.b] = before; }
      else { this.cfit[T.b] = now; if (T.kit) this.kitFit = now; if (now > before + 0.05 && T.what) this.say(`the ${BUSES[T.b]} bus keeps ${T.what} (score ${before.toFixed(2)} → ${now.toFixed(2)})`); } }
    // the next trial, on the next bus that's sounding
    for (let k = 0; k < 6; k++) { const b = (this.trialNext + k) % 6; if (isNaN(F[b])) continue; this.trialNext = b + 1; this.trial = this.mutateChain(b); this.trial.f0 = F[b]; break; }
  }
  mutateChain(b) {
    const C = this.chains[b], r = this.er, live = C.slots.filter(s => s.wT > 0), undo = { b, gain: C.gain, slots: live.map(s => ({ s, u: s.u.slice() })), kit: b === 4 ? { ...this.kit } : null, what: "" };
    const x = r();
    if (b === 4 && x < 0.3) { const ks = Object.keys(KIT_RANGE), k = ks[(r() * ks.length) | 0], [lo, hi] = KIT_RANGE[k]; this.kit[k] = clamp(this.kit[k] * Math.exp(gauss(r) * 0.18), lo, hi); undo.kit2 = true; undo.what = `a ${this.kitFam} kit with a new ${k}`; }
    else if (x < 0.55 && live.length) { const s = live[(r() * live.length) | 0], k = (r() * 4) | 0; s.u[k] = s.disc.includes(k) ? r() : clamp(s.u[k] + gauss(r) * 0.15, 0, 1); undo.what = `its ${FX[s.t]} retuned`; }
    else if (x < 0.72 && live.length < 3 && this.chains.reduce((a, c) => a + c.slots.length, 0) < Math.min(FX_BUDGET, LITE_FX[this.lite])) { const ok = BUS_FX[b], t = ok[(r() * ok.length) | 0]; C.slots.push(fxSlot(t, [r(), 0.2 + 0.6 * r(), 0.2 + 0.6 * r(), 0.2 + 0.5 * r()])); undo.what = `a new ${FX[t]}`; }
    else if (x < 0.86 && live.length) { const s = live[(r() * live.length) | 0]; s.wT = 0; undo.what = `its ${FX[s.t]} taken out`; }
    else { C.gain = clamp(C.gain * Math.exp(gauss(r) * 0.2), 0.3, 2.5); undo.what = "a new level"; }
    return undo;
  }
  // stepping down: effects beyond the budget fade out, the last added first
  liteTrim() {
    let over = this.chains.reduce((a, c) => a + c.slots.filter(x => x.wT > 0).length, 0) - LITE_FX[this.lite];
    for (let b = 5; b >= 0 && over > 0; b--) for (let q = this.chains[b].slots.length - 1; q >= 0 && over > 0; q--) { const x = this.chains[b].slots[q]; if (x.wT > 0) { x.wT = 0; over--; } }
    if (this.trial) { this.revert(this.trial); this.trial = null; }
  }
  revert(T) {
    const C = this.chains[T.b], keep = new Set(T.slots.map(x => x.s));
    for (const s of C.slots) if (!keep.has(s)) s.wT = 0;
    for (const x of T.slots) { x.s.u = x.u; x.s.wT = 1; }
    C.slots = T.slots.map(x => x.s).concat(C.slots.filter(s => !keep.has(s))); C.gain = T.gain; if (T.kit) this.kit = T.kit;
  }
  // what goes to the shared pool, and what comes from it
  soundsOut() {
    const o = {}, rd = x => Math.round(x * 1000) / 1000;
    const ps = new Map(); this.pat.forEach((P, r) => ps.set(`${ROLES[r]}:${P.fam}`, P)); for (const k in this.mine) ps.set(k, this.mine[k]);
    ps.forEach((P, key) => { if (FAM[P.fam].reese || !isFinite(P.fit)) return; const g = P.g; o[key] = { f: rd(P.fit), g: { h: g.h.map(rd), i: g.i.map(p => p.map(rd)), a: rd(g.a), dm: rd(g.dm), lp: rd(g.lp), cl: rd(g.cl), det: rd(g.det * 1000) / 1000, hit: rd(g.hit) } }; });
    this.chains.forEach((C, b) => { if (!isFinite(this.cfit[b])) return; o[`chain:${BUSES[b]}`] = { f: rd(this.cfit[b]), g: { slots: C.slots.filter(s => s.wT > 0).map(s => ({ t: s.t, u: s.u.map(rd) })), gain: rd(C.gain) } }; });
    if (isFinite(this.kitFit)) { const g = {}; for (const k in this.kit) g[k] = rd(this.kit[k]); o[`kit:${this.kitFam}`] = { f: rd(this.kitFit), g }; }
    return o;
  }
  soundsIn(s) {
    if (!s || typeof s !== "object") return; const first = !this.gotPool; this.gotPool = true; this.gs = s;
    if (!first) return;
    // the first time the pool arrives: take its best for whatever is playing now, and its chains
    this.pat.forEach((P, r) => { const p = s[`${ROLES[r]}:${P.fam}`]; if (p && typeof p.f === "number" && p.f > P.fit) { P.g = patchSafe(p.g, P.fam); P.T = tables(P.g); P.fit = p.f; } });
    this.chains.forEach((C, b) => { const p = s[`chain:${BUSES[b]}`]; if (!p) return; const g = chainSafe(p.g, b); for (const sl of C.slots) sl.wT = 0; C.slots.push(...g.slots.map(x => fxSlot(x.t, x.u))); C.gain = g.gain; this.cfit[b] = typeof p.f === "number" ? p.f : NaN; });
    const k = s[`kit:${this.kitFam}`]; if (k) { this.kit = kitSafe(k.g, this.kitFam); this.kitFit = typeof k.f === "number" ? k.f : NaN; }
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
  lineFor(i, B) { if (B.lines[i]) return B.lines[i]; if (B.K.pent) { const L = this.lineRaw(i, B).map(n => snapTo(n, B.K.P)); return (B.lines[i] = L); } return (B.lines[i] = this.lineRaw(i, B)); }
  lineRaw(i, B) { const anc = tonic(B.K, B.K.home), pcs = B.notes.map(pcOf), around = [12, 19, 24, 16][i % 4]; return (B.lines[i] = this.realise(this.turned(pcs, anc, ROLE[i % 4]), B.notes, B.K, false, near(semi(B.K, B.d, 0), around))); }
  retune(K) { const h = near(semi(K, K.home, 0), -10); this.rz.ft = fq(h); this.rz.glk = 0.0005; let kf = fq(h); while (kf > 62) kf /= 2; while (kf < 40) kf *= 2; this.kickF = kf; let cf = fq(h); while (cf < 100) cf *= 2; while (cf > 200) cf /= 2; this.keyF = cf; }
  // ----- songs. A song keeps one invented scale, one home key, one tempo and one motif from its intro to its outro; its
  // parts are fixed when it starts. Each part plays the motif in one of the scale's modes (the build and the break in
  // others than home), the calm parts keep to the pentatonic, and the last full part lifts a whole tone. A new song
  // walks to a new key (by a fifth, a fourth, a step or a third, avoiding the last few) so over time it goes through
  // all twelve. Songs follow from the field's seed, so a reload carries on in the same song; Next starts the next one.
  makeSong(k, prev) {
    const rnd = mulberry32((this.seed * 31 + k * 104729 + 7) >>> 0), recent = prev ? prev.recent : [];
    let S = SCALES7[(rnd() * SCALES7.length) | 0]; for (let i = 0; i < 6 && prev && recent.slice(-2).some(r => r.sc === S.join(",")); i++) S = SCALES7[(rnd() * SCALES7.length) | 0];
    let pc = this.T; if (prev) { const steps = [7, 5, 2, 10, 3, 9, 4, 8]; for (let i = 0; i < 8; i++) { pc = (prev.pc + steps[(rnd() * steps.length) | 0]) % 12; if (!recent.slice(-3).some(r => r.pc === pc)) break; } }
    // the pentatonic: take out the two notes (never the home or its fifth) that leave the fewest semitones next to each other
    const five = S.indexOf(7), cands = []; for (let i = 1; i < 7; i++) for (let j = i + 1; j < 7; j++) { if (i === five || j === five) continue; const P = S.filter((_, q) => q !== i && q !== j); let semis = 0; for (let q = 0; q < 5; q++) if (((P[(q + 1) % 5] - P[q] + 12) % 12) === 1) semis++; cands.push({ P, semis, r: rnd() }); }
    cands.sort((a, b) => a.semis - b.semis || a.r - b.r); const P = cands[0].P;
    // the other modes it visits: those whose home also has a perfect fifth above it
    const fifths = [1, 2, 3, 4, 5, 6].filter(d => ((S[(d + 4) % 7] - S[d] + 12) % 12) === 7); for (let i = fifths.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [fifths[i], fifths[j]] = [fifths[j], fifths[i]]; }
    const form = SONG_FORMS[(rnd() * SONG_FORMS.length) | 0], bpm = TEMPI[(rnd() * TEMPI.length) | 0];
    const alt1 = fifths[0] ?? 5, alt2 = fifths[1] ?? fifths[0] ?? 3, lastFull = form.lastIndexOf("full");
    const modes = form.map((p, i) => p === "build" ? alt1 : p === "break" ? alt2 : 0), lift = form.map((p, i) => i === lastFull ? 2 : 0);
    const song = { k, S, P, pc, form, bpm, modes, lift, name: scaleName(S), nm: modeNames(S), len: form.length * 8, motif: this.newMotif(rnd), rnd };
    song.recent = recent.concat([{ sc: S.join(","), pc }]).slice(-6); return song;
  }
  // the song playing at a bar, counting songs from the start (used when the band resumes a field)
  songAt(bar) { let start = 0, prev = null; for (let k = 0; k < 400; k++) { const sg = this.makeSong(k, prev); if (bar < start + sg.len) { sg.start = start; return sg; } start += sg.len; prev = sg; } const sg = this.makeSong(0, null); sg.start = bar; return sg; }
  startSong(t, bar, k, prev) {
    const st = this.st, sg = this.makeSong(k, prev); sg.start = bar; st.song = sg; st.bpm = sg.bpm; st.motif = sg.motif;
    this.soundBar(bar, true);
    this.say(`a new song: ${NOTE[sg.pc]} ${sg.name}${sg.name.startsWith("invented") ? "" : ""}, pentatonic ${sg.P.map(x => NOTE[(sg.pc + x) % 12]).join(" ")}, ${sg.bpm} BPM, ${sg.form.length} parts (${sg.form.join(", ")})`);
  }
  playBar(t) {
    const st = this.st; this.clk = { t, bar: st.bar };
    if (!st.song) { const sg = this.songAt(st.bar); st.song = sg; st.bpm = sg.bpm; st.motif = sg.motif; this.soundBar(st.bar, true); this.say(`the song: ${NOTE[sg.pc]} ${sg.name}, ${sg.bpm} BPM, ${sg.form.join(", ")}`); }
    // the song ends after its last part, or when Next is pressed: the next one starts on this bar
    if (st.nextSong || st.bar - st.song.start >= st.song.len) { const prev = st.song; st.nextSong = false; this.startSong(t, st.bar, prev.k + 1, prev); }
    const sg = st.song, sb = st.bar - sg.start, b = sb % 8, si = Math.floor(sb / 8), sec = sg.k * 64 + si;
    if (b === 0 || !st.K) {
      const part = sg.form[si], lift = sg.lift[si];
      st.K = { S: sg.S, pc: (sg.pc + lift) % 12, home: sg.modes[si], name: sg.name, nm: sg.nm, pent: PENT_PARTS.has(part), P: new Set(sg.P.map(x => (sg.pc + lift + x) % 12)) };
      st.rnd = mulberry32((this.seed + sec * 7919) >>> 0); st.ansD = null; st.call = null; this.retune(st.K);
      const pl = POLY[st.bpm]; st.poly = st.rnd() < 0.6 ? pl[(st.rnd() * pl.length) | 0] : 0; st.polyNext = t; st.secT = t;
      if (st.bpm !== st.lastBpm) { this.dr.pend = { at: t, F: 50 + st.bpm / 60 }; st.lastBpm = st.bpm; }   // switches when this section actually starts
      // the drum pattern holds for the section (chosen through the damper), with a fill at its end
      st.dk = this.drum.choose(this.dvar, v => v !== 5 && (v !== 2 || st.bpm >= 120) && (v !== 6 || !!st.poly) && (v !== 7 || part === "groove" || part === "outro"), st.rnd); this.dvar = st.dk;
      const prev = st.part; st.part = part; st.prevPart = prev;
      if (prev && prev !== part && si > 0) this.say(`the song moves on: ${prev} to ${part}${sg.modes[si] ? `, in ${modeName(st.K, sg.modes[si])}` : ""}${lift ? ", lifted a whole tone" : ""}${st.K.pent ? " (pentatonic)" : ""}`);
    }
    BAR = 240 / st.bpm; SX = BAR / 16; this.tempoDivs();
    // the part's mix for this bar: an intro brings the lead in halfway, a build's last bar drops the kick for the drop
    // the pedal for this bar (the verse lets the mute up halfway) and the chord's size: set by the part, one more on the
    // bar before a change, fewer when the machine is struggling
    const pd = PEDAL[st.part || "verse"] === "mute" && st.part === "verse" && b >= 4 ? "off" : PEDAL[st.part || "verse"]; st.pedal = pd;
    const nC = Math.min([10, 9, 7, 6][this.lite], CHORD_N[st.part || "verse"] + (b === 7 && st.part !== "outro" ? 1 : 0));
    if (!this.triSaid) { this.triSaid = true; this.say("every note is three fundamentals now, slightly detuned and each placed in the reverb: the most probable notes (the least surprising after the one before) sit close and in tune, surprising ones spread wide and far back"); }
    { if (pd !== st.pedalSaid) { if (st.pedalSaid !== undefined) this.say(pd === "sustain" ? "the sustain pedal goes down: each chord rings until the next one, then the dampers fall" : pd === "mute" ? "the mute pedal goes down: felt on the strings, short dark chords" : "both pedals up: the chords are plain and dry"); st.pedalSaid = pd; } }
    const F0 = FORM[st.part || "verse"], F = st.part === "outro" && b >= 4 ? { ...F0, dr: 0, bass: b < 6 ? 1 : 0, arp: 0.2 } : F0;
    const fLead = st.part === "intro" ? (b >= 4 ? 0.5 : 0) : st.part === "outro" && b === 7 ? 0 : F.lead, dropOut = st.part === "build" && b === 7, reg = LEAD_REG[st.part] ?? 24;
    st.dropNow = false; if (st.part === "full" && b === 0 && st.prevPart === "build") this.dropMotif(st, t);
    const K = st.K, M = st.motif, call = !(b & 1) || !st.call, anc = tonic(K, K.home); let d, notes, how;
    if (call) {
      d = K.home + CALLS[(b >> 1) % 4]; let walked = null;
      // where the field's motion has walked the torus: the call (except the section's first) sits on the scale note
      // nearest to it on the torus, so the motion moves the chords; ties go to the usual progression
      if (b !== 0 && this.walk && currentTime - this.walk.at < 6) { const wp = this.walk.pc, def = d; let best = d, bd = 1e9;
        for (let k = 0; k < 7; k++) { const x = K.home + k; if (x === st.lastCallD && k !== CALLS[(b >> 1) % 4]) continue; const e = tdist(tonic(K, x), wp) * 2 + (x === def ? -0.5 : 0) + (tonic(K, x) === wp ? -3 : 0); if (e < bd) { bd = e; best = x; } }
        d = best; walked = wp; }
      st.lastCallD = d; const top = near(semi(K, d, 0), reg), ks = M.map(m => m.k + (b === 6 ? 1 : 0));
      notes = b === 4 ? ks.map(k => top + k) : ks.map(k => semi(K, d, k) + top - semi(K, d, 0));
      how = b === 4 ? "the motif counted in semitones" : b === 6 ? "the motif a step higher" : b === 2 ? "the motif, thirds stacked on its strong notes" : "the motif";
      if (st.dropNow) how = "the drop: what was echoing in the delay, shifted by its pitch, is the new motif";
      else if (b === 0 || b === 2) { notes = this.damperLine(K, d, M, top); how = `the damper: rank ${this.mel.rank.toFixed(1)}, chaos ${this.mel.chaos.toFixed(2)} bits`; }
      if (walked != null) how += `; the walk is on ${NOTE[walked]}, so the call sits on ${NOTE[tonic(K, d)]}`;
      if (K.pent) notes = notes.map(n => snapTo(n, K.P)); st.call = { d, notes, b };
    } else {
      const c = st.call, pcs = c.notes.map(pcOf), sp = this.shape(pcs, anc), rule = Math.abs(sp.wind) >= 2 ? "mirror" : sp.diag >= 0.5 ? "turn" : "shift";
      const ap = this.turned(pcs, anc, rule), end = ap[ap.length - 1];
      if (b === 7) d = K.home; else d = [4, 3, 5].map(x => c.d + x).filter(x => st.ansD == null || (((x - st.ansD) % 7) + 7) % 7).sort((x, y) => (tdist(tonic(K, x), end) - 1.5 * this.hot(tonic(K, x))) - (tdist(tonic(K, y), end) - 1.5 * this.hot(tonic(K, y))))[0];
      st.ansD = d; ap[ap.length - 1] = tonic(K, d); notes = this.realise(ap, c.notes, K, b === 3 && !K.pent, near(semi(K, d, 0), reg)); if (K.pent) notes = notes.map(n => snapTo(n, K.P));
      how = rule === "mirror" ? `the call wound ${sp.wind > 0 ? "counter-clockwise" : "clockwise"} round ${NOTE[anc]}, so the answer winds back the other way` : rule === "turn" ? `the call ran diagonal, so the answer turns a quarter round ${NOTE[anc]}` : `the call's moves, made again from the far side of ${NOTE[anc]}`;
    }
    const B = { t, K, d, notes, lines: [], call, n: st.bar, chord: [0, 2, 4].map(k => pcOf(semi(K, d, k))), SX };
    st.bars.push(B); while (st.bars.length > 3) st.bars.shift(); st.cur = B;
    // the drums: a pattern a bar, chosen through the damper too (a fill only at a section's end, half-time only when it's
    // quick, poly hats only when there's a polytempo running)
    // the section's pattern every bar; a fill on its last bar (in the louder parts), or when the field asks for one
    const dk = (b === 7 && F.dr >= 2) || st.fill ? 5 : st.dk; st.fill = false;
    const DP = DRUMS[dk][1]; st.drumName = DRUMS[dk][0];
    if (F.dr >= 2) for (const [kind, steps] of Object.entries(DP)) if (Array.isArray(steps)) for (const p of steps) { if (dropOut && kind === "k" && p >= 8) continue; this.drumAt(t + p * SX, kind, kind === "g" ? 0.35 : kind === "h" ? (p % 4 === 0 ? 0.9 : 0.6) : 1); }
    if (F.dr === 1) { for (const p of [0, 8]) this.drumAt(t + p * SX, "k", 0.8); for (const p of [2, 6, 10, 14]) this.drumAt(t + p * SX, "h", 0.5); if (b === 7) this.drumAt(t + 12 * SX, "s", 0.5); }
    if (F.dr === 3) for (const p of [2, 6, 10, 14]) this.drumAt(t + p * SX, "o", 0.45);
    // a build rises: its last two bars roll on the snare, louder sixteenth by sixteenth
    if (st.part === "build" && b >= 6) for (let p = b === 6 ? 8 : 0; p < 16; p += b === 6 ? 2 : 1) this.drumAt(t + p * SX, "s", 0.18 + 0.5 * ((b - 6) * 16 + p) / 32);
    // the drop: the full part lands on a kick and an open hat together
    if (st.part === "full" && b === 0) this.drumAt(t, "o", 1);
    if (F.dr >= 2 && DP.poly && st.poly) { const iv = 60 / st.poly; let x = st.secT + Math.ceil((t - st.secT) / iv - 1e-6) * iv; for (; x < t + BAR - 1e-6; x += iv) this.drumAt(x, "h", 0.8); }
    this.port.postMessage({ t: "bar", part: st.part, pedal: st.pedal, chordN: nC, chordName: chordName(K, d, nC), song: { k: sg.k, bar: sb, len: sg.len, scale: K.name, pc: K.pc, pent: K.pent, steps: stepsOf(sg.S), P: [...K.P] }, fams: this.pat.map(P => P.fam), kit: this.kitFam, mem: M.map((m, i) => notes[i] == null ? null : [m.t, pcOf(notes[i])]).filter(Boolean), t0: t, n: st.bar, BAR, bpm: st.bpm, poly: st.poly, drums: st.drumName, damper: { rank: +this.mel.rank.toFixed(2), chaos: +this.mel.chaos.toFixed(2), edge: +this.mel.edge.toFixed(2), self: +this.mel.self.toFixed(2), drumRank: +this.drum.rank.toFixed(2) }, call, pc: tonic(K, d), chord: B.chord, key: pcOf(K.pc + K.S[K.home]), log: { bar: st.bar, key: `${NOTE[K.pc]} ${K.name}${K.pent ? " (pentatonic)" : ""}`, role: call ? "call" : "answer", mode: modeName(K, d), how, notes: notes.map(n => NOTE[pcOf(n)]).join(" ") } });
    const pan = call ? -0.3 : 0.3, alt = sec % 2 === 1;
    // the polytempo: bright short ticks high up, on their own grid from the section's start
    if (st.poly) { const iv = 60 / st.poly; while (st.polyNext < t + BAR - 1e-6) { if (st.polyNext >= t - 1e-6) this.tone(st.polyNext, this.here(4 + (Math.round((st.polyNext - st.secT) / iv) % 3) * 2, 36), { role: R_TICK, d: 0.12, g: 0.03, pan: 0.6, layer: 9 }); st.polyNext += iv; } }
    // when the field isn't drawing (paused, hidden, between fields), the layers play their own lines on a rhythm
    if (t - this.lastPluck > 2.5) {
      const AUTO = [[0, 4, 8, 12], [2, 6, 10, 14], [0, 3, 6, 11], [1, 5, 9, 13]], nl = Math.min(3, this.layers);
      for (let i = 0; i < nl; i++) { if (this.gates[i] === false) continue; const line = this.lineFor(i, B), tb = TIMBRE[i % 4]; AUTO[i].forEach((pos, k) => this.tone(t + pos * SX, fq(line[k % line.length]), { role: 3 + (i % 4), d: tb.d, g: tb.g * 0.75 * (this.levels[i] ?? 1), pan: (i - 1) * 0.5, layer: i })); }
    }
    // the canon: what the lead played seven bars ago comes back off the canvas (the band keeps no copy), its notes
    // pulled into this bar's key, soft and in the middle, on the gears' voice
    const rc = this.recall && this.recall[st.bar]; if (rc) { delete this.recall[st.bar]; const inK = new Set(K.S.map(x => (K.pc + x) % 12)); let last = near(semi(K, d, 0), 19);
      for (const [slot, pc] of rc) { let q = pc; if (!inK.has(q)) q = inK.has(pcOf(q + 1)) ? pcOf(q + 1) : pcOf(q - 1); const nn = last + ((((q - last) % 12) + 18) % 12) - 6; last = nn;
        this.tone(t + slot * SX, fq(nn), { role: R_GEARS, d: SX * 3, g: 0.03, pan: 0, vel: 0.5, layer: 13 }); } }
    M.forEach((m, i) => {
      const n = notes[i]; if (n == null) return; const at = t + m.t * SX;
      if (fLead > 0) { this.tone(at, fq(n), { role: R_LEAD, d: Math.max(0.3, m.len * SX * 1.5), g: 0.1 * fLead, pan, layer: 5 });
        // in the full part the tune is doubled an octave up, quietly
        if (st.part === "full") this.tone(at + 0.012, fq(n + 12), { role: R_LEAD, d: Math.max(0.25, m.len * SX), g: 0.035, pan: -pan, layer: 5 }); }
      if (fLead > 0 && m.t % 8 === 0 && (b === 2 || b === 5 || b === 6)) { const j = K.S.indexOf(pcOf(n - K.pc)); if (j >= 0) ((b === 5) !== alt ? [1, 3, 5] : [2, 4, 6]).forEach((s, q) => this.tone(at + 0.035 * (q + 1), fq(n + semi(K, j, s) - semi(K, j, 0)), { role: R_KEYS, d: 0.9, g: 0.03, pan: pan * 1.5, layer: 6 })); }
      if (fLead > 0 && b === 3 && i && m.t % 4 === 0) this.tone(at - SX * 0.5, fq(n - 1), { role: R_LEAD, d: 0.18, g: 0.03, pan, layer: 5 });
    });
    // the chord in parts, voice-led from the last
    const LAD = LADDERS[st.part === "build" ? 1 : (sec + (b >> 2)) % 3 === 2 ? 2 : 0];
    let ns = LAD.slice(0, nC).map(s => semi(K, d, s)); const mean = ns.reduce((a, x) => a + x, 0) / ns.length;
    const sh = [-24, -12, 0, 12, 24].sort((x, y) => Math.abs(mean + x - st.vm) - Math.abs(mean + y - st.vm))[0]; ns = ns.map(n => n + sh); st.vm = 0.7 * (mean + sh) + 0.3 * 16;
    const pedal = pd;
    const bass = near(semi(K, d, 0), -6);
    // the bass: root, root up an octave, the fifth, and a step into the next bar
    const fifth = bass + semi(K, d, 4) - semi(K, d, 0);
    // the Reese plays it, gliding from note to note (a slow slide into the bar, quick ones inside it); the line's shape
    // comes from the field: alive fields walk more, stuck ones sit on the root
    const S = this.sim, walk = S.live > 20 || S.cx > 0.6, line = walk ? [[0, bass], [6, bass + 12], [8, fifth], [11, bass], [14, bass + (st.rnd() < 0.5 ? -1 : 2)]] : S.stuck > 0.5 ? [[0, bass], [8, bass]] : [[0, bass], [8, fifth], [14, bass + (st.rnd() < 0.5 ? -1 : 2)]];
    // the Reese only when it's the bass's family; otherwise the line is played as notes of whatever the bass is now
    if (!F.bass) { /* no bass in this part */ }
    else if (FAM[this.pat[R_BASS].fam].reese) { line.forEach(([p, nn], k) => this.cap.length < 3000 && this.cap.push([R_BASS, t + p * SX, fq(nn), ((k + 1 < line.length ? line[k + 1][0] : 16) - p) * SX * 2.5, 0.8, 0])); for (const [p, nn] of line) this.rz.rq.push({ t: t + p * SX, f: fq(nn), gl: p ? 0.004 : 0.0012 }); this.rz.rq.sort((x, y) => x.t - y.t); }
    else line.forEach(([p, nn], k) => { const q = k + 1 < line.length ? line[k + 1][0] : 16; this.tone(t + p * SX, fq(nn), { role: R_BASS, d: (q - p) * SX * 1.1, g: 0.11, layer: 7 }); });
    // struck as a quick roll from the bottom; each note's gain falls as the chord grows, so ten notes are no louder than four
    { const SP = pedal === "sustain" ? [[0, "a"]].concat(b % 2 ? [[8, "t"]] : []) : STRIKES[(sec + b) % STRIKES.length], gN = 0.1 * F.keys * Math.sqrt(4 / ns.length), half = ns.length >> 1, lift = t + BAR - 0.01;
      for (const [pos, w] of SP) { const js = w === "a" ? ns.map((_, j) => j) : w === "t" ? ns.map((_, j) => j).slice(half) : ns.map((_, j) => j).slice(0, half), at = t + pos * SX;
        js.forEach((j, q) => this.tone(at + q * (pedal === "mute" ? 0.008 : 0.014), fq(ns[j]), { role: R_KEYS, layer: 8, pan: (j / (ns.length - 1) - 0.5) * 1.2,
          ...(pedal === "sustain" ? { d: 6, g: gN * 0.85, lift } : pedal === "mute" ? { d: 0.22, g: gN * 0.9, lpm: 0.45 } : { d: Math.max(0.6, (16 - pos) * SX * 1.3), g: gN }) })); } }
    // the arpeggio: the chord's tones (with its seventh when the field is complex) over one to three octaves, in a
    // pattern set by the kind of structure the field finds most. Its rhythm is the master gear's pegs passing in this
    // bar (the master turns once every seven bars); the fewer the field's live structures, the fewer pegs engage
    { const k7 = S.cx > 0.5 ? [0, 2, 4, 6] : [0, 2, 4], base = near(semi(K, d, 0), 26) - semi(K, d, 0), oct = 1 + Math.round(2 * Math.min(1, S.cx)), tones = [];
      for (let o = 0; o < oct; o++) for (const k of k7) tones.push(base + semi(K, d, k) + 12 * o);
      const n = tones.length, dens = (0.3 + 0.7 * Math.min(1, S.live / 30)) * F.arp, pat = ARP[S.kind % ARP.length], G = this.gears, P0 = st.bar * PERBAR, tk = BAR / PERBAR;
      const mh = pegHits(G[0].T, G[0].pegs, P0, PERBAR, []); let w = 0, c = 0;
      for (const [p, q] of mh) { if (G[0].h[q] > dens) continue; const idx = pat(c, n, st.rnd, w); w = idx; const ph = (p - P0) / PERBAR;
        this.tone(t + (p - P0) * tk, fq(tones[((idx % n) + n) % n]), { role: R_ARP, d: SX * 2.5, g: 0.08, pan: 0.55 * Math.sin(2 * Math.PI * ph), layer: 10 }); c++; }
      // the wheel (a polyrhythm locked to the seven bars) when the field is alive, the drifter (137 teeth) when it's complex
      const engW = S.live > 8 || S.cx > 0.4, engD = S.cx > 0.25 && S.stuck < 0.6;
      if (engW) { let k = 0; for (const [p] of pegHits(G[1].T, G[1].pegs, P0, PERBAR, [])) { const rev = Math.floor(p / G[1].T);
        this.tone(t + (p - P0) * tk, this.here([0, 2, 4][(rev + k++) % 3] + 7, 24), { role: R_GEARS, d: BAR / 3, g: 0.05, pan: -0.5, layer: 11 }); } }
      if (engD) for (const [p, q] of pegHits(G[2].T, G[2].pegs, P0, PERBAR, [])) { const rev = Math.floor(p / G[2].T), mesh = mh.some(([m]) => Math.abs(m - p) < 20);
        const deg = this.heat ? this.hotDeg(K, d, (rev + q) % 3) : (rev + 3 * q) % 7;
        this.tone(t + (p - P0) * tk, this.here(deg, 19), { role: R_GEARS, d: SX * 3, g: mesh ? 0.05 : 0.026, pan: 0.5, vel: mesh ? 0.95 : 0.45, layer: 12 }); }
      // the page draws the train from this
      this.port.postMessage({ t: "gears", n: st.bar, t0: t, BAR, eng: [1, engW ? 1 : 0, engD ? 1 : 0], gears: this.gearsSent ? null : G.map(g => ({ T: g.T, pegs: g.pegs, name: g.name })) }); this.gearsSent = true;
    }
    // every eight bars the band hands what it has learnt to the page, to be pooled with every other band
    if (this.cap.length) { this.port.postMessage({ t: "notes", n: st.bar, ev: this.cap }); this.cap = []; }
    if (b === 7) this.port.postMessage({ t: "learnt", mel: Array.from(this.mel.T), drum: Array.from(this.drum.T), bar: st.bar, sounds: this.soundsOut() });
  }
  // the listener's rhythms: the onset curve's autocorrelation over the last six seconds (lags of 0.12 to 2 seconds); its
  // three strongest peaks, at least 8% apart, are three rhythms heard at once. The strongest sets the phaser's sweep
  // (one sweep every eight of it) and depth; the second the grains' size (a quarter of it) and the phaser's feedback;
  // the third the grain clock (four grains to it); how clear the rhythms are sets the mixes and the scatter
  listen() {
    const E = this.ear, N = E.env.length, env = E.env, w = E.w; let mean = 0; for (let i = 0; i < N; i++) mean += env[i]; mean /= N;
    const x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = env[(w + i) % N] - mean;
    let r0 = 0; for (let i = 0; i < N; i++) r0 += x[i] * x[i]; if (r0 < 1e-9) return;
    const ac = new Float32Array(201); for (let L = 12; L <= 200; L++) { let s = 0; for (let i = L; i < N; i++) s += x[i] * x[i - L]; ac[L] = s / r0 * N / (N - L); }
    // peaks are ranked with a tempo prior (a bell on a log scale round half a second, as beat trackers do), so a sparse
    // intro's flicker doesn't win over the beat; their strength stays the raw correlation
    const prior = L => Math.exp(-0.5 * Math.pow(Math.log2(L / 50) / 1.1, 2));
    const peaks = []; for (let L = 13; L < 200; L++) if (ac[L] > 0.05 && ac[L] >= ac[L - 1] && ac[L] > ac[L + 1]) peaks.push([L, ac[L]]);
    peaks.sort((a, b) => b[1] * prior(b[0]) - a[1] * prior(a[0])); const rh = []; for (const [L, v] of peaks) { if (rh.every(r => Math.abs(r[0] - L) / r[0] > 0.08)) rh.push([L, v]); if (rh.length === 3) break; }
    if (!rh.length) return; while (rh.length < 3) rh.push(rh[rh.length - 1]);
    const P = rh.map(r => r[0] / 100), S = rh.map(r => Math.min(1, r[1])), cl = (v, a, b) => Math.max(a, Math.min(b, v)), K = this.fxk;
    K.phRate = cl(1 / (P[0] * 8), 0.05, 1.5); K.phDepth = cl(0.4 + 0.5 * S[0], 0.3, 0.95); K.phFb = cl(0.15 + 0.5 * S[1], 0.1, 0.65); K.phMix = cl(0.12 + 0.25 * S[0], 0.1, 0.38);
    K.dFade = cl(P[1] * 6, 1.2, 8); K.grSize = cl(P[1] / 4, 0.03, 0.25); K.grEvery = cl(P[2] / 4, 0.035, 0.3); K.grSpray = cl(1 - S[0], 0.1, 0.9); K.grMix = cl(0.06 + 0.18 * S[2], 0.05, 0.24);
    { const D = this.div, used = new Set([D.swell]); D.phaser = this.pickDiv(7 * BAR * K.phRate, used); D.grains = this.pickDiv(7 * BAR / K.grEvery, used); D.delay = this.pickDiv(7 * BAR / (0.75 * P[0]), used); D.pitch = this.pickDiv(3, used); D.wow = this.pickDiv(0.55 * 7 * BAR, used); D.flutter = this.pickDiv(6.3 * 7 * BAR, used); }
    E.rh = rh.map(([L, v]) => ({ ms: L * 10, s: +v.toFixed(2) }));
    this.port.postMessage({ t: "fx", rh: E.rh, k: Object.fromEntries(Object.entries(K).map(([a, b]) => [a, +b.toFixed(3)])), src: E.mic ? "room" : "band", gate: +this.gate.toFixed(2), div: { ...this.div }, bar: BAR, delay: { time: +this.pd.D.toFixed(3), fade: +this.pd.T.toFixed(2), pitch: +this.fxv.dPitch.toFixed(2) } });
    if (!E.said) { const D = this.div; this.say(`one clock for every LFO, a turn every 7 bars: reverb ${D.reverb}, gate ${D.gate}, phaser ${D.phaser}, grains ${D.grains}, wow ${D.wow}, flutter ${D.flutter}, swell ${D.swell} cycles a turn; they cross and part, and all meet on the first beat of every seventh bar`); }
    if (!E.said) { E.said = true; this.say(`the effects hear ${E.rh.map(r => r.ms + " ms").join(", ")}: the phaser sweeps once every eight of the first, the grains are a quarter of the second long and come four to the third`); }
  }
  // the drop: the last lead notes still echoing in the delay (within its fade time), shifted by the delay's interval,
  // squeezed into one bar and pulled onto the scale, become the song's motif from here on
  dropMotif(st, t) {
    const K = st.K, PD = this.pd, ev = this.leadHist.filter(h => h[0] < t && h[0] > t - Math.min(PD.T, 4 * BAR)).slice(-7); if (ev.length < 3) return;
    const sh = Math.round(this.fxv.dPitch), d = K.home + CALLS[0], base = near(semi(K, d, 0), LEAD_REG.full ?? 24) - semi(K, d, 0), t0 = ev[0][0], sp = Math.max(1e-3, ev[ev.length - 1][0] - t0), M = []; let last = -1;
    for (const [tt, nn] of ev) { let slot = Math.round((tt - t0) / sp * 13); if (slot <= last) slot = last + 1; if (slot > 15) break; last = slot;
      const want = pcOf(Math.round(nn) + sh); let bk = 0, be = 1e9; for (let k = -3; k <= 7; k++) { const dd = Math.abs(pcOf(semi(K, d, k) + base) - want), e = Math.min(dd, 12 - dd) + Math.abs(k) * 0.01; if (e < be) { be = e; bk = k; } }
      M.push({ t: slot, k: bk }); }
    M.forEach((m, i) => { m.len = (M[i + 1] ? M[i + 1].t : 16) - m.t; });
    st.motif = M; st.dropNow = true;
    this.say(`the drop: what was still echoing in the delay (${M.length} notes${sh ? `, shifted ${sh > 0 ? "up" : "down"} ${Math.abs(sh)} semitones` : ""}) becomes the motif`);
  }
  // a shared song, played back note by note through this band's own sounds (each part on its role's current family,
  // the drums on its kit), half a second ahead like the band's own bars. Each note is [role, ms, key or drum, length
  // in ms (the decay, or the time to the pedal's lift), velocity 0-127, sustained?]
  playSched(t0) {
    const P = this.pb, ev = P.ev, G = { 0: 0.1, 1: 0.06, 2: 0.07, 3: 0.05, 4: 0.05, 5: 0.05, 6: 0.05, 7: 0.04, 8: 0.11, 9: 0.04, "-1": 0.03 };
    while (P.i < ev.length && P.t0 + ev[P.i + 1] / 1000 < t0 + 0.5) {
      const k = P.i, role = ev[k], t = Math.max(t0, P.t0 + ev[k + 1] / 1000), m = ev[k + 2], dur = ev[k + 3] / 1000, vel = Math.max(0.05, Math.min(1, ev[k + 4] / 127)), sus = ev[k + 5]; P.i += 6;
      if (role === -2) { this.q.push({ t, drum: "kshog"[m] || "s", vel, dr: 1 }); continue; }
      if (!(role in G)) continue; const o = { vel, g: G[role], layer: 0, d: sus ? 6 : Math.max(0.05, dur), lift: sus ? t + dur : 0, pan: role === 1 ? ((m % 24) / 23 - 0.5) * 1.2 : role >= 3 && role <= 6 ? (role - 4.5) * 0.4 : role === 9 ? (m % 2 ? 0.5 : -0.5) : 0 };
      if (role >= 0) o.role = role; this.tone(t, 420 * Math.pow(2, (m - 69) / 12), o);
    }
    if (P.i >= ev.length && t0 > P.t0 + P.end + 2) { this.pb = null; this.port.postMessage({ t: "played" }); this.say("the shared song is over; the band writes its own again"); }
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
    this.tone(at, fq(n), { role: 3 + (p.i % 4), d: tb.d, pan: p.pan, g: tb.g * (1 - 0.6 * p.far) * (this.levels[p.i] ?? 1), layer: p.i });
  }
  // how hot a note is in the memory (0 without the heat), and the bar's scale degree whose note is the n-th hottest
  hot(pc) { return this.heat ? this.heat[pc] || 0 : 0; }
  hotDeg(K, d, n) { const ds = [0, 1, 2, 3, 4, 5, 6].map(k => [this.hot(pcOf(semi(K, d, k))), k]).sort((a, b) => b[0] - a[0]); return ds[Math.min(n, 6)][1]; }
  here(k, around) { const c = this.st && this.st.cur; if (!c) return fq(around + [0, 2, 3, 5, 7, 8, 10][((k % 7) + 7) % 7] + 12 * Math.floor(k / 7)); return fq(semi(c.K, c.d, k) + near(semi(c.K, c.d, 0), around) - semi(c.K, c.d, 0)); }
  // what the field did: discoveries ring a chord, bans thud, rule changes run up the mode, a shared find swells
  stat(s) {
    const t = currentTime + 0.02;
    for (const e of s.ev) {
      if (e.k === "disc") (CHORD[e.kind] || [0]).forEach(step => this.tone(t + Math.max(0, step) * 0.03, this.here(step, 31), { role: R_ARP, d: e.kind === 0 ? 1.2 : 2.4, g: e.kind === 0 ? 0.035 : 0.06, pan: e.pan, vel: 0.55 + 0.4 * Math.random() }));
      else if (e.k === "ban") this.tone(t + 0.05, 92, { type: 0, glide: 0.5, d: 0.45, g: 0.16, lp: 400, pan: e.pan });
      else if (e.k === "evo") for (let k = 0; k < 7; k++) this.tone(t + k * 0.075, this.here(k, 14), { role: R_LEAD, d: 1.4, g: 0.045, pan: e.pan + (k - 3) * 0.1, layer: 3 });
      else if (e.k === "shared") e.who.forEach((i, q) => { for (const k of [0, 2, 4]) this.tone(t + q * 0.12, this.here(k + 2 * (i % 3), 14), { role: R_KEYS, a: 0.5, d: 4.5, g: 0.04, pan: (q - e.who.length / 2) * 0.4 }); });
    }
  }
  process(inputs, outputs) {
    const out = outputs[0], L = out[0], R = out[1] || out[0], n = L.length, sr = sampleRate, t0 = currentTime;
    if (!this.on && this.master < 1e-4 && !this.v.length) { L.fill(0); if (R !== L) R.fill(0); return true; }
    // compose half a second ahead
    if (this.on) {
      if (!this.st) { const b0 = this.resumeAt ? Math.floor(this.resumeAt / 8) * 8 : 0; this.st = { bar: b0, next: t0 + 0.15, bars: [], vm: 12, K: null, cur: null, call: null, bpm: 120 }; }
      if (this.st.next < t0) this.st.next = t0 + 0.1;
      if (this.pb) this.playSched(t0);   // a shared song is playing: the band pauses its own writing
      else while (this.st.next < t0 + 0.5) { this.playBar(this.st.next); this.st.bar++; this.st.next += BAR; }   // BAR is the bar just played
    }
    // notes due in this block start now (at their sample); the rest wait
    const tEnd = t0 + n / sr; let due = NONE; if (this.q.some(q => q.t < tEnd)) { due = []; const keep = []; for (const q of this.q) (q.t < tEnd ? due : keep).push(q); this.q = keep; }
    const starts = due.length === 0 ? NONE : due.map(q => ({ q, at: Math.max(0, Math.min(n - 1, Math.round((q.t - t0) * sr))) })).sort((a, b) => a.at - b.at); let si = 0;
    const dt = 1 / sr, mT = this.on ? 0.9 : 0, dr = this.dr, rv = this.rv, rz = this.rz, W = this.wow, S = this.sim, lo = this.lofi;
    const wowD = 0.0016 + 0.004 * S.stuck;   // tape wow: deeper when the field is stuck
    const G0 = this.gclock(t0), dG = dt / (7 * BAR), DV = this.div;   // the global clock's phase at this block, and its step a sample
    if (this.ML.length < n) { this.XL = this.XL.map(() => new Float32Array(n)); this.XR = this.XR.map(() => new Float32Array(n)); this.ML = new Float32Array(n); this.MR = new Float32Array(n); this.SL = new Float32Array(n); this.SR = new Float32Array(n); this.DLs = new Float32Array(n); this.DRs = new Float32Array(n); this.DK = new Float32Array(n); }
    const XL = this.XL, XR = this.XR, DK = this.DK, SL = this.SL, SR = this.SR, DLs = this.DLs, DRs = this.DRs; for (let b = 0; b < 6; b++) { XL[b].fill(0); XR[b].fill(0); } SL.fill(0); SR.fill(0); DLs.fill(0); DRs.fill(0);
    const KT = this.kit, A = this.acc, kLo = 1 - Math.exp(-4 * Math.PI * 250 / sr), kHi = 1 - Math.exp(-4 * Math.PI * 2500 / sr);
    const wall0 = Date.now();
    if (this.on && LITE_EVO[this.lite]) { this.evoStep(); if (t0 >= (this.evoNext || 0)) { this.evoNext = t0 + BAR / 4; if (!this.evo) this.evoStart(t0); } if (t0 - this.winT >= 2 * BAR) { this.winT = t0; this.windowEnd(); } }
    for (let i = 0; i < n; i++) {
      while (si < starts.length && starts[si].at <= i) this.start(starts[si++].q);
      this.master += (mT - this.master) * 0.0004;
      { const Gi = G0 + i * dG; W.a = Gi * DV.wow; W.a -= Math.floor(W.a); W.b = Gi * DV.flutter; W.b -= Math.floor(W.b); } const wowF = 1 + wowD * sine(W.a) + 0.0005 * sine(W.b);
      for (let k = this.v.length - 1; k >= 0; k--) {
        const v = this.v[k]; if (v.n > v.end || (v.n > v.an && v.env < 2e-5 && v.ck < 1e-6)) { this.v.splice(k, 1); continue; }   // gone below hearing: let it go early
        if (v.n < v.an) v.env += v.ai; else v.env *= v.dec; if (v.n === v.cut) v.dec = v.damp;
        if (v.gf !== 1) v.f *= v.gf;
        let f = v.f * wowF;
        if (v.fm) { v.mph += f * v.fm * dt; v.mph -= v.mph | 0; f += sine(v.mph) * v.idx; v.idx *= v.idec; }
        v.ph += f * dt; v.ph -= Math.floor(v.ph);
        const ph = v.ph; let x; if (v.type === 7) { const tb = v.tb, xp = ph * TL, ii = xp | 0; x = tb[ii] + (tb[ii + 1] - tb[ii]) * (xp - ii);
          if (v.det > 1) { v.ph2 += f * v.det * dt; v.ph2 -= v.ph2 | 0; const yp = v.ph2 * TL, jj = yp | 0; x = 0.6 * (x + tb[jj] + (tb[jj + 1] - tb[jj]) * (yp - jj)); }
          if (v.ia1 > 1e-4) { v.q1 += f * v.ir1 * dt; v.q1 -= v.q1 | 0; x += v.ia1 * sine(v.q1); v.ia1 *= v.iad; }
          if (v.ia2 > 1e-4) { v.q2 += f * v.ir2 * dt; v.q2 -= v.q2 | 0; x += v.ia2 * sine(v.q2); v.ia2 *= v.iad; }
          if (v.k > v.kmin) v.k *= v.kd; }
        else if (v.type === 5) { v.ph2 += f * v.det * dt; v.ph2 -= Math.floor(v.ph2); x = (ph + v.ph2 - 1) * 0.55 + 0.35 * sine(ph); }
        else if (v.type === 6) { x = 2 * ph - 1; if (v.k > v.kmin) v.k *= v.kd; }
        else if (v.type === 4) { const p2 = 2 * ph, p3 = 3 * ph; x = (sine(ph) + 0.3 * sine(p2 - (p2 | 0)) + 0.1 * sine(p3 - (p3 | 0))) * 0.8; } else x = v.type === 0 ? sine(ph) : v.type === 1 ? 1 - 4 * Math.abs(ph - 0.5) : v.type === 2 ? (ph < 0.5 ? 0.8 : -0.8) : 2 * ph - 1;
        v.y += (x - v.y) * v.k; let s = v.y * v.env;
        // the press: a soft thud of low-passed noise (a fingertip on skin, not a tick), and under breathy sounds a breath
        if (v.ck > 1e-6) { v.zp += (Math.random() * 2 - 1 - v.zp) * 0.12; s += v.zp * v.ck * 1.6; v.ck *= v.ckd; }
        if (v.br) { v.bz += (Math.random() * 2 - 1 - v.bz) * v.bk; s += v.bz * v.env * v.br; }   XL[v.bus][i] += s * v.gl; XR[v.bus][i] += s * v.gr;   // the key's click, as hard as the press
        if (v.tri) { v.pa += f * v.ma * dt; v.pa -= v.pa | 0; v.pb += f * v.mb * dt; v.pb -= v.pb | 0; let xa, xb;
          if (v.type === 7) { const tb = v.tb; let q = v.pa * TL, j = q | 0; xa = tb[j] + (tb[j + 1] - tb[j]) * (q - j); q = v.pb * TL; j = q | 0; xb = tb[j] + (tb[j + 1] - tb[j]) * (q - j); }
          else { xa = wave(v.type, v.pa); xb = wave(v.type, v.pb); }
          v.ya += (xa - v.ya) * v.k; v.yb += (xb - v.yb) * v.k; const sa = v.ya * v.env, sb = v.yb * v.env, al = sa * v.al + sb * v.bl, ar = sa * v.ar + sb * v.br;
          XL[v.bus][i] += al; XR[v.bus][i] += ar; SL[i] += s * v.gl * v.sc + al * v.so; SR[i] += s * v.gr * v.sc + ar * v.so; }
        v.n++;
      }
      // the drums
      for (let k = this.dv.length - 1; k >= 0; k--) {
        const D = this.dv[k], a = D.a * dt; let s2 = 0;
        if (D.kind === "k") { const f = this.kickF + (KT.kf0 - this.kickF) * Math.exp(-a / KT.kpd); D.ph += f * dt; D.ph -= Math.floor(D.ph); s2 = sine(D.ph) * Math.exp(-a / (KT.kad * D.dr)) * 0.15 + (a < 0.003 ? (Math.random() * 2 - 1) * KT.kcl * D.vel : 0); if (a > 4 * KT.kad * D.dr + 0.05) { this.dv.splice(k, 1); continue; } XL[4][i] += s2 * D.vel; XR[4][i] += s2 * D.vel; }
        else { const nz = Math.random() * 2 - 1, hp = nz - D.x1; D.x1 = nz;
          if (D.kind === "s" || D.kind === "g") { D.ph += KT.sf * dt; D.ph -= Math.floor(D.ph); D.lp += (nz - D.lp) * KT.snz; s2 = (D.lp - nz * 0.3) * Math.exp(-a / (KT.sd * D.dr)) * 0.065 + sine(D.ph) * Math.exp(-a / 0.05) * KT.sb; if (a > 4 * KT.sd * D.dr + 0.03) { this.dv.splice(k, 1); continue; } XL[4][i] += s2 * D.vel * 1.1; XR[4][i] += s2 * D.vel * 0.9; }
          else { D.lp += (hp - D.lp) * KT.hbr; s2 = D.lp * Math.exp(-a / ((D.kind === "o" ? 4 : 1) * KT.hd * D.dr)) * 0.04; if (a > (D.kind === "o" ? 16 : 5) * KT.hd * D.dr + 0.02) { this.dv.splice(k, 1); continue; } XL[4][i] += s2 * D.vel * 0.8; XR[4][i] += s2 * D.vel * 1.2; } }
        D.a++;
      }
      // the Reese, into the bass bus
      rz.g += ((this.on ? rz.gT : 0) - rz.g) * 0.0002; const now = t0 + i * dt;
      while (rz.rq.length && rz.rq[0].t <= now) { const e = rz.rq.shift(); rz.ft = e.f; rz.glk = e.gl; }
      if (rz.g > 1e-4) {
        rz.f += (rz.ft - rz.f) * (rz.glk || 0.002); rz.lph += dt / (BAR * 2); rz.lph -= rz.lph | 0; rz.fph += dt / (BAR * (S.cx > 0.6 ? 1 : 2)); rz.fph -= rz.fph | 0;
        const det = (0.002 + 0.009 * S.div) * (0.55 + 0.45 * sine(rz.lph));   // the detune breathes over two bars: the beating slows and quickens
        rz.p1 += rz.f * (1 - det) * dt; rz.p1 -= rz.p1 | 0; rz.p2 += rz.f * (1 + det) * dt; rz.p2 -= rz.p2 | 0; rz.p3 += rz.f * 0.5 * dt; rz.p3 -= rz.p3 | 0;
        const x = (2 * rz.p1 - 1) + (2 * rz.p2 - 1), fc = rz.base * (1 - 0.35 * S.stuck) * (1 + (0.8 + 2.2 * S.cx) * (0.5 - 0.5 * Math.cos(2 * Math.PI * rz.fph))), F = 2 * Math.sin(Math.PI * Math.min(fc, sr / 7) / sr);
        rz.low += F * rz.band; const hi = x - rz.low - 0.45 * rz.band; rz.band += F * hi;
        const out = (Math.tanh(rz.low * 1.6) * 0.04 + sine(rz.p3) * 0.022) * rz.g; XL[5][i] += out * (1 + 0.15 * (2 * rz.p1 - 1)); XR[5][i] += out * (1 + 0.15 * (2 * rz.p2 - 1));
      }
      // the kick ducks the bass bus, whatever the bass is
      this.duck += (1 - this.duck) * (1 - Math.exp(-dt / (BAR / 10))); DK[i] = this.duck;
    }
    // each bus through its own evolving chain, a block at a time, measured as it goes
    const ML = this.ML, MR = this.MR; ML.fill(0); MR.fill(0);
    { const xl5 = XL[5], xr5 = XR[5]; for (let i = 0; i < n; i++) { xl5[i] *= DK[i]; xr5[i] *= DK[i]; } }
    for (let b = 0; b < 6; b++) { const xl = XL[b], xr = XR[b]; this.runChain(this.chains[b], xl, xr, n, dt); let ss = 0, pk = A.pk[b], bl = this.bLo[b], bh = this.bHi[b], sl = 0, sh = 0;
      for (let i = 0; i < n; i++) { ML[i] += xl[i]; MR[i] += xr[i]; }
      if (b === 0 || b === 2) { const sd = b === 0 ? 1 : 0.3; for (let i = 0; i < n; i++) { DLs[i] += xl[i] * sd; DRs[i] += xr[i] * sd; } }   // the delay's send: the lead, a little arp
      for (let i = 0; i < n; i += 2) { const yl = xl[i], yr = xr[i]; ss += yl * yl + yr * yr; const ap = yl > 0 ? yl : -yl, aq = yr > 0 ? yr : -yr; if (ap > pk) pk = ap; if (aq > pk) pk = aq;
        const m = (yl + yr) * 0.5; bl += (m - bl) * kLo; bh += (m - bh) * kHi; const hv = m - bh; sl += 2 * bl * bl; sh += 2 * hv * hv; }
      A.ss[b] += 2 * ss; A.pk[b] = pk; this.lv[b] += 2 * ss;   // every other sample is plenty to measure by
      A.lo[b] += 2 * sl; A.hi[b] += 2 * sh; this.bLo[b] = bl; this.bHi[b] = bh; }
    A.n += n; this.lvN += n;
    const mbL = this.mb.bl.length, dL = Math.min(mbL - 1, Math.round(BAR / 4 * sr)), dM = Math.min(mbL - 1, Math.round(BAR / 4 * 0.75 * sr)), dH = Math.min(mbL - 1, Math.round(BAR / 12 * sr));
    // the knobs glide to where the listener set them; the phaser's sweep is worked out once a block (it moves slowly)
    const FV = this.fxv, FK = this.fxk; for (const k in FK) FV[k] += (FK[k] - FV[k]) * 0.02;
    const PH = this.ph; PH.lfo = G0 * DV.phaser; PH.lfo -= Math.floor(PH.lfo);
    const fcP = 220 * Math.pow(2, FV.phDepth * 3.8 * (0.5 + 0.5 * sine(PH.lfo))), tP = Math.tan(Math.PI * Math.min(fcP, sr * 0.4) / sr), aP = (1 - tP) / (1 + tP);
    // the reverb's gate: in the busy parts it opens on each beat and shuts after part of it (a gated reverb); in the
    // calm parts an LFO breathes it once a bar, fullest on the downbeat
    const stG = this.st, partG = stG ? stG.part : "", calmG = partG === "intro" || partG === "break" || partG === "outro" || !partG, holdG = partG === "build" ? 0.4 : partG === "full" ? 0.7 : 0.55;
    const PD = this.pd, PDN = PD.bl.length, PIV = { intro: 0, groove: 0, verse: -12, build: 7, full: -5, break: -12, outro: 0 };
    FK.dPitch = PIV[partG] ?? 0; PD.D = Math.min(1.8, 7 * BAR / DV.delay); PD.T = FV.dFade * (calmG ? 1.4 : 1); PD.fb = Math.min(0.85, Math.pow(10, -3 * PD.D / PD.T));
    { const q = G0 * DV.pitch; PD.ratio = Math.pow(2, (FV.dPitch + 0.07 * sine(q - Math.floor(q))) / 12); }
    const PDs = Math.round(PD.D * sr), PDW = Math.round(0.07 * sr), dphi = (1 - PD.ratio) / PDW;
    const fxOn = this.lite < 3, GR = this.gr, GN = GR.bl.length, EAR = this.ear, mic = EAR.mic && inputs && inputs[0] && inputs[0][0] ? inputs[0][0] : null;
    for (let i = 0; i < n; i++) {
      let l = ML[i], r = MR[i]; const now = t0 + i * dt;
      // the listener: two bands' onsets (lows and highs), a hundred frames a second, kept for six seconds
      { const x = mic ? mic[i] * 4 : (l + r) * 0.5; EAR.lp += (x - EAR.lp) * 0.02; EAR.lp2 += (x - EAR.lp2) * 0.25; const hi = x - EAR.lp2; EAR.el += EAR.lp * EAR.lp; EAR.eh += hi * hi;
        if (++EAR.k >= EAR.hop) { const a = Math.log(1e-7 + EAR.el / EAR.hop), b = Math.log(1e-7 + EAR.eh / EAR.hop); EAR.env[EAR.w] = Math.max(0, a - EAR.pl) + Math.max(0, b - EAR.phh); EAR.pl = a; EAR.phh = b; EAR.el = EAR.eh = 0; EAR.k = 0; if (++EAR.w >= EAR.env.length) EAR.w = 0; EAR.frames++; } }
      // the multiband delay: low, middle and high bands, each echoing on its own beat-locked time (a beat, a dotted
      // eighth, an eighth-note triplet); the middle echo's loudness sweeps a resonant filter over the live middle band
      { const M = this.mb, x = (l + r) * 0.5, L = M.bl.length; M.lo += (x - M.lo) * 0.028; M.mi += (x - M.mi) * 0.3;
        const lo = M.lo, hi = x - M.mi, mid = M.mi - M.lo; let a = M.w - dL; if (a < 0) a += L; let b2 = M.w - dM; if (b2 < 0) b2 += L; let c2 = M.w - dH; if (c2 < 0) c2 += L;
        const yl = M.bl[a], ym = M.bm[b2], yh = M.bh[c2];
        M.bl[M.w] = lo * 0.5 + yl * 0.25; M.bm[M.w] = mid + ym * 0.42; M.bh[M.w] = hi + yh * 0.38; if (++M.w >= L) M.w = 0;
        M.env += (Math.abs(ym) - M.env) * 0.0015; const fc = 350 + 2600 * Math.min(1, M.env * 14), F = 2 * Math.sin(Math.PI * Math.min(fc, sampleRate / 6) / sampleRate);
        M.sl += F * M.sb; const shp = mid - M.sl - 0.35 * M.sb; M.sb += F * shp;
        l += ym * 0.2 + yl * 0.12 + M.sb * 0.22; r += yh * 0.22 + yl * 0.12 + M.sb * 0.22; }
      dr.g += ((this.on ? 0.006 : 0) - dr.g) * 0.0002; let dsum = 0;
      // mains against mains-plus-the-beat: their sum swells and fades at exactly the tempo, peaking on the downbeat
      if (dr.pend && now >= dr.pend.at) { dr.secT = dr.pend.at; dr.mainsF = dr.pend.F; dr.pend = null; }
      if (dr.g > 1e-5) { const tt = now - dr.secT, p1 = 50 * tt, p2 = dr.mainsF * tt, m = (sine(p1 - Math.floor(p1)) + sine(p2 - Math.floor(p2))) * dr.g * 0.6; l += m; r += m; }
      // the phaser: six allpasses with feedback, mixed with the dry signal
      if (fxOn) { const zl = PH.zl, zr = PH.zr; let xl = l + PH.ol * FV.phFb, xr = r + PH.or * FV.phFb;
        for (let k = 0; k < 6; k++) { const yl = -aP * xl + zl[k]; zl[k] = xl + aP * yl; xl = yl; const yr = -aP * xr + zr[k]; zr[k] = xr + aP * yr; xr = yr; }
        PH.ol = xl; PH.or = xr; l += (xl - l) * FV.phMix; r += (xr - r) * FV.phMix; }
      // the pitch delay: two read heads half a window apart sweep through it at the shifted speed, crossfaded, so every
      // repeat comes back at the new pitch; the feedback is darkened and crossed left to right, so echoes ping-pong
      if (fxOn) { const bl = PD.bl, br = PD.br; let ph2 = PD.phi + 0.5; if (ph2 >= 1) ph2 -= 1;
        let p = PD.w - PDs - PDW * PD.phi; if (p < 0) p += PDN; let j = p | 0, fr = p - j, j2 = j + 1 === PDN ? 0 : j + 1; const al = bl[j] + (bl[j2] - bl[j]) * fr, ar = br[j] + (br[j2] - br[j]) * fr;
        p = PD.w - PDs - PDW * ph2; if (p < 0) p += PDN; j = p | 0; fr = p - j; j2 = j + 1 === PDN ? 0 : j + 1; const cl2 = bl[j] + (bl[j2] - bl[j]) * fr, cr2 = br[j] + (br[j2] - br[j]) * fr;
        const w1 = sine(PD.phi * 0.5), g1 = w1 * w1, g2 = 1 - g1, yl = al * g1 + cl2 * g2, yr = ar * g1 + cr2 * g2;
        PD.dl += (yl - PD.dl) * 0.3; PD.dr += (yr - PD.dr) * 0.3; bl[PD.w] = DLs[i] + PD.dr * PD.fb; br[PD.w] = DRs[i] + PD.dl * PD.fb; if (++PD.w >= PDN) PD.w = 0;
        PD.phi += dphi; PD.phi -= Math.floor(PD.phi); l += yl * PD.mix; r += yr * PD.mix; }
      // the granulator: the last two seconds, read back as short windowed grains from scattered places, on a clock
      if (fxOn) { GR.bl[GR.w] = l; GR.br[GR.w] = r;
        const gIdx = Math.floor((G0 + i * dG) * DV.grains); if (gIdx !== GR.last && this.on) { GR.last = gIdx; if (GR.g.length < 10) { const fromD = Math.random() < 0.5, rate = fromD ? PD.ratio : Math.random() < 0.12 ? 0.5 : 1, len = Math.max(64, Math.round(FV.grSize * sr)), NN = fromD ? PDN : GN, wh = fromD ? PD.w : GR.w;
          const back = Math.ceil(len * Math.max(1, rate)) + 2 + Math.round((0.05 + FV.grSpray * 1.5 * Math.random()) * sr);
          const pan = (Math.random() * 2 - 1) * 0.7, pp = (pan + 1) * Math.PI / 4; GR.g.push({ sl: fromD ? PD.bl : GR.bl, sr: fromD ? PD.br : GR.br, pos: (wh - Math.min(NN - len * 3 - 2, back) + NN) % NN, rate, n: 0, len, gl: Math.cos(pp), gr: Math.sin(pp) }); } }
        let gl = 0, grr = 0; for (let k = GR.g.length - 1; k >= 0; k--) { const g = GR.g[k], ph = g.n / g.len; if (ph >= 1) { GR.g.splice(k, 1); continue; }
          const SLb = g.sl, SRb = g.sr, NN = SLb.length, w = sine(ph * 0.5), win = w * w, p = g.pos + g.n * g.rate, j = Math.floor(p), fr = p - j, a = j % NN, b = (j + 1) % NN, xs = (SLb[a] + (SLb[b] - SLb[a]) * fr + SRb[a] + (SRb[b] - SRb[a]) * fr) * 0.5 * win;
          gl += xs * g.gl; grr += xs * g.gr; g.n++; }
        if (++GR.w >= GN) GR.w = 0; l += gl * FV.grMix; r += grr * FV.grMix; }
      // reverb on the sum
      // each note's three fundamentals come in on their own sends, left and right, so they sit at their places in the room
      rv.wet += (rv.wetT - rv.wet) * 0.00005; const inp = (l + r) * 0.5 * 0.2, inL = inp + SL[i] * 0.3 * this.master, inR = inp + SR[i] * 0.3 * this.master; let wl = 0, wr = 0;
      for (let k = 0; k < rv.cl.length; k++) { const c = rv.cl[k], o = c.b[c.i]; c.f = o * 0.8 + c.f * 0.2; c.b[c.i] = inL + c.f * 0.84; if (++c.i >= c.b.length) c.i = 0; wl += o; }
      for (let k = 0; k < rv.cr.length; k++) { const c = rv.cr[k], o = c.b[c.i]; c.f = o * 0.8 + c.f * 0.2; c.b[c.i] = inR + c.f * 0.84; if (++c.i >= c.b.length) c.i = 0; wr += o; }
      for (let k = 0; k < rv.al.length; k++) { const a = rv.al[k], o = a.b[a.i]; a.b[a.i] = wl + o * 0.5; if (++a.i >= a.b.length) a.i = 0; wl = o - wl; }
      for (let k = 0; k < rv.ar.length; k++) { const a = rv.ar[k], o = a.b[a.i]; a.b[a.i] = wr + o * 0.5; if (++a.i >= a.b.length) a.i = 0; wr = o - wr; }
      { let gt = 1; if (this.clk) { const Gi = G0 + i * dG; if (calmG) { const q = Gi * DV.reverb + 0.25; gt = 0.45 + 0.55 * (0.5 + 0.5 * sine(q - Math.floor(q))); } else { const q = Gi * DV.gate; gt = q - Math.floor(q) < holdG ? 1 : 0.1; } }
        this.gate += (gt - this.gate) * (gt > this.gate ? 0.02 : 0.0012); wl *= this.gate; wr *= this.gate; }
      l = (l + wl * rv.wet) * 2.2 * this.master; r = (r + wr * rv.wet) * 2.2 * this.master;
      // lofi: a dark master (about 5 kHz) and vinyl crackle
      lo.l += (l - lo.l) * 0.5; lo.r += (r - lo.r) * 0.5; l = lo.l; r = lo.r;
      if (this.master > 0.01) { if (Math.random() < 3 / sr) lo.ck = (Math.random() * 0.5 + 0.5) * 0.05; if (lo.ck > 1e-4) { const c = lo.ck * (Math.random() * 2 - 1); l += c * this.master; r += c * this.master * 0.8; lo.ck *= 0.93; } }
      // the limiter: fast down, slow up, then a soft knee so nothing clips
      const pk = Math.max(Math.abs(l), Math.abs(r)), want = pk > 0.8 ? 0.8 / pk : 1; this.lim = want < this.lim ? want : this.lim + (1 - this.lim) * 0.0002;
      l *= this.lim; r *= this.lim; L[i] = Math.tanh(l * 1.1) * 0.92; if (R !== L) R[i] = Math.tanh(r * 1.1) * 0.92;
      const M = this.meter; if (pk > M.pk) M.pk = pk; if (this.lim < M.minLim) M.minLim = this.lim;
    }
    if (t0 - EAR.at >= 0.5 && EAR.frames >= 300) { EAR.at = t0; this.listen(); }
    // a meter for the page every two seconds: voices, the loudest moment before the limiter, how hard it limited
    // the governor: what share of each block's time this block took, averaged over a second (Date's milliseconds are
    // coarse, but over hundreds of blocks they average out); over 45% it steps down, under 18% for ten seconds back up
    const LD = this.ld; LD.ms += Date.now() - wall0; LD.blocks++;
    if (LD.blocks * n >= sr) { const load = LD.ms / (LD.blocks * n / sr * 1000); this.load = load; LD.ms = 0; LD.blocks = 0;
      if (load > 0.45) { LD.cool = 0; if (++LD.hot >= 2 && this.lite < 3) { this.lite++; LD.hot = 0; this.liteTrim(); } } else { LD.hot = 0; if (load < 0.18 && ++LD.cool >= 10 && this.lite > 0) { this.lite--; LD.cool = 0; } } }
    const M = this.meter; M.maxV = Math.max(M.maxV, this.v.length); M.n += n;
    if (M.n >= sampleRate * 2) { this.port.postMessage({ t: "meter", voices: M.maxV, pk: +M.pk.toFixed(3), lim: +M.minLim.toFixed(3), q: this.q.length, load: +(this.load || 0).toFixed(2), lite: this.lite, lv: Array.from(this.lv, x => +Math.sqrt(x / Math.max(1, this.lvN)).toFixed(4)) }); this.lv.fill(0); this.lvN = 0; this.meter = { n: 0, pk: 0, minLim: 1, maxV: 0 }; }
    return true;
  }
}
registerProcessor("hexband", Band);

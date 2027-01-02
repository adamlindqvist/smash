// Synthesizes every sound effect, so there are no recordings to license. Run: npm run sounds
import { mkdirSync, writeFileSync } from 'node:fs';

const RATE = 32_000, OUT = new URL('../src/audio/sounds/', import.meta.url);
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const pick = (min, max) => min + ((rnd() + 1) / 2) * (max - min);

const silence = (seconds) => new Float32Array(Math.round(seconds * RATE));
/** Adds `voice(t, u)` from `at` for `length` seconds; u runs 0-1. */
function add(out, at, length, voice) {
  const from = Math.round(at * RATE), n = Math.round(length * RATE);
  for (let i = 0; i < n && from + i < out.length; i++) out[from + i] += voice(i / RATE, i / n);
}
/** Oscillator whose pitch follows `hz(u)`. */
function tone(hz, shape = Math.sin) {
  let phase = 0;
  return (u) => shape((phase += (hz(u) * Math.PI * 2) / RATE));
}
const triangle = (p) => (2 / Math.PI) * Math.asin(Math.sin(p));
/** Resonant noise filter whose centre follows `hz(u)`. */
function band(hz, q) {
  let low = 0, mid = 0;
  return (u) => {
    const f = 2 * Math.sin((Math.PI * Math.min(hz(u), RATE / 7)) / RATE);
    low += f * mid;
    mid += f * (rnd() - low - mid / q);
    return mid;
  };
}
function lowNoise(hz) {
  let y = 0;
  const k = 1 - Math.exp((-2 * Math.PI * hz) / RATE);
  return () => (y += (rnd() - y) * k);
}
/** Hollow plastic knock: a few short, slightly out-of-tune resonances. */
function knock(out, at, hz, gain, length = 0.07) {
  for (const [ratio, level] of [[1, 1], [1.83, 0.55], [2.71, 0.3]]) {
    const o = tone(() => hz * ratio);
    add(out, at, length, (t, u) => o(u) * level * gain * Math.exp(-t * (46 + ratio * 16)) * Math.min(1, t * 2500));
  }
}
function thump(out, at, from, to, length, gain) {
  const o = tone((u) => to + (from - to) * Math.exp(-u * 7));
  add(out, at, length, (t, u) => o(u) * gain * (1 - u) ** 1.7 * Math.min(1, t * 700));
}

/** A small bell. */
function chime(out, at, hz, gain, length) {
  for (const [ratio, level] of [[1, 1], [2, 0.35], [3.01, 0.14]]) { const o = tone(() => hz * ratio); add(out, at, length, (t, u) => o(u) * level * gain * 0.5 * (1 - u) ** 1.8 * Math.min(1, t * 600)); }
}

/** A big, kind cartoon voice: a buzzing throat heard through a few mouth resonances. */
function voice(length, hz, formants, breath) {
  const out = silence(length), throat = tone(hz, (p) => { const x = (p / (Math.PI * 2)) % 1; return 1 - 2 * x; });
  const mouth = formants.map(([f, level]) => {
    // Classic two-pole resonator.
    const r = Math.exp((-Math.PI * f * 0.13) / RATE), b1 = 2 * r * Math.cos((2 * Math.PI * f) / RATE), b2 = -r * r, gain = (1 - r) * 4;
    let y1 = 0, y2 = 0;
    return (x) => { const y = gain * x + b1 * y1 + b2 * y2; y2 = y1; y1 = y; return y * level; };
  });
  add(out, 0, length, (t, u) => {
    const source = throat(u) + rnd() * breath, shape = Math.min(1, t * 45) * (1 - u) ** 0.8;
    return mouth.reduce((sum, m) => sum + m(source), 0) * shape;
  });
  return out;
}

const sounds = {
  swing() {
    const out = silence(0.24), air = band((u) => 380 + 1500 * Math.sin(Math.PI * u) ** 2, 2.6);
    add(out, 0, 0.24, (_, u) => air(u) * Math.sin(Math.PI * u ** 0.7) ** 2);
    return [out, 0.5];
  },
  hit() {
    const out = silence(0.42), slap = lowNoise(2600);
    thump(out, 0, 190, 46, 0.4, 1.1);
    add(out, 0, 0.06, (t) => slap() * 2.2 * Math.exp(-t * 70));
    knock(out, 0.002, 330, 0.8, 0.12);
    knock(out, 0.05, 610, 0.3);
    return [out, 0.95];
  },
  crash() {
    const out = silence(1.15), dust = lowNoise(1500);
    thump(out, 0, 160, 38, 0.55, 1.2);
    add(out, 0, 0.35, (t) => dust() * 1.6 * Math.exp(-t * 13));
    for (let i = 0; i < 30; i++) { const at = 0.01 + pick(0, 1) ** 1.8 * 0.95; knock(out, at, pick(420, 1900), pick(0.2, 0.55) * (1 - at * 0.7), 0.08); }
    return [out, 0.95];
  },
  land() {
    const out = silence(0.3), grit = lowNoise(700);
    thump(out, 0, 125, 40, 0.28, 1);
    add(out, 0, 0.12, (t) => grit() * 2.4 * Math.exp(-t * 34));
    return [out, 0.8];
  },
  step() {
    const out = silence(0.12);
    thump(out, 0, 135, 62, 0.11, 0.9);
    knock(out, 0, 240, 0.25, 0.05);
    return [out, 0.5];
  },
  clack() {
    const out = silence(0.1);
    knock(out, 0, 880, 0.9);
    knock(out, 0.014, 1240, 0.3);
    return [out, 0.6];
  },
  jump() {
    const out = silence(0.2), o = tone((u) => 170 + 300 * u ** 0.7, triangle);
    add(out, 0, 0.2, (t, u) => o(u) * (1 - u) ** 1.3 * Math.min(1, t * 200));
    return [out, 0.5];
  },
  rebuild() {
    const out = silence(1.05);
    for (let i = 0; i < 12; i++) knock(out, 0.03 + i * 0.052, 420 * 2 ** ((i * 1.5) / 12), 0.5);
    for (const [at, hz] of [[0.72, 659], [0.8, 988]]) { const o = tone(() => hz, triangle); add(out, at, 0.24, (t, u) => o(u) * 0.55 * (1 - u) ** 2 * Math.min(1, t * 400)); }
    return [out, 0.65];
  },
  /** Two-handed smash: a longer, darker whoosh. */
  heave() {
    const out = silence(0.36), air = band((u) => 240 + 900 * Math.sin(Math.PI * u ** 1.6) ** 2, 2.4);
    add(out, 0, 0.36, (_, u) => air(u) * Math.sin(Math.PI * u ** 1.3) ** 2);
    return [out, 0.55];
  },
  /** Ground slam: the deepest sound in the game. */
  boom() {
    const out = silence(1.1), earth = lowNoise(420), grit = lowNoise(1800);
    thump(out, 0, 130, 30, 1.0, 1.5);
    thump(out, 0.01, 240, 60, 0.25, 0.7);
    add(out, 0, 0.9, (t) => earth() * 4 * Math.exp(-t * 5.5));
    add(out, 0, 0.1, (t) => grit() * 2 * Math.exp(-t * 45));
    for (let i = 0; i < 9; i++) knock(out, 0.12 + pick(0, 0.6), pick(350, 900), 0.16);
    return [out, 0.98];
  },
  /** Tree: a dry crack and a hollow trunk. */
  wood() {
    const out = silence(0.5), crack = band(() => 1900, 1.6);
    for (const at of [0, 0.018, 0.05, 0.11]) add(out, at, 0.03, (t) => crack(0) * 1.6 * Math.exp(-t * 150));
    knock(out, 0, 210, 1.1, 0.2);
    knock(out, 0.06, 165, 0.7, 0.2);
    thump(out, 0, 120, 60, 0.25, 0.7);
    return [out, 0.85];
  },
  leaves() {
    const out = silence(0.8), rustle = band((u) => 4200 - 1400 * u, 0.9);
    let level = 0;
    add(out, 0, 0.8, (t, u) => {
      if (rnd() > 0.992) level = 1;
      level *= 0.9985;
      return rustle(u) * (0.25 + level) * (1 - u) ** 1.4 * Math.min(1, t * 60);
    });
    return [out, 0.4];
  },
  /** Streetlight and hydrant: a cheerful metal pipe. */
  clang() {
    const out = silence(0.75);
    for (const [hz, level, decay] of [[523, 1, 7], [1318, 0.6, 10], [2211, 0.4, 14], [3140, 0.2, 20]]) { const o = tone(() => hz); add(out, 0, 0.75, (t, u) => o(u) * level * 0.5 * Math.exp(-t * decay) * Math.min(1, t * 3000)); }
    knock(out, 0, 300, 0.7, 0.1);
    return [out, 0.65];
  },
  /** House: walls and roof tumbling down. */
  crumble() {
    const out = silence(1.5), rumble = lowNoise(500);
    thump(out, 0, 140, 36, 0.6, 1.1);
    add(out, 0, 1.2, (t, u) => rumble() * 3 * Math.exp(-t * 3.4) * (1 - u));
    for (let i = 0; i < 44; i++) { const at = 0.01 + pick(0, 1) ** 1.4 * 1.3; knock(out, at, pick(230, 1100), pick(0.2, 0.6) * (1 - at * 0.5), 0.1); }
    return [out, 0.95];
  },
  /** Hydrant: water rushing up, long enough for the whole fountain. */
  water() {
    const out = silence(5), rush = band((u) => 1500 + 300 * Math.sin(u * 40), 0.7), drip = band(() => 3200, 1);
    add(out, 0, 5, (t, u) => (rush(u) * 0.9 + drip(u) * 0.4) * Math.min(1, t * 9) * Math.min(1, (1 - u) * 3.2) * (0.85 + 0.15 * Math.sin(t * 23)));
    return [out, 0.42];
  },
  /** Fence: a row of light sticks. */
  sticks() {
    const out = silence(0.42);
    for (let i = 0; i < 8; i++) knock(out, i * 0.028 + pick(0, 0.02), pick(520, 1150), pick(0.45, 0.8) * (1 - i * 0.07), 0.07);
    return [out, 0.6];
  },
  voiceHa() { return [voice(0.3, (u) => 175 - 55 * u, [[760, 1], [1180, 0.6], [2500, 0.25]], 0.16), 0.6]; },
  voiceHuh() { return [voice(0.24, (u) => 140 - 35 * u, [[600, 1], [1050, 0.5], [2350, 0.2]], 0.08), 0.6]; },
  voiceWoo() { return [voice(0.6, (u) => 170 + 190 * Math.sin(Math.PI * u ** 0.8), [[330, 1], [780, 0.45], [2300, 0.1]], 0.03), 0.55]; },
  /** Sandcastle: a dull thump and a rain of sand. */
  sand() {
    const out = silence(0.6), pour = band((u) => 2600 - 1300 * u, 0.7), body = lowNoise(900);
    thump(out, 0, 140, 55, 0.22, 0.9);
    add(out, 0, 0.16, (t) => body() * 2.6 * Math.exp(-t * 24));
    add(out, 0, 0.6, (t, u) => pour(u) * 0.7 * (1 - u) ** 2 * Math.min(1, t * 120));
    return [out, 0.75];
  },
  /** Feet and bricks in the water. */
  splash() {
    const out = silence(0.55), spray = band((u) => 1300 + 1700 * Math.sin(Math.PI * u ** 0.5), 0.9);
    add(out, 0, 0.5, (t, u) => spray(u) * (1 - u) ** 2 * Math.min(1, t * 90));
    for (let i = 0; i < 5; i++) { const from = pick(380, 760), o = tone((u) => from * (1 + 0.9 * u)); add(out, 0.05 + i * 0.07 + pick(0, 0.03), 0.07, (t, u) => o(u) * 0.35 * Math.sin(Math.PI * u) ** 2); }
    return [out, 0.6];
  },
  /** Trampoline: a big, silly spring. */
  boing() {
    const out = silence(0.75), spring = tone((u) => (150 + 260 * u ** 0.6) * (1 + 0.1 * Math.sin(u * 62) * (1 - u)), triangle), low = tone((u) => 75 + 130 * u ** 0.6);
    thump(out, 0, 150, 60, 0.14, 0.7);
    add(out, 0, 0.72, (t, u) => (spring(u) * 0.8 + low(u) * 0.5) * (1 - u) ** 1.5 * Math.min(1, t * 160));
    return [out, 0.7];
  },
  /** The big beach ball: hollow and full of air. */
  ball() {
    const out = silence(0.34), skin = lowNoise(1500);
    thump(out, 0, 260, 120, 0.32, 1);
    knock(out, 0, 300, 0.45, 0.16);
    add(out, 0, 0.05, (t) => skin() * 1.2 * Math.exp(-t * 80));
    return [out, 0.75];
  },
  /** One coin: two bright notes. */
  coin() {
    const out = silence(0.5);
    chime(out, 0, 1047, 0.7, 0.09);
    chime(out, 0.07, 1568, 1, 0.43);
    return [out, 0.6];
  },
  /** Somebody who sits hidden and cannot keep quiet: hi-hi-hi-hi. */
  giggle() {
    const out = silence(0.8);
    for (const [i, hz] of [430, 480, 455, 400].entries()) {
      const hi = voice(0.13, (u) => hz * (1.08 - 0.22 * u), [[430, 1], [2300, 0.5], [3000, 0.25]], 0.22);
      add(out, i * 0.165, 0.13, (t) => (hi[Math.round(t * RATE)] ?? 0) * (1 - i * 0.12));
    }
    return [out, 0.6];
  },
  /** The piggy bank: two short snorts through the nose. */
  oink() {
    const out = silence(0.42);
    for (const [at, hz, length] of [[0, 210, 0.15], [0.19, 250, 0.2]]) {
      const snort = voice(length, (u) => hz * (0.85 + 0.45 * Math.sin(Math.PI * u)), [[420, 1], [1150, 0.7], [1900, 0.3]], 0.5);
      add(out, at, length, (t) => (snort[Math.round(t * RATE)] ?? 0) * (0.6 + 0.4 * Math.sin(t * 190)));
    }
    return [out, 0.6];
  },
  /** A new hat rises: ta-ta-ta-taaa. */
  fanfare() {
    const out = silence(1.7);
    for (const [at, hz, gain, length] of [[0.12, 523, 0.7, 0.25], [0.26, 659, 0.75, 0.25], [0.4, 784, 0.8, 0.25], [0.56, 1047, 1, 1.1], [0.56, 784, 0.5, 1.1], [0.56, 1319, 0.45, 1.1]]) chime(out, at, hz, gain, length);
    return [out, 0.6];
  },
  /** A small dinosaur: two quick, curious peeps. */
  chirp() {
    const out = silence(0.36);
    for (const [at, hz, length] of [[0, 520, 0.12], [0.16, 640, 0.18]]) {
      const peep = voice(length, (u) => hz * (0.9 + 0.5 * Math.sin(Math.PI * u ** 0.8)), [[900, 1], [1900, 0.6], [3100, 0.2]], 0.05);
      add(out, at, length, (t) => peep[Math.round(t * RATE)] ?? 0);
    }
    return [out, 0.55];
  },
  /** The big dinosaur: deep, long and friendly. */
  bellow() { return [voice(1.1, (u) => 92 + 46 * Math.sin(Math.PI * u ** 0.6) + 3 * Math.sin(u * 60), [[300, 1], [620, 0.7], [1500, 0.15]], 0.05), 0.7]; },
  /** The volcano clears its throat. */
  rumble() {
    const out = silence(1.5), earth = lowNoise(190), spit = band((u) => 700 + 500 * Math.sin(u * 30), 0.9);
    thump(out, 0, 95, 30, 0.9, 1);
    add(out, 0, 1.5, (t, u) => earth() * 5 * Math.sin(Math.PI * u ** 0.45) * (0.75 + 0.25 * Math.sin(t * 38)));
    add(out, 0.08, 1.1, (t, u) => spit(u) * 0.35 * (1 - u) ** 1.6 * Math.min(1, t * 12));
    return [out, 0.9];
  },
};

function wav(samples, peak) {
  const loudest = samples.reduce((m, v) => Math.max(m, Math.abs(Math.tanh(v))), 1e-6), data = Buffer.alloc(44 + samples.length * 2);
  data.write('RIFF', 0); data.writeUInt32LE(36 + samples.length * 2, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(samples.length * 2, 40);
  const fade = Math.round(RATE * 0.006);
  samples.forEach((v, i) => {
    const end = Math.min(1, (samples.length - 1 - i) / fade); // no click at the end
    data.writeInt16LE(Math.round((Math.tanh(v) / loudest) * peak * end * 32767), 44 + i * 2);
  });
  return data;
}

mkdirSync(OUT, { recursive: true });
for (const [name, make] of Object.entries(sounds)) {
  const [samples, peak] = make();
  writeFileSync(new URL(`${name}.wav`, OUT), wav(samples, peak));
  console.log(name.padEnd(8), `${(samples.length / RATE).toFixed(2)} s`);
}

// Web Audio DSP graph, procedural foley synthesiser, loops and Walkman player.
// Loaded as its own chunk by src/audio.ts; never creates an AudioContext or fetches media on its own.
//
// Ambient distance low-pass & volume-ducking curve (`setInside`) adapted from
// henryjeff/portfolio-website (src/Application/Audio/AudioSources.ts),
// Copyright (c) 2022–2024 Henry Heffernan (MIT License).

import { acoustics, beds, type FieldBed } from "./cabin-acoustics";
import type { Cue } from "./audio";

type LoopName = "room" | "hum";

const MASTER_GAIN = 0.42;

const URLS = {
  music: "/audio/music.mp3",
  tapeIn: "/audio/tape-insert.mp3",
  tapeBtn1: "/audio/tape-button.mp3",
  tapeBtn2: "/audio/tape-button-2.mp3",
  phoneUp: "/audio/phone-up.mp3",
  phoneDn: "/audio/phone-down.mp3",
  paper: "/audio/paper.mp3",
  shutter: "/audio/shutter.mp3",
} as const;

let ctx: AudioContext | null = null;
let muted = false;
let inside = 0;

let masterBus: GainNode | null = null;
let cueBus: GainNode | null = null;
let verbSend: GainNode | null = null;
let verbReturn: GainNode | null = null;
let ambFilter: BiquadFilterNode | null = null;
let ambDuck: GainNode | null = null;
let musicFilter: BiquadFilterNode | null = null;
let musicBus: GainNode | null = null;

let whiteBuf: AudioBuffer | null = null;
let pinkBuf: AudioBuffer | null = null;
let brownBuf: AudioBuffer | null = null;

const lastVar: Partial<Record<Cue, number>> = {};
const decoded = new Map<string, AudioBuffer>();
const inflight = new Map<string, Promise<AudioBuffer | null>>();
let deskWarmed = false;

const wantLoop: Record<LoopName, boolean> = { room: false, hum: false };

let stopHum: (() => void) | null = null;

let wantMusic = false;
let musicActive: { src: AudioBufferSourceNode; gain: GainNode; t0: number; off: number } | null = null;
let musicOffset = 0;
let musicTok = 0;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const jitter = (cents: number) => 2 ** (((Math.random() * 2 - 1) * cents) / 1200);

/** What a cue from src/cues/*.ts gets to make its sound with (see the README there). */
export type CueKit = {
  c: AudioContext;
  /** Where to connect: already panned and in the room's reverb send. */
  out: AudioNode;
  vol: number;
  rate: number;
  pan: number;
  white: AudioBuffer | null;
  pink: AudioBuffer | null;
  brown: AudioBuffer | null;
  /** Band-passed noise burst: buffer, seconds, gain, Hz, Q, delay s, end Hz (sweep), attack s. */
  noise: (buf: AudioBuffer | null, dur: number, gain: number, freq: number, q?: number, dt?: number, freqEnd?: number, atk?: number) => void;
  /** A tone with a pitch sweep: seconds, start Hz, end Hz, gain, wave, delay s, low-pass Hz, attack s. */
  tone: (dur: number, f0: number, f1: number, gain: number, type?: OscillatorType, dt?: number, lp?: number, atk?: number) => void;
  /** One of the recordings in public/audio (fetched on first use). */
  sample: (url: string, gain: number, rate: number, offset?: number) => void;
  /** A variation index 0..n-1, never the same twice in a row. */
  pick: (n: number) => number;
  /** A random pitch ratio within ± cents. */
  jitter: (cents: number) => number;
  /** Another cue, built in or custom. */
  play: (cue: Cue, vol?: number, rate?: number) => void;
};

const customCues: Record<string, (k: CueKit) => void> = Object.assign(
  {},
  ...Object.values(import.meta.glob<{ default?: Record<string, (k: CueKit) => void> }>("./cues/*.ts", { eager: true })).map((m) => m.default ?? {}),
);

function pick(cue: Cue, n: number): number {
  if (n <= 1) return 0;
  let v = (Math.random() * n) | 0;
  if (v === lastVar[cue]) v = (v + 1 + ((Math.random() * (n - 1)) | 0)) % n;
  lastVar[cue] = v;
  return v;
}

function buildNoise(c: AudioContext) {
  const sr = c.sampleRate;
  const len = Math.floor(sr * 1.6);
  whiteBuf = c.createBuffer(1, len, sr);
  pinkBuf = c.createBuffer(1, len, sr);
  brownBuf = c.createBuffer(1, len, sr);
  const w = whiteBuf.getChannelData(0);
  const p = pinkBuf.getChannelData(0);
  const b = brownBuf.getChannelData(0);

  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, br = 0;
  for (let i = 0; i < len; i++) {
    const x = Math.random() * 2 - 1;
    w[i] = x;
    b0 = 0.99886 * b0 + x * 0.0555179;
    b1 = 0.99332 * b1 + x * 0.0750759;
    b2 = 0.969 * b2 + x * 0.153852;
    b3 = 0.8665 * b3 + x * 0.3104856;
    b4 = 0.55 * b4 + x * 0.5329522;
    b5 = -0.7616 * b5 - x * 0.016898;
    p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11;
    b6 = x * 0.115926;
    br = (br + 0.02 * x) / 1.02;
    b[i] = br * 3.2;
  }
  const fade = Math.min(2048, len >> 3);
  for (let i = 0; i < fade; i++) {
    const a = i / fade;
    p[len - fade + i] = p[len - fade + i] * (1 - a) + p[i] * a;
    b[len - fade + i] = b[len - fade + i] * (1 - a) + b[i] * a;
  }
}

function applyInside(snap: boolean) {
  if (!ctx || !ambFilter || !ambDuck || !musicFilter || !musicBus || !verbReturn) return;
  const now = ctx.currentTime;
  const af = 14000 * (1150 / 14000) ** inside;
  const ag = 1 - 0.64 * inside;
  const mf = 13500 * (4800 / 13500) ** inside;
  const mg = 0.32 * (1 - 0.32 * inside);
  // Close to the screen the room falls away: less of its reverb on the clicks.
  const vg = VERB_LEVEL * (1 - 0.7 * inside);
  if (snap) {
    ambFilter.frequency.setValueAtTime(af, now);
    ambDuck.gain.setValueAtTime(ag, now);
    musicFilter.frequency.setValueAtTime(mf, now);
    musicBus.gain.setValueAtTime(mg, now);
    verbReturn.gain.setValueAtTime(vg, now);
  } else {
    ambFilter.frequency.setTargetAtTime(af, now, 0.11);
    ambDuck.gain.setTargetAtTime(ag, now, 0.11);
    musicFilter.frequency.setTargetAtTime(mf, now, 0.11);
    musicBus.gain.setTargetAtTime(mg, now, 0.11);
    verbReturn.gain.setTargetAtTime(vg, now, 0.11);
  }
}

const VERB_LEVEL = 0.2;

/**
 * The room, as an impulse response: 0.55 s of stereo noise that decays exponentially and loses its
 * highs as it goes, with a few early reflections in front. A small room with a desk in it, not a hall.
 */
function roomImpulse(c: AudioContext): AudioBuffer {
  const sr = c.sampleRate;
  const len = Math.floor(sr * 0.55);
  const buf = c.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 9.5) * (1 - Math.exp(-t * 900));
      const x = (Math.random() * 2 - 1) * env;
      // darker as it decays: a one-pole low-pass whose cutoff falls with time
      const k = 0.35 + 0.6 * Math.min(1, t * 2.4);
      lp += (x - lp) * (1 - k);
      d[i] = lp * 0.9;
    }
    // early reflections: the wall behind, the desk, the window
    for (const [ms, g] of [[9, 0.5], [17, 0.35], [26, 0.3], [41, 0.22]] as const) {
      const at = Math.floor(sr * (ms / 1000) * (ch ? 1.07 : 1));
      if (at < len) d[at] += g * (ch ? -1 : 1);
    }
  }
  return buf;
}

export function attach(
  c: AudioContext,
  init: { muted: boolean; inside: number; room: boolean; hum: boolean; music: boolean },
) {
  muted = init.muted;
  inside = init.inside;
  wantLoop.room = init.room;
  wantLoop.hum = init.hum;
  wantMusic = init.music;

  if (!ctx) {
    ctx = c;
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -10;
    lim.knee.value = 12;
    lim.ratio.value = 6;
    lim.attack.value = 0.003;
    lim.release.value = 0.12;
    lim.connect(c.destination);
    // nothing below 28 Hz reaches the speakers (plosive thumps from the key and disk cues)
    const rumble = c.createBiquadFilter();
    rumble.type = "highpass";
    rumble.frequency.value = 28;
    rumble.Q.value = 0.7;
    rumble.connect(lim);

    masterBus = c.createGain();
    masterBus.gain.value = muted ? 0 : MASTER_GAIN;
    masterBus.connect(rumble);

    cueBus = c.createGain();
    cueBus.connect(masterBus);

    // The room on the cues: a short convolution, mixed in low, taken away inside the screen.
    const verb = c.createConvolver();
    verb.buffer = roomImpulse(c);
    verb.normalize = true;
    verbSend = c.createGain();
    verbSend.gain.value = 1;
    verbReturn = c.createGain();
    verbReturn.gain.value = VERB_LEVEL;
    const verbTone = c.createBiquadFilter();
    verbTone.type = "lowpass";
    verbTone.frequency.value = 5200;
    cueBus.connect(verbSend);
    verbSend.connect(verb);
    verb.connect(verbTone);
    verbTone.connect(verbReturn);
    verbReturn.connect(masterBus);

    ambFilter = c.createBiquadFilter();
    ambFilter.type = "lowpass";
    ambFilter.Q.value = 0.55;
    ambDuck = c.createGain();
    ambFilter.connect(ambDuck);
    ambDuck.connect(masterBus);

    musicFilter = c.createBiquadFilter();
    musicFilter.type = "lowpass";
    musicFilter.Q.value = 0.5;
    musicBus = c.createGain();
    musicFilter.connect(musicBus);
    musicBus.connect(masterBus);

    buildNoise(c);
    applyInside(true);
  }
  acoustics.changed = () => {
    syncField();
    if (acoustics.outside) endHum();
    else if (wantLoop.hum && !stopHum) startHum();
  };
  if (!muted) {
    syncLoops();
    if (wantMusic) void startMusic();
  }
}

function loadBuf(url: string): Promise<AudioBuffer | null> {
  const hit = decoded.get(url);
  if (hit) return Promise.resolve(hit);
  const p = inflight.get(url);
  if (p) return p;
  if (!ctx) return Promise.resolve(null);
  const c = ctx;
  const task = fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
    .then((ab) => c.decodeAudioData(ab))
    .then((buf) => {
      decoded.set(url, buf);
      inflight.delete(url);
      return buf;
    })
    .catch(() => {
      inflight.delete(url);
      return null;
    });
  inflight.set(url, task);
  return task;
}

function warmDesk() {
  if (deskWarmed || muted || !ctx) return;
  deskWarmed = true;
  for (const u of [URLS.tapeIn, URLS.tapeBtn1, URLS.tapeBtn2, URLS.phoneUp, URLS.phoneDn, URLS.paper, URLS.shutter]) {
    void loadBuf(u);
  }
}

function nb(
  c: AudioContext,
  out: AudioNode,
  buf: AudioBuffer | null,
  dur: number,
  gain: number,
  freq: number,
  q = 2,
  dt = 0,
  freqEnd = 0,
  atk = 0.0015,
) {
  if (!buf) return;
  const t0 = c.currentTime + dt;
  const d = Math.max(0.004, dur);
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;

  const env = c.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(d * 0.45, atk));
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + d);

  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.setValueAtTime(q, t0);
  f.frequency.setValueAtTime(clamp(freq, 30, 18000), t0);
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(clamp(freqEnd, 30, 18000), t0 + d);

  src.connect(f);
  f.connect(env);
  env.connect(out);
  src.start(t0, Math.random() * Math.max(0.01, buf.duration - 0.05));
  src.stop(t0 + d + 0.01);
  src.onended = () => env.disconnect();
}

function td(
  c: AudioContext,
  out: AudioNode,
  dur: number,
  f0: number,
  f1: number,
  gain: number,
  type: OscillatorType = "triangle",
  dt = 0,
  lp = 0,
  atk = 0.0012,
) {
  const t0 = c.currentTime + dt;
  const d = Math.max(0.006, dur);
  const osc = c.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(clamp(f0, 20, 16000), t0);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(clamp(f1, 20, 16000), t0 + d);

  const env = c.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(Math.max(0.0002, gain), t0 + Math.min(d * 0.4, atk));
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + d);

  if (lp) {
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(lp, t0);
    osc.connect(f);
    f.connect(env);
  } else {
    osc.connect(env);
  }
  env.connect(out);
  osc.start(t0);
  osc.stop(t0 + d + 0.008);
  osc.onended = () => env.disconnect();
}

function playSample(url: string, gain: number, rate: number, out: AudioNode, offset = 0) {
  if (!ctx || !cueBus) return;
  const fire = (buf: AudioBuffer) => {
    if (muted || !ctx || !cueBus) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = clamp(rate, 0.35, 3);
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    g.connect(out);
    src.start(ctx.currentTime, offset);
    src.onended = () => g.disconnect();
  };
  const hit = decoded.get(url);
  if (hit) fire(hit);
  else void loadBuf(url).then((b) => b && fire(b));
}

/** A cue's own output: panned to where the thing is, then into the cue bus. Let go after it rings out. */
function panned(c: AudioContext, into: AudioNode, pan: number): AudioNode {
  if (!pan || !c.createStereoPanner) return into;
  const p = c.createStereoPanner();
  p.pan.value = clamp(pan, -1, 1);
  p.connect(into);
  setTimeout(() => p.disconnect(), 3000);
  return p;
}

export function playCue(cue: Cue, vol: number, rate: number, pan = 0) {
  if (muted || !ctx || !cueBus) return;
  if (Object.prototype.hasOwnProperty.call(impacts, cue)) { fieldImpact(cue, vol, rate, pan); return; }
  const c = ctx;
  // Typing is never dead centre: the keys spread a little, left to right, with the hands.
  const spread = cue === "key" || cue === "keySpace" || cue === "keyReturn" ? (Math.random() * 2 - 1) * 0.14 : 0;
  const out = panned(c, cueBus, pan + spread);

  const custom = customCues[cue];
  if (custom) {
    custom({
      c,
      out,
      vol,
      rate,
      pan,
      white: whiteBuf,
      pink: pinkBuf,
      brown: brownBuf,
      noise: (buf, dur, gain, freq, q, dt, freqEnd, atk) => nb(c, out, buf, dur, gain, freq, q, dt, freqEnd, atk),
      tone: (dur, f0, f1, gain, type, dt, lp, atk) => td(c, out, dur, f0, f1, gain, type, dt, lp, atk),
      sample: (url, gain, r, offset) => playSample(url, gain, r, out, offset),
      pick: (n) => pick(cue, n),
      jitter,
      play: (next, v = vol, r = rate) => playCue(next, v, r, pan),
    });
    return;
  }

  switch (cue) {
    case "key": {
      const v = pick(cue, 6);
      const r = rate * jitter(42);
      nb(c, out, pinkBuf, 0.0065, 0.105 * vol, [2050, 2280, 1920, 2460, 2150, 2360][v] * r, 2.1);
      nb(c, out, pinkBuf, 0.015, 0.065 * vol, 720 * r, 1.4, 0.002);
      td(c, out, [0.026, 0.024, 0.03, 0.022, 0.028, 0.025][v], [235, 255, 215, 270, 225, 248][v] * r, 102 * r, 0.11 * vol, "triangle", 0, 1100);
      // the case: a low knock under every key, the sound of the whole machine on the desk
      td(c, out, 0.05, 128 * r, 92 * r, 0.045 * vol, "sine", 0.003, 420, 0.004);
      break;
    }
    case "keySpace": {
      const v = pick(cue, 4);
      const r = rate * jitter(35);
      nb(c, out, pinkBuf, 0.006, 0.085 * vol, 2250 * r, 2.4);
      nb(c, out, pinkBuf, 0.024, 0.1 * vol, 440 * r, 1.5, 0.002);
      td(c, out, 0.044, [152, 164, 145, 158][v] * r, 74 * r, 0.145 * vol, "triangle", 0, 800);
      break;
    }
    case "keyReturn": {
      const v = pick(cue, 4);
      const r = rate * jitter(35);
      nb(c, out, pinkBuf, 0.0055, 0.11 * vol, 2150 * r, 2.2);
      nb(c, out, pinkBuf, 0.022, 0.095 * vol, 580 * r, 1.5, 0.008);
      td(c, out, 0.048, [188, 202, 178, 195][v] * r, 82 * r, 0.15 * vol, "triangle", 0.006, 950);
      break;
    }
    case "click": {
      const v = pick(cue, 4);
      const r = rate * jitter(45);
      nb(c, out, pinkBuf, 0.005, 0.095 * vol, [2350, 2600, 2180, 2480][v] * r, 2.4);
      td(c, out, 0.015, 320 * r, 135 * r, 0.08 * vol, "sine");
      break;
    }
    case "switch": {
      const v = pick(cue, 3);
      const r = rate * jitter(38);
      const g = [0.018, 0.022, 0.015][v] / clamp(rate, 0.5, 2);
      nb(c, out, whiteBuf, 0.006, 0.12 * vol, 2900 * r, 2.6);
      td(c, out, 0.014, 540 * r, 240 * r, 0.08 * vol);
      nb(c, out, pinkBuf, 0.014, 0.15 * vol, 1420 * r, 1.9, g);
      td(c, out, 0.032, 240 * r, 98 * r, 0.13 * vol, "triangle", g, 1200);
      break;
    }
    case "diskInsert": {
      const v = pick(cue, 3);
      const r = rate * jitter(35);
      const d = [0.16, 0.18, 0.15][v];
      nb(c, out, pinkBuf, d, 0.13 * vol, 720 * r, 1.7, 0, 1380 * r, 0.035);
      td(c, out, 0.032, 195 * r, 88 * r, 0.12 * vol, "triangle", d - 0.01);
      nb(c, out, whiteBuf, 0.009, 0.14 * vol, 2050 * r, 2.3, d + 0.042);
      td(c, out, 0.026, 360 * r, 140 * r, 0.11 * vol, "triangle", d + 0.042);
      break;
    }
    case "diskRead": {
      const v = pick(cue, 4);
      const r = rate * jitter(30);
      const steps = [
        [0.02, 0.048, 0.076, 0.104, 0.185, 0.215, 0.245],
        [0.015, 0.042, 0.069, 0.145, 0.175, 0.205, 0.295, 0.325],
        [0.025, 0.055, 0.085, 0.115, 0.145, 0.235, 0.265],
        [0.018, 0.046, 0.125, 0.153, 0.181, 0.209, 0.29],
      ][v];
      const d = steps[steps.length - 1] + 0.11;
      nb(c, out, brownBuf, d, 0.12 * vol, 430 * r, 2, 0, 0, 0.045);
      td(c, out, d, 96 * r, 99 * r, 0.035 * vol, "sawtooth", 0, 360, 0.04);
      steps.forEach((dt, i) => {
        const s = dt / clamp(rate, 0.5, 2);
        nb(c, out, pinkBuf, 0.011, 0.13 * vol, (1040 + (i % 3) * 110) * r, 3.4, s);
        td(c, out, 0.012, 255 * r, 150 * r, 0.055 * vol, "square", s, 900);
      });
      break;
    }
    case "diskEject": {
      const v = pick(cue, 3);
      const r = rate * jitter(38);
      nb(c, out, whiteBuf, 0.008, 0.14 * vol, 2200 * r, 2.2);
      td(c, out, 0.028, 280 * r, 430 * r, 0.1 * vol);
      nb(c, out, pinkBuf, [0.15, 0.17, 0.14][v], 0.12 * vol, 1320 * r, 1.6, 0.022, 640 * r, 0.018);
      break;
    }
    case "tapeEject": {
      // Release key, spring lifting the shell, then the cassette well's stop.
      nb(c, out, whiteBuf, 0.012, 0.30 * vol, 1900 * rate, 1.8);
      td(c, out, 0.09, 750 * rate, 330 * rate, 0.12 * vol, "triangle", 0.012);
      nb(c, out, pinkBuf, 0.13, 0.17 * vol, 1150 * rate, 1.4, 0.03, 600 * rate);
      td(c, out, 0.025, 245 * rate, 140 * rate, 0.15 * vol, "triangle", 0.16);
      break;
    }
    case "tapeInsert": {
      nb(c, out, pinkBuf, 0.09, 0.13 * vol, 1450 * rate, 1.6);
      const v = pick(cue, 3);
      playSample(URLS.tapeIn, 0.42 * vol, rate * [0.96, 1, 1.045][v] * jitter(25), out);
      break;
    }
    case "tapeMotor": {
      // A small capstan settling up to speed, heard briefly through the plastic case.
      td(c, out, 0.35, 340 * rate, 520 * rate, 0.025 * vol, "triangle", 0, 980, 0.055);
      nb(c, out, pinkBuf, 0.42, 0.035 * vol, 1600, 1.1, 0.035, 2200, 0.075);
      break;
    }
    case "tapeButton": {
      const v = pick(cue, 2);
      playSample(v ? URLS.tapeBtn2 : URLS.tapeBtn1, 0.44 * vol, rate * jitter(40), out);
      break;
    }
    case "lidOpen": {
      const v = pick(cue, 3);
      const r = rate * jitter(40);
      nb(c, out, whiteBuf, 0.007, 0.11 * vol, 2150 * r, 2.4);
      td(c, out, 0.022, 290 * r, 420 * r, 0.08 * vol);
      nb(c, out, pinkBuf, [0.13, 0.15, 0.12][v], 0.085 * vol, 520 * r, 2.5, 0.014, 980 * r, 0.025);
      break;
    }
    case "lidClose": {
      const v = pick(cue, 3);
      const r = rate * jitter(38);
      const h = [0.032, 0.038, 0.028][v];
      nb(c, out, pinkBuf, 0.04, 0.07 * vol, 780 * r, 1.4, 0, 340 * r, 0.015);
      td(c, out, 0.052, 175 * r, 68 * r, 0.17 * vol, "triangle", h, 700);
      nb(c, out, whiteBuf, 0.008, 0.12 * vol, 2300 * r, 2.3, h + 0.003);
      break;
    }
    case "phoneUp": {
      const v = pick(cue, 3);
      const r = rate * [0.97, 1, 1.035][v] * jitter(25);
      playSample(URLS.phoneUp, 0.52 * vol, r, out);
      td(c, out, 0.055, 585 * r, 610 * r, 0.022 * vol, "sine", 0.04);
      break;
    }
    case "phoneDown": {
      const v = pick(cue, 3);
      const r = rate * [0.97, 1, 1.03][v] * jitter(25);
      playSample(URLS.phoneDn, 0.5 * vol, r, out);
      td(c, out, 0.24, 1590 * r, 1590 * r, 0.018 * vol, "sine", 0.035, 0, 0.002);
      td(c, out, 0.17, 2410 * r, 2410 * r, 0.011 * vol, "sine", 0.035, 0, 0.002);
      break;
    }
    case "paper": {
      const v = pick(cue, 4);
      playSample(URLS.paper, 0.55 * vol, rate * [0.94, 1, 1.06, 1.11][v] * jitter(30), out, [0, 0.03, 0.01, 0.05][v]);
      break;
    }
    case "tap": {
      const v = pick(cue, 4);
      const r = rate * jitter(45);
      const [m1, m2] = [
        [330, 780],
        [415, 965],
        [285, 650],
        [475, 1110],
      ][v];
      nb(c, out, pinkBuf, 0.005, 0.08 * vol, 1450 * r, 1.6);
      td(c, out, 0.048, m1 * r, m1 * 0.88 * r, 0.12 * vol, "sine");
      td(c, out, 0.028, m2 * r, m2 * 0.94 * r, 0.055 * vol, "sine");
      break;
    }
    case "clapper": {
      const v = pick(cue, 3);
      const r = rate * [0.96, 1, 1.05][v] * jitter(25);
      nb(c, out, whiteBuf, 0.013, 0.26 * vol, 2450 * r, 1.5, 0, 0, 0.0006);
      nb(c, out, pinkBuf, 0.055, 0.2 * vol, 1120 * r, 2.2, 0.001, 0, 0.001);
      td(c, out, 0.028, 640 * r, 210 * r, 0.2 * vol, "triangle", 0, 0, 0.0006);
      break;
    }
    case "shutter": {
      const v = pick(cue, 3);
      playSample(URLS.shutter, 0.46 * vol, rate * [0.97, 1, 1.04][v] * jitter(22), out);
      break;
    }
    case "slosh": {
      // the cup knocked: a ceramic tick, then the coffee moving in it, twice, lower the second time
      const v = pick(cue, 3);
      const r = rate * jitter(35);
      nb(c, out, whiteBuf, 0.006, 0.09 * vol, 2700 * r, 2.4);
      td(c, out, 0.045, [1180, 1260, 1120][v] * r, 980 * r, 0.05 * vol, "sine", 0, 0, 0.001);
      nb(c, out, pinkBuf, 0.16, 0.12 * vol, 420 * r, 1.1, 0.02, 230 * r, 0.03);
      td(c, out, 0.12, 560 * r, 320 * r, 0.035 * vol, "sine", 0.03, 900, 0.02);
      nb(c, out, pinkBuf, 0.14, 0.07 * vol, 360 * r, 1.1, 0.24, 210 * r, 0.03);
      break;
    }
    case "lampOn": {
      // the switch, and the filament's ping as it takes the current
      playCue("switch", vol, rate, pan);
      const r = rate * jitter(20);
      td(c, out, 0.07, 2350 * r, 2300 * r, 0.028 * vol, "sine", 0.028, 0, 0.001);
      td(c, out, 0.05, 3900 * r, 3850 * r, 0.012 * vol, "sine", 0.03, 0, 0.001);
      break;
    }
    case "spin": {
      const v = pick(cue, 3);
      if (!pinkBuf) break;
      const r = rate * jitter(35);
      const d = [0.56, 0.64, 0.5][v];
      const t0 = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = pinkBuf;
      src.loop = true;

      const bp = c.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 3.2;
      bp.frequency.setValueAtTime(240 * r, t0);
      bp.frequency.exponentialRampToValueAtTime(620 * r, t0 + d * 0.24);
      bp.frequency.exponentialRampToValueAtTime(195 * r, t0 + d);

      const flut = c.createGain();
      flut.gain.value = 0.82;
      const lfo = c.createOscillator();
      lfo.frequency.setValueAtTime(9.5 * r, t0);
      lfo.frequency.linearRampToValueAtTime(3.2 * r, t0 + d);
      const dep = c.createGain();
      dep.gain.value = 0.18;
      lfo.connect(dep);
      dep.connect(flut.gain);

      const env = c.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.14 * vol, t0 + d * 0.16);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + d);

      src.connect(bp);
      bp.connect(flut);
      flut.connect(env);
      env.connect(out);
      src.start(t0, Math.random() * Math.max(0.01, pinkBuf.duration - 0.1));
      lfo.start(t0);
      src.stop(t0 + d + 0.01);
      lfo.stop(t0 + d + 0.01);
      src.onended = () => {
        dep.disconnect();
        env.disconnect();
      };
      break;
    }
    case "boot": {
      const v = pick(cue, 2);
      const r = rate * (v ? 1.008 : 1) * jitter(10);
      td(c, out, 0.065, 78 * r, 42 * r, 0.11 * vol, "sine");

      const t0 = c.currentTime + 0.04;
      const osc = c.createOscillator();
      osc.type = "square";
      osc.frequency.setValueAtTime(1000 * r, t0);
      const hp = c.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 320;
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 2900;
      const env = c.createGain();
      const pk = Math.max(0.0002, 0.095 * vol);
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(pk, t0 + 0.004);
      env.gain.setValueAtTime(pk, t0 + 0.097);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.105);
      osc.connect(hp);
      hp.connect(lp);
      lp.connect(env);
      env.connect(out);
      osc.start(t0);
      osc.stop(t0 + 0.115);
      osc.onended = () => env.disconnect();

      nb(c, out, pinkBuf, 0.01, 0.09 * vol, 1120 * r, 3.2, 0.185);
      nb(c, out, pinkBuf, 0.01, 0.09 * vol, 1120 * r, 3.2, 0.215);
      break;
    }
    case "degauss": {
      // Electromechanical relay thump + PTC-quenched 60/120 Hz CRT degaussing coil hum.
      const r = rate * jitter(14);
      const t0 = c.currentTime;
      // 1) Relay snap + low cabinet thud
      nb(c, out, whiteBuf, 0.008, 0.13 * vol, 2100 * r, 2.2, 0);
      nb(c, out, brownBuf, 0.065, 0.24 * vol, 145 * r, 1.3, 0, 68 * r, 0.002);
      td(c, out, 0.085, 118 * r, 46 * r, 0.24 * vol, "sine", 0, 260, 0.002);
      // 2) Decaying AC degauss coil field (60 Hz + 120 Hz + 180 Hz) through a quenching low-pass
      const d = 0.74;
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.Q.value = 2.4;
      lp.frequency.setValueAtTime(640 * r, t0 + 0.012);
      lp.frequency.exponentialRampToValueAtTime(140 * r, t0 + d);

      const humEnv = c.createGain();
      humEnv.gain.setValueAtTime(0.0001, t0 + 0.01);
      humEnv.gain.linearRampToValueAtTime(0.22 * vol, t0 + 0.032);
      humEnv.gain.exponentialRampToValueAtTime(0.032 * vol, t0 + 0.34);
      humEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + d);

      const flutter = c.createGain();
      flutter.gain.value = 0.88;
      const lfo = c.createOscillator();
      lfo.frequency.setValueAtTime(14, t0 + 0.01);
      lfo.frequency.exponentialRampToValueAtTime(5.5, t0 + d);
      const lfoDepth = c.createGain();
      lfoDepth.gain.value = 0.14;
      lfo.connect(lfoDepth);
      lfoDepth.connect(flutter.gain);

      const osc1 = c.createOscillator();
      osc1.type = "sawtooth";
      osc1.frequency.setValueAtTime(60 * r, t0 + 0.01);
      const osc2 = c.createOscillator();
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(120 * r, t0 + 0.01);
      const g2 = c.createGain();
      g2.gain.value = 0.65;

      osc1.connect(lp);
      osc2.connect(g2);
      g2.connect(lp);
      lp.connect(flutter);
      flutter.connect(humEnv);
      humEnv.connect(out);

      osc1.start(t0 + 0.01);
      osc2.start(t0 + 0.01);
      lfo.start(t0 + 0.01);
      osc1.stop(t0 + d + 0.02);
      osc2.stop(t0 + d + 0.02);
      lfo.stop(t0 + d + 0.02);
      osc1.onended = () => {
        lfoDepth.disconnect();
        humEnv.disconnect();
      };
      // 3) Subtle shadow-mask / yoke magnetic ring
      td(c, out, 0.28, 372 * r, 348 * r, 0.032 * vol, "sine", 0.016, 1200, 0.008);
      break;
    }
  }
}

function fadeStop(gain: GainNode, nodes: AudioScheduledSourceNode[], ms = 340) {
  if (!ctx) return;
  const t = ctx.currentTime;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
  gain.gain.linearRampToValueAtTime(0.0001, t + ms / 1000);
  setTimeout(() => {
    for (const n of nodes) {
      try {
        n.stop();
      } catch {
        /* stopped */
      }
    }
    gain.disconnect();
  }, ms + 40);
}

// These four decoded beds share the screen-distance filter. Only the wind pair stays
// running through an open hatch, so its 450 ms crossfade is independent of download time.
const voices = new Map<FieldBed, { source: AudioBufferSourceNode; level: GainNode; panner: StereoPannerNode; gain: number; pan: number }>();
const loadingBeds = new Set<FieldBed>();
const impacts: Record<string, number> = {
  "hatch-open": .55, "hatch-seal": .5, "rack-breaker": .49,
  "shortwave-carrier": .32, "deck-step": .24, "snow-step": .34,
};
let muteEpoch = 0;
let warmedField = false;

function removeBed(id: FieldBed) {
  const v = voices.get(id);
  if (!v) return;
  voices.delete(id);
  v.source.stop();
  v.source.disconnect();
  v.level.disconnect();
  v.panner.disconnect();
}

function syncField() {
  if (!ctx || !ambFilter) return;
  const c = ctx;
  for (const id of beds) {
    const wind = id === "hull-wind" || id === "prairie-wind";
    const solo = acoustics.audition;
    const active = !muted && (solo ? solo === id : wantLoop.room && (wind || (wantLoop.hum && !acoustics.outside)));
    if (!active) { removeBed(id); continue; }
    let voice = voices.get(id);
    if (!voice) {
      const url = "/audio/" + id + ".mp3";
      const buffer = decoded.get(url);
      if (!buffer) {
        if (!loadingBeds.has(id)) {
          loadingBeds.add(id);
          void loadBuf(url).then(b => { loadingBeds.delete(id); if (b) syncField(); });
        }
        continue;
      }
      const source = c.createBufferSource(), panner = c.createStereoPanner(), level = c.createGain();
      source.buffer = buffer;
      source.loop = true;
      level.gain.value = 0;
      source.connect(panner).connect(level).connect(ambFilter);
      if (id !== "prairie-wind" && verbSend) level.connect(verbSend);
      source.start();
      voice = { source, panner, level, gain: -1, pan: 0 };
      voices.set(id, voice);
    }
    let gain: number, pan: number;
    if (wind) {
      const open = id === "prairie-wind";
      // The open-prairie recording has quieter average energy and sharper peaks.
      // Balance the two so the pressure lifts slightly as the gasket opens.
      gain = solo || open === acoustics.outside ? (open ? .57 : .15) : 0;
      pan = open ? .05 : -.28;
    } else {
      const loc = acoustics.sources[id];
      gain = (id === "utility-pump" ? .22 : .29) * (solo ? 1 : loc.presence * loc.trim);
      pan = solo ? 0 : loc.pan;
    }
    if (voice.gain !== gain) {
      const param = voice.level.gain;
      const t = c.currentTime;
      if (typeof param.cancelAndHoldAtTime === "function") param.cancelAndHoldAtTime(t);
      else { const current = param.value; param.cancelScheduledValues(t); param.setValueAtTime(current, t); }
      param.linearRampToValueAtTime(gain, t + (wind ? .45 : .12));
      voice.gain = gain;
    }
    if (voice.pan !== pan) {
      voice.panner.pan.setTargetAtTime(pan, c.currentTime, .07);
      voice.pan = pan;
    }
  }
  if (wantLoop.room && !muted && !warmedField) {
    warmedField = true;
    for (const id of Object.keys(impacts)) void loadBuf("/audio/" + id + ".mp3");
  }
}

function fieldImpact(cue: string, vol: number, rate: number, pan: number) {
  const epoch = muteEpoch, requested = performance.now();
  void loadBuf("/audio/" + cue + ".mp3").then(buffer => {
    if (!buffer || !ctx || !ambFilter || muted || epoch !== muteEpoch) return;
    const step = cue === "deck-step" || cue === "snow-step";
    if (step && performance.now() - requested > 180) return; // No delayed pile-up of boots on a slow link.
    const src = ctx.createBufferSource(), panner = ctx.createStereoPanner(), level = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = rate * jitter(step ? 95 : 18);
    panner.pan.value = pan;
    level.gain.value = vol * impacts[cue] * (step ? .85 + Math.random() * .15 : 1);
    src.connect(panner).connect(level).connect(ambFilter);
    if (cue !== "snow-step" && verbSend) level.connect(verbSend);
    src.onended = () => { src.disconnect(); panner.disconnect(); level.disconnect(); activeImpacts.delete(src); };
    activeImpacts.add(src);
    src.start();
  });
}

const activeImpacts = new Set<AudioBufferSourceNode>();

let rackPan = 0.65;
let rackPresence = 0.35;
let fanMix: { pan: StereoPannerNode | null; level: GainNode; filter: BiquadFilterNode } | null = null;

export function setRackMix(pan: number, presence: number) {
  rackPan = pan;
  rackPresence = presence;
  if (!fanMix || !ctx) return;
  const now = ctx.currentTime;
  fanMix.pan?.pan.setTargetAtTime(pan, now, 0.12);
  fanMix.level.gain.setTargetAtTime(0.3 + 1.4 * presence, now, 0.15);
  fanMix.filter.frequency.setTargetAtTime(720 + 780 * presence, now, 0.15);
}

function startHum() {
  if (acoustics.outside || stopHum || !wantLoop.hum || muted || !ctx || !ambFilter || !brownBuf) return;
  const now = ctx.currentTime;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.19, now + 0.8);
  gain.connect(ambFilter);

  // the rack's fan, over in the corner: a thin rush, a little unsteady
  const fan = ctx.createBufferSource();
  fan.buffer = pinkBuf;
  fan.loop = true;
  const fbp = ctx.createBiquadFilter();
  fbp.type = "bandpass";
  fbp.frequency.value = 1150;
  fbp.Q.value = 0.7;
  const fg = ctx.createGain();
  fg.gain.value = 0.021;
  fan.connect(fbp);
  fbp.connect(fg);
  const pan = ctx.createStereoPanner?.() ?? null;
  const level = ctx.createGain();
  if (pan) pan.pan.value = rackPan;
  level.gain.value = 0.3 + 1.4 * rackPresence;
  fbp.frequency.value = 720 + 780 * rackPresence;
  fg.connect(level);
  level.connect(pan ?? gain);
  pan?.connect(gain);
  fanMix = { pan, level, filter: fbp };
  fan.start(now, Math.random() * 1.2);
  const flutter = ctx.createOscillator();
  flutter.frequency.value = 0.31;
  const flutterDepth = ctx.createGain();
  flutterDepth.gain.value = 0.0025;
  flutter.connect(flutterDepth);
  flutterDepth.connect(fg.gain);
  flutter.start(now);

  const srcs: AudioScheduledSourceNode[] = [fan, flutter];
  for (const [f, v] of [
    [60, 0.011],
    [120, 0.006],
  ] as const) {
    const o = ctx.createOscillator();
    o.frequency.value = f;
    const g = ctx.createGain();
    g.gain.value = v;
    o.connect(g);
    g.connect(gain);
    o.start(now);
    srcs.push(o);
  }
  const motor = ctx.createOscillator();
  const motorLevel = ctx.createGain();
  motor.frequency.value = 109;
  motorLevel.gain.value = 0.008;
  motor.connect(motorLevel);
  motorLevel.connect(level);
  motor.start(now);
  srcs.push(motor);
  stopHum = () => {
    fanMix = null;
    fadeStop(gain, srcs, 300);
  };
}

function endHum() {
  const fn = stopHum;
  stopHum = null;
  fn?.();
}

function syncLoops() {
  if (muted || !ctx) return;
  if (wantLoop.room || wantLoop.hum) warmDesk();
  syncField();
  if (wantLoop.hum) startHum();
  else endHum();
}

async function startMusic(): Promise<void> {
  if (musicActive || !wantMusic || muted || !ctx || !musicFilter) return;
  const tok = ++musicTok;
  const buf = await loadBuf(URLS.music);
  if (!buf || tok !== musicTok || !wantMusic || muted || !ctx || !musicFilter || musicActive) return;

  const now = ctx.currentTime;
  const off = buf.duration > 0 ? musicOffset % buf.duration : 0;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  src.playbackRate.setValueAtTime(0.93, now);
  src.playbackRate.linearRampToValueAtTime(1, now + 0.055);
  // A Walkman, not a file: a slow wow from the capstan and a faster flutter from the pinch roller.
  const wow = ctx.createOscillator();
  wow.frequency.value = 0.55;
  const wowDepth = ctx.createGain();
  wowDepth.gain.value = 0.0022;
  const flut = ctx.createOscillator();
  flut.frequency.value = 6.3;
  const flutDepth = ctx.createGain();
  flutDepth.gain.value = 0.0005;
  wow.connect(wowDepth);
  flut.connect(flutDepth);
  wowDepth.connect(src.playbackRate);
  flutDepth.connect(src.playbackRate);
  wow.start(now);
  flut.start(now);
  src.onended = () => {
    wow.stop();
    flut.stop();
  };

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(1, now + 0.14);
  src.connect(gain);
  gain.connect(musicFilter);
  src.start(now, off);
  musicActive = { src, gain, t0: now, off };
}

function endMusic() {
  musicTok++;
  if (!musicActive || !ctx) return;
  const cur = musicActive;
  musicActive = null;
  const dur = cur.src.buffer?.duration ?? 0;
  if (dur > 0) musicOffset = (cur.off + Math.max(0, ctx.currentTime - cur.t0)) % dur;
  fadeStop(cur.gain, [cur.src], 120);
}

export function setLoop(name: LoopName, on: boolean) {
  wantLoop[name] = on;
  syncLoops();
}

export async function setMusic(on: boolean): Promise<void> {
  wantMusic = on;
  if (!on) return endMusic();
  if (!muted && ctx) await startMusic();
}

export function updateInside(t: number) {
  inside = t;
  if (inside < 0.99 && !muted && ctx) warmDesk();
  applyInside(false);
}

export function updateMuted(m: boolean) {
  muted = m;
  if (!ctx || !masterBus) return;
  if (muted) {
    masterBus.gain.cancelScheduledValues(ctx.currentTime);
    masterBus.gain.setValueAtTime(0, ctx.currentTime);
    muteEpoch++;
    for (const src of activeImpacts) src.stop();
    syncField();
    endHum();
    endMusic();
  } else {
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    masterBus.gain.cancelScheduledValues(ctx.currentTime);
    masterBus.gain.setTargetAtTime(MASTER_GAIN, ctx.currentTime, 0.02);
    syncLoops();
    if (wantMusic) void startMusic();
  }
}

// Foley for the cabin bays (src/cabin-interactions.ts). Cold metal, dry pipes and old switchgear:
// every cue is a few short bursts, quiet enough to sit under the wind.
import { contact } from "./materials";
import type { CueKit } from "../audio-engine";

export default {
  /** A track steering lever: the linkage groans, then the pawl drops into its notch. */
  leverCreak(k: CueKit) {
    const r = k.rate * k.jitter(50);
    k.tone(0.34, 96 * r, 71 * r, 0.05 * k.vol, "sawtooth", 0, 520, 0.09);
    k.noise(k.brown, 0.3, 0.13 * k.vol, 310 * r, 1.6, 0.02, 190 * r, 0.1);
    k.noise(k.pink, 0.05, 0.05 * k.vol, 1900 * r, 3, 0.11);
    contact(k, "Metal_light", 0.2, 0.62);
    k.tone(0.16, 132 * r, 84 * r, 0.085 * k.vol, "sine", 0.3, 420);
    k.noise(k.brown, 0.05, 0.16 * k.vol, 240 * r, 1, 0.3);
  },
  /** A fingernail on gauge glass: the needle shivers. */
  gaugeTap(k: CueKit) {
    contact(k, "Glass_light", 0.15, 1.24);
    const r = k.rate * k.jitter(70);
    k.tone(0.07, 2650 * r, 2480 * r, 0.014 * k.vol, "sine", 0.012);
    k.noise(k.white, 0.006, 0.03 * k.vol, 5200 * r, 3, 0.05);
  },
  /** A brass cock turned against a dry line: the handle, then the pipe knocking down its run. */
  dryPipe(k: CueKit) {
    const r = k.rate * k.jitter(55);
    k.noise(k.pink, 0.09, 0.07 * k.vol, 2300 * r, 4, 0, 1500 * r, 0.03);
    k.tone(0.05, 1180 * r, 940 * r, 0.02 * k.vol, "triangle", 0.03, 2600);
    for (const [dt, level, pitch] of [[0.16, 0.1, 1], [0.27, 0.055, 0.94], [0.36, 0.028, 0.9]]) {
      k.tone(0.2, 236 * r * pitch, 222 * r * pitch, level * k.vol, "sine", dt, 900);
      k.noise(k.brown, 0.03, level * 1.3 * k.vol, 420 * r, 1.2, dt);
    }
  },
  /** A hand pump with nothing to lift: the leather sucks air and the lever knocks home. */
  pumpStroke(k: CueKit) {
    const r = k.rate * k.jitter(45);
    k.noise(k.pink, 0.24, 0.085 * k.vol, 700 * r, 1.4, 0, 1700 * r, 0.1);
    k.tone(0.1, 420 * r, 300 * r, 0.02 * k.vol, "triangle", 0.05, 1200, 0.03);
    k.noise(k.brown, 0.05, 0.17 * k.vol, 300 * r, 1, 0.3);
    k.tone(0.14, 164 * r, 120 * r, 0.06 * k.vol, "sine", 0.3, 520);
  },
  /** A piezo striker: three sparks. */
  igniter(k: CueKit) {
    const r = k.rate * k.jitter(40);
    for (const dt of [0, 0.105, 0.2]) {
      k.noise(k.white, 0.006, 0.12 * k.vol, 4700 * r, 1.6, dt);
      k.tone(0.014, 2900 * r, 1700 * r, 0.03 * k.vol, "square", dt, 5200);
    }
  },
  /** Gas catching on a ring: a soft whump, then the burner's hiss settling. */
  burnerLight(k: CueKit) {
    const r = k.rate * k.jitter(35);
    k.noise(k.brown, 0.2, 0.2 * k.vol, 170 * r, 0.8, 0, 120 * r, 0.03);
    k.noise(k.pink, 0.7, 0.045 * k.vol, 3100 * r, 0.9, 0.05, 2500 * r, 0.14);
  },
  /** The ring going out as the cock closes. */
  burnerOut(k: CueKit) {
    const r = k.rate * k.jitter(35);
    k.noise(k.pink, 0.16, 0.05 * k.vol, 2700 * r, 1, 0, 900 * r, 0.01);
    k.tone(0.05, 180 * r, 120 * r, 0.035 * k.vol, "sine", 0.1, 420);
  },
  /** A fluorescent tube striking: the starter ticks twice and the ballast takes the load. */
  tubeStrike(k: CueKit) {
    const r = k.rate * k.jitter(25);
    for (const dt of [0, 0.13, 0.31]) {
      k.noise(k.white, 0.007, 0.075 * k.vol, 3600 * r, 2.2, dt);
      k.tone(0.028, 1900 * r, 1250 * r, 0.02 * k.vol, "triangle", dt, 3000);
    }
    k.tone(0.42, 120 * r, 120 * r, 0.03 * k.vol, "sawtooth", 0.3, 460, 0.12);
  },
  /** The tubes dropping out: the ballast's hum falls away under the contact. */
  tubeDrop(k: CueKit) {
    const r = k.rate * k.jitter(25);
    k.noise(k.pink, 0.012, 0.1 * k.vol, 1700 * r, 1.6);
    k.tone(0.045, 250 * r, 120 * r, 0.07 * k.vol, "triangle", 0, 900);
    k.tone(0.22, 120 * r, 92 * r, 0.03 * k.vol, "sawtooth", 0.01, 400);
  },
  /** A 12 V diaphragm pump picking up its load. */
  pumpStart(k: CueKit) {
    const r = k.rate * k.jitter(30);
    k.noise(k.brown, 0.06, 0.2 * k.vol, 190 * r, 0.9);
    k.tone(0.1, 105 * r, 70 * r, 0.085 * k.vol, "sine", 0.002, 320);
    k.tone(0.6, 46 * r, 92 * r, 0.05 * k.vol, "sawtooth", 0.05, 430, 0.2);
    k.noise(k.pink, 0.5, 0.04 * k.vol, 620 * r, 1.2, 0.08, 1100 * r, 0.2);
  },
  /** The same pump coasting down, and the check valve seating behind it. */
  pumpStop(k: CueKit) {
    const r = k.rate * k.jitter(30);
    k.tone(0.5, 92 * r, 38 * r, 0.055 * k.vol, "sawtooth", 0, 420, 0.02);
    k.noise(k.pink, 0.4, 0.04 * k.vol, 1000 * r, 1.2, 0, 380 * r, 0.02);
    k.noise(k.brown, 0.05, 0.17 * k.vol, 230 * r, 1, 0.47);
    k.tone(0.1, 128 * r, 86 * r, 0.06 * k.vol, "sine", 0.47, 360);
  },
  /** Cast iron set back on a pan rest: dull, heavy, almost no ring. */
  ironClink(k: CueKit) {
    contact(k, "Metal_light", 0.24, 0.7);
    const r = k.rate * k.jitter(60);
    k.noise(k.brown, 0.05, 0.16 * k.vol, 330 * r, 1);
    k.tone(0.3, 412 * r, 404 * r, 0.03 * k.vol, "sine", 0.004);
    k.tone(0.2, 1090 * r, 1075 * r, 0.011 * k.vol, "sine", 0.01);
  },
  /** A thin enamel or tin vessel: a short hollow ring. */
  tinRing(k: CueKit) {
    contact(k, "Tin_medium", 0.2, 1.08);
    const r = k.rate * k.jitter(80);
    k.tone(0.24, 820 * r, 806 * r, 0.03 * k.vol, "sine", 0.002);
    k.tone(0.15, 1930 * r, 1905 * r, 0.012 * k.vol, "sine", 0.006);
  },
  /** A sealed carton or a strapped crate pushed against its neighbour. */
  cartonShift(k: CueKit) {
    contact(k, "Soft_medium", 0.18, 0.86);
    const r = k.rate * k.jitter(70);
    k.noise(k.brown, 0.14, 0.15 * k.vol, 300 * r, 0.8, 0.012, 190 * r, 0.04);
    k.noise(k.pink, 0.05, 0.05 * k.vol, 1500 * r, 1, 0.09);
  },
  /** A full jerrycan or water jug rocked on its tray. */
  jugSlosh(k: CueKit) {
    const r = k.rate * k.jitter(50);
    k.noise(k.brown, 0.05, 0.13 * k.vol, 260 * r, 1);
    k.tone(0.1, 150 * r, 110 * r, 0.05 * k.vol, "sine", 0.003, 420);
    k.noise(k.pink, 0.3, 0.055 * k.vol, 520 * r, 1.6, 0.07, 980 * r, 0.11);
    k.noise(k.pink, 0.22, 0.03 * k.vol, 880 * r, 1.8, 0.33, 460 * r, 0.08);
  },
  /** A passive sweep across the band: hiss sliding past one thin heterodyne. */
  hfSweep(k: CueKit) {
    const r = k.rate * k.jitter(30);
    k.noise(k.white, 1.25, 0.04 * k.vol, 900 * r, 0.7, 0, 3400 * r, 0.25);
    k.noise(k.pink, 0.9, 0.03 * k.vol, 2600 * r, 1.4, 0.35, 1200 * r, 0.3);
    k.tone(0.36, 2400 * r, 520 * r, 0.011 * k.vol, "sine", 0.34, 0, 0.1);
    k.tone(0.3, 61 * r, 61 * r, 0.018 * k.vol, "sine", 0.9, 240, 0.12);
  },
  /** A small servo stepping to a position and holding. */
  servoStep(k: CueKit) {
    const r = k.rate * k.jitter(45);
    k.tone(0.17, 310 * r, 560 * r, 0.02 * k.vol, "sawtooth", 0, 1700, 0.03);
    k.noise(k.pink, 0.15, 0.03 * k.vol, 2400 * r, 2.4, 0, 3300 * r, 0.03);
    k.tone(0.11, 560 * r, 430 * r, 0.014 * k.vol, "sawtooth", 0.2, 1500, 0.02);
    k.noise(k.white, 0.006, 0.04 * k.vol, 3000 * r, 2, 0.32);
  },
};

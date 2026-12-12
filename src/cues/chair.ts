// The desk chair on the deck: casters rolling and a creak of the frame as it's pushed back from the
// oak or drawn in under it (desk.ts). Quiet: it's furniture, not machinery.
import type { CueKit } from "../audio-engine";
import { contact } from "./materials";

export default {
  chairRoll(k: CueKit) {
    const r = k.rate * k.jitter(60);
    contact(k, "Wood_light", 0.1, 0.8); // the seat lets go of you
    k.noise(k.brown, 0.44, 0.2 * k.vol, 250 * r, 0.8, 0.02, 150 * r, 0.07); // the roll
    k.noise(k.pink, 0.3, 0.045 * k.vol, 1700 * r, 1.6, 0.04, 900 * r, 0.05); // grit under the casters
    k.tone(0.17, 188 * r, 148 * r, 0.018 * k.vol, "sawtooth", 0.06, 680, 0.03); // the frame creaks
  },
};

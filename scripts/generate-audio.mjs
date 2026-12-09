// Node 22+, ffmpeg on PATH. Existing takes are kept unless --replace is specified.
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { execFileSync, spawnSync } from "node:child_process";
import { createWriteStream, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = join(root, "public/audio");
const cues = [
  ["hull-wind", 14, true, "From inside a parked insulated steel polar tractor on a frozen Texas plain. Deep soft wind pressure swells beyond the wall, with a few tiny dry ice grains ticking the round window. Quiet even room tone, no engine, voices or music."],
  ["prairie-wind", 15, true, "Standing outdoors on an empty frozen Texas prairie. Open crosswind with fine dry powder skittering along the crust, broad gentle gusts and a thin bright hiss. No structures whistling, footsteps, voices or music."],
  ["utility-pump", 7, true, "Close recording of a small salvaged battery inverter and slow water filter pump inside a plywood locker. Soft low electric whirr with a faint uneven impeller pulse. Steady running, intimate, no switches or music."],
  ["grow-ballast", 7, true, "Close recording of one old fluorescent grow light ballast, a warm thin mains buzz with faint harmonic flutter in a quiet steel cabin. Constant level, no switching, splashing or music."],
  ["hatch-open", 1.6, false, "One stiff iron boarding handwheel makes a short grinding turn, a latch drops, and a cold rubber door gasket peels free. Close, weighty, restrained mechanical foley, no footsteps."],
  ["hatch-seal", 1.4, false, "One insulated steel tractor door seats with a soft rubber compression thud, then an iron handwheel dogs it shut with one low metal clack. Dry close mechanical foley."],
  ["shortwave-carrier", 2.5, false, "A small analogue ham receiver is tuned across 7.18 MHz. Brush of narrowband static, a lonely audible heterodyne whistle briefly resolves in the noise, then slips away. No voice, morse, broadcast or music."],
  ["deck-step", .7, false, "One single quiet boot footfall on ribbed rubber matting over a hollow steel vehicle floor. Close heel contact followed immediately by soft sole weight. Isolated single step."],
  ["snow-step", .8, false, "One single boot plants into very cold dry crusted snow. A short crystalline crackle and compact granular crunch under the sole. Isolated close footfall, no wind."],
  ["rack-breaker", .8, false, "One heavy old mechanical electrical isolation breaker thrown by hand. Tight bakelite snap over a low sprung steel clunk, short muted case resonance. Single action, dry close recording."],
];

const flags = process.argv.slice(2);
const names = flags.filter(arg => arg !== "--replace");
if (names.some(name => !cues.some(([id]) => id === name))) throw Error("Unknown cue name");
if (existsSync(join(root, ".env"))) process.loadEnvFile(join(root, ".env"));
if (!process.env.ELEVENLABS_API_KEY) throw Error("Set ELEVENLABS_API_KEY in the project environment");
const client = new ElevenLabsClient({ apiKey: process.env.ELEVENLABS_API_KEY });
const modelId = "eleven_text_to_sound_v3";
const temp = mkdtempSync(join(tmpdir(), "crawler-sfx-"));
try {
  execFileSync("ffmpeg", ["-version"], {stdio:"ignore"});
  for (const [id, seconds, loop, text] of cues) {
    const file = join(out, id + ".mp3");
    if ((names.length && !names.includes(id)) || (existsSync(file) && !flags.includes("--replace"))) continue;
    console.log("Generating", id);
    let stream;
    try {
      stream = await client.textToSoundEffects.convert({text, loop, durationSeconds: seconds,
        modelId, promptInfluence: .55, outputFormat: "mp3_44100_128"}, {maxRetries: 0});
    } catch (error) {
      // SDK diagnostics can include request metadata. Report only service status and error code.
      const detail = error.body?.detail;
      throw Error(id + ": ElevenLabs " + (error.statusCode ?? "connection error") + " " +
        (typeof detail?.status === "string" ? detail.status : ""));
    }
    const raw = join(temp, "raw.mp3"), pcm = join(temp, "edited.wav");
    await pipeline(stream, createWriteStream(raw));
    const edit = loop
      ? `[0:a]atrim=duration=${seconds},asplit[a][b];[a]atrim=start=0.12,asetpts=PTS-STARTPTS[main];[b]atrim=end=0.12[head];[main][head]acrossfade=d=0.12`
      : `silenceremove=start_periods=1:start_duration=0.003:start_threshold=-48dB:start_silence=0.008,atrim=duration=${seconds},areverse,silenceremove=start_periods=1:start_duration=0.003:start_threshold=-55dB:start_silence=0.035,areverse`;
    execFileSync("ffmpeg", ["-v","error","-y","-i",raw,"-filter_complex",edit,"-ac","1",pcm]);
    // ffmpeg reports peak statistics on stderr.
    const { stderr } = spawnSync("ffmpeg", ["-hide_banner","-i",pcm,"-af","volumedetect","-f","null","-"], {encoding:"utf8"});
    const peak = Number(stderr.match(/max_volume: ([-\d.]+) dB/)?.[1]);
    if (!Number.isFinite(peak) || peak < -75) throw Error(id + ": empty take");
    const stage = file + "." + process.pid + ".part";
    try {
      execFileSync("ffmpeg", ["-v","error","-y","-i",pcm,"-af",`volume=${-3-peak}dB`,"-ar","44100","-c:a","libmp3lame","-b:a","80k","-map_metadata","-1","-f","mp3",stage]);
      renameSync(stage, file);
    } finally {
      rmSync(stage, {force:true});
    }
  }
  const credits = join(out, "CREDITS.md");
  const existing = readFileSync(credits,"utf8").split("\n## 2032 generated sound effects")[0].trimEnd();
  const shipped = cues.filter(([id]) => existsSync(join(out, id + ".mp3")));
  if (shipped.length) writeFileSync(credits, existing + "\n\n## 2032 generated sound effects\n\nGenerated with ElevenLabs Sound Effects v3 for this project. Mono MP3 at 80 kbps. Wind and equipment beds use loop generation and a 120 ms wrap splice. Rebuild missing takes with `node scripts/generate-audio.mjs`. To regenerate one take, pass its name and `--replace`.\n\n| File | Generation prompt |\n|---|---|\n" +
    shipped.map(([id,,,prompt]) => "| `" + id + ".mp3` | " + prompt + " |").join("\n") + "\n");
} finally {
  rmSync(temp,{recursive:true,force:true});
}

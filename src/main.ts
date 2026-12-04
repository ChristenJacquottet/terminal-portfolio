import { primeOpeningFiles, bootSnapshot, resetBoot, watchBoot } from "./cabin-boot";
import { compactTouch } from "./device";
import "./style.css";
import { audio, mountSoundToggle } from "./audio";
import { EMPLOYER, art, profile } from "./content";
import type { Desk } from "./desk";
import { run, s, type Line } from "./output";
import { Terminal } from "./terminal";
import { currentScheme, onDisplayChange, restoreDisplay } from "./themes";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

restoreDisplay();

const stamp = (d: Date) =>
  d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).replace(/,/g, "");

// ── the desk (three.js), loaded only when someone types `exit` ───────────────
let desk: Promise<Desk> | null = null;
let importingDesk = false;
const loadDesk = () => {
  importingDesk = true;
  return import("./desk");
};

let deskReady = false;
let wake: ReturnType<typeof mountWake> | undefined;

function mountWake() {
  const line = (percent: number, stage: string): Line => {
    const blocks = Math.floor(percent / 5);
    return [
      s("[", "fg"), s("█".repeat(blocks), "accent"), s("░".repeat(20 - blocks), "dim"),
      s(`] ${String(percent).padStart(3)}%  `, "fg"), s(stage, "dim"),
    ];
  };
  let update: ReturnType<Terminal["live"]>;
  let frame = 0;
  let lastPercent = -1, lastStage = "";
  function render() {
    frame = 0;
    const { percent, stage } = bootSnapshot();
    if (percent === lastPercent && stage === lastStage) return;
    const current = line(percent, stage);
    if (update) update(current);
    else update = term.live(current);
    lastPercent = percent;
    lastStage = stage;
  }
  queueMicrotask(render); // The exit command prints logout synchronously.
  watchBoot(() => { if (!frame) frame = requestAnimationFrame(render); });
  return (ok: boolean) => {
    cancelAnimationFrame(frame);
    watchBoot();
    update(line(ok ? 100 : bootSnapshot().percent, ok ? "display ready" : "load interrupted"), true);
    wake = undefined;
  };
}

function stepBack() {
  if (!deskReady && wake) return;
  if (!deskReady) wake = mountWake();
  if (!importingDesk) primeOpeningFiles();
  desk ??= loadDesk().then(({ createDesk }) =>
    createDesk({
      host: $("desk"),
      screenEl: $("screen"),
      glow: currentScheme().fg,
      onSitDown: () => {
        term.print([[s(`Last login: ${stamp(new Date())} on ttys000`, "dim")]]);
        if (!window.matchMedia("(pointer: coarse)").matches) term.focus();
      },
      run: (command) => void term.type(command, 12),
      reboot: async () => {
        term.clear();
        await boot(false);
      },
      sound: {
        play: (cue, o) => audio.play(cue, o),
        music: (on) => audio.music(on),
        loop: (name, on) => audio.loop(name, on),
        setInside: (t) => audio.setInside(t),
        setRackMix: audio.setRackMix,
        mount: (parent) => void mountSoundToggle(parent),
        muted: () => audio.muted,
        onChange: (fn) => audio.onChange(fn),
        setMuted: (m) => audio.setMuted(m),
      },
    }),
  );
  desk
    .then(async (d) => {
      await d.ready;
      deskReady = true;
      wake?.(true);
      return d.stepBack();
    })
    .catch(() => {
      wake?.(false);
      desk = null;
      deskReady = false;
      resetBoot();
      term.print([[s("exit: couldn't load the desk on this device. you're still logged in.", "err")]]);
    });
}

onDisplayChange(() => {
  void desk?.then((d) => d.setGlow(currentScheme().fg));
});

const term = new Terminal($("term"), $("output"), $("prompt-line"), $("prompt"), $("mirror"), $<HTMLInputElement>("input"), stepBack);

type NetworkInfo = { saveData?: boolean; effectiveType?: string; downlink?: number };

function shouldPrefetchDesk(): boolean {
  const conn = (navigator as Navigator & { connection?: NetworkInfo }).connection;
  if (conn?.saveData) return false;
  if (conn?.effectiveType && ["slow-2g", "2g", "3g"].includes(conn.effectiveType)) return false;
  if (typeof conn?.downlink === "number" && conn.downlink > 0 && conn.downlink < 1.5) return false;
  if (new URLSearchParams(location.search).has("edit")) return false;
  // Phones stay terminal-first: zero background 3D download unless the visitor runs `exit`.
  if (compactTouch()) return false;
  return true;
}

function scheduleDeskPrefetch() {
  if (!shouldPrefetchDesk() || desk) return;
  const idle = window.requestIdleCallback ?? ((fn: () => void) => setTimeout(fn, 900));
  idle(
    () => {
      if (desk) return;
      void loadDesk()
        .then(({ prefetchDesk }) => {
          if (desk) return;
          return prefetchDesk();
        })
        .catch(() => {});
    },
    { timeout: 2400 },
  );
}

async function boot(initialLaunch = true) {
  const promptLine = $("prompt-line");
  promptLine.hidden = true;
  const skip = () => (term.skip = true);
  window.addEventListener("pointerdown", skip, { once: true });
  window.addEventListener("keydown", skip, { once: true });

  await term.reveal(art, { maxHeight: 0.55 });

  // The login message: who's here, then where to start.
  const motd: Line[] = [
    [],
    [s(`Last login: ${stamp(new Date())} on ttys000`, "dim")],
    [s(profile.name.toLowerCase(), "bright"), s(` · ${profile.role.toLowerCase()} · ${EMPLOYER}, ${profile.location.split(",")[0].toLowerCase()}`)],
    [s(profile.headline.toLowerCase())],
    [],
    [s("try ", "dim"), run("ls"), s(", ", "dim"), run("projects"), s(", ", "dim"), run("theme"), s(" or ", "dim"), run("help"), s(". ", "dim"), run("exit"), s(" steps back from the screen.", "dim")],
  ];
  for (const line of motd) {
    term.print([line]);
    await term.pause(70);
  }
  promptLine.hidden = false;
  term.skip = false;
  window.removeEventListener("pointerdown", skip);
  window.removeEventListener("keydown", skip);

  if (!initialLaunch) return; // Reboot the CRT in place without replaying the arrival URL or taking focus.

  // Shareable links: /#cat ~/shipped/world-cup-host
  const fromHash = decodeURIComponent(location.hash.slice(1)).trim();
  if (fromHash) await term.type(fromHash, 10);
  // `?edit` opens the desk's layout editor (editor.ts), so go straight to the desk.
  if (new URLSearchParams(location.search).has("edit")) await term.type("exit", 10);
  if (!window.matchMedia("(pointer: coarse)").matches) term.focus();
  scheduleDeskPrefetch();
}

// `?soundtest`: dev-only audition panel for every cue and loop (never loaded otherwise).
if (new URLSearchParams(location.search).has("soundtest")) {
  void import("./soundtest").then((m) => m.mountSoundTest());
}

void boot();

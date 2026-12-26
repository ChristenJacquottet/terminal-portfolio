import { audio, type Cue } from "./audio";
import { COMMANDS, OPEN_TARGETS, type Ctx, type TermApi } from "./commands";
import { HOST, USER } from "./content";
import { HOME, display, lookup, resolve } from "./fs";
import { isBlock, run, s, type Line, type Span } from "./output";
import { execute } from "./shell";
import { THEMES, crtOn, currentTheme, nextTheme, onDisplayChange, setTheme, store } from "./themes";
import type { TuiHandle } from "./tui";

const ART_CHAR = 0.602; // Menlo advance width, in em
const ART_LINE = 1.2;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const CMD_TOP = ["projects", "help", "exit", "theme", "degauss", "ask", "tour", "cat", "ls", "cd"];
const ASK_HINTS = ["voice AI", "web AR", "Super Bowl", "background at LERMA/", "contact"];
const PLAY_CARTS = ["snake", "blocks", "pong"];
const PROJECT_FILTERS = ["shipped", "2026", "tools", "-l"];

export class Terminal {
  cwd = HOME;
  private hist: string[];
  private hIndex = -1;
  private draft = "";
  private busy = false;
  private started = performance.now();
  private reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  private screen: HTMLElement | null;
  private ghostSuffix = "";
  private degaussTimer: number | null = null;
  private tui: TuiHandle | null = null;
  private tuiLoading = false;
  private projectsBtn: HTMLButtonElement | null = null;
  /** Set while booting: any key or click finishes the animation at once. */
  skip = false;

  constructor(
    private term: HTMLElement,
    private output: HTMLElement,
    private promptLine: HTMLElement,
    private prompt: HTMLElement,
    private mirror: HTMLElement,
    private input: HTMLInputElement,
    private onStepBack: () => void,
  ) {
    this.screen = this.term.parentElement;
    try {
      this.hist = JSON.parse(store.get("cjsh.history") ?? "[]");
      if (!Array.isArray(this.hist)) this.hist = [];
    } catch {
      this.hist = [];
    }
    this.mountStatusBar();
    this.playWarmup();
    this.bind();
    this.renderPrompt();
    new ResizeObserver(() => this.fitArt()).observe(this.term);
  }

  /** Wipes the scrollback (the power strip reboots the machine). */
  clear() {
    this.closeTui();
    this.output.replaceChildren();
  }

  /** 0.4 s Cathode-Ray Power-On Warm-Up on initial boot (skipped under prefers-reduced-motion). */
  private playWarmup() {
    if (this.reduced || !this.screen || document.getElementById("desk")?.hidden === false) return;
    const beam = document.createElement("div");
    beam.className = "crt-beam";
    beam.setAttribute("aria-hidden", "true");
    this.screen.classList.add("crt-boot");
    this.screen.append(beam);
    window.setTimeout(() => {
      this.screen?.classList.remove("crt-boot");
      beam.remove();
    }, 430);
  }

  /** 0.7 s CRT degauss warp + chromatic fringe + synthesized relay/coil audio. */
  degauss() {
    audio.play("degauss", { volume: 1 });
    if (this.reduced || !this.screen || this.term.closest("#desk")) return;
    if (this.degaussTimer !== null) window.clearTimeout(this.degaussTimer);
    this.screen.classList.remove("crt-degauss");
    this.screen.querySelector(".crt-degauss-aura")?.remove();
    void this.screen.offsetWidth;
    const aura = document.createElement("div");
    aura.className = "crt-degauss-aura";
    aura.setAttribute("aria-hidden", "true");
    this.screen.append(aura);
    this.screen.classList.add("crt-degauss");
    this.degaussTimer = window.setTimeout(() => {
      this.screen?.classList.remove("crt-degauss");
      aura.remove();
      this.degaussTimer = null;
    }, 720);
  }

  private stepBackSafe() {
    this.closeTui();
    this.onStepBack();
  }

  private closeTui() {
    if (this.tui) {
      const h = this.tui;
      this.tui = null;
      h.close();
    }
    if (this.projectsBtn) {
      this.projectsBtn.classList.remove("active");
      this.projectsBtn.setAttribute("aria-pressed", "false");
    }
  }

  /** Opens (or re-filters) the lazy-loaded DOS-Navigator split-pane Projects TUI. */
  openProjects(filter?: string) {
    if (!this.screen || this.term.closest("#desk")) return;
    if (this.tui) {
      this.tui.applyFilter(filter);
      return;
    }
    if (this.tuiLoading) return;
    this.tuiLoading = true;
    this.input.blur();
    void import("./tui")
      .then(({ mountProjectsTui }) => {
        this.tuiLoading = false;
        if (!this.screen || this.term.closest("#desk")) return;
        this.tui = mountProjectsTui(
          {
            host: this.screen,
            openUrl: (url) => this.api.open(url),
            catInShell: (path) => {
              this.submit(`cat ${path}`);
              if (!window.matchMedia("(pointer: coarse)").matches) this.focus();
            },
            loadIn3D: (command) => {
              this.submit(command);
              this.stepBackSafe();
            },
            onClose: () => {
              this.tui = null;
              if (this.projectsBtn) {
                this.projectsBtn.classList.remove("active");
                this.projectsBtn.setAttribute("aria-pressed", "false");
              }
              this.renderMirror();
              if (!window.matchMedia("(pointer: coarse)").matches && !this.term.closest("#desk")) this.focus();
            },
          },
          filter,
        );
        if (this.projectsBtn) {
          this.projectsBtn.classList.add("active");
          this.projectsBtn.setAttribute("aria-pressed", "true");
        }
      })
      .catch(() => {
        this.tuiLoading = false;
        this.print([[s("projects: couldn't open interactive browser. try ", "err"), run("projects -l")]]);
      });
  }

  /** Persistent 1980s Apple II inverse-video status bar at the bottom of `#screen` (hidden automatically inside `#desk`). */
  private mountStatusBar() {
    if (!this.screen) return;
    const bar = document.createElement("footer");
    bar.className = "crt-bar";
    bar.id = "crt-bar";
    bar.setAttribute("role", "toolbar");
    bar.setAttribute("aria-label", "Apple II terminal controls");
    bar.innerHTML =
      `<div class="crt-brand"><span class="crt-inv">APPLE ][e</span><span class="crt-sys">RELAY-23</span></div>` +
      `<span class="crt-sep" aria-hidden="true">│</span>` +
      `<div class="crt-chips"></div>` +
      `<span class="crt-sep" aria-hidden="true">│</span>` +
      `<div class="crt-toggles"></div>`;
    const chips = bar.querySelector(".crt-chips")!;
    const toggles = bar.querySelector(".crt-toggles")!;

    const runShortcut = (cmd: string) => {
      this.closeTui();
      if (this.busy) {
        this.skip = true;
        window.setTimeout(() => this.submit(cmd), 30);
      } else this.submit(cmd);
    };

    const btn = (parent: Element, cls: string, html: string, onClick: () => void) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = cls;
      b.innerHTML = html;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        b.blur();
        onClick();
      });
      parent.append(b);
      return b;
    };

    this.projectsBtn = btn(chips, "crt-chip crt-chip-projects", `<span class="crt-k">[F1]</span><span class="crt-lbl">PROJECTS</span>`, () => {
      audio.play("click", { volume: 0.7 });
      if (this.tui) this.closeTui();
      else {
        this.skip = true;
        this.openProjects();
      }
    });
    this.projectsBtn.setAttribute("aria-pressed", "false");
    btn(chips, "crt-chip", `<span class="crt-k">[F2]</span><span class="crt-lbl">ASK</span>`, () => {
      audio.play("click", { volume: 0.7 });
      runShortcut("ask");
    });
    btn(chips, "crt-chip", `<span class="crt-k">[F3]</span><span class="crt-lbl">TOUR</span>`, () => {
      audio.play("click", { volume: 0.7 });
      runShortcut("tour");
    });
    btn(chips, "crt-chip crt-chip-exit", `<span class="crt-k">[ESC]</span><span class="crt-lbl">STEP BACK</span>`, () => {
      audio.play("click", { volume: 0.7 });
      runShortcut("exit");
    });

    const themeBtn = btn(toggles, "crt-toggle crt-toggle-theme", "", () => {
      audio.play("switch", { volume: 0.65 });
      setTheme(nextTheme());
    });
    themeBtn.title = "Cycle CRT phosphor theme";
    const syncTheme = () => {
      const name = currentTheme().toUpperCase();
      themeBtn.innerHTML = `<span class="crt-k">CRT</span><span class="crt-lbl">:${name}</span>`;
      themeBtn.setAttribute("aria-label", `Theme ${currentTheme()}. Click to cycle theme`);
    };
    syncTheme();
    onDisplayChange(syncTheme);

    const soundBtn = btn(toggles, "crt-toggle crt-toggle-sound", "", () => {
      const next = !audio.muted;
      audio.setMuted(next);
      if (!next) audio.play("switch", { volume: 0.65 });
    });
    const syncSound = (isMuted: boolean) => {
      soundBtn.dataset.muted = String(isMuted);
      soundBtn.setAttribute("aria-pressed", String(!isMuted));
      soundBtn.setAttribute("aria-label", isMuted ? "Unmute sound" : "Mute sound");
      soundBtn.innerHTML = `<span class="crt-k">SFX</span><span class="crt-lbl">:${isMuted ? "OFF" : "ON"}</span>`;
    };
    syncSound(audio.muted);
    audio.onChange(syncSound);

    bar.addEventListener("click", (e) => e.stopPropagation());
    this.screen.append(bar);
  }

  private get api(): TermApi {
    return {
      clear: () => {
        this.output.replaceChildren();
      },
      history: () => [...this.hist],
      uptime: () => {
        const t = Math.floor((performance.now() - this.started) / 1000);
        return `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, "0")}:${String(t % 60).padStart(2, "0")} (this visit)`;
      },
      stepBack: () => this.stepBackSafe(),
      degauss: () => this.degauss(),
      openProjects: (filter?: string) => this.openProjects(filter),
      open: (url) => {
        if (url.startsWith("mailto:")) window.location.href = url;
        else window.open(url, "_blank", "noopener,noreferrer");
      },
    };
  }

  private ctx(): Omit<Ctx, "stdin"> {
    const self = this;
    return {
      get cwd() {
        return self.cwd;
      },
      setCwd: (path) => {
        this.cwd = path;
      },
      term: this.api,
    };
  }

  // ── rendering ────────────────────────────────────────────────────────────

  private span(span: Span): Node {
    const cls = span.c && span.c !== "fg" ? `c-${span.c}` : "";
    if (span.href) {
      const a = document.createElement("a");
      a.href = span.href;
      if (!span.href.startsWith("mailto:")) {
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      }
      a.textContent = span.t;
      if (cls) a.className = cls;
      return a;
    }
    if (span.run) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `run ${cls}`.trim();
      b.textContent = span.t;
      b.dataset.run = span.run;
      return b;
    }
    if (!cls && !span.color) return document.createTextNode(span.t);
    const el = document.createElement("span");
    if (cls) el.className = cls;
    if (span.color) {
      el.style.color = span.color;
      el.style.textShadow = "none";
    }
    el.textContent = span.t;
    return el;
  }

  private art(rows: string[], maxHeight?: number): HTMLElement {
    const pre = document.createElement("pre");
    pre.className = "art";
    pre.textContent = rows.join("\n");
    pre.dataset.cols = String(Math.max(...rows.map((r) => [...r].length)));
    pre.dataset.rows = String(rows.length);
    if (maxHeight) pre.dataset.maxHeight = String(maxHeight);
    pre.setAttribute("role", "img");
    pre.setAttribute("aria-label", "ASCII art: smokestacks and trees over water");
    return pre;
  }

  private line(line: Line): HTMLElement {
    if (isBlock(line)) {
      if (line.kind === "art") return this.art(line.rows, line.maxHeight);
      const wrap = document.createElement("div");
      wrap.className = "neofetch";
      const info = document.createElement("div");
      info.append(...line.info.map((l) => this.line(l)));
      wrap.append(this.art(line.rows), info);
      return wrap;
    }
    const div = document.createElement("div");
    div.className = "line";
    div.append(...line.map((span) => this.span(span)));
    return div;
  }

  /** Sizes every ASCII art block to fill its width (and stay under its max height). */
  fitArt() {
    for (const pre of this.output.querySelectorAll<HTMLElement>(".art")) {
      const cols = Number(pre.dataset.cols);
      const rows = Number(pre.dataset.rows);
      let size = pre.clientWidth / (cols * ART_CHAR);
      const maxHeight = Number(pre.dataset.maxHeight);
      if (maxHeight) size = Math.min(size, (this.term.clientHeight * maxHeight) / (rows * ART_LINE));
      pre.style.fontSize = `${Math.max(1, size).toFixed(2)}px`;
    }
  }

  /**
   * Draws ASCII art the way a tube paints a frame: top to bottom, each row arriving as glyph
   * noise that settles into the real characters. Rows not yet drawn are kept as blank space so
   * the layout never shifts. Any key or click finishes it.
   */
  async reveal(rows: string[], { maxHeight, ms = 1500 }: { maxHeight?: number; ms?: number } = {}) {
    const pre = this.art(rows, maxHeight);
    pre.classList.add("drawing");
    this.output.append(pre);
    this.fitArt();
    const chars = rows.map((r) => [...r]);
    const blank = chars.map((r) => " ".repeat(r.length));
    const NOISE = "░▒▓█▄▀#%&@$*+=~:;,.";
    const noisy = (row: string[], settled: number) =>
      row.map((ch, i) => (ch === " " || i < settled ? ch : NOISE[(Math.random() * NOISE.length) | 0])).join("");

    if (!this.skip && !this.reduced) {
      const start = performance.now();
      const band = 6; // rows in the noisy leading edge
      await new Promise<void>((done) => {
        const frame = (now: number) => {
          const t = this.skip ? 1 : Math.min(1, (now - start) / ms);
          const head = t * (rows.length + band);
          const out: string[] = [];
          for (let i = 0; i < rows.length; i++) {
            const age = head - i; // > band: settled; 0..band: resolving; < 0: not drawn yet
            if (age >= band) out.push(rows[i]);
            else if (age > 0) out.push(noisy(chars[i], Math.floor((age / band) * chars[i].length)));
            else out.push(blank[i]);
          }
          pre.textContent = out.join("\n");
          if (t < 1) requestAnimationFrame(frame);
          else done();
        };
        requestAnimationFrame(frame);
      });
    }
    pre.textContent = rows.join("\n");
    pre.classList.remove("drawing");
    pre.classList.add("drawn");
    this.scroll();
  }

  /** Prints a line that can be rewritten in place (a progress bar); returns the rewrite. */
  live(line: Line): (next: Line, finished?: boolean) => void {
    const el = this.line(line);
    el.classList.add("live");
    el.setAttribute("aria-live", "off");
    this.output.append(el);
    this.scroll();
    return (next, finished = false) => {
      const fresh = this.line(next);
      if (finished) el.replaceWith(fresh);
      else el.replaceChildren(...fresh.childNodes);
    };
  }

  print(lines: Line[], stream = false) {
    const frag = document.createDocumentFragment();
    for (const line of lines) {
      // The boot MOTD offers exit as its last command. Give it an era-accurate
      // bracketed ASCII selection row before the prompt, also when rebooted.
      if (this.promptLine.hidden && !isBlock(line) && line.at(-2)?.run === "exit") {
        frag.append(this.line([...line.slice(0, -2), run("ask"), s(" Relay 23.", "dim")]));
        const route = this.line([
          run("[ EXIT ] step back into cabin", "exit"),
          s("  /  ", "dim"),
          run("[ TOUR ] 20s cabin pass", "tour"),
        ]);
        route.className = "snowcat";
        frag.append(route);
      } else frag.append(this.line(line));
    }
    // Keep the shell synchronous and the complete answer in the accessibility
    // tree. Only the visual readout arrives in short radio bursts.
    if (stream && !this.reduced) {
      let delay = 0;
      const reveal = (el: Element, ms: number) => {
        el.animate({ opacity: [0, 1] }, { duration: 85, delay, fill: "backwards" });
        delay += ms;
      };
      for (const row of frag.children) {
        const text = row.textContent ?? "";
        if (row.childElementCount || text.length < 55) reveal(row, 48);
        else {
          row.replaceChildren();
          for (const chunk of text.match(/(?:\S+\s*){1,3}/g) ?? []) {
            const words = document.createElement("span");
            words.textContent = chunk;
            row.append(words);
            reveal(words, 21);
          }
        }
      }
    }
    this.output.append(frag);
    this.fitArt();
    this.scroll();
  }

  private promptSpans(path = this.cwd): Span[] {
    return [
      { t: `${USER}@${HOST}`, c: "accent" },
      { t: ":", c: "dim" },
      { t: display(path), c: "bright" },
      { t: "$ ", c: "accent" },
    ];
  }

  renderPrompt() {
    this.prompt.replaceChildren(...this.promptSpans().map((s) => this.span(s)));
    document.title = `${USER}@${HOST}: ${display(this.cwd)}`;
    this.renderMirror();
  }

  /** Shared command/argument/path candidates for both inline ghost hints and Tab completion. */
  private matchCandidates(command: string | null, last: string, forGhost: boolean): string[] {
    if (!command) {
      const list = Object.entries(COMMANDS)
        .filter(([name, c]) => !c.hidden && name.startsWith(last))
        .map(([name]) => name);
      if (forGhost) {
        list.sort((a, b) => {
          const ia = CMD_TOP.indexOf(a);
          const ib = CMD_TOP.indexOf(b);
          return ia !== ib ? (ia < 0 ? 1 : ib < 0 ? -1 : ia - ib) : a.localeCompare(b);
        });
      }
      return list;
    }
    if (command === "theme") {
      const pool = !last && forGhost ? [nextTheme()] : [...THEMES.map((t) => t.name), "next"];
      return pool.filter((n) => n.startsWith(last));
    }
    if (command === "crt") return (crtOn() ? ["off", "on"] : ["on", "off"]).filter((n) => n.startsWith(last));
    if (command === "sound") return (audio.muted ? ["on", "off"] : ["off", "on"]).filter((n) => n.startsWith(last));
    if (command === "man") return Object.keys(COMMANDS).filter((n) => !COMMANDS[n].hidden && n.startsWith(last));
    if (command === "play") return PLAY_CARTS.filter((n) => n.startsWith(last));
    if (command === "projects" || command === "browse" || command === "work") {
      return last ? PROJECT_FILTERS.filter((n) => n.startsWith(last)) : [];
    }

    const slash = last.lastIndexOf("/");
    const dirPart = slash >= 0 ? last.slice(0, slash + 1) : "";
    const base = last.slice(slash + 1);
    const node = lookup(resolve(this.cwd, dirPart || "."));
    const out: string[] = [];
    if (node?.kind === "dir") {
      const items = [...node.children.values()].filter((n) => (!n.name.startsWith(".") || base.startsWith(".")) && n.name.startsWith(base));
      if (forGhost) {
        const dirsFirst = command === "cd" || command === "ls" || command === "tree";
        items.sort((a, b) =>
          (dirsFirst ? Number(b.kind === "dir") - Number(a.kind === "dir") : Number(b.kind === "file") - Number(a.kind === "file")) ||
          a.name.localeCompare(b.name),
        );
      }
      for (const n of items) {
        if (command === "cd" && n.kind !== "dir") continue;
        out.push(`${dirPart}${n.name}${n.kind === "dir" ? "/" : ""}`);
      }
    }
    if (command === "open" && !dirPart) out.push(...OPEN_TARGETS.filter((k) => k.startsWith(base)));
    return out;
  }

  /** Fish/Zsh-style inline ghost autocomplete suffix for the current prompt value. */
  private computeGhost(value: string): string {
    if (!value || this.busy || this.tui) return "";
    if (value.length >= 2) {
      for (let i = this.hist.length - 1; i >= 0; i--) {
        if (this.hist[i].length > value.length && this.hist[i].startsWith(value)) return this.hist[i].slice(value.length);
      }
    }
    const words = value.split(/\s+/);
    const command = words.length > 1 ? words[0] : null;
    const last = words[words.length - 1];
    if (command === "ask") {
      const arg = value.slice(3).replace(/^\s+/, "");
      const hit = arg ? ASK_HINTS.find((q) => q.toLowerCase().startsWith(arg.toLowerCase()) && q.length > arg.length) : undefined;
      return hit ? hit.slice(arg.length) : "";
    }
    if (command && !last && !["theme", "crt", "sound", "cat", "cd", "open"].includes(command)) return "";
    const hit = this.matchCandidates(command, last, true).find((c) => c.length > last.length);
    return hit ? hit.slice(last.length) : "";
  }

  private acceptGhost(): boolean {
    if (!this.ghostSuffix) return false;
    this.input.value += this.ghostSuffix;
    this.input.setSelectionRange(this.input.value.length, this.input.value.length);
    this.renderMirror();
    return true;
  }

  private renderMirror() {
    const value = this.input.value;
    const at = this.input.selectionStart ?? value.length;
    const chars = [...value];
    const atEnd = at === chars.length && (this.input.selectionEnd ?? value.length) === chars.length;
    this.ghostSuffix = atEnd ? this.computeGhost(value) : "";

    const before = chars.slice(0, at).join("");
    const cursor = document.createElement("span");
    cursor.className = "cursor";

    if (atEnd && this.ghostSuffix) {
      const gChars = [...this.ghostSuffix];
      cursor.classList.add("has-ghost");
      cursor.textContent = gChars[0];
      const ghostRest = gChars.slice(1).join("");
      if (ghostRest) {
        const ghost = document.createElement("span");
        ghost.className = "ghost";
        ghost.textContent = ghostRest;
        this.mirror.replaceChildren(document.createTextNode(before), cursor, ghost);
      } else {
        this.mirror.replaceChildren(document.createTextNode(before), cursor);
      }
      return;
    }

    const under = chars[at] ?? " ";
    const after = chars.slice(at + 1).join("");
    cursor.textContent = under;
    this.mirror.replaceChildren(document.createTextNode(before), cursor, document.createTextNode(after));
  }

  private scroll() {
    this.term.scrollTop = this.term.scrollHeight;
  }

  focus() {
    if (this.tui) return;
    if (document.activeElement !== this.input) this.input.focus({ preventScroll: true });
  }

  // ── running commands ─────────────────────────────────────────────────────

  submit(raw: string) {
    const cmd = raw.trim();
    this.print([[...this.promptSpans(), { t: raw }]]);
    this.input.value = "";
    this.ghostSuffix = "";
    this.hIndex = -1;
    if (cmd) {
      if (this.hist[this.hist.length - 1] !== cmd) this.hist.push(cmd);
      this.hist = this.hist.slice(-100);
      store.set("cjsh.history", JSON.stringify(this.hist));
      this.print(execute(cmd, this.ctx()), /^(ask|7\.18)\b/.test(cmd));
    }
    this.renderPrompt();
    this.scroll();
  }

  /** Types a command into the prompt like a person would, then runs it. */
  async type(cmd: string, speed = 38) {
    if (this.busy) return;
    this.busy = true;
    this.input.value = "";
    for (const ch of cmd) {
      if (this.skip || this.reduced) break;
      this.input.value += ch;
      this.input.setSelectionRange(this.input.value.length, this.input.value.length);
      this.renderMirror();
      await sleep(speed + Math.random() * speed);
    }
    this.input.value = cmd;
    this.renderMirror();
    await this.pause(180);
    this.submit(cmd);
    this.busy = false;
  }

  pause(ms: number) {
    return this.skip || this.reduced ? Promise.resolve() : sleep(ms);
  }

  // ── completion ───────────────────────────────────────────────────────────

  private complete() {
    const value = this.input.value;
    const words = value.split(/\s+/);
    const last = words[words.length - 1];
    const command = words.length > 1 ? words[0] : null;
    const options = this.matchCandidates(command, last, false).map((o) => (o.endsWith("/") ? o : `${o} `));

    if (!options.length) return;
    const head = words.slice(0, -1).join(" ") + (words.length > 1 ? " " : "");
    if (options.length === 1) {
      this.input.value = head + options[0];
    } else {
      let prefix = options[0];
      for (const o of options) while (!o.startsWith(prefix)) prefix = prefix.slice(0, -1);
      if (prefix.length > last.length) this.input.value = head + prefix;
      else {
        this.print([[...this.promptSpans(), { t: value }]]);
        this.print([[{ t: options.map((o) => o.trim().split("/").filter(Boolean).pop() + (o.endsWith("/") ? "/" : "")).join("   "), c: "dim" }]]);
      }
    }
    this.input.setSelectionRange(this.input.value.length, this.input.value.length);
    this.renderMirror();
  }

  // ── input ────────────────────────────────────────────────────────────────

  private bind() {
    const input = this.input;
    let lastKeyAt = 0;

    const promptKeyCue = (e: KeyboardEvent): Cue | null => {
      if (!e.isTrusted || e.isComposing || e.metaKey || e.altKey) return null;
      if (e.key === "Enter") return "keyReturn";
      if (e.key === " ") return "keySpace";
      if (e.ctrlKey) {
        const k = e.key.toLowerCase();
        return k === "c" || k === "l" || k === "u" ? "key" : null;
      }
      if (e.key.length === 1) return "key";
      if (["Backspace", "Delete", "Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
        return "key";
      }
      return null;
    };

    const playPromptKey = (e: KeyboardEvent) => {
      const cue = promptKeyCue(e);
      if (!cue) return;
      const now = performance.now();
      if (now - lastKeyAt < (e.repeat ? 78 : 22)) return;
      lastKeyAt = now;
      audio.play(cue, e.repeat ? { volume: 0.65 } : undefined);
    };

    input.addEventListener("keydown", (e) => {
      if (this.tui) return;
      if (this.busy) {
        this.skip = true;
        e.preventDefault();
        return;
      }
      playPromptKey(e);
      if (e.key === "Enter") {
        e.preventDefault();
        this.submit(input.value);
      } else if (e.key === "Tab") {
        e.preventDefault();
        if (!this.acceptGhost()) this.complete();
      } else if (
        e.key === "ArrowRight" &&
        !e.shiftKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        this.ghostSuffix &&
        (input.selectionStart ?? 0) === input.value.length &&
        (input.selectionEnd ?? 0) === input.value.length
      ) {
        e.preventDefault();
        this.acceptGhost();
      } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        if (!this.hist.length) return;
        if (this.hIndex === -1) this.draft = input.value;
        const up = e.key === "ArrowUp";
        this.hIndex = up
          ? this.hIndex === -1
            ? this.hist.length - 1
            : Math.max(0, this.hIndex - 1)
          : this.hIndex === -1 || this.hIndex >= this.hist.length - 1
            ? -1
            : this.hIndex + 1;
        input.value = this.hIndex === -1 ? this.draft : this.hist[this.hIndex];
        input.setSelectionRange(input.value.length, input.value.length);
      } else if (e.ctrlKey && e.key.toLowerCase() === "l") {
        e.preventDefault();
        this.output.replaceChildren();
      } else if (e.ctrlKey && e.key.toLowerCase() === "c") {
        if (input.selectionStart !== input.selectionEnd) return; // let copy work
        e.preventDefault();
        this.print([[...this.promptSpans(), { t: input.value }, { t: "^C", c: "dim" }]]);
        input.value = "";
      } else if (e.ctrlKey && e.key.toLowerCase() === "u") {
        e.preventDefault();
        input.value = "";
      }
      requestAnimationFrame(() => this.renderMirror());
    });

    for (const ev of ["input", "select", "click", "keyup"]) input.addEventListener(ev, () => this.renderMirror());
    input.addEventListener("focus", () => this.promptLine.classList.add("focused"));
    input.addEventListener("blur", () => this.promptLine.classList.remove("focused"));

    this.term.addEventListener("click", (e) => {
      if (this.tui) return;
      const target = e.target as HTMLElement;
      const button = target.closest<HTMLElement>("button.run");
      if (button?.dataset.run) {
        if (this.busy) {
          this.skip = true;
          return;
        }
        void this.type(button.dataset.run, 14);
        // On touch screens, tapping inline command buttons shouldn't pop the virtual keyboard over the output.
        if (!window.matchMedia("(pointer: coarse)").matches) this.focus();
        return;
      }
      if (target.closest("a")) return;
      if (window.getSelection()?.toString()) return; // let people copy text
      this.focus();
    });

    document.addEventListener("keydown", (e) => {
      if (e.defaultPrevented || this.input.closest("[inert]")) return;
      const seated = !this.term.closest("#desk") && !document.querySelector("dialog[open]");
      if (seated && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === "F1") {
          e.preventDefault();
          audio.play("click", { volume: 0.7 });
          if (this.tui) this.closeTui();
          else {
            this.skip = true;
            this.openProjects();
          }
          return;
        }
        if (e.key === "F2" || e.key === "F3") {
          e.preventDefault();
          audio.play("click", { volume: 0.7 });
          const cmd = e.key === "F2" ? "ask" : "tour";
          this.closeTui();
          if (this.busy) {
            this.skip = true;
            window.setTimeout(() => this.submit(cmd), 30);
          } else this.submit(cmd);
          return;
        }
      }
      if (this.tui) return;
      if (
        e.key === "Escape" &&
        !e.repeat &&
        !e.isComposing &&
        !this.busy &&
        !this.promptLine.hidden &&
        seated
      ) {
        e.preventDefault();
        this.submit("exit");
        return;
      }
      if (this.busy) this.skip = true;
      if (
        document.activeElement !== input &&
        !(e.target instanceof HTMLElement && e.target.closest("input, select, textarea, button")) &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.length === 1
      ) {
        if (!this.busy && !this.promptLine.hidden) playPromptKey(e);
        this.focus();
      }
    });
  }
}

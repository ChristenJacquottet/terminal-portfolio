// Spotify handles the album stream, playback rights and native controls.
import { audio } from "./audio";
import { mixTitle, type Volume } from "./mixtapes";

const albums: Record<Volume, string> = { 1: "7vdi2ftAxsHzDtXkiQCGC1", 2: "3dpnbhZjAfAl4W0lUJYNa8" };
type Controller = {
  play(): void;
  destroy(): void;
  addListener(event: "ready" | "playback_started", callback: () => void): void;
};
type EmbedAPI = {
  createController(
    node: HTMLElement,
    options: { uri: string; width: string; height: number },
    callback: (c: Controller) => void,
  ): void;
};
let apiPromise: Promise<EmbedAPI> | undefined;
function loadAPI() {
  return (apiPromise ??= new Promise<EmbedAPI>((resolve, reject) => {
    const script = document.createElement("script");
    const win = window as Window & { onSpotifyIframeApiReady?: (api: EmbedAPI) => void };
    const timeout = window.setTimeout(fail, 10000);
    function fail() {
      clearTimeout(timeout);
      script.remove();
      apiPromise = undefined;
      reject(new Error("Spotify controls unavailable"));
    }
    win.onSpotifyIframeApiReady = (api) => {
      clearTimeout(timeout);
      resolve(api);
    };
    script.onerror = fail;
    script.src = "https://open.spotify.com/embed/iframe-api/v1";
    document.head.append(script);
  }));
}

const icon = (path: string) => `<svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true"><path d="${path}"/></svg>`;

/** The pill under the sound switch (features/desk-magic.css): what's playing, the other tape, and stop. */
export function createMixPlayer(host: HTMLElement, deck: { stop: () => void; next: () => void }) {
  const panel = document.createElement("section");
  panel.className = "mix-player tape-pill";
  panel.setAttribute("aria-label", "Walkman");
  panel.hidden = true;
  const mount = document.createElement("div");
  mount.id = "walkman-playback";
  const controls = document.createElement("div");
  controls.className = "mix-toolbar";
  const key = (label: string, html: string, press: () => void) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tape-key";
    button.title = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = html;
    button.onclick = press;
    return button;
  };
  const disclosure = document.createElement("button");
  disclosure.type = "button";
  disclosure.className = "tape-now";
  disclosure.title = "Show the Spotify player";
  disclosure.setAttribute("aria-controls", mount.id);
  disclosure.innerHTML = `<i class="tape-reels" aria-hidden="true"></i><span></span><b></b>`;
  const [stateText, titleText] = [disclosure.querySelector("span")!, disclosure.querySelector("b")!];
  /** What the deck is doing, and with which tape: "NOW PLAYING · Awesome Mix Vol. 1". */
  function show(state: "playing" | "changing" | "muted" | "waiting") {
    panel.dataset.state = state;
    stateText.textContent = { playing: "Now playing", changing: "Next tape", muted: "Sound off", waiting: "Press play" }[state] + " · ";
    titleText.textContent = current ? mixTitle(current) : "";
    next.disabled = stop.disabled = state === "changing";
  }
  function expand(open: boolean) {
    mount.hidden = !open;
    disclosure.setAttribute("aria-expanded", String(open));
  }
  disclosure.onclick = () => expand(mount.hidden);
  const manual = key("Open the player to start it", icon("M2.5 1v10L11 6z"), () => {
    expand(true);
    mount.querySelector("iframe")?.focus();
  });
  manual.hidden = true;
  const next = key("Next tape", icon("M1 1.5v9L7.5 6zM8.5 1.5h2v9h-2z"), deck.next);
  const stop = key("Stop and eject", icon("M2 2h8v8H2z"), deck.stop);
  controls.append(disclosure, manual, next, stop);
  panel.append(controls, mount);
  host.append(panel);
  let current: Volume | null = null;
  let prepared: Volume | null = null;
  let controller: Controller | null = null;
  let ready = false;
  let wantsStart = false;
  let generation = 0;
  let startTimer = 0;

  function clear() {
    generation++;
    clearTimeout(startTimer);
    manual.hidden = true;
    controller?.destroy();
    controller = null;
    prepared = null;
    ready = false;
    wantsStart = false;
    mount.replaceChildren();
  }
  function startPlayback() {
    if (!controller || !ready || !wantsStart || audio.muted) return;
    wantsStart = false;
    controller.play();
  }
  async function prepare(volume: Volume) {
    prepared = volume;
    const token = generation;
    const node = document.createElement("div");
    node.textContent = "Loading Spotify…";
    mount.replaceChildren(node);
    try {
      const api = await loadAPI();
      if (generation !== token) return;
      api.createController(node, { uri: "spotify:album:" + albums[volume], width: "100%", height: 152 }, (c) => {
        if (generation !== token) {
          c.destroy();
          return;
        }
        const frame = mount.querySelector("iframe");
        if (frame) frame.loading = "eager";
        controller = c;
        c.addListener("playback_started", () => {
          if (generation !== token) return;
          clearTimeout(startTimer);
          manual.hidden = true;
          if (panel.dataset.state === "waiting") show("playing");
        });
        c.addListener("ready", () => {
          if (generation !== token) return;
          ready = true;
          startPlayback();
        });
      });
    } catch {
      if (generation !== token) return;
      manual.hidden = false;
      const frame = document.createElement("iframe");
      frame.title = mixTitle(volume);
      frame.src = "https://open.spotify.com/embed/album/" + albums[volume];
      frame.allow = "autoplay; encrypted-media";
      mount.replaceChildren(frame);
    }
  }
  function playSeatedTape() {
    if (audio.muted || !current || panel.hidden) return;
    wantsStart = true;
    clearTimeout(startTimer);
    startTimer = window.setTimeout(() => {
      manual.hidden = false;
      show("waiting"); // the browser or Spotify wants a press of its own
    }, 4500);
    startPlayback();
  }
  audio.onChange((muted) => {
    if (muted) {
      clear();
      if (current) {
        mount.textContent = "Sound is muted.";
        show("muted");
      }
    } else if (current) {
      show("playing");
      void prepare(current);
      playSeatedTape();
    }
  });
  // Prepare the first album while entering the room so its Play command can run
  // as soon as the tape seats, even on a first visit with a cold cache.
  if (!audio.muted) void prepare(1);
  return {
    load(volume: Volume) {
      current = volume;
      show("changing"); // already up when one tape follows another
      expand(false);
      if (audio.muted) {
        mount.textContent = "Sound is muted.";
        return;
      }
      if (prepared !== volume) {
        clear();
        void prepare(volume);
      }
    },
    seated() {
      if (!current) return;
      panel.hidden = false;
      show(audio.muted ? "muted" : "playing");
      playSeatedTape();
    },
    stop() {
      current = null;
      panel.hidden = true;
      clear();
    },
  };
}

const $ = selector => document.querySelector(selector);
function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function link(title, href) {
  const a = node("a", title);
  a.href = href;
  return a;
}
async function json(path) {
  const response = await fetch(path, { cache: "no-store" });
  if (!response.ok) throw Error(response.statusText);
  return response.json();
}
const number = n => String(n).padStart(2, "0");
const short = sha => sha.slice(0, 7);
const timecode = t => Math.floor(t / 60) + ":" + number(Math.floor(t % 60));
const [board, media] = await Promise.all([
  json("board.json"), json("media/manifest.json").catch(() => ({ clips: [] })),
]);
const { pr, columns, clips } = board;
const takes = new Map(media.clips.map(c => [c.id, c]));
const reviewed = media.commit || pr.head;
const queue = [];
let timer;
function notify(message) {
  const status = $("output");
  status.textContent = message;
  status.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => status.hidden = true, 3000);
}

$("#pr").href = pr.url;
$("#pr").textContent = "PR #" + pr.number + " ↗";
$("#branch").textContent = pr.branch;
$("#head").textContent = "HEAD " + short(pr.head);
$("#head").title = pr.head;
$("#decision").textContent = "PR #" + pr.number + " decision";
for (const item of pr.links) {
  const a = link(item.title + " ↗", item.href);
  a.target = "_blank";
  a.rel = "noopener";
  if (item.readonly) {
    a.className = "readonly";
    a.title = item.title + " · read-only reference";
    a.setAttribute("aria-label", a.title);
  }
  $("#links").append(a);
}
for (const [title, value, hint] of board.telemetry) {
  const block = node("div");
  block.title = hint;
  block.append(node("dt", title), node("dd", value));
  $("#stats").append(block);
}
$("#recorded").textContent = takes.size
  ? "Captured " + short(reviewed) + " · H.264 / " + media.clips[0].videoFps + " fps"
  : "Capture locally with npm run playtest";

// PR decisions follow HEAD. Clip notes follow the actual footage, even across board-only commits.
const memory = new Map();
function key(id) {
  return "terminal-review:" + (id === "pr" ? pr.head : reviewed) + ":" + id;
}
function unavailable() {
  $("#storage").textContent = "Storage blocked. Reviews last until reload. Copy the Markdown before leaving.";
}
function get(id) {
  const k = key(id);
  if (!memory.has(k)) {
    let data;
    try { data = JSON.parse(localStorage.getItem(k)); } catch { unavailable(); }
    memory.set(k, data || { decision: "", notes: [], picks: [] });
  }
  return memory.get(k);
}
function save(id) {
  try { localStorage.setItem(key(id), JSON.stringify(get(id))); } catch { unavailable(); }
  refresh();
}
function mark(el, decision) {
  el.dataset.state = decision;
  el.textContent = decision === "Approve" ? "Approved" : decision;
}
function refresh() {
  let done = 0;
  for (const item of queue) {
    const data = get(item.id);
    if (data.decision) done++;
    mark(item.mark, data.decision);
    if (data.notes.length) item.mark.append(" · " + data.notes.length + (data.notes.length === 1 ? " note" : " notes"));
  }
  $("#count").textContent = done + " / " + clips.length + " reviewed";
  mark($("#overall"), get("pr").decision || "Pending");
}

function feedback(container, id, name) {
  const data = get(id);
  const controls = node("div", null, "controls");
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", name + " review");
  const buttons = ["Approve", "Needs Tweaks"].map((decision, i) => {
    const button = node("button", decision, i ? "tweak" : "approve");
    button.onclick = () => {
      data.decision = data.decision === decision ? "" : decision;
      for (const b of buttons) b.setAttribute("aria-pressed", b.textContent === data.decision);
      save(id);
    };
    button.setAttribute("aria-pressed", data.decision === decision);
    controls.append(button);
    return button;
  });
  const note = node("button", "+ Note", "note");
  let position;
  const form = node("form", null, "note-form");
  const input = node("textarea");
  input.placeholder = "What should stay or change?";
  input.setAttribute("aria-label", name + " note");
  input.required = true;
  input.maxLength = 2500;
  input.value = data.draft || "";
  input.oninput = () => { data.draft = input.value; };
  const list = node("ul", null, "notes");
  function renderNote({ at, text, position }) {
    const li = node("li");
    const date = node("time", new Date(at).toLocaleString() + (position ? " · " + position : ""));
    date.dateTime = at;
    li.append(date, text);
    list.append(li);
  }
  function edit(open) {
    form.hidden = !open;
    note.textContent = open ? "Close" : "+ Note";
    note.setAttribute("aria-expanded", open);
    if (open) input.focus();
  }
  edit(false);
  note.onclick = () => {
    const video = id === "pr" ? null : $("#stage video:not([hidden])");
    if (form.hidden && video) {
      video.pause();
      position = timecode(video.currentTime);
    }
    edit(form.hidden);
  };
  form.onsubmit = event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return input.focus();
    const entry = { text, at: new Date().toISOString(), position };
    data.notes.push(entry);
    data.draft = input.value = "";
    renderNote(entry);
    edit(false);
    save(id);
    note.focus();
  };
  data.notes.forEach(renderNote);
  form.append(input, node("button", "Save note"));
  controls.append(note);
  container.replaceChildren(controls, form, list);
}

function select(i) {
  const { id, title, text } = clips[i];
  const take = takes.get(id);
  for (const [j, item] of queue.entries()) {
    item.button.setAttribute("aria-current", i === j);
    item.panel.hidden = i !== j;
    if (i !== j && item.panel instanceof HTMLVideoElement) item.panel.pause();
  }
  $("#stage").classList.toggle("portrait", take?.height > take?.width);
  $("#playing").textContent = number(i + 1) + " / " + title;
  $("#description").textContent = text;
  $("#measurement").textContent = !take ? "Not recorded" :
    take.sample + " · " + take.fps.toFixed(1) + " FPS · " + take.errors.length + " errors";
  $("#measurement").title = take?.errors.join("\n") || "Render submissions during the named input while capturing";
  feedback($("#feedback"), id, title);
}

for (const [i, { id, title }] of clips.entries()) {
  const take = takes.get(id);
  const button = node("button");
  const thumb = node("span", null, "thumb");
  const meta = node("span", "Awaiting capture", "meta");
  let panel;
  if (take) {
    const base = "media/" + id;
    const poster = node("img");
    poster.alt = "";
    poster.src = base + ".jpg";
    thumb.append(poster, node("small", timecode(Math.round(take.duration))));
    panel = node("video");
    panel.controls = panel.playsInline = true;
    panel.preload = "metadata";
    panel.poster = poster.src;
    panel.src = base + ".mp4";
    panel.setAttribute("aria-label", title);
    meta.textContent = take.width + "×" + take.height + " · " + take.fps.toFixed(1) + " FPS · " +
      (take.bytes / 1e6).toFixed(1) + " MB";
  } else {
    thumb.textContent = number(i + 1);
    panel = node("p", "No local footage yet. Run from the project directory, then reload.");
    panel.append(node("code", "npm run playtest"));
  }
  const details = node("span", null, "details");
  const status = node("span", null, "mark");
  details.append(node("strong", number(i + 1) + "  " + title), meta, status);
  button.append(thumb, details);
  button.onclick = () => {
    select(i);
    if (matchMedia("(max-width:960px)").matches) $("#deck").scrollIntoView();
  };
  panel.hidden = true;
  $("#stage").append(panel);
  $("#queue").append(button);
  queue.push({ id, button, panel, mark: status });
}
select(0);
feedback($("#pr-feedback"), "pr", "PR #" + pr.number);
refresh();

for (const column of columns) {
  const section = node("section", null, "column");
  if (column === columns.at(-1)) section.id = "proposals";
  const heading = node("div", null, "row");
  heading.append(node("h3", column.title), node("span", column.context));
  section.append(heading);
  for (const item of column.items) {
    const card = node("article", null, "card");
    card.append(node("span", item.ref, "ref"), node("strong", item.title), node("p", item.text));
    if (item.clip) {
      const i = item.clip - 1;
      const cue = takes.get(clips[i].id)?.cues?.[item.cue];
      const watch = link("Clip " + number(item.clip) + (cue ? " · " + timecode(cue) : "") + " ↑", "#deck");
      watch.onclick = () => {
        select(i);
        const video = queue[i].panel;
        if (cue && video instanceof HTMLVideoElement) {
          video.pause();
          // Seek just before a click so the real prop label is still visible.
          video.currentTime = Math.max(0, cue - .18);
        }
      };
      card.append(watch);
    }
    if (item.id) {
      const label = node("label");
      const input = node("input");
      input.type = "checkbox";
      input.checked = get("pr").picks.includes(item.id);
      input.onchange = () => {
        const data = get("pr");
        data.picks = data.picks.filter(p => p !== item.id);
        if (input.checked) data.picks.push(item.id);
        save("pr");
      };
      label.append(input, "Select for next pass");
      card.append(label);
    }
    section.append(card);
  }
  $("#columns").append(section);
}

function markdown() {
  const lines = ["## [PR #" + pr.number + "](" + pr.url + ") · " + pr.branch,
    "HEAD " + pr.head + " · Captures " + (takes.size ? reviewed : "pending")];
  function report(id, title) {
    const data = get(id);
    lines.push("", "### " + title + " — " + (data.decision === "Approve" ? "Approved" : data.decision || "Pending"));
    for (const { at, text, position } of data.notes) {
      lines.push("- " + at + (position ? " [" + position + "]" : "") + " " + text.replaceAll("\n", "\n  "));
    }
  }
  report("pr", "Overall");
  clips.forEach((clip, i) => report(clip.id, number(i + 1) + " " + clip.title));
  const picks = columns.at(-1).items.filter(item => get("pr").picks.includes(item.id));
  if (picks.length) lines.push("", "### Selected for next pass", ...picks.map(item => "- " + item.title));
  return lines.join("\n");
}
async function copyReview() {
  const text = markdown();
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Plain Tailnet HTTP lacks the secure-context Clipboard API.
    const dialog = $("#export"), area = dialog.querySelector("textarea");
    area.value = text;
    dialog.showModal();
    area.focus();
    area.select();
    try { if (!document.execCommand("copy")) return; } catch { return; }
    dialog.close();
  }
  notify("Review Markdown copied");
}
$("#copy").onclick = $("footer button").onclick = copyReview;

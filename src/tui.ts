// Vintage DOS-Navigator / Norton-Commander split-pane interactive Projects TUI.
// Dynamically imported on `projects` / `browse` / `work` so the initial terminal bundle stays lean.
import "./tui.css";
import { audio } from "./audio";
import { bus } from "./bus";
import { endYear, fileName, projects, type Project } from "./content";
import { display, findFile } from "./fs";

export type TuiCategory = "all" | "shipped" | "builds" | "lab";

export interface TuiHooks {
  /** Mount container (`#screen`). */
  host: HTMLElement;
  /** Open a URL in a new tab. */
  openUrl: (url: string) => void;
  /** Close the TUI and print `cat <path>` in the shell. */
  catInShell: (path: string) => void;
  /** Close the TUI, show the project on the Apple II CRT, and step back into 3D. */
  loadIn3D: (command: string) => void;
  /** Notify the terminal when the TUI closes. */
  onClose: () => void;
}

export interface TuiHandle {
  applyFilter(initial?: string): void;
  close(): void;
}

type GroupKey = Exclude<TuiCategory, "all">;

type Entry = {
  project: Project;
  group: GroupKey;
  path: string;
  hasFloppy: boolean;
  tags: string[];
  haystack: string;
};

const GROUPS: { key: GroupKey; label: string; short: string }[] = [
  { key: "shipped", label: "Shipped Work", short: "SHIPPED" },
  { key: "builds", label: "2026 AI & 3D Builds", short: "2026 BUILDS" },
  { key: "lab", label: "Tools & Experiments", short: "TOOLS & LABS" },
];

// Same 2-way pairings used by `fs.ts` project cards.
const PAIRS: [string, string][] = [
  ["splatroll", "gateway-to-dallas"],
  ["pundit", "invite-lerma"],
  ["after-hours", "ai-bartender"],
  ["ripecheck", "avocado-ripeness-detector"],
  ["chartpatch", "embedded-analytics-console"],
  ["content-gap-finder", "rag-crawler"],
];

const TECH_RULES: [RegExp, string][] = [
  [/\blivekit\b/i, "LiveKit"],
  [/\btypescript\b/i, "TypeScript"],
  [/\bpython\b/i, "Python"],
  [/gaussian splat|spz\b/i, "Gaussian Splats"],
  [/\bwebxr\b/i, "WebXR"],
  [/\bplaycanvas\b/i, "PlayCanvas"],
  [/8th wall/i, "8th Wall"],
  [/\bimmersal\b|\bvps\b/i, "Immersal VPS"],
  [/\bweb ar\b|\bar doorway\b|\bar attraction\b|\bportal\b/i, "Web AR"],
  [/\bfastapi\b/i, "FastAPI"],
  [/\bflask\b/i, "Flask"],
  [/azure speech/i, "Azure Speech"],
  [/\belevenlabs\b/i, "ElevenLabs"],
  [/\bflutter\b/i, "Flutter"],
  [/\bdart\b/i, "Dart"],
  [/next\.js/i, "Next.js"],
  [/\breact\b/i, "React"],
  [/\bonnx\b/i, "ONNX"],
  [/web worker/i, "Web Worker"],
  [/\bplaywright\b/i, "Playwright"],
  [/chrome extension/i, "Chrome Extension"],
  [/\boklab\b/i, "OKLab"],
  [/\bspark\b/i, "Spark 3D"],
  [/vercel ai sdk/i, "Vercel AI SDK"],
  [/\brecharts\b/i, "Recharts"],
  [/openstreetmap/i, "OpenStreetMap"],
  [/\bgpt\b/i, "GPT"],
  [/dall[·\s-]?e/i, "DALL·E"],
  [/llamaindex/i, "LlamaIndex"],
  [/\brag\b|\bretrieval\b/i, "RAG"],
  [/thoughtspot|liveboards|spotter/i, "ThoughtSpot"],
  [/\bdify\b/i, "Dify"],
  [/\bblender\b/i, "Blender"],
  [/\broblox\b/i, "Roblox"],
  [/\bnotion\b/i, "Notion CMS"],
  [/\bvrm\b/i, "VRM Avatars"],
  [/\bhedra\b/i, "Hedra"],
  [/\bopenai\b/i, "OpenAI"],
  [/gemini computer use/i, "Gemini Computer Use"],
  [/\btiptap\b/i, "TipTap"],
  [/\bminecraft\b/i, "Minecraft"],
  [/\btensorflow\b/i, "TensorFlow"],
  [/\blinear\b/i, "Linear"],
  [/\bmarkdown\b/i, "Markdown"],
  [/\bsolidity\b|\bethereum\b/i, "Solidity"],
  [/\bdefi\b|stablecoin/i, "DeFi"],
  [/embedding|cosine similarity/i, "Embeddings"],
  [/\bvoice\b|commentator|interrupt|callers/i, "Realtime Voice"],
  [/\bgit\b|calendar|teams/i, "Workflow Automation"],
];

function extractTags(p: Project): string[] {
  const text = `${p.title} ${p.summary}`;
  const out: string[] = [];
  for (const [rx, label] of TECH_RULES) {
    if (rx.test(text) && !out.includes(label)) out.push(label);
    if (out.length >= 5) break;
  }
  if (!out.length) {
    if (p.category === "work") out.push("Client Delivery");
    else if (p.category === "project") out.push("Product Prototype");
    else if (p.category === "tool") out.push("Developer Tool");
    else out.push("R&D Prototype");
    if (p.role) out.push(p.role);
  }
  return out;
}

function classify(p: Project): GroupKey {
  if (p.category === "work") return "shipped";
  if (!p.archived && (p.category === "project" || p.category === "demo")) return "builds";
  return "lab";
}

function buildEntries(): Entry[] {
  // Exact match with desk.ts `featuredDisks()`: up to 8 non-archived featured projects have physical 5.25" floppies.
  const floppySlugs = new Set(
    projects
      .filter((p) => p.featured && !p.archived)
      .slice(0, 8)
      .map((p) => p.slug),
  );

  const byGroup: Record<GroupKey, Entry[]> = { shipped: [], builds: [], lab: [] };
  for (const p of projects) {
    const group = classify(p);
    const found = findFile(fileName(p)) ?? findFile(p.slug);
    const path = found ? display(found.path) : `~/${fileName(p)}`;
    const tags = extractTags(p);
    byGroup[group].push({
      project: p,
      group,
      path,
      hasFloppy: floppySlugs.has(p.slug),
      tags,
      haystack: [p.title, p.slug, fileName(p), p.client ?? "", p.role, p.year, p.award ?? "", p.summary, ...tags]
        .join(" ")
        .toLowerCase(),
    });
  }

  // Within each group, keep active items before archived, featured/awarded high, then newest first.
  for (const list of Object.values(byGroup)) {
    list.sort((a, b) => {
      const arch = Number(a.project.archived) - Number(b.project.archived);
      if (arch) return arch;
      const feat = Number(b.project.featured) - Number(a.project.featured);
      if (feat) return feat;
      return endYear(b.project.year) - endYear(a.project.year);
    });
  }

  return [...byGroup.shipped, ...byGroup.builds, ...byGroup.lab];
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

let pendingFloppyCleanup: (() => void) | null = null;

function scheduleFloppyOpen(slug: string, command: string) {
  pendingFloppyCleanup?.();
  pendingFloppyCleanup = null;
  const fire = () => {
    pendingFloppyCleanup?.();
    pendingFloppyCleanup = null;
    window.setTimeout(() => bus.emit("project:open", { slug, command }), 320);
  };
  const hud = document.getElementById("desk-hud");
  if (hud && !hud.hidden) {
    fire();
  } else if (hud) {
    const obs = new MutationObserver(() => {
      if (!hud.hidden) fire();
    });
    obs.observe(hud, { attributes: true, attributeFilter: ["hidden"] });
    const timeout = window.setTimeout(() => {
      obs.disconnect();
      pendingFloppyCleanup = null;
    }, 12000);
    pendingFloppyCleanup = () => {
      obs.disconnect();
      window.clearTimeout(timeout);
    };
  }
}

export function mountProjectsTui(hooks: TuiHooks, initial?: string): TuiHandle {
  const allEntries = buildEntries();
  const groupCounts: Record<TuiCategory, number> = {
    all: allEntries.length,
    shipped: allEntries.filter((e) => e.group === "shipped").length,
    builds: allEntries.filter((e) => e.group === "builds").length,
    lab: allEntries.filter((e) => e.group === "lab").length,
  };

  let activeTab: TuiCategory = "all";
  let query = "";
  let filtered: Entry[] = allEntries;
  let selectedSlug = allEntries[0]?.project.slug ?? "";
  let closed = false;

  // ── root DOM ─────────────────────────────────────────────────────────────
  const root = el("section", "tui-shell");
  root.setAttribute("role", "region");
  root.setAttribute("aria-label", "Interactive projects browser");

  // Top title bar
  const head = el("header", "tui-head");
  const titleWrap = el("div", "tui-title");
  titleWrap.append(
    el("span", "tui-badge", "PRODOS"),
    el("span", "tui-title-text", `PROJECTS.NAV // ${allEntries.length} ARCHIVES`),
  );
  const closeBtn = el("button", "tui-close");
  closeBtn.type = "button";
  closeBtn.innerHTML = `× SHELL <kbd>[ESC]</kbd>`;
  closeBtn.setAttribute("aria-label", "Close project browser and return to shell");
  closeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    audio.play("click", { volume: 0.7 });
    close();
  });
  head.append(titleWrap, closeBtn);

  // Filter tabs + live search toolbar
  const toolbar = el("div", "tui-toolbar");
  const tabsEl = el("div", "tui-tabs");
  tabsEl.setAttribute("role", "tablist");
  tabsEl.setAttribute("aria-label", "Project categories");

  const tabDefs: { key: TuiCategory; label: string }[] = [
    { key: "all", label: `ALL (${groupCounts.all})` },
    ...GROUPS.map((g) => ({ key: g.key as TuiCategory, label: `${g.short} (${groupCounts[g.key]})` })),
  ];
  const tabBtns = new Map<TuiCategory, HTMLButtonElement>();
  for (const def of tabDefs) {
    const btn = el("button", "tui-tab", def.label);
    btn.type = "button";
    btn.setAttribute("role", "tab");
    btn.dataset.tab = def.key;
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      audio.play("click", { volume: 0.65 });
      setTab(def.key);
    });
    tabBtns.set(def.key, btn);
    tabsEl.append(btn);
  }

  const searchWrap = el("label", "tui-search");
  searchWrap.append(el("span", "tui-search-key", "/"));
  const searchInput = el("input", "tui-search-input");
  searchInput.type = "search";
  searchInput.placeholder = "filter by tech, client, title…";
  searchInput.autocomplete = "off";
  searchInput.spellcheck = false;
  searchInput.setAttribute("aria-label", "Filter projects");
  const clearSearchBtn = el("button", "tui-search-clear", "×");
  clearSearchBtn.type = "button";
  clearSearchBtn.hidden = true;
  clearSearchBtn.setAttribute("aria-label", "Clear filter");
  clearSearchBtn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    searchInput.value = "";
    query = "";
    clearSearchBtn.hidden = true;
    recompute();
    searchInput.focus();
  });
  searchInput.addEventListener("input", () => {
    query = searchInput.value.trim().toLowerCase();
    clearSearchBtn.hidden = !query;
    recompute();
  });
  searchWrap.append(searchInput, clearSearchBtn);
  toolbar.append(tabsEl, searchWrap);

  // Split-pane body
  const body = el("div", "tui-body");

  // Left pane: grouped list
  const leftPane = el("div", "tui-pane tui-pane-left");
  const leftHead = el("div", "tui-pane-head");
  const leftHeadTitle = el("span", undefined, "INDEX");
  const leftCount = el("span", "tui-pane-meta");
  leftCount.setAttribute("aria-live", "polite");
  leftHead.append(leftHeadTitle, leftCount);
  const listEl = el("div", "tui-list");
  listEl.setAttribute("role", "listbox");
  listEl.setAttribute("aria-label", "Projects list");
  leftPane.append(leftHead, listEl);

  // Right pane: inspector + pinned action bar
  const rightPane = el("div", "tui-pane tui-pane-right");
  const rightHead = el("div", "tui-pane-head");
  const rightHeadTitle = el("span", undefined, "INSPECTOR");
  const rightPath = el("span", "tui-pane-meta");
  rightHead.append(rightHeadTitle, rightPath);
  const detailEl = el("div", "tui-detail");
  const actionsEl = el("div", "tui-actions");
  rightPane.append(rightHead, detailEl, actionsEl);

  body.append(leftPane, rightPane);

  // Bottom Norton-Commander F-key legend bar
  const fkey = el("div", "tui-fkey");
  const addHint = (k: string, label: string, action?: () => void) => {
    const item = action ? el("button", "tui-fhint") : el("span", "tui-fhint");
    if (action && item instanceof HTMLButtonElement) {
      item.type = "button";
      item.addEventListener("click", (e) => {
        e.stopPropagation();
        action();
      });
    }
    item.append(el("kbd", undefined, k), el("span", undefined, label));
    fkey.append(item);
  };
  addHint("↑↓", "Select");
  addHint("Tab", "Category", () => {
    audio.play("click", { volume: 0.65 });
    cycleTab(1);
  });
  addHint("/", "Filter", () => {
    searchInput.focus();
    searchInput.select();
  });
  addHint("Enter", "Open URL", () => openSelectedUrl());
  addHint("F", "3D Floppy", () => loadSelectedIn3D());
  addHint("Esc", "Shell", () => close());

  root.append(head, toolbar, body, fkey);

  // Stop clicks inside TUI from bubbling to `#term` and stealing focus
  root.addEventListener("click", (e) => e.stopPropagation());

  // ── state helpers ────────────────────────────────────────────────────────
  const currentEntry = () => filtered.find((e) => e.project.slug === selectedSlug) ?? filtered[0] ?? null;

  function setTab(next: TuiCategory) {
    activeTab = next;
    recompute();
  }

  function cycleTab(dir: 1 | -1) {
    const order: TuiCategory[] = ["all", "shipped", "builds", "lab"];
    const idx = order.indexOf(activeTab);
    setTab(order[(idx + dir + order.length) % order.length]);
  }

  function selectSlug(slug: string, scrollIntoView = true) {
    selectedSlug = slug;
    updateListSelection(scrollIntoView);
    renderDetail();
  }

  function moveSelection(delta: number) {
    if (!filtered.length) return;
    const idx = Math.max(0, filtered.findIndex((e) => e.project.slug === selectedSlug));
    const next = Math.max(0, Math.min(filtered.length - 1, idx + delta));
    if (next === idx && filtered[idx]?.project.slug === selectedSlug) return;
    audio.play("key", { volume: 0.55 });
    selectSlug(filtered[next].project.slug, true);
  }

  function openSelectedUrl() {
    const entry = currentEntry();
    if (!entry) return;
    audio.play("click", { volume: 0.75 });
    hooks.openUrl(entry.project.url);
  }

  function loadSelectedIn3D() {
    const entry = currentEntry();
    if (!entry) return;
    audio.play("diskInsert", { volume: 0.75 });
    const command = `cat ${entry.path}`;
    if (entry.hasFloppy) scheduleFloppyOpen(entry.project.slug, command);
    close();
    hooks.loadIn3D(command);
  }

  function catSelectedInShell() {
    const entry = currentEntry();
    if (!entry) return;
    audio.play("click", { volume: 0.7 });
    close();
    hooks.catInShell(entry.path);
  }

  function recompute() {
    for (const [k, btn] of tabBtns) {
      const on = k === activeTab;
      btn.setAttribute("aria-selected", String(on));
      btn.classList.toggle("active", on);
    }

    const terms = query ? query.split(/\s+/).filter(Boolean) : [];
    filtered = allEntries.filter((e) => {
      if (activeTab !== "all" && e.group !== activeTab) return false;
      if (!terms.length) return true;
      return terms.every((t) => e.haystack.includes(t));
    });

    if (!filtered.some((e) => e.project.slug === selectedSlug)) {
      selectedSlug = filtered[0]?.project.slug ?? "";
    }

    leftCount.textContent = `${filtered.length}/${allEntries.length}`;
    renderList();
    renderDetail();
  }

  function renderList() {
    listEl.replaceChildren();
    if (!filtered.length) {
      const empty = el("div", "tui-empty");
      empty.append(
        el("p", undefined, `No projects match “${searchInput.value.trim()}”.`),
      );
      const reset = el("button", "tui-btn", "CLEAR FILTER");
      reset.type = "button";
      reset.addEventListener("click", () => {
        searchInput.value = "";
        query = "";
        clearSearchBtn.hidden = true;
        setTab("all");
      });
      empty.append(reset);
      listEl.append(empty);
      return;
    }

    const showHeaders = activeTab === "all";
    let lastGroup: GroupKey | null = null;
    const frag = document.createDocumentFragment();

    for (const entry of filtered) {
      if (showHeaders && entry.group !== lastGroup) {
        lastGroup = entry.group;
        const meta = GROUPS.find((g) => g.key === entry.group)!;
        const n = filtered.filter((x) => x.group === entry.group).length;
        frag.append(el("div", "tui-group-hdr", `── ${meta.label.toUpperCase()} (${n}) ──`));
      }

      const row = el("button", "tui-row");
      row.type = "button";
      row.setAttribute("role", "option");
      row.dataset.slug = entry.project.slug;
      const isSelected = entry.project.slug === selectedSlug;
      row.setAttribute("aria-selected", String(isSelected));
      row.classList.toggle("selected", isSelected);

      const lead = el("span", "tui-row-lead", isSelected ? "▸" : " ");
      const name = el("span", "tui-row-name", entry.project.title);
      const badges = el("span", "tui-row-badges");
      if (entry.project.award) badges.append(el("span", "tui-pill tui-pill-award", "★"));
      if (entry.hasFloppy) badges.append(el("span", "tui-pill tui-pill-disk", "DISK"));
      const yr = el("span", "tui-row-year", entry.project.year);

      row.append(lead, name, badges, yr);
      row.addEventListener("click", () => {
        audio.play("key", { volume: 0.5 });
        selectSlug(entry.project.slug, false);
      });
      row.addEventListener("dblclick", () => openSelectedUrl());
      frag.append(row);
    }

    listEl.append(frag);
    updateListSelection(false);
  }

  function updateListSelection(scrollIntoView: boolean) {
    for (const row of listEl.querySelectorAll<HTMLButtonElement>(".tui-row")) {
      const on = row.dataset.slug === selectedSlug;
      row.classList.toggle("selected", on);
      row.setAttribute("aria-selected", String(on));
      const lead = row.querySelector(".tui-row-lead");
      if (lead) lead.textContent = on ? "▸" : " ";
      if (on && scrollIntoView) row.scrollIntoView({ block: "nearest" });
    }
  }

  function renderDetail() {
    detailEl.replaceChildren();
    actionsEl.replaceChildren();
    const entry = currentEntry();
    if (!entry) {
      rightPath.textContent = "—";
      actionsEl.hidden = true;
      detailEl.append(el("p", "tui-empty-detail", "Select a project on the left to inspect its dossier."));
      return;
    }
    actionsEl.hidden = false;

    const p = entry.project;
    const grp = GROUPS.find((g) => g.key === entry.group)!;
    rightPath.textContent = entry.path;

    // Header block
    const top = el("div", "tui-d-head");
    const h2 = el("h2", "tui-d-title", p.title);
    const metaRow = el("div", "tui-d-sub");
    metaRow.append(el("span", "tui-d-year", p.year), el("span", "tui-d-group", grp.label));
    if (p.archived) metaRow.append(el("span", "tui-d-arch", "ARCHIVE"));
    top.append(h2, metaRow);
    if (p.award) top.append(el("div", "tui-d-award", `★ ${p.award}`));

    // Spec sheet (Client / Role / Path / Floppy)
    const spec = el("dl", "tui-spec");
    const addSpec = (k: string, v: string | HTMLElement) => {
      spec.append(el("dt", undefined, k));
      const dd = el("dd");
      if (typeof v === "string") dd.textContent = v;
      else dd.append(v);
      spec.append(dd);
    };
    if (p.client) addSpec("CLIENT", p.client);
    addSpec("ROLE", p.role);
    const pathBtn = el("button", "tui-inline-link", entry.path);
    pathBtn.type = "button";
    pathBtn.title = "Print case study to terminal shell";
    pathBtn.addEventListener("click", () => catSelectedInShell());
    addSpec("FILE", pathBtn);
    if (entry.hasFloppy) {
      addSpec("MEDIA", "5.25\" Floppy Disk loaded in 3D desk box");
    }

    // Tech highlights
    const tagWrap = el("div", "tui-tags");
    for (const tag of entry.tags) tagWrap.append(el("span", "tui-tag", tag));

    // Summary copy
    const copy = el("div", "tui-copy");
    for (const para of p.summary.split("\n")) {
      if (para.trim()) copy.append(el("p", undefined, para.trim()));
    }

    // Paired related build (if any)
    const pairSlug = PAIRS.find((pair) => pair.includes(p.slug))?.find((slug) => slug !== p.slug);
    const paired = pairSlug ? allEntries.find((e) => e.project.slug === pairSlug) : undefined;
    let relatedEl: HTMLElement | null = null;
    if (paired) {
      relatedEl = el("div", "tui-related");
      relatedEl.append(el("span", "tui-related-lbl", "RELATED BUILD  "));
      const jump = el("button", "tui-inline-link", `${paired.project.title} (${paired.project.year}) →`);
      jump.type = "button";
      jump.addEventListener("click", () => {
        audio.play("click", { volume: 0.65 });
        activeTab = "all";
        query = "";
        searchInput.value = "";
        clearSearchBtn.hidden = true;
        selectedSlug = paired.project.slug;
        recompute();
        updateListSelection(true);
      });
      relatedEl.append(jump);
    }

    // Pinned actions footer
    const hostLabel = (() => {
      try {
        return new URL(p.url).hostname.replace(/^www\./, "");
      } catch {
        return "link";
      }
    })();

    const openBtn = el("button", "tui-btn tui-btn-primary", `>> ${p.linkLabel.toUpperCase()} · ${hostLabel}`);
    openBtn.type = "button";
    openBtn.addEventListener("click", () => openSelectedUrl());

    const floppyBtn = el(
      "button",
      "tui-btn tui-btn-accent",
      entry.hasFloppy ? "▤ LOAD FLOPPY IN 3D" : "▤ VIEW ON 3D CRT",
    );
    floppyBtn.type = "button";
    floppyBtn.addEventListener("click", () => loadSelectedIn3D());

    const catBtn = el("button", "tui-btn", "> CAT IN SHELL");
    catBtn.type = "button";
    catBtn.addEventListener("click", () => catSelectedInShell());

    actionsEl.append(openBtn, floppyBtn, catBtn);

    detailEl.append(top, spec, tagWrap, copy);
    if (relatedEl) detailEl.append(relatedEl);
    detailEl.scrollTop = 0;
  }

  function applyFilter(raw?: string) {
    const arg = (raw ?? "").trim().toLowerCase();
    if (!arg) {
      activeTab = "all";
      query = "";
      searchInput.value = "";
      clearSearchBtn.hidden = true;
      recompute();
      return;
    }
    if (arg === "shipped" || arg === "work" || arg === "client") {
      activeTab = "shipped";
      query = "";
      searchInput.value = "";
      clearSearchBtn.hidden = true;
    } else if (arg === "builds" || arg === "2026" || arg === "ai" || arg === "3d") {
      activeTab = "builds";
      query = arg === "builds" || arg === "2026" ? "" : arg;
      searchInput.value = query;
      clearSearchBtn.hidden = !query;
    } else if (arg === "tools" || arg === "lab" || arg === "experiments" || arg === "archive") {
      activeTab = "lab";
      query = "";
      searchInput.value = "";
      clearSearchBtn.hidden = true;
    } else {
      activeTab = "all";
      query = arg;
      searchInput.value = raw?.trim() ?? "";
      clearSearchBtn.hidden = !query;
    }
    recompute();
  }

  // ── keyboard handling (capture phase so Esc closes TUI before Terminal's Esc -> exit) ──
  const onKeyDown = (e: KeyboardEvent) => {
    if (closed) return;
    // Ignore when the 3D desk owns the screen or a dialog is open.
    if (root.closest("#desk") || document.querySelector("dialog[open]")) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const inSearch = document.activeElement === searchInput;

    if (e.key === "Escape") {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (inSearch && searchInput.value) {
        searchInput.value = "";
        query = "";
        clearSearchBtn.hidden = true;
        recompute();
        return;
      }
      audio.play("click", { volume: 0.65 });
      close();
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      e.stopImmediatePropagation();
      moveSelection(1);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      e.stopImmediatePropagation();
      moveSelection(-1);
      return;
    }
    if (e.key === "PageDown") {
      e.preventDefault();
      e.stopImmediatePropagation();
      moveSelection(6);
      return;
    }
    if (e.key === "PageUp") {
      e.preventDefault();
      e.stopImmediatePropagation();
      moveSelection(-6);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      e.stopImmediatePropagation();
      audio.play("click", { volume: 0.6 });
      cycleTab(e.shiftKey ? -1 : 1);
      return;
    }

    if (inSearch) {
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopImmediatePropagation();
        searchInput.blur();
      }
      return;
    }

    if (e.key === "/") {
      e.preventDefault();
      e.stopImmediatePropagation();
      searchInput.focus();
      searchInput.select();
      return;
    }
    if (e.key === "q" || e.key === "Q") {
      e.preventDefault();
      e.stopImmediatePropagation();
      audio.play("click", { volume: 0.65 });
      close();
      return;
    }
    if (e.key === "j") {
      e.preventDefault();
      e.stopImmediatePropagation();
      moveSelection(1);
      return;
    }
    if (e.key === "k") {
      e.preventDefault();
      e.stopImmediatePropagation();
      moveSelection(-1);
      return;
    }
    if (e.key === "Home") {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (filtered[0]) selectSlug(filtered[0].project.slug, true);
      return;
    }
    if (e.key === "End") {
      e.preventDefault();
      e.stopImmediatePropagation();
      const last = filtered[filtered.length - 1];
      if (last) selectSlug(last.project.slug, true);
      return;
    }
    if (e.key === "Enter") {
      // Allow focused action/tab/close buttons to activate naturally; on list rows or body, open live URL.
      const active = document.activeElement;
      if (active instanceof HTMLButtonElement && root.contains(active) && !active.classList.contains("tui-row")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      openSelectedUrl();
      return;
    }
    if (e.key === "f" || e.key === "F") {
      e.preventDefault();
      e.stopImmediatePropagation();
      loadSelectedIn3D();
      return;
    }
    if (e.key === "c" || e.key === "C") {
      e.preventDefault();
      e.stopImmediatePropagation();
      catSelectedInShell();
    }
  };

  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onKeyDown, true);
    root.remove();
    hooks.onClose();
  }

  document.addEventListener("keydown", onKeyDown, true);
  hooks.host.append(root);
  applyFilter(initial);

  return { applyFilter, close };
}

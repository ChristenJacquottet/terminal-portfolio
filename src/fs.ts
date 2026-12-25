import { audio } from "./audio";
import { EMPLOYER, FOLDERS, OPEN, SOCIAL, fileName, profile, projects, site, type Project } from "./content";
import { link, run, s, type Line } from "./output";
import { crtOn, currentTheme } from "./themes";

export type FileNode = { kind: "file"; name: string; read: () => Line[]; url?: string; project?: Project; summary?: string };
export type DirNode = { kind: "dir"; name: string; children: Map<string, Node>; summary?: string };
export type Node = FileNode | DirNode;

export const HOME = "/home/christen";

const dir = (name: string, summary?: string): DirNode => ({ kind: "dir", name, children: new Map(), summary });
const add = (parent: DirNode, node: Node) => parent.children.set(node.name, node);
const file = (name: string, lines: () => Line[], extra: Partial<FileNode> = {}): FileNode => ({
  kind: "file",
  name,
  read: lines,
  ...extra,
});

// Pair a personal build with the earlier work that explored the same problem.
const pairs = [
  ["splatroll", "gateway-to-dallas"],
  ["pundit", "invite-lerma"],
  ["after-hours", "ai-bartender"],
  ["ripecheck", "avocado-ripeness-detector"],
  ["chartpatch", "embedded-analytics-console"],
  ["content-gap-finder", "rag-crawler"],
];

export function projectCard(p: Project): Line[] {
  const byline = [p.client, p.role].filter(Boolean).join(" · ");
  const related = pairs.find((pair) => pair.includes(p.slug))?.find((slug) => slug !== p.slug);
  const next = related ? findFile(related) : undefined;
  return [
    [s(p.title, "bright"), s(`  ${p.year}`, "dim")],
    [s(byline, "dim")],
    ...(p.award ? [[s(`[${p.award}]`, "accent")]] : []),
    [],
    ...p.summary.split("\n").flatMap((paragraph, i) => i ? [[], [s(paragraph)]] : [[s(paragraph)]]),
    [],
    [s("→ ", "accent"), link(p.linkLabel, p.url), s(`  ${new URL(p.url).hostname}`, "dim")],
    ...(next?.node.project ? [[s("also  ", "dim"), run(next.node.project.title, `cat ${display(next.path)}`)]] : []),
  ];
}

function build(): DirNode {
  const root = dir("/");
  const home = dir("home");
  const me = dir("christen");
  add(root, home);
  add(home, me);

  add(
    me,
    file(".cjshrc", () => [
      [s("# cjsh settings. change them with the commands, not by hand.", "dim")],
      [s("theme ", "accent"), s(currentTheme())],
      [s("crt   ", "accent"), s(crtOn() ? "on" : "off")],
      [s("sound ", "accent"), s(audio.muted ? "off" : "on")],
    ], { summary: "shell settings" }),
  );

  add(
    me,
    file("README", () => [
      [s(profile.headline, "bright")],
      [],
      [s(profile.summary)],
      [s(profile.focus)],
      [],
      [run("2026 builds", "cat ~/now.txt"), s(" · ", "dim"), run("shipped work", "ls -l ~/shipped"), s(" · ", "dim"), run("projects"), s(" · ", "dim"), run("help")],
    ]),
  );

  add(
    me,
    file("about.txt", () => profile.about.flatMap((paragraph, i) => (i ? [[], [s(paragraph)]] : [[s(paragraph)]]))),
  );

  add(
    me,
    file("contact.txt", () => [
      [s("email    ", "dim"), link(SOCIAL.email, `mailto:${SOCIAL.email}`)],
      [s("book     ", "dim"), link("30 min call", SOCIAL.book)],
      [s("resume   ", "dim"), link("pdf", SOCIAL.resume)],
      [s("linkedin ", "dim"), link(SOCIAL.linkedin.replace(/^https:\/\/(www\.)?/, ""), SOCIAL.linkedin)],
      [s("github   ", "dim"), link(SOCIAL.github.replace(/^https:\/\//, ""), SOCIAL.github)],
      [s("site     ", "dim"), link(site.url.replace(/^https:\/\//, ""), site.url)],
    ]),
  );

  add(
    me,
    file("now.txt", () => [
      [s("2026  /  ", "accent"), s(profile.role), s(` at ${EMPLOYER} · ${profile.location}`, "bright")],
      [],
      [s("In the studio", "bright")],
      ...projects.filter((p) => p.category === "project" && p.year === "2026" && !p.archived)
        .map((p) => [run(p.title, `cat ~/projects/${fileName(p)}`), s(`  ${p.summary.split("\n")[0]}`)]),
      [],
      [s("On the job  ", "dim"), run("Invite LERMA", "cat ~/shipped/world-cup-host"), s(" · ", "dim"), run("all shipped work", "ls -l ~/shipped")],
    ]),
  );

  add(me, file("watch.log", () => [
    [s("KHARKIVCHANKA 23  /  RADIO WATCH", "bright")],
    [s("Denton County, North Texas · winter 2032", "dim")],
    [],
    [s("17:36  Wrote the dial setting on the card by the desk. I keep losing the pencil mark when I brush past it.")],
    [s("17:48  Tried 7.18 again. Thought I heard someone draw breath. It was the kettle lid behind me.")],
    [s("18:02  Same carrier as last night. Left a blank line in the book in case a voice comes through.")],
    [],
    [s("Tomorrow, after supper. Same frequency.", "accent")],
  ], { summary: "My North Texas dusk watch" }));

  const archive = dir("archive", "older work, kept for the story");
  for (const folder of FOLDERS) {
    const d = dir(folder.dir, folder.label);
    add(me, d);
  }
  add(me, archive);

  for (const p of projects) {
    const target = p.archived ? archive : (me.children.get(FOLDERS.find((f) => f.category === p.category)?.dir ?? "") as DirNode | undefined);
    if (!target) continue;
    add(target, file(fileName(p), () => projectCard(p), { url: p.url, project: p, summary: p.title }));
  }

  const open = dir("open", "open-source work in progress");
  for (const repo of OPEN) {
    add(
      open,
      file(
        repo.name,
        () => [
          [s(repo.name, "bright"), s(`  [${repo.status}]`, "accent")],
          [s(repo.desc)],
          [],
          repo.url
            ? [s("→ ", "accent"), link("read about it", repo.url)]
            : [s("repo goes public when v0 works. ", "dim"), s("watch ", "dim"), link("github", SOCIAL.github)],
        ],
        { url: repo.url ?? undefined, summary: repo.desc },
      ),
    );
  }
  add(me, open);

  // Empty folders (no published entries yet) are left out of listings.
  for (const [name, node] of me.children) if (node.kind === "dir" && node.children.size === 0) me.children.delete(name);
  return root;
}

export const ROOT = build();

/** Turns any user path into a normalised absolute path. */
export function resolve(cwd: string, input = "~"): string {
  let path = input.trim() || "~";
  if (path === "~" || path.startsWith("~/")) path = HOME + path.slice(1);
  else if (!path.startsWith("/")) path = `${cwd}/${path}`;
  const parts: string[] = [];
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return "/" + parts.join("/");
}

export function lookup(abs: string): Node | undefined {
  let node: Node = ROOT;
  for (const part of abs.split("/").filter(Boolean)) {
    if (node.kind !== "dir") return undefined;
    const next: Node | undefined = node.children.get(part);
    if (!next) return undefined;
    node = next;
  }
  return node;
}

export const display = (abs: string) => (abs === HOME ? "~" : abs.startsWith(HOME + "/") ? "~" + abs.slice(HOME.length) : abs);

/** Finds a project file anywhere under home by name or slug, so `open ragformation` works from any folder. */
export function findFile(name: string): { path: string; node: FileNode } | undefined {
  const walk = (d: DirNode, path: string): { path: string; node: FileNode } | undefined => {
    for (const [key, child] of d.children) {
      const childPath = `${path}/${key}`;
      if (child.kind === "file" && (key === name || child.project?.slug === name)) return { path: childPath, node: child };
      if (child.kind === "dir") {
        const hit = walk(child, childPath);
        if (hit) return hit;
      }
    }
    return undefined;
  };
  const home = lookup(HOME);
  return home?.kind === "dir" ? walk(home, HOME) : undefined;
}

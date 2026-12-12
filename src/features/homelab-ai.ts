import { EMPLOYER, OPEN, SOCIAL, STACK, fileName, profile, projects } from "../content";
import { link, run, s, type Line, type Span } from "../output";

export function architecture(): Line[] {
  return [
    [s("RELAY 23   /   field specs", "accent")],
    [s("boot     ", "dim"), s("~29 kB base shell · Three.js on demand")],
    [s("render   ", "dim"), s("WebGL · 60 FPS target · 2 idle weather draws")],
    [s("optics   ", "dim"), s("up to 2× desktop / 1.5× phone at rest")],
    [s("assets   ", "dim"), s("Blender PBR · baked reflections · KTX2")],
    [s("audio    ", "dim"), s("spatial Web Audio · stereo pan + distance falloff")],
    [s("model    ", "dim"), s("local text retrieval · no API keys · no uplink")],
    [run("credits"), s("  /  ", "dim"), run("tour")],
  ];
}

// A small extractive search model. Rank the current edition of the case studies,
// keeping rare terms (a client, an SDK) more informative than "AI" or "work".
const words = (text: string) => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
const noise = new Set(words("a an the or and in on of with at it to is for are did does do tell me was how why which what about his her he she you your can has have built build christen jacquottet show some work projects project stack tools shipped experience examples using use"));
function search(q: string) {
  const terms = new Set(words(q).filter(w => w.length > 1 && !noise.has(w)));
  const docs = projects.map(p => ({
    p,
    title: new Set(words([p.title, fileName(p), p.slug, p.client].join(" "))),
    body: new Set(words([p.summary, p.role, p.year, p.award].join(" "))),
    score: 0,
  }));
  for (const term of terms) {
    const hits = docs.filter(d => d.title.has(term) || d.body.has(term));
    const weight = Math.log(1 + docs.length / (1 + hits.length));
    for (const d of hits) d.score += weight * (d.title.has(term) ? 2 : 1);
  }
  return docs.sort((a, b) => b.score - a.score)
    .filter(d => d.score > 0 && d.score >= docs[0].score * .45).map(d => d.p);
}

const options = () => [
  run("voice AI", "ask voice AI"), s("  /  ", "dim"), run("web AR", "ask web AR"),
  s("  /  ", "dim"), run("LERMA/", "ask background at LERMA/"), s("  /  ", "dim"), run("contact", "ask contact"),
];

export function answer(question: string): Line[] {
  const q = question.toLowerCase().replace(/['’]s\b/g, "");
  const lines: Line[] = [
    [s("RELAY 23", "accent"), s("  /  7.18 MHz  /  RX ONLY", "dim")],
    [s("Last air-gapped local model", "bright"), s(" · winter 2032", "dim")],
    [],
  ];
  if (!q || /^7\.18( mhz)?$/.test(q)) return [...lines, [s("Ask about Christen’s work. Try "), run("ask voice AI"), s(".")],
    options(), [run("arch"), s("  /  ", "dim"), run("watch log", "cat ~/watch.log")]];
  if (/\b(arch|perf|fps|webgl|three\.js|snowcat|terminal|built this|this site)\b/.test(q)) return architecture();
  if (/\b(contact|hire|hiring|book|call|reach|email|resume|cv|linkedin|github|youtube|available|availability|rates|collaborate|get in touch)\b/.test(q)) {
    const links: Span[] = [];
    for (const [name, url] of Object.entries(SOCIAL)) {
      if (!url || name === "email") continue;
      if (links.length) links.push(s(" · ", "dim"));
      links.push(link(name, url));
    }
    return [...lines, [s(profile.name + " · "), link(SOCIAL.email, "mailto:" + SOCIAL.email)], links];
  }
  if (/\b(open source|open-source|crashers|rag crawler|rag-crawler)\b/.test(q)) {
    for (const r of OPEN) lines.push([run(r.name, "cat ~/open/" + r.name), s(" [" + r.status + "] ", "dim"), s(r.desc)]);
    return lines;
  }
  if (/\b(background|education|career|study|studied|college|university|where|experience at|joined|role at|school|grew up|hobbies|outside work|teach|board)\b/.test(q) || /^lerma\/?\??$/.test(q)) {
    const query = new Set(words(q.replace("hobbies", "outside")).filter(w => !noise.has(w)));
    const match = (text: string) => new Set(words(text).filter(w => query.has(w))).size;
    const about = [...profile.about].sort((a, b) => match(b) - match(a))[0];
    return [...lines, [s(about)], [run("about.txt", "cat ~/about.txt"), s("  /  ", "dim"), run("shipped", "ls -l ~/shipped")]];
  }
  const intro = /\b(who|stack|skills|expertise|experience|focus|specialty|technologies|what does|what do|about christen)\b/.test(q);
  if (intro) lines.push([s(profile.name, "bright"), s(" · " + profile.role + " @ " + EMPLOYER)], [s(profile.focus)], [s(STACK, "accent")]);
  const normalized = q.replace(/augmented reality|web-?ar/g, "ar").replace(/artificial intelligence/g, "ai")
    .replace(/real[- ]?time/g, "livekit").replace(/\bllms?\b/g, "rag").replace(/\bavatar\b/g, "avatars");
  const hits = search(normalized);
  const selected = hits.length ? hits : /\b(projects?|portfolio|clients?|work|shipped|stack|examples?)\b/.test(q)
    ? projects.filter(p => p.featured && !p.archived) : [];
  const stack = /\b(stack|technologies|tools|frameworks)\b/.test(q);
  // For stack questions prefer case studies that actually name the tools.
  const tools = /\b(ar|xr)\b/.test(normalized) ? "immersal" : "livekit elevenlabs";
  const matches = stack ? [...search(tools).slice(0, 1), ...selected] : selected;
  for (const p of [...new Set(matches)].slice(0, 2)) {
    if (lines.length > 3) lines.push([]);
    lines.push([link(p.title, p.url, "bright"), s("  " + p.year, "dim")], [s(p.summary)]);
  }
  if (lines.length === 3) lines.push([s("No match in the local archive. Try another frequency.")], options());
  else lines.push([], [run("projects"), s("  /  ", "dim"), run("contact"), s("  /  ", "dim"), run("arch")]);
  return lines;
}

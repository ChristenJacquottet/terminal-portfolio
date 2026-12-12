// generated.json is written by `npm run sync` from the portfolio (published projects only)
// and the profile repo (ASCII art). Hand-written content lives here.
import data from "./content/generated.json";

export type Project = (typeof data.projects)[number] & { linkLabel: string };

export const { art, site, syncedAt } = data;
export const profile = {
  ...data.profile,
  focus: "At LERMA/ in Dallas I build voice agents and web AR. After hours I work on spatial photography and tools for live demos.",
  about: [
    ...data.profile.about,
    "In 2026 those interests met in SplatRoll. A photograph lets me remember where I stood. I wanted to walk back into the scene and look around.",
  ],
};

export const USER = "christen";
export const HOST = "imagination";
export const EMPLOYER = "LERMA/";
export const STACK = "realtime AI · WebXR · 3D Gaussian splats";

// Terminal editions of personal builds. Keep these outside the generated feed so
// a site sync preserves them. Only public demos get direct links.
const portfolio = `${site.url}/work/`;
function build(slug: string, title: string, summary: string, detail: string, demo?: string): Project {
  return {
    slug, title, summary: `${summary}\n${detail}`, category: "project", year: "2026",
    role: "Designer & developer", client: "Personal project", award: null, archived: false,
    featured: ["splatroll", "demo-twin", "pundit"].includes(slug),
    url: demo ?? portfolio, linkLabel: demo ? "try the demo" : "view portfolio",
  };
}

const builds = [
  build("splatroll", "SplatRoll",
    "A local-first camera roll for places. Capture a short video, then step back into the scene through an AR doorway.",
    "A conversion worker trims stray Gaussian splats and streams a lighter scene first. PlayCanvas keeps the WebXR session alive between photos and 3D memories."),
  build("demo-twin", "Demo Twin",
    "Rehearse a software demo by speaking each cue. If the browser clicks a button but the dialog never opens, the rehearsal stops right there.",
    "The same reviewed script drives Playwright or a Chrome extension. Each step checks what the audience can see and leaves room for a manual takeover."),
  build("pundit", "Pundit",
    "A sports commentator you can interrupt. Ask about a goal, then listen as a referee’s correction changes the score.",
    "A versioned event log filters duplicate plays and recomputes the score. The LiveKit voice agent queries that match state before answering.",
    "https://sports-commentator-agent.vercel.app"),
  build("dyedrop", "DyeDrop",
    "Recolor a 3D Gaussian splat in the browser. Try a new sneaker color while keeping the badge, fabric shadows and highlights intact.",
    "The OKLab color engine preserves shading across colorways. Spark renders the SPZ scene as you edit it."),
  build("content-gap-finder", "Content Gap Finder",
    "Which questions do people keep searching for that the docs never answer? This Python tool ranks gaps by demand and shows the closest passage for review.",
    "Local embeddings shortlist passages. A cross-encoder running on ONNX checks whether each one answers the question."),
  build("whichway", "WhichWay",
    "Is saving five minutes worth an eight-dollar toll? Compare driving time, tolls, vehicle wear and fuel or charging costs before leaving.",
    "A Flutter map shows OpenStreetMap routes. A Dart engine matches crossings to signed toll tables and flags unknown prices."),
  build("chartpatch", "Chartpatch",
    "React charts for AI chat and dashboards. The model picks a chart type. The server supplies every number.",
    "Adapters for the Vercel AI SDK and assistant-ui bind chart specifications to source rows for Recharts.",
    "https://chartpatch.vercel.app"),
  build("ripecheck", "RipeCheck",
    "An avocado camera experiment that keeps every pixel in the browser. It withholds ripeness predictions until a model passes tests on real fruit.",
    "A Web Worker runs ONNX inference after cropping and quality checks. The demo labels synthetic results as simulated."),
  build("after-hours", "After Hours",
    "Show the bartender a photo of your shelf, ask for a drink, then make it less sweet or zero proof.",
    "The Next.js app streams the conversation and validates the structured recipe before displaying it. This is a new take on my 2023 iPad bartender.",
    "https://ai-bartender.vercel.app"),
];

// The live portfolio still serves /work. Until its /projects routes launch,
// use the original case studies, films and credits where available.
const adweek = "https://www.adweek.com/brand-marketing/adweeks-team-visionary-awards-recognize-collective-excellence/";
const shipped: Partial<Record<string, [detail: string, linkLabel: string, url: string]>> = {
  "invite-lerma": [
    "A Python LiveKit agent handled conversation while TypeScript ranked incoming match events. Goals could interrupt the host mid-sentence. Substitutions waited.",
    "watch the film", "https://invite.lerma.ai",
  ],
  "gateway-to-dallas": [
    "I built the TypeScript components in 8th Wall. Visitors could walk through a portal into a Gaussian splat of the Dallas Arboretum and share a video from their phone.",
    "see the award", "https://informaconnect.com/etourism-summit/2026-etsy-winners/",
  ],
  "he-gets-us-sick-of": [
    "A FastAPI service compared embeddings by cosine similarity. Each theme had a human-written reply ready to send.",
    "read the team profile", adweek,
  ],
  "william-booth-ai": [
    "The Flask prototype connected Azure Speech to an assistant grounded in Booth’s writings. ElevenLabs spoke the reply. The phone version let callers interrupt.",
    "read the team profile", adweek,
  ],
};

export const projects: Project[] = [
  ...builds.filter((b) => !data.projects.some((p) => p.slug === b.slug)),
  ...data.projects.map((p) => {
    const [detail, linkLabel, url] = shipped[p.slug] ?? [];
    const original = ["ai-bartender", "digimodel", "lerma-around", "lerma-hq"].includes(p.slug);
    return {
      ...p,
      featured: Boolean(detail),
      summary: detail ? `${p.summary}\n${detail}` : p.summary,
      linkLabel: linkLabel ?? (original ? "read the case study" : "view portfolio"),
      url: url ?? (original ? `${portfolio}${p.slug}/` : portfolio),
    };
  }),
];

/** Short file names that match the GitHub profile README. Everything else uses its slug. */
const ALIASES: Record<string, string> = {
  "invite-lerma": "world-cup-host",
  "he-gets-us-sick-of": "super-bowl-ai",
  "william-booth-ai": "william-booth",
};

export const fileName = (project: Project) => ALIASES[project.slug] ?? project.slug;

/** Folder per category; archived entries of any category go to ~/archive. */
export const FOLDERS = [
  { dir: "shipped", category: "work", label: "client work that shipped" },
  { dir: "projects", category: "project", label: "personal builds and team projects" },
  { dir: "demos", category: "demo", label: "product walkthroughs" },
  { dir: "tools", category: "tool", label: "tools" },
  { dir: "experiments", category: "exploration", label: "experiments and prototypes" },
] as const;

/** Open-source work. Only link a repo here once it is public. */
export const OPEN = [
  { name: "crashers", desc: "invite an ai to your meeting like a coworker", status: "wip", url: null },
  { name: "rag-crawler", desc: "crawl any site into llm-ready markdown", status: "soon", url: "/#cat%20~/archive/rag-crawler" },
] as const;

export const SOCIAL = {
  site: site.url,
  email: profile.email,
  book: profile.bookingUrl,
  resume: profile.resume,
  github: profile.socials.find((x) => x.label === "GitHub")?.href ?? "",
  linkedin: profile.socials.find((x) => x.label === "LinkedIn")?.href ?? "",
  youtube: profile.socials.find((x) => x.label === "YouTube")?.href ?? "",
};

/** "2024–2025" sorts by its last year. */
export const endYear = (year: string) => Number(year.match(/\d{4}(?!.*\d{4})/)?.[0] ?? 0);

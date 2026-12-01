import type { PluginAgentSnapshot, PluginWorkspaceSnapshot } from "@getpaseo/plugin";

/** Where an agent goes in the panel. Order is display order. */
export type AgentClass = "needs" | "working" | "complete" | "idle";
export const CLASS_ORDER: readonly AgentClass[] = ["needs", "working", "complete", "idle"];

/** Tunables for draft 1; adjust after seeing it. */
export const RECENT_LIMIT = 5;
/** The Agents panel sits at the bottom and never takes more than this share of the sidebar. */
export const AGENTS_MAX_SHARE = "60%";
/** Separator: share of row width, peak opacity, number of fade steps (odd). */
export const SEPARATOR_WIDTH = "62%";
export const SEPARATOR_PEAK = 0.45;
export const SEPARATOR_STEPS = 9;

/**
 * Agents the panel ignores: Paseo's hidden helpers. "closed" only means the agent's process has
 * stopped; its tab is still open, so it counts as idle. Archived agents never reach the snapshot.
 */
export function isListed(agent: PluginAgentSnapshot): boolean {
  return !agent.background;
}

export function classify(agent: PluginAgentSnapshot): AgentClass {
  if (agent.attentionReason === "permission" || agent.attentionReason === "error" || agent.status === "error") {
    return "needs";
  }
  if (agent.status === "running" || agent.status === "initializing") return "working";
  if (agent.requiresAttention && agent.attentionReason === "finished") return "complete";
  return "idle";
}

export function isListedWorkspace(workspace: PluginWorkspaceSnapshot): boolean {
  return !workspace.background && workspace.archivingAt === null;
}

function time(value: string | null): number {
  if (!value) return 0;
  const t = Date.parse(value);
  return Number.isNaN(t) ? 0 : t;
}

/**
 * Which workspace a project row opens: pinned first, then the one at the project's root folder,
 * then the most recently prompted, then the oldest.
 */
export function compareDefaultWorkspace(a: PluginWorkspaceSnapshot, b: PluginWorkspaceSnapshot): number {
  const pin = Number(b.pinnedAt !== null) - Number(a.pinnedAt !== null);
  if (pin) return pin;
  const root = Number(isRoot(b)) - Number(isRoot(a));
  if (root) return root;
  const prompt = time(b.lastPromptAt) - time(a.lastPromptAt);
  if (prompt) return prompt;
  return time(a.createdAt) - time(b.createdAt);
}

function isRoot(workspace: PluginWorkspaceSnapshot): boolean {
  return trimSlash(workspace.directory) === trimSlash(workspace.projectRootPath);
}

function trimSlash(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

export function lastActivity(agent: PluginAgentSnapshot): number {
  return Math.max(time(agent.lastActivityAt), time(agent.updatedAt), time(agent.createdAt));
}

export function compareRecent(a: PluginAgentSnapshot, b: PluginAgentSnapshot): number {
  return lastActivity(b) - lastActivity(a);
}

/** "now", "4m", "3h", "2d", "5w". */
export function ago(value: number | string | null, now: number): string {
  const t = typeof value === "number" ? value : time(value);
  if (!t) return "";
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 45) return "now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.round(h / 24);
  if (d < 14) return `${d}d`;
  return `${Math.round(d / 7)}w`;
}

/** Local 24-hour clock time "HH:MM" for a timestamp, or "" when missing. */
export function clock24(value: number | string | null): string {
  const t = typeof value === "number" ? value : time(value);
  if (!t) return "";
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Short model label: "claude-opus-5-5" → "opus 5.5", "xyno/glm-4.6" → "glm-4.6". */
export function shortModel(model: string | null): string {
  if (!model) return "";
  let m = model.split("/").pop() ?? model;
  m = m.replace(/^claude-/, "").replace(/\[.*\]$/, "");
  const match = /^([a-z]+)-(\d+)-(\d+)$/.exec(m);
  return match ? `${match[1]} ${match[2]}.${match[3]}` : m;
}

export function providerLabel(provider: string): string {
  const known: Record<string, string> = {
    claude: "Claude",
    "claude-llmagento": "LLMAgentO",
    kilo: "Kilo",
    opencode: "OpenCode",
    antigravity: "Antigravity",
    codex: "Codex",
  };
  return known[provider] ?? provider;
}

export type Counts = Record<AgentClass, number>;
export const emptyCounts = (): Counts => ({ needs: 0, working: 0, complete: 0, idle: 0 });

// ---------------------------------------------------------------------------------------------
// Project avatars: a coloured circle with 1–3 letters, unique across projects (like a mail inbox)

export interface Avatar {
  readonly initials: string;
  readonly color: string;
}

/** Mid-tone colours that carry white text on both dark and light themes. */
export const AVATAR_COLORS = [
  "#d94f4f", // red
  "#e0752d", // orange
  "#b8860b", // amber
  "#3f9f4f", // green
  "#14a08f", // teal
  "#1f86d1", // blue
  "#5a5fd6", // indigo
  "#8e52c9", // purple
  "#cf4596", // pink
  "#7b8794", // slate
] as const;

function words(name: string): string[] {
  return name
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((w) => w.toUpperCase());
}

/** Initials to try, shortest first: E; then XA (word initials) or XY (first letters); then 3. */
function initialCandidates(name: string): string[] {
  const w = words(name);
  if (!w.length) return ["?"];
  const flat = w.join("");
  const out: string[] = [flat[0]];
  const two: string[] = [];
  if (w.length >= 2) two.push(w[0][0] + w[1][0]);
  for (let i = 1; i < flat.length; i++) two.push(flat[0] + flat[i]);
  const three: string[] = [];
  if (w.length >= 3) three.push(w[0][0] + w[1][0] + w[2][0]);
  for (const t of two) for (let i = 1; i < flat.length; i++) if (!t.endsWith(flat[i]) || i > 1) three.push(t + flat[i]);
  return [...out, ...two, ...three].filter((v, i, a) => v.length <= 3 && a.indexOf(v) === i);
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * Assigns avatars in alphabetical order of name (ties by key), so the result does not depend on
 * how the sidebar is sorted: the first project gets one letter, a clash moves to two, then three.
 * Colours come from a hash of the name, moved to the next free colour on a clash.
 */
export function assignAvatars(projects: readonly { key: string; name: string }[]): Map<string, Avatar> {
  const sorted = [...projects].sort((a, b) => a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
  const taken = new Set<string>();
  const usedColors = new Set<number>();
  const out = new Map<string, Avatar>();
  for (const p of sorted) {
    const cands = initialCandidates(p.name);
    let initials = cands.find((c) => !taken.has(c));
    if (!initials) {
      const base = cands[cands.length - 1].slice(0, 2);
      let n = 2;
      while (taken.has(`${base}${n}`)) n++;
      initials = `${base}${n}`;
    }
    taken.add(initials);
    let ci = hash(p.name) % AVATAR_COLORS.length;
    if (usedColors.size < AVATAR_COLORS.length) {
      while (usedColors.has(ci)) ci = (ci + 1) % AVATAR_COLORS.length;
    }
    usedColors.add(ci);
    out.set(p.key, { initials, color: AVATAR_COLORS[ci] });
  }
  return out;
}

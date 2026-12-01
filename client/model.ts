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

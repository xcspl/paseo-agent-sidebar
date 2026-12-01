import type { AgentRef, Group, PluginSidebarViewProps, ProjectRef, WorkspaceRef } from "@getpaseo/plugin/client";
import { useAgent, useAgents, useProject, useProjects, useWorkspace, useWorkspaces } from "@getpaseo/plugin/client";
import type { PluginAgentSnapshot, PluginTheme, PluginWorkspaceSnapshot } from "@getpaseo/plugin";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View, type ViewStyle } from "react-native";
import {
  type AgentClass,
  type Counts,
  CLASS_ORDER,
  RECENT_LIMIT,
  SEPARATOR_PEAK,
  SEPARATOR_STEPS,
  SEPARATOR_WIDTH,
  AGENTS_MAX_SHARE,
  type Avatar,
  ago,
  assignAvatars,
  classify,
  clock24,
  compareDefaultWorkspace,
  compareRecent,
  emptyCounts,
  isListed,
  isListedWorkspace,
  lastActivity,
  providerLabel,
  shortModel,
} from "./model";

// ---------------------------------------------------------------------------------------------
// Queries (module level so their identity is stable)

const CELL_SEP = "\u0001";

/** Workspaces per project, best default first. */
const WORKSPACES_BY_PROJECT = {
  where: isListedWorkspace,
  orderBy: compareDefaultWorkspace,
  groupBy: (w: PluginWorkspaceSnapshot) => w.project.key,
} as const;

/** Agent counts per workspace and class. */
const AGENT_CELLS = {
  where: isListed,
  groupBy: (a: PluginAgentSnapshot) => `${a.workspace.key}${CELL_SEP}${classify(a)}`,
} as const;

/** Agents per class, most recent first. */
const AGENTS_BY_CLASS = {
  where: isListed,
  orderBy: compareRecent,
  groupBy: (a: PluginAgentSnapshot) => classify(a),
} as const;

const AGENTS_TOTAL = { where: isListed } as const;

/** Every project as a group whose title is its name: a way to read names in one query. */
const PROJECT_NAMES = {
  groupBy: (p: { ref: ProjectRef; displayName: string }) => ({ key: p.ref.key, title: p.displayName }),
} as const;

// ---------------------------------------------------------------------------------------------
// Shared context

interface Ctx {
  theme: PluginTheme;
  now: number;
  activeWorkspace: string | null;
  activeAgent: string | null;
  avatars: ReadonlyMap<string, Avatar>;
  navigation: PluginSidebarViewProps["navigation"];
}
const ViewCtx = createContext<Ctx | null>(null);
function useCtx(): Ctx {
  const ctx = useContext(ViewCtx);
  if (!ctx) throw new Error("Agent Sidebar context missing");
  return ctx;
}

function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

/** A Set of keys kept in localStorage when the client has it (desktop and web); memory otherwise. */
function useStoredSet(name: string): [ReadonlySet<string>, (key: string) => void] {
  const storageKey = `paseo-agent-sidebar:${name}`;
  const [set, setSet] = useState<ReadonlySet<string>>(() => {
    try {
      const raw = globalThis.localStorage?.getItem(storageKey);
      return new Set(raw ? (JSON.parse(raw) as string[]) : []);
    } catch {
      return new Set();
    }
  });
  const toggle = useCallback(
    (key: string) => {
      setSet((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        try {
          globalThis.localStorage?.setItem(storageKey, JSON.stringify([...next]));
        } catch {
          // storage unavailable: keep it in memory
        }
        return next;
      });
    },
    [storageKey],
  );
  return [set, toggle];
}

// ---------------------------------------------------------------------------------------------
// Typography and small pieces

const LINE1 = { fontSize: 13, lineHeight: 16 } as const;
const LINE2 = { fontSize: 11, lineHeight: 14 } as const;
const AGENT_LINE = { fontSize: 12.5, lineHeight: 15 } as const;
const ICON_COL = 18;
const AVATAR_ROW = 24;
const AVATAR_AGENT = 15;
const PAD_X = 10;

function FadeLine() {
  const { theme } = useCtx();
  const steps = useMemo(() => {
    const mid = (SEPARATOR_STEPS - 1) / 2;
    return Array.from({ length: SEPARATOR_STEPS }, (_, i) => {
      const d = Math.abs(i - mid) / (mid + 1);
      return SEPARATOR_PEAK * (1 - d * d);
    });
  }, []);
  return (
    <View style={{ height: 7, justifyContent: "center", alignItems: "center" }} pointerEvents="none">
      <View style={{ width: SEPARATOR_WIDTH as ViewStyle["width"], height: 1, flexDirection: "row" }}>
        {steps.map((opacity, i) => (
          <View key={i} style={{ flex: 1, backgroundColor: theme.colors.foregroundMuted, opacity }} />
        ))}
      </View>
    </View>
  );
}

function SectionTitle({ children, trailing }: { children: string; trailing?: ReactNode }) {
  const { theme } = useCtx();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: PAD_X, paddingTop: 10, paddingBottom: 3 }}>
      <Text
        style={{ flex: 1, fontSize: 10, lineHeight: 12, letterSpacing: 0.8, fontWeight: "600", color: theme.colors.foregroundMuted }}
      >
        {children.toUpperCase()}
      </Text>
      {trailing}
    </View>
  );
}

function Dot({ cls, size = 7 }: { cls: AgentClass; size?: number }) {
  const { theme } = useCtx();
  const c = theme.colors;
  if (cls === "idle") {
    return (
      <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.25, borderColor: c.foregroundMuted }} />
    );
  }
  const color = cls === "needs" ? c.statusWarning : cls === "working" ? c.accent : c.statusSuccess;
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}

function ProjectAvatar({ projectKey, size }: { projectKey: string | null | undefined; size: number }) {
  const { avatars, theme } = useCtx();
  const avatar = projectKey ? avatars.get(projectKey) : undefined;
  const initials = avatar?.initials ?? "";
  const font = size * (initials.length <= 1 ? 0.52 : initials.length === 2 ? 0.42 : 0.34);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: avatar?.color ?? theme.colors.surface2,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          color: "#ffffff",
          fontSize: font,
          lineHeight: Math.ceil(font * 1.15),
          fontWeight: "700",
          letterSpacing: initials.length > 1 ? -0.2 : 0,
        }}
      >
        {initials}
      </Text>
    </View>
  );
}

function Counters({ counts }: { counts: Counts }) {
  const { theme } = useCtx();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      {CLASS_ORDER.filter((cls) => counts[cls] > 0).map((cls) => (
        <View key={cls} style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
          <Dot cls={cls} />
          <Text style={{ ...LINE2, color: theme.colors.foregroundMuted, fontVariant: ["tabular-nums"] }}>{counts[cls]}</Text>
        </View>
      ))}
    </View>
  );
}

function StatusGlyph({ agent, cls }: { agent: PluginAgentSnapshot; cls: AgentClass }) {
  const { theme } = useCtx();
  const c = theme.colors;
  switch (cls) {
    case "working":
      return (
        <View style={{ width: 14, height: 14, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="small" color={c.accent} style={{ transform: [{ scale: 0.6 }] }} />
        </View>
      );
    case "needs":
      return (
        <Icon
          name="CircleAlert"
          size={14}
          color={agent.status === "error" || agent.attentionReason === "error" ? c.statusDanger : c.statusWarning}
        />
      );
    case "complete":
      return <Icon name="CircleCheck" size={14} color={c.statusSuccess} />;
    default:
      return (
        <View style={{ width: 14, height: 14, alignItems: "center", justifyContent: "center" }}>
          <Dot cls="idle" size={9} />
        </View>
      );
  }
}

/** A pressable two-line row with the shared look: hover, selected fill and accent bar. */
function Row({
  active,
  onPress,
  indent = 0,
  lead,
  leadWidth,
  title,
  titleTrailing,
  meta,
  accessibilityLabel,
}: {
  active: boolean;
  onPress(): void;
  indent?: number;
  lead: ReactNode;
  /** Lead spans both lines, centred (avatars), instead of sitting on line 1 (icons). */
  leadWidth?: number;
  title: string;
  titleTrailing?: ReactNode;
  meta?: ReactNode;
  accessibilityLabel?: string;
}) {
  const { theme } = useCtx();
  const c = theme.colors;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      style={(state) => {
        const hovered = (state as { hovered?: boolean }).hovered;
        return {
          flexDirection: "row",
          alignItems: leadWidth ? "center" : "flex-start",
          paddingVertical: 4,
          paddingLeft: PAD_X + indent,
          paddingRight: PAD_X,
          marginHorizontal: 4,
          borderRadius: 6,
          backgroundColor: active ? c.surface2 : hovered || state.pressed ? c.surface1 : "transparent",
          // RN web: suppress the browser focus ring on rows
          outlineStyle: "none",
        } as unknown as ViewStyle;
      }}
    >
      {active ? (
        <View style={{ position: "absolute", left: 0, top: 6, bottom: 6, width: 2, borderRadius: 1, backgroundColor: c.accent }} />
      ) : null}
      {leadWidth ? (
        <View style={{ width: leadWidth, justifyContent: "center" }}>{lead}</View>
      ) : (
        <View style={{ width: ICON_COL, height: LINE1.lineHeight, justifyContent: "center" }}>{lead}</View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text numberOfLines={1} style={{ ...LINE1, flex: 1, color: c.foreground, fontWeight: active ? "600" : "500" }}>
            {title}
          </Text>
          {titleTrailing}
        </View>
        {meta ? (
          <Text numberOfLines={1} style={{ ...LINE2, color: c.foregroundMuted }}>
            {meta}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function Rows({ children }: { children: ReactNode[] }) {
  const items = children.filter(Boolean);
  return (
    <>
      {items.map((child, i) => (
        <View key={i}>
          {child}
          {i < items.length - 1 ? <FadeLine /> : null}
        </View>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------------------------
// Workspaces section

function workspaceLabel(w: PluginWorkspaceSnapshot): string {
  const name = w.title ?? w.name;
  return w.branch && w.branch !== name ? `${name} · ${w.branch}` : name;
}

function WorkspaceMeta({ workspace, withName = true }: { workspace: PluginWorkspaceSnapshot; withName?: boolean }) {
  const { theme, now } = useCtx();
  const parts: ReactNode[] = [];
  if (withName) parts.push(workspaceLabel(workspace));
  const diff = workspace.diffStat;
  if (diff && (diff.additions || diff.deletions)) {
    parts.push(
      <Text key="diff">
        <Text style={{ color: theme.colors.statusSuccess }}>+{diff.additions}</Text>{" "}
        <Text style={{ color: theme.colors.statusDanger }}>−{diff.deletions}</Text>
      </Text>,
    );
  }
  const when = ago(workspace.lastPromptAt ?? workspace.createdAt, now);
  if (when) parts.push(when);
  return (
    <>
      {parts.map((p, i) => (
        <Text key={i}>
          {i > 0 ? " · " : ""}
          {p}
        </Text>
      ))}
    </>
  );
}

function ProjectRow({
  projectRef,
  workspaces,
  counts,
  expanded,
  onToggle,
}: {
  projectRef: ProjectRef;
  workspaces: readonly WorkspaceRef[];
  counts: ReadonlyMap<string, Counts>;
  expanded: boolean;
  onToggle(): void;
}) {
  const { theme, navigation, activeWorkspace } = useCtx();
  const project = useProject(projectRef);
  const first = workspaces[0];
  const totals = useMemo(() => {
    const t = emptyCounts();
    for (const w of workspaces) {
      const c = counts.get(w.key);
      if (c) for (const cls of CLASS_ORDER) t[cls] += c[cls];
    }
    return t;
  }, [workspaces, counts]);
  if (!project) return null;
  const many = workspaces.length > 1;
  const containsActive = workspaces.some((w) => w.key === activeWorkspace);
  const chevron = many ? (
    <Pressable onPress={onToggle} hitSlop={8} accessibilityLabel={expanded ? "Collapse" : "Expand"}>
      <Icon name={expanded ? "ChevronDown" : "ChevronRight"} size={13} color={theme.colors.foregroundMuted} />
    </Pressable>
  ) : null;
  return (
    <View>
      <Row
        active={containsActive && (!expanded || !many)}
        onPress={() => (first ? navigation.openWorkspace(first) : navigation.openProject(projectRef))}
        lead={<ProjectAvatar projectKey={projectRef.key} size={AVATAR_ROW} />}
        leadWidth={AVATAR_ROW + 8}
        title={project.displayName}
        titleTrailing={
          <>
            <Counters counts={totals} />
            {chevron}
          </>
        }
        meta={
          first ? (
            <FirstWorkspaceMeta workspaceRef={first} extra={many ? workspaces.length - 1 : 0} />
          ) : (
            "no workspace · click to start one"
          )
        }
      />
      {many && expanded
        ? workspaces.map((w) => <WorkspaceRow key={w.key} workspaceRef={w} counts={counts.get(w.key) ?? emptyCounts()} />)
        : null}
    </View>
  );
}

function FirstWorkspaceMeta({ workspaceRef, extra }: { workspaceRef: WorkspaceRef; extra: number }) {
  const workspace = useWorkspace(workspaceRef);
  if (!workspace) return null;
  return (
    <>
      <WorkspaceMeta workspace={workspace} />
      {extra > 0 ? <Text>{` · +${extra} more`}</Text> : null}
    </>
  );
}

function WorkspaceRow({ workspaceRef, counts }: { workspaceRef: WorkspaceRef; counts: Counts }) {
  const { theme, navigation, activeWorkspace } = useCtx();
  const workspace = useWorkspace(workspaceRef);
  if (!workspace) return null;
  return (
    <Row
      active={workspaceRef.key === activeWorkspace}
      onPress={() => navigation.openWorkspace(workspaceRef)}
      indent={14}
      lead={<Icon name={workspace.kind === "worktree" ? "GitBranch" : "FolderOpen"} size={12} color={theme.colors.foregroundMuted} />}
      title={workspaceLabel(workspace)}
      titleTrailing={<Counters counts={counts} />}
      meta={<WorkspaceMeta workspace={workspace} withName={false} />}
    />
  );
}

function WorkspacesSection() {
  const projects = useProjects();
  const byProject = useWorkspaces(WORKSPACES_BY_PROJECT) as readonly Group<WorkspaceRef>[];
  const cells = useAgents(AGENT_CELLS) as readonly Group<AgentRef>[];
  const [expanded, toggle] = useStoredSet("expanded-projects");

  const workspacesByProject = useMemo(() => {
    const m = new Map<string, readonly WorkspaceRef[]>();
    for (const g of byProject) m.set(g.key, g.items);
    return m;
  }, [byProject]);

  const counts = useMemo(() => {
    const m = new Map<string, Counts>();
    for (const g of cells) {
      const [ws, cls] = g.key.split(CELL_SEP) as [string, AgentClass];
      const c = m.get(ws) ?? emptyCounts();
      c[cls] += g.items.length;
      m.set(ws, c);
    }
    return m;
  }, [cells]);

  return (
    <Rows>
      {projects.map((p) => (
        <ProjectRow
          key={p.key}
          projectRef={p}
          workspaces={workspacesByProject.get(p.key) ?? []}
          counts={counts}
          expanded={expanded.has(p.key)}
          onToggle={() => toggle(p.key)}
        />
      ))}
    </Rows>
  );
}

// ---------------------------------------------------------------------------------------------
// Agents section

function AgentRow({ agentRef }: { agentRef: AgentRef }) {
  const agent = useAgent(agentRef);
  if (!agent) return null;
  return <AgentLine agent={agent} />;
}

/** One line: title, harness and 24h local time on the right. The group label on the left carries the status. */
function AgentLine({ agent }: { agent: PluginAgentSnapshot }) {
  const { theme, navigation, activeAgent } = useCtx();
  const c = theme.colors;
  const active = agent.ref.key === activeAgent;
  const title = `${agent.parentAgentId ? "↳ " : ""}${agent.title?.trim() || "New agent"}`;
  const harness = providerLabel(agent.provider);
  const when = clock24(lastActivity(agent));
  const right = when ? `${harness} · ${when}` : harness;
  const projectKey = useWorkspace(agent.workspace, (w) => w.project.key);
  return (
    <Pressable
      onPress={() => navigation.openAgent(agent.ref)}
      accessibilityRole="button"
      accessibilityLabel={when ? `${title}, ${harness}, ${when}` : `${title}, ${harness}`}
      style={(state) => {
        const hovered = (state as { hovered?: boolean }).hovered;
        return {
          flexDirection: "row",
          alignItems: "center",
          gap: 6,
          paddingVertical: 1,
          paddingLeft: PAD_X - 4 + (agent.parentAgentId ? 10 : 0),
          paddingRight: PAD_X,
          marginHorizontal: 4,
          borderRadius: 6,
          backgroundColor: active ? c.surface2 : hovered || state.pressed ? c.surface1 : "transparent",
          outlineStyle: "none",
        } as unknown as ViewStyle;
      }}
    >
      {active ? (
        <View style={{ position: "absolute", left: 0, top: 4, bottom: 4, width: 2, borderRadius: 1, backgroundColor: c.accent }} />
      ) : null}
      <ProjectAvatar projectKey={projectKey} size={AVATAR_AGENT} />
      <Text numberOfLines={1} style={{ ...AGENT_LINE, flex: 1, color: c.foreground, fontWeight: active ? "600" : "400" }}>
        {title}
      </Text>
      <Text
        numberOfLines={1}
        style={{
          ...LINE2,
          lineHeight: AGENT_LINE.lineHeight,
          color: c.foregroundMuted,
          maxWidth: "48%",
          fontVariant: ["tabular-nums"],
        }}
      >
        {right}
      </Text>
    </Pressable>
  );
}

/** A group of agent lines under a small coloured label. */
function Group({ label, color, children }: { label: string; color: string; children: ReactNode }) {
  return (
    <View style={{ marginTop: 4 }}>
      <Text
        style={{
          paddingHorizontal: PAD_X,
          paddingBottom: 1,
          fontSize: 9,
          lineHeight: 12,
          letterSpacing: 0.8,
          fontWeight: "700",
          color,
        }}
      >
        {label.toUpperCase()}
      </Text>
      {children}
    </View>
  );
}

function AgentsHeader() {
  const { theme } = useCtx();
  const total = useAgents(AGENTS_TOTAL).length;
  return (
    <SectionTitle
      trailing={
        <Text style={{ fontSize: 10, lineHeight: 12, color: theme.colors.foregroundMuted, fontVariant: ["tabular-nums"] }}>
          {total || ""}
        </Text>
      }
    >
      Agents
    </SectionTitle>
  );
}

function AgentsSection() {
  const { theme } = useCtx();
  const c = theme.colors;
  const groups = useAgents(AGENTS_BY_CLASS) as readonly Group<AgentRef>[];
  const [open, toggle] = useStoredSet("open-sections");
  const byClass = useMemo(() => {
    const m = new Map<string, readonly AgentRef[]>();
    for (const g of groups) m.set(g.key, g.items);
    return m;
  }, [groups]);

  const needs = byClass.get("needs") ?? [];
  const working = byClass.get("working") ?? [];
  const complete = byClass.get("complete") ?? [];
  const idle = byClass.get("idle") ?? [];
  const recent = idle.slice(0, RECENT_LIMIT);
  const older = idle.slice(RECENT_LIMIT);
  const idleOpen = open.has("idle");

  const lines = (refs: readonly AgentRef[]) => refs.map((r) => <AgentRow key={r.key} agentRef={r} />);

  if (!idle.length && !needs.length && !working.length && !complete.length) {
    return (
      <Text style={{ ...LINE2, color: c.foregroundMuted, paddingHorizontal: PAD_X, paddingTop: 4 }}>No agents yet.</Text>
    );
  }

  return (
    <View style={{ paddingBottom: 8 }}>
      {needs.length ? <Group label="Needs you" color={c.statusWarning}>{lines(needs)}</Group> : null}
      {working.length ? <Group label="Working" color={c.accent}>{lines(working)}</Group> : null}
      {complete.length ? <Group label="Complete" color={c.statusSuccess}>{lines(complete)}</Group> : null}
      {recent.length ? <Group label="Recent" color={c.foregroundMuted}>{lines(recent)}</Group> : null}
      {idle.length ? (
        <Pressable
          onPress={() => (older.length ? toggle("idle") : undefined)}
          disabled={!older.length}
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            marginTop: 5,
            paddingVertical: 1,
            paddingLeft: PAD_X + 2,
            paddingRight: PAD_X,
            outlineStyle: "none",
          } as unknown as ViewStyle}
        >
          <Dot cls="idle" size={8} />
          <Text style={{ ...LINE2, flex: 1, color: c.foregroundMuted }}>{`${idle.length} idle`}</Text>
          {older.length ? (
            <Icon name={idleOpen ? "ChevronDown" : "ChevronRight"} size={12} color={c.foregroundMuted} />
          ) : null}
        </Pressable>
      ) : null}
      {idleOpen && older.length ? <Group label="Idle" color={c.foregroundMuted}>{lines(older)}</Group> : null}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// The view

export function AgentSidebar({ theme, navigation, active }: PluginSidebarViewProps) {
  const now = useNow(30_000);
  const projectNames = useProjects(PROJECT_NAMES) as readonly Group<ProjectRef>[];
  const avatars = useMemo(
    () => assignAvatars(projectNames.map((g) => ({ key: g.key, name: g.title ?? "" }))),
    [projectNames],
  );
  const ctx = useMemo<Ctx>(
    () => ({
      theme,
      now,
      navigation,
      activeWorkspace: active.workspace?.key ?? null,
      activeAgent: active.agent?.key ?? null,
      avatars,
    }),
    [theme, now, navigation, active.workspace?.key, active.agent?.key, avatars],
  );
  return (
    <ViewCtx.Provider value={ctx}>
      <View style={{ flex: 1, minHeight: 0 }}>
        <SectionTitle>Projects & Workspaces</SectionTitle>
        <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={{ paddingBottom: 6 }}>
          <WorkspacesSection />
        </ScrollView>
        <View
          style={{
            flexShrink: 0,
            maxHeight: AGENTS_MAX_SHARE as ViewStyle["maxHeight"],
            borderTopWidth: 1,
            borderTopColor: theme.colors.border,
          }}
        >
          <AgentsHeader />
          <ScrollView style={{ flexGrow: 0, flexShrink: 1 }}>
            <AgentsSection />
          </ScrollView>
        </View>
      </View>
    </ViewCtx.Provider>
  );
}

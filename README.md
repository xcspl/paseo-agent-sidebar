# Agent Sidebar for Paseo

A Herdr-style [Paseo](https://paseo.sh) sidebar view plugin: one row per project with per-status agent counts, plus a live Agents panel anchored at the bottom.

Paseo's default sidebar lists workspaces and agents together in one tree. Agent Sidebar splits them into two focused sections so you can scan every project at a glance and jump straight to agents that need attention, are working, or just finished.

## What it adds

| Section | What |
|---|---|
| **Projects & Workspaces** | One row per project with a coloured 1–3 letter project avatar, relative last-activity time, coloured status counts (`needs you`, `working`, `complete`, `idle`), a **Close project** (`×`) action with confirmation, and an expand chevron when a project has multiple workspaces. Clicking a project opens its default workspace (pinned → root checkout → most recently prompted → oldest); expanded workspace rows also include a **Close workspace** (`×`) action when more than one workspace exists. Hovering any row or status counter shows a floating summary tooltip. |
| **Agents** | Anchored at the bottom (up to 60% of the sidebar height) with a total agent count. Groups listed non-background agents into **Needs you**, **Working**, **Complete**, **Recent** (up to 5 most recently active idle/closed agents), and a collapsible **Idle** section for older ones. Each row shows the project avatar, agent title (with `↳` for subagents), harness name, and 24-hour local time (`HH:MM`). |

## Install

```bash
paseo plugin add git:xcspl/paseo-agent-sidebar
```

Enable plugins under **Settings → Plugins**, then select **Agent Sidebar** under **Settings → Sidebar**.

Requirements: Paseo 0.18.2 or later. Runs on any platform the Paseo client runs on (desktop, mobile, web).

## How it works

- Client sidebar view (`index.client.tsx`, `client/view.tsx`, `client/model.ts`) reads live project, workspace, and agent snapshots through `@getpaseo/plugin/client` hooks and calls `paseo.workspaces.ref(...).archive()` when closing a workspace.
- Minimal daemon handler (`index.server.ts`, `shared/projects.ts`) runs `paseo project delete <projectId>` only after explicit confirmation in the Close project modal (files on disk are not deleted).
- Stores only your expanded project rows and collapsed/expanded Agents sections in client local storage; makes no network requests.

## Develop

```bash
npm install
npm run typecheck
paseo plugin install "$PWD"
paseo plugin reload paseo-agent-sidebar
```

There are no runtime dependencies; `node_modules` is only for TypeScript type checking.

## License

[MIT](LICENSE)

Agent Sidebar replaces Paseo's default sidebar list with two sections: a **Projects & Workspaces** list at the top and a live **Agents** panel anchored at the bottom.

## What you see

- **Projects & Workspaces**: One row per project with a unique 1–3 letter coloured avatar, relative last-activity time, and status counts for its agents (`needs you`, `working`, `complete`, `idle`). Selecting a project opens its default workspace (pinned first, then root checkout, most recently prompted, or oldest); the chevron expands to show individual workspaces.
- **Agents**: Anchored at the bottom (up to 60% of the sidebar height) with the total count. Non-background agents are grouped into **Needs you**, **Working**, **Complete**, **Recent** (the 5 most recently active idle or closed agents), and a collapsible **Idle** group for older ones. Each row shows the project avatar, agent title (`↳` prefix for subagents), harness label, and 24-hour local time (`HH:MM`).

## Setup

Enable the plugin under **Settings → Plugins**, then choose **Agent Sidebar** in **Settings → Sidebar**. See the repository README for installation and development commands.

## Data and limits

- Runs purely in the Paseo client UI with no server component or background process.
- Reads only live project, workspace, and agent snapshots from Paseo and stores only expanded/collapsed row state locally. Sends nothing over the network.
- Requires Paseo 0.18.2 or later.

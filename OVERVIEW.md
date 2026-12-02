Agent Sidebar replaces Paseo's default sidebar list with two sections: a **Projects & Workspaces** list at the top and a live **Agents** panel anchored at the bottom.

## What you see

- **Projects & Workspaces**: One row per project with a unique 1–3 letter coloured avatar, relative last-activity time, status counts for its agents (`needs you`, `working`, `complete`, `idle`), and a close button (`×`) with confirmation. Selecting a project opens its default workspace (pinned first, then root checkout, most recently prompted, or oldest); the chevron expands to show individual workspaces (each with a close/archive button when a project has more than one). Hovering any row or status counter shows a floating summary tooltip.
- **Agents**: Anchored at the bottom (up to 60% of the sidebar height) with the total count. Non-background agents are grouped into **Needs you**, **Working**, **Complete**, **Recent** (the 5 most recently active idle or closed agents), and a collapsible **Idle** group for older ones. Each row shows the project avatar, agent title (`↳` prefix for subagents), harness label, and 24-hour local time (`HH:MM`). Hovering shows the full project name and agent title.

## Setup

Enable the plugin under **Settings → Plugins**, then choose **Agent Sidebar** in **Settings → Sidebar**. See the repository README for installation and development commands.

## Data and limits

- Reads live project, workspace, and agent snapshots from Paseo and stores only expanded/collapsed row state locally. Sends nothing over the network.
- Closing a workspace archives it through the Paseo client API; closing a project runs `paseo project delete` on the daemon only after explicit confirmation in the modal (files on disk are not deleted).
- Requires Paseo 0.18.2 or later.

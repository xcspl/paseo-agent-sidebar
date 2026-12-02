import type { PluginClientContext } from "@getpaseo/plugin/client";
import { AgentSidebar } from "./client/view";

export default function contribute(client: PluginClientContext) {
  return client.addSidebarView({
    id: "agent-sidebar",
    title: "Agent Sidebar",
    description: "One row per project with agent counts; an Agents panel below.",
    Component: (props) => <AgentSidebar {...props} paseo={client.paseo} />,
  });
}

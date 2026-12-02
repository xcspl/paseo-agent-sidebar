import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const deleteProjectRpc = defineRpc({
  name: "agentsidebar.project-delete",
  input: z.object({
    projectId: z.string().min(1),
  }),
  output: z.object({
    ok: z.boolean(),
    error: z.string().nullable(),
  }),
});

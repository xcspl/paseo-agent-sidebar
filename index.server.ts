import { execFile } from "node:child_process";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { deleteProjectRpc } from "./shared/projects";

function cleanEnv(): NodeJS.ProcessEnv {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.APPIMAGE;
  delete env.APPDIR;
  delete env.ARGV0;
  delete env.OWD;
  return env;
}

function runPaseo(args: string[]): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile("paseo", args, { timeout: 15_000, env: cleanEnv() }, (error, stdout, stderr) => {
      if (error) {
        const detail = (stderr || stdout || error.message).trim();
        reject(new Error(detail));
      } else {
        resolve({ stdout, stderr });
      }
    });
  });
}

export default function contribute(server: PluginServerContext) {
  server.handle(deleteProjectRpc, async ({ projectId }) => {
    try {
      await runPaseo(["project", "delete", projectId]);
      return { ok: true, error: null };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg.includes("ENOENT")) {
        return {
          ok: false,
          error: "Paseo CLI was not found on the daemon PATH. Restart Paseo or add paseo to PATH.",
        };
      }
      return { ok: false, error: msg.split("\n").slice(0, 4).join(" ") || "Could not close project" };
    }
  });
  return () => {};
}

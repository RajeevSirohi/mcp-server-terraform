import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";
import { assertSafeArgs } from "../security/tf-flags.js";

export interface RunOptions {
  workdir: string;
  args: string[];
  env?: Record<string, string>;
}

export interface RunResult {
  stdout: string;
  stderr: string;
}

const MAX_BUFFER = 10 * 1024 * 1024; // 10 MB

export function runTerraform(options: RunOptions): RunResult {
  const { args, env } = options;
  const workdir = resolve(options.workdir);

  assertSafeArgs(args);

  try {
    const stdout = execFileSync("terraform", args, {
      cwd: workdir,
      encoding: "utf8",
      maxBuffer: MAX_BUFFER,
      env: { ...process.env, ...env },
      // stderr captured via stdio so errors include it
      stdio: ["pipe", "pipe", "pipe"],
    });
    return { stdout: stdout.trim(), stderr: "" };
  } catch (err: unknown) {
    const e = err as NodeJS.ErrnoException & { stdout?: string; stderr?: string };
    const stderr = (e.stderr ?? "").trim();
    const stdout = (e.stdout ?? "").trim();

    if (e.code === "ENOENT") {
      throw new McpError(
        ErrorCode.InternalError,
        "terraform binary not found. Ensure terraform is installed and on PATH."
      );
    }

    // Terraform exits non-zero on plan with changes (exit code 2) — not an error
    if (args[0] === "plan" && (e as { status?: number }).status === 2) {
      return { stdout: stdout, stderr };
    }

    throw new McpError(
      ErrorCode.InternalError,
      `terraform ${args[0]} failed:\n${stderr || stdout}`
    );
  }
}

// Run a workspace switch, execute fn, then restore original workspace
export function withWorkspace<T>(
  workdir: string,
  workspace: string | undefined,
  fn: () => T
): T {
  if (!workspace) return fn();

  // Get current workspace
  const { stdout: current } = runTerraform({
    workdir,
    args: ["workspace", "show"],
  });

  // Switch to target
  runTerraform({ workdir, args: ["workspace", "select", workspace] });

  try {
    return fn();
  } finally {
    // Restore original workspace
    if (current && current !== workspace) {
      try {
        runTerraform({ workdir, args: ["workspace", "select", current] });
      } catch {
        // best-effort restore
      }
    }
  }
}

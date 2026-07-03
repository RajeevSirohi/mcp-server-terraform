import { z } from "zod";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unlinkSync, existsSync } from "node:fs";
import { WorkdirParam, WorkspaceParam } from "../models/common-parameters.js";
import { runTerraform, withWorkspace } from "../utils/terraform-runner.js";
import { checkProviderAuth, formatAuthError } from "../utils/provider-auth.js";

export const tfDriftSchema = {
  name: "tf_drift",
  description:
    "Detect infrastructure drift — resources that were changed outside of Terraform (e.g. manually in the cloud console). Runs a refresh-only plan and reports differences between state and reality. Read-only, makes no changes.",
  inputSchema: {
    type: "object",
    properties: {
      workdir: { type: "string", description: WorkdirParam.description },
      workspace: { type: "string", description: WorkspaceParam.description },
    },
    required: ["workdir"],
  },
} as const;

const InputSchema = z.object({
  workdir: WorkdirParam,
  workspace: WorkspaceParam,
});

interface DriftEntry {
  address: string;
  changedAttributes: string[];
}

function parseDrift(showJson: string): DriftEntry[] {
  let parsed: { resource_drift?: unknown[] };
  try {
    parsed = JSON.parse(showJson);
  } catch {
    return [];
  }

  const drift = parsed.resource_drift ?? [];
  return drift
    .map((d) => {
      const rd = d as {
        address?: string;
        change?: { before?: Record<string, unknown>; after?: Record<string, unknown> };
      };
      const before = rd.change?.before ?? {};
      const after = rd.change?.after ?? {};
      const changed: string[] = [];
      for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
          changed.push(key);
        }
      }
      return { address: rd.address ?? "", changedAttributes: changed };
    })
    .filter((d) => d.address);
}

export async function tfDrift(input: z.infer<typeof InputSchema>) {
  const authError = formatAuthError(checkProviderAuth(input.workdir));
  if (authError) return { content: [{ type: "text" as const, text: authError }] };

  return withWorkspace(input.workdir, input.workspace, () => {
    const planFile = join(tmpdir(), `tfdrift-${Date.now()}.bin`);

    try {
      runTerraform({
        workdir: input.workdir,
        args: ["plan", "-refresh-only", "-no-color", "-out", planFile],
      });

      const { stdout: showJson } = runTerraform({
        workdir: input.workdir,
        args: ["show", "-json", planFile],
      });

      const drifted = parseDrift(showJson);

      if (drifted.length === 0) {
        return {
          content: [
            {
              type: "text" as const,
              text: "✅ No drift detected. Infrastructure matches Terraform state.",
            },
          ],
        };
      }

      const lines = [
        `⚠ Drift detected — ${drifted.length} resource(s) changed outside Terraform:`,
        "",
      ];
      for (const d of drifted) {
        lines.push(`  ${d.address}`);
        if (d.changedAttributes.length > 0) {
          lines.push(`    changed: ${d.changedAttributes.join(", ")}`);
        }
      }
      lines.push("");
      lines.push("Options:");
      lines.push("  - Accept reality into state: run tf_resource with operation=refresh");
      lines.push("  - Revert the manual changes: run tf_apply (plan will show the reversion)");

      return { content: [{ type: "text" as const, text: lines.join("\n") }] };
    } finally {
      if (existsSync(planFile)) {
        try { unlinkSync(planFile); } catch { /* best-effort cleanup */ }
      }
    }
  });
}

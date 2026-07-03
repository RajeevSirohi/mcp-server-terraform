import { z } from "zod";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unlinkSync, existsSync } from "node:fs";
import {
  WorkdirParam,
  WorkspaceParam,
  VarsParam,
  VarFileParam,
  TargetParam,
} from "../models/common-parameters.js";
import { runTerraform, withWorkspace } from "../utils/terraform-runner.js";
import { buildVarArgs, buildVarFileArgs } from "../security/tf-flags.js";
import { checkProviderAuth, formatAuthError } from "../utils/provider-auth.js";
import { analyzePlanFile } from "../utils/plan-analyzer.js";

export const tfPlanSchema = {
  name: "tf_plan",
  description:
    "Run terraform plan and return a human-readable diff of what will change. Safe — makes no changes to infrastructure.",
  inputSchema: {
    type: "object",
    properties: {
      workdir: { type: "string", description: WorkdirParam.description },
      workspace: { type: "string", description: WorkspaceParam.description },
      vars: { type: "array", items: { type: "string" }, description: VarsParam.description },
      varFile: { type: "string", description: VarFileParam.description },
      target: { type: "string", description: TargetParam.description },
      savePlanFile: {
        type: "string",
        description: "Optional path to save the binary plan file for use with tf_apply",
      },
    },
    required: ["workdir"],
  },
} as const;

const InputSchema = z.object({
  workdir: WorkdirParam,
  workspace: WorkspaceParam,
  vars: VarsParam,
  varFile: VarFileParam,
  target: TargetParam,
  savePlanFile: z.string().optional(),
});

export async function tfPlan(input: z.infer<typeof InputSchema>) {
  const authError = formatAuthError(checkProviderAuth(input.workdir));
  if (authError) return { content: [{ type: "text" as const, text: authError }] };

  return withWorkspace(input.workdir, input.workspace, () => {
    const baseArgs = [
      "plan",
      "-no-color",
      ...buildVarArgs(input.vars),
      ...buildVarFileArgs(input.varFile),
      ...(input.target ? ["-target", input.target] : []),
    ];

    // Always plan to a file so we can run `show -json` for the risk/cost
    // summary. Temp files are consumed within this call and then deleted;
    // user-specified savePlanFile persists for tf_apply.
    const planFile = input.savePlanFile ?? join(tmpdir(), `tfplan-${Date.now()}.bin`);
    const isTemp = !input.savePlanFile;

    try {
      const args = [...baseArgs, "-out", planFile];
      const { stdout } = runTerraform({ workdir: input.workdir, args });
      const text = stdout || "No changes. Infrastructure is up-to-date.";
      const summary = analyzePlanFile(input.workdir, planFile);

      const parts = [text];
      if (summary) parts.push("", summary);
      if (!isTemp) {
        parts.push(
          "",
          `Plan saved to: ${planFile}`,
          "Pass this path to tf_apply as planFile to apply exactly these changes."
        );
      }

      return { content: [{ type: "text" as const, text: parts.join("\n") }] };
    } finally {
      if (isTemp && existsSync(planFile)) {
        try { unlinkSync(planFile); } catch { /* best-effort cleanup */ }
      }
    }
  });
}

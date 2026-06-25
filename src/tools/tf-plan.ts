import { z } from "zod";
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

    if (input.savePlanFile) {
      // Save binary plan for later exact apply
      const args = [...baseArgs, "-out", input.savePlanFile];
      const { stdout } = runTerraform({ workdir: input.workdir, args });
      const text = stdout || "No changes. Infrastructure is up-to-date.";
      return {
        content: [
          {
            type: "text" as const,
            text: `${text}\n\nPlan saved to: ${input.savePlanFile}\nPass this path to tf_apply as planFile to apply exactly these changes.`,
          },
        ],
      };
    }

    // No plan file — just show the human-readable diff
    const { stdout } = runTerraform({ workdir: input.workdir, args: baseArgs });
    return {
      content: [{ type: "text" as const, text: stdout || "No changes. Infrastructure is up-to-date." }],
    };
  });
}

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

export const tfApplySchema = {
  name: "tf_apply",
  description: `Apply Terraform changes to real infrastructure.

TWO-STEP SAFETY FLOW:
1. Call without confirmed=true → runs terraform plan, shows the diff, returns without applying.
2. Call with confirmed=true after reviewing the diff → actually applies the changes.

Never pass confirmed=true without first showing the plan output to the user.`,
  annotations: { destructiveHint: true },
  inputSchema: {
    type: "object",
    properties: {
      workdir: { type: "string", description: WorkdirParam.description },
      workspace: { type: "string", description: WorkspaceParam.description },
      vars: { type: "array", items: { type: "string" }, description: VarsParam.description },
      varFile: { type: "string", description: VarFileParam.description },
      target: { type: "string", description: TargetParam.description },
      planFile: {
        type: "string",
        description: "Path to a saved plan file from tf_plan (recommended for exact apply)",
      },
      confirmed: {
        type: "boolean",
        description: "Must be true to actually apply. Omit or set false to preview only.",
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
  planFile: z.string().optional(),
  confirmed: z.boolean().optional(),
});

export async function tfApply(input: z.infer<typeof InputSchema>) {
  const authError = formatAuthError(checkProviderAuth(input.workdir));
  if (authError) return { content: [{ type: "text" as const, text: authError }] };

  return withWorkspace(input.workdir, input.workspace, () => {
    // Step 1: preview only
    if (!input.confirmed) {
      const planArgs = [
        "plan",
        "-no-color",
        ...buildVarArgs(input.vars),
        ...buildVarFileArgs(input.varFile),
        ...(input.target ? ["-target", input.target] : []),
      ];
      const { stdout } = runTerraform({ workdir: input.workdir, args: planArgs });
      return {
        content: [
          {
            type: "text" as const,
            text: `PLAN PREVIEW (not yet applied):\n\n${stdout || "No changes."}\n\n` +
              `To apply these changes, call tf_apply again with confirmed=true.`,
          },
        ],
      };
    }

    // Step 2: apply
    const applyArgs = input.planFile
      ? ["apply", "-no-color", "-auto-approve", input.planFile]
      : [
          "apply",
          "-no-color",
          "-auto-approve",
          ...buildVarArgs(input.vars),
          ...buildVarFileArgs(input.varFile),
          ...(input.target ? ["-target", input.target] : []),
        ];

    const { stdout } = runTerraform({ workdir: input.workdir, args: applyArgs });
    return { content: [{ type: "text" as const, text: stdout }] };
  });
}

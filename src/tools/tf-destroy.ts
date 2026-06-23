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

export const tfDestroySchema = {
  name: "tf_destroy",
  description: `Destroy all Terraform-managed infrastructure in the workspace.

TWO-STEP SAFETY FLOW:
1. Call without confirmed=true → shows the destroy plan (what will be deleted).
2. Call with confirmed=true after the user explicitly approves → destroys everything.

This is irreversible. Always show the plan and get explicit user approval first.`,
  annotations: { destructiveHint: true },
  inputSchema: {
    type: "object",
    properties: {
      workdir: { type: "string", description: WorkdirParam.description },
      workspace: { type: "string", description: WorkspaceParam.description },
      vars: { type: "array", items: { type: "string" }, description: VarsParam.description },
      varFile: { type: "string", description: VarFileParam.description },
      target: { type: "string", description: TargetParam.description },
      confirmed: {
        type: "boolean",
        description: "Must be true to actually destroy. Omit or false to preview only.",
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
  confirmed: z.boolean().optional(),
});

export async function tfDestroy(input: z.infer<typeof InputSchema>) {
  return withWorkspace(input.workdir, input.workspace, () => {
    const varArgs = [
      ...buildVarArgs(input.vars),
      ...buildVarFileArgs(input.varFile),
      ...(input.target ? ["-target", input.target] : []),
    ];

    if (!input.confirmed) {
      const { stdout } = runTerraform({
        workdir: input.workdir,
        args: ["plan", "-no-color", "-destroy", ...varArgs],
      });
      return {
        content: [
          {
            type: "text" as const,
            text: `DESTROY PLAN PREVIEW (nothing deleted yet):\n\n${stdout || "No resources to destroy."}\n\n` +
              `⚠️  This will permanently delete all listed resources.\n` +
              `To proceed, call tf_destroy again with confirmed=true.`,
          },
        ],
      };
    }

    const { stdout } = runTerraform({
      workdir: input.workdir,
      args: ["destroy", "-no-color", "-auto-approve", ...varArgs],
    });
    return { content: [{ type: "text" as const, text: stdout }] };
  });
}

import { z } from "zod";
import { WorkdirParam } from "../models/common-parameters.js";
import { runTerraform } from "../utils/terraform-runner.js";

export const tfInitSchema = {
  name: "tf_init",
  description:
    "Initialize a Terraform working directory. Downloads providers and modules. Run this before plan or apply on a fresh workspace.",
  inputSchema: {
    type: "object",
    properties: {
      workdir: { type: "string", description: WorkdirParam.description },
      upgrade: {
        type: "boolean",
        description: "Pass -upgrade to update providers/modules to latest allowed versions",
      },
      reconfigure: {
        type: "boolean",
        description: "Pass -reconfigure to reinitialize backend even if already configured",
      },
    },
    required: ["workdir"],
  },
} as const;

const InputSchema = z.object({
  workdir: WorkdirParam,
  upgrade: z.boolean().optional(),
  reconfigure: z.boolean().optional(),
});

export async function tfInit(input: z.infer<typeof InputSchema>) {
  const args = ["init", "-no-color"];
  if (input.upgrade) args.push("-upgrade");
  if (input.reconfigure) args.push("-reconfigure");

  const { stdout } = runTerraform({ workdir: input.workdir, args });
  return { content: [{ type: "text" as const, text: stdout }] };
}

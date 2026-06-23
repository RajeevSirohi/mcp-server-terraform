import { z } from "zod";
import { WorkdirParam } from "../models/common-parameters.js";
import { runTerraform } from "../utils/terraform-runner.js";

export const tfValidateSchema = {
  name: "tf_validate",
  description:
    "Validate Terraform configuration files for syntax and internal consistency. Does not access remote state or APIs.",
  inputSchema: {
    type: "object",
    properties: {
      workdir: { type: "string", description: WorkdirParam.description },
    },
    required: ["workdir"],
  },
} as const;

const InputSchema = z.object({ workdir: WorkdirParam });

export async function tfValidate(input: z.infer<typeof InputSchema>) {
  const { stdout } = runTerraform({
    workdir: input.workdir,
    args: ["validate", "-no-color"],
  });
  return { content: [{ type: "text" as const, text: stdout }] };
}

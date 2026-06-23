import { z } from "zod";
import { WorkdirParam, WorkspaceParam } from "../models/common-parameters.js";
import { runTerraform, withWorkspace } from "../utils/terraform-runner.js";

export const tfOutputSchema = {
  name: "tf_output",
  description:
    "Read Terraform output values from the current state. Returns all outputs as JSON, or a specific output by name.",
  inputSchema: {
    type: "object",
    properties: {
      workdir: { type: "string", description: WorkdirParam.description },
      workspace: { type: "string", description: WorkspaceParam.description },
      name: {
        type: "string",
        description: "Specific output name to retrieve. Omit to get all outputs.",
      },
    },
    required: ["workdir"],
  },
} as const;

const InputSchema = z.object({
  workdir: WorkdirParam,
  workspace: WorkspaceParam,
  name: z.string().optional(),
});

export async function tfOutput(input: z.infer<typeof InputSchema>) {
  return withWorkspace(input.workdir, input.workspace, () => {
    const args = ["output", "-no-color", "-json", ...(input.name ? [input.name] : [])];
    const { stdout } = runTerraform({ workdir: input.workdir, args });

    // Pretty-print the JSON for readability
    let text: string;
    try {
      text = JSON.stringify(JSON.parse(stdout), null, 2);
    } catch {
      text = stdout;
    }

    return { content: [{ type: "text" as const, text: text || "(no outputs defined)" }] };
  });
}

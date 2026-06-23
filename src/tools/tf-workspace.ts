import { z } from "zod";
import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";
import { WorkdirParam } from "../models/common-parameters.js";
import { runTerraform } from "../utils/terraform-runner.js";

export const tfWorkspaceSchema = {
  name: "tf_workspace",
  description: `Manage Terraform workspaces. Supports:
- list: List all workspaces and show which is active
- show: Show the current workspace name
- select: Switch to a workspace
- new: Create a new workspace`,
  inputSchema: {
    type: "object",
    properties: {
      workdir: { type: "string", description: WorkdirParam.description },
      operation: {
        type: "string",
        enum: ["list", "show", "select", "new"],
        description: "Workspace operation to perform",
      },
      name: {
        type: "string",
        description: "Workspace name for select or new operations",
      },
    },
    required: ["workdir", "operation"],
  },
} as const;

const InputSchema = z.object({
  workdir: WorkdirParam,
  operation: z.enum(["list", "show", "select", "new"]),
  name: z.string().optional(),
});

export async function tfWorkspace(input: z.infer<typeof InputSchema>) {
  let args: string[];

  switch (input.operation) {
    case "list":
      args = ["workspace", "list"];
      break;
    case "show":
      args = ["workspace", "show"];
      break;
    case "select":
      if (!input.name) throw new McpError(ErrorCode.InvalidRequest, "name is required for workspace select");
      args = ["workspace", "select", input.name];
      break;
    case "new":
      if (!input.name) throw new McpError(ErrorCode.InvalidRequest, "name is required for workspace new");
      args = ["workspace", "new", input.name];
      break;
  }

  const { stdout } = runTerraform({ workdir: input.workdir, args });
  return { content: [{ type: "text" as const, text: stdout }] };
}

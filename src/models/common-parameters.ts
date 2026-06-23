import { z } from "zod";

export const WorkdirParam = z
  .string()
  .min(1)
  .describe("Absolute or relative path to the directory containing .tf files");

export const WorkspaceParam = z
  .string()
  .optional()
  .describe("Terraform workspace to use (default: current workspace)");

export const VarsParam = z
  .array(z.string())
  .optional()
  .describe('Variable overrides in key=value format, e.g. ["region=us-east-1"]');

export const VarFileParam = z
  .string()
  .optional()
  .describe("Path to a .tfvars or .tfvars.json file");

export const TargetParam = z
  .string()
  .optional()
  .describe("Limit operation to a specific resource address, e.g. aws_instance.web");

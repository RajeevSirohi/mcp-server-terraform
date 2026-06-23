import { McpError, ErrorCode } from "@modelcontextprotocol/sdk/types.js";

// Flags that could redirect backend, inject credentials, or exfiltrate secrets
const DANGEROUS_FLAGS = new Set([
  "-backend-config",
  "--backend-config",
  "-chdir",        // changes working directory — we control this via workdir param
  "--chdir",
]);

// backend-config=key=value (inline secret) is dangerous; backend-config=file.tfvars is fine
function isInlineBackendConfig(flag: string, value: string): boolean {
  if (flag === "-backend-config" || flag === "--backend-config") {
    // Inline form: key=value — contains an equals sign but is not a file path
    return value.includes("=") && !value.startsWith("/") && !value.endsWith(".tfvars") && !value.endsWith(".hcl");
  }
  return false;
}

export function assertSafeArgs(args: string[]): void {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const eqIdx = arg.indexOf("=");
  const flag = eqIdx === -1 ? arg : arg.slice(0, eqIdx);
  const inlineValue: string | undefined = eqIdx === -1 ? undefined : arg.slice(eqIdx + 1);

    if (DANGEROUS_FLAGS.has(flag)) {
      // Allow -backend-config if it points to a file (not inline key=value)
      if (flag === "-backend-config" || flag === "--backend-config") {
        const value = inlineValue ?? args[i + 1] ?? "";
        if (isInlineBackendConfig(flag, value)) {
          throw new McpError(
            ErrorCode.InvalidRequest,
            `Inline -backend-config secrets are not allowed. Use a .tfvars or .hcl file instead.`
          );
        }
        continue;
      }
      throw new McpError(
        ErrorCode.InvalidRequest,
        `Flag '${flag}' is not allowed. Use the tool's built-in parameters instead.`
      );
    }
  }
}

export function buildVarArgs(vars?: string[]): string[] {
  if (!vars || vars.length === 0) return [];
  return vars.flatMap((v) => {
    if (!v.includes("=")) {
      throw new McpError(ErrorCode.InvalidRequest, `Invalid var format '${v}'. Expected key=value.`);
    }
    return ["-var", v];
  });
}

export function buildVarFileArgs(varFile?: string): string[] {
  if (!varFile) return [];
  return ["-var-file", varFile];
}

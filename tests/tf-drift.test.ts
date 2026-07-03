import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../src/utils/terraform-runner.js", () => ({
  runTerraform: vi.fn(),
  withWorkspace: vi.fn((workdir: string, workspace: unknown, fn: () => unknown) => fn()),
}));

vi.mock("../src/utils/provider-auth.js", () => ({
  checkProviderAuth: vi.fn(() => []),
  formatAuthError: vi.fn(() => ""),
}));

import { tfDrift } from "../src/tools/tf-drift.js";
import { runTerraform } from "../src/utils/terraform-runner.js";

const mockRun = vi.mocked(runTerraform);

beforeEach(() => {
  mockRun.mockReset();
});

describe("tfDrift", () => {
  it("reports no drift when resource_drift is empty", async () => {
    mockRun
      .mockReturnValueOnce({ stdout: "No changes.", stderr: "" }) // plan -refresh-only
      .mockReturnValueOnce({ stdout: JSON.stringify({ resource_drift: [] }), stderr: "" }); // show -json

    const result = await tfDrift({ workdir: "/infra" });
    expect(result.content[0].text).toContain("No drift detected");
  });

  it("reports drifted resources with changed attributes", async () => {
    const driftJson = JSON.stringify({
      resource_drift: [
        {
          address: "aws_security_group.web",
          change: {
            before: { ingress: ["80"], description: "web" },
            after: { ingress: ["80", "22"], description: "web" },
          },
        },
      ],
    });
    mockRun
      .mockReturnValueOnce({ stdout: "changes", stderr: "" })
      .mockReturnValueOnce({ stdout: driftJson, stderr: "" });

    const result = await tfDrift({ workdir: "/infra" });
    const text = result.content[0].text;
    expect(text).toContain("Drift detected");
    expect(text).toContain("aws_security_group.web");
    expect(text).toContain("ingress");
    expect(text).not.toContain("description,"); // unchanged attr not listed
  });

  it("suggests remediation options", async () => {
    const driftJson = JSON.stringify({
      resource_drift: [{ address: "null_resource.a", change: { before: {}, after: { x: 1 } } }],
    });
    mockRun
      .mockReturnValueOnce({ stdout: "changes", stderr: "" })
      .mockReturnValueOnce({ stdout: driftJson, stderr: "" });

    const result = await tfDrift({ workdir: "/infra" });
    expect(result.content[0].text).toContain("tf_resource");
    expect(result.content[0].text).toContain("tf_apply");
  });
});

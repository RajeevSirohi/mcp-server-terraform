import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock terraform-runner before importing tfApply
vi.mock("../src/utils/terraform-runner.js", () => ({
  runTerraform: vi.fn(),
  withWorkspace: vi.fn((workdir: string, workspace: unknown, fn: () => unknown) => fn()),
}));

import { tfApply } from "../src/tools/tf-apply.js";
import { runTerraform } from "../src/utils/terraform-runner.js";

const mockRun = vi.mocked(runTerraform);

beforeEach(() => {
  mockRun.mockReset();
});

describe("tfApply confirmation flow", () => {
  it("returns plan preview when confirmed is not set", async () => {
    mockRun.mockReturnValueOnce({ stdout: "Plan: 1 to add.", stderr: "" });
    const result = await tfApply({ workdir: "/tmp/tf" });
    expect(result.content[0].text).toContain("PLAN PREVIEW");
    expect(result.content[0].text).toContain("confirmed=true");
    expect(mockRun).toHaveBeenCalledWith(
      expect.objectContaining({ args: expect.arrayContaining(["plan"]) })
    );
  });

  it("returns plan preview when confirmed=false", async () => {
    mockRun.mockReturnValueOnce({ stdout: "Plan: 0 to change.", stderr: "" });
    const result = await tfApply({ workdir: "/tmp/tf", confirmed: false });
    expect(result.content[0].text).toContain("PLAN PREVIEW");
  });

  it("applies when confirmed=true", async () => {
    mockRun.mockReturnValueOnce({ stdout: "Apply complete!", stderr: "" });
    const result = await tfApply({ workdir: "/tmp/tf", confirmed: true });
    expect(result.content[0].text).toBe("Apply complete!");
    expect(mockRun).toHaveBeenCalledWith(
      expect.objectContaining({ args: expect.arrayContaining(["apply"]) })
    );
  });

  it("uses planFile in apply args when provided with confirmed=true", async () => {
    mockRun.mockReturnValueOnce({ stdout: "Apply complete!", stderr: "" });
    await tfApply({ workdir: "/tmp/tf", confirmed: true, planFile: "/tmp/plan.bin" });
    expect(mockRun).toHaveBeenCalledWith(
      expect.objectContaining({
        args: expect.arrayContaining(["/tmp/plan.bin"]),
      })
    );
  });
});

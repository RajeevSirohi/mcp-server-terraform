import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

vi.mock("node:child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:child_process")>();
  return {
    ...actual,
    spawnSync: vi.fn(() => ({ status: 1 })), // default: not authenticated
  };
});

import { detectProviders, checkProviderAuth, formatAuthError } from "../src/utils/provider-auth.js";
import { spawnSync } from "node:child_process";

const mockSpawn = vi.mocked(spawnSync);

let testDir: string;

beforeEach(() => {
  // mkdtempSync guarantees a unique directory — Date.now() collided when two
  // tests ran within the same millisecond on fast CI runners
  testDir = mkdtempSync(join(tmpdir(), "tf-test-"));
  mockSpawn.mockReset();
  mockSpawn.mockReturnValue({ status: 1 } as any);
});

afterEach(() => {
  rmSync(testDir, { recursive: true, force: true });
});

describe("detectProviders", () => {
  it("returns empty array when no .tf files", () => {
    expect(detectProviders(testDir)).toEqual([]);
  });

  it("detects azurerm provider", () => {
    writeFileSync(join(testDir, "main.tf"), `
      required_providers {
        azurerm = { source = "hashicorp/azurerm" version = "~> 3.0" }
      }
    `);
    expect(detectProviders(testDir)).toContain("azurerm");
  });

  it("detects aws provider", () => {
    writeFileSync(join(testDir, "main.tf"), `
      required_providers {
        aws = { source = "hashicorp/aws" }
      }
    `);
    expect(detectProviders(testDir)).toContain("aws");
  });

  it("detects multiple providers across files", () => {
    writeFileSync(join(testDir, "main.tf"), `source = "hashicorp/azurerm"`);
    writeFileSync(join(testDir, "k8s.tf"), `source = "hashicorp/kubernetes"`);
    const providers = detectProviders(testDir);
    expect(providers).toContain("azurerm");
    expect(providers).toContain("kubernetes");
  });

  it("ignores unknown providers", () => {
    writeFileSync(join(testDir, "main.tf"), `source = "hashicorp/someunknownprovider"`);
    expect(detectProviders(testDir)).toEqual([]);
  });
});

describe("checkProviderAuth", () => {
  it("returns empty array when no providers detected", () => {
    expect(checkProviderAuth(testDir)).toEqual([]);
  });

  it("returns unauthenticated status when CLI check fails", () => {
    writeFileSync(join(testDir, "main.tf"), `source = "hashicorp/azurerm"`);
    mockSpawn.mockReturnValue({ status: 1 } as any);
    const result = checkProviderAuth(testDir);
    expect(result[0].authenticated).toBe(false);
    expect(result[0].provider).toBe("azurerm");
  });

  it("returns authenticated status when CLI check succeeds", () => {
    writeFileSync(join(testDir, "main.tf"), `source = "hashicorp/azurerm"`);
    mockSpawn.mockReturnValue({ status: 0 } as any);
    const result = checkProviderAuth(testDir);
    expect(result[0].authenticated).toBe(true);
  });
});

describe("formatAuthError", () => {
  it("returns empty string when all authenticated", () => {
    const result = formatAuthError([{ provider: "azurerm", displayName: "Azure", authenticated: true, loginCommand: "az login" }]);
    expect(result).toBe("");
  });

  it("returns error message with login command when not authenticated", () => {
    const result = formatAuthError([{ provider: "azurerm", displayName: "Azure (azurerm)", authenticated: false, loginCommand: "az login" }]);
    expect(result).toContain("Authentication required");
    expect(result).toContain("az login");
    expect(result).toContain("Azure (azurerm)");
  });
});

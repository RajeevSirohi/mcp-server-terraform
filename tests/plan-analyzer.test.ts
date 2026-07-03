import { describe, it, expect } from "vitest";
import {
  parseResourceChanges,
  summarizeChanges,
  formatSummary,
} from "../src/utils/plan-analyzer.js";

function showJson(changes: Array<{ address: string; type: string; actions: string[] }>) {
  return JSON.stringify({
    resource_changes: changes.map((c) => ({
      address: c.address,
      type: c.type,
      change: { actions: c.actions },
    })),
  });
}

describe("parseResourceChanges", () => {
  it("returns empty array for invalid JSON", () => {
    expect(parseResourceChanges("not json")).toEqual([]);
  });

  it("returns empty array when no resource_changes key", () => {
    expect(parseResourceChanges("{}")).toEqual([]);
  });

  it("parses addresses, types, and actions", () => {
    const json = showJson([
      { address: "null_resource.a", type: "null_resource", actions: ["create"] },
    ]);
    expect(parseResourceChanges(json)).toEqual([
      { address: "null_resource.a", type: "null_resource", actions: ["create"] },
    ]);
  });
});

describe("summarizeChanges", () => {
  it("counts creates, updates, deletes", () => {
    const summary = summarizeChanges([
      { address: "a.b", type: "a", actions: ["create"] },
      { address: "c.d", type: "c", actions: ["update"] },
      { address: "e.f", type: "e", actions: ["delete"] },
    ]);
    expect(summary.create).toBe(1);
    expect(summary.update).toBe(1);
    expect(summary.delete).toBe(1);
    expect(summary.destroyed).toEqual(["e.f"]);
  });

  it("classifies delete+create as replace and marks destroyed", () => {
    const summary = summarizeChanges([
      { address: "aws_instance.web", type: "aws_instance", actions: ["delete", "create"] },
    ]);
    expect(summary.replace).toBe(1);
    expect(summary.delete).toBe(0);
    expect(summary.destroyed).toEqual(["aws_instance.web"]);
  });

  it("flags expensive resources on create", () => {
    const summary = summarizeChanges([
      { address: "aws_nat_gateway.main", type: "aws_nat_gateway", actions: ["create"] },
    ]);
    expect(summary.expensive).toHaveLength(1);
    expect(summary.expensive[0].address).toBe("aws_nat_gateway.main");
    expect(summary.expensive[0].note).toContain("$32");
  });

  it("does not flag expensive resources on delete", () => {
    const summary = summarizeChanges([
      { address: "aws_nat_gateway.main", type: "aws_nat_gateway", actions: ["delete"] },
    ]);
    expect(summary.expensive).toHaveLength(0);
  });

  it("flags azurerm_firewall as very expensive", () => {
    const summary = summarizeChanges([
      { address: "azurerm_firewall.fw", type: "azurerm_firewall", actions: ["create"] },
    ]);
    expect(summary.expensive[0].note).toContain("$900");
  });
});

describe("formatSummary", () => {
  it("includes counts line", () => {
    const text = formatSummary({
      create: 2, update: 1, delete: 0, replace: 0, destroyed: [], expensive: [],
    });
    expect(text).toContain("+ 2 create");
    expect(text).toContain("~ 1 update");
  });

  it("includes DESTRUCTIVE section when resources destroyed", () => {
    const text = formatSummary({
      create: 0, update: 0, delete: 1, replace: 0,
      destroyed: ["aws_db_instance.prod"], expensive: [],
    });
    expect(text).toContain("DESTRUCTIVE");
    expect(text).toContain("aws_db_instance.prod");
  });

  it("includes EXPENSIVE section with cost note", () => {
    const text = formatSummary({
      create: 1, update: 0, delete: 0, replace: 0, destroyed: [],
      expensive: [{ address: "aws_eks_cluster.main", note: "~$73/month" }],
    });
    expect(text).toContain("EXPENSIVE");
    expect(text).toContain("aws_eks_cluster.main");
    expect(text).toContain("$73");
    expect(text).toContain("tf_destroy");
  });
});

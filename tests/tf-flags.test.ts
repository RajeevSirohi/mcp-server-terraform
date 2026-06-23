import { describe, it, expect } from "vitest";
import { assertSafeArgs, buildVarArgs, buildVarFileArgs } from "../src/security/tf-flags.js";

describe("assertSafeArgs", () => {
  it("allows normal plan args", () => {
    expect(() => assertSafeArgs(["plan", "-no-color", "-out", "plan.bin"])).not.toThrow();
  });

  it("blocks -chdir flag", () => {
    expect(() => assertSafeArgs(["-chdir=/tmp/evil", "apply"])).toThrow("not allowed");
  });

  it("blocks --chdir flag", () => {
    expect(() => assertSafeArgs(["--chdir=/tmp/evil", "apply"])).toThrow("not allowed");
  });

  it("blocks inline backend-config secret", () => {
    expect(() =>
      assertSafeArgs(["init", "-backend-config=access_key=AKIA123"])
    ).toThrow("Inline -backend-config secrets");
  });

  it("allows backend-config pointing to a file", () => {
    expect(() =>
      assertSafeArgs(["init", "-backend-config=backend.hcl"])
    ).not.toThrow();
  });

  it("allows backend-config pointing to a tfvars file", () => {
    expect(() =>
      assertSafeArgs(["init", "-backend-config=secrets.tfvars"])
    ).not.toThrow();
  });
});

describe("buildVarArgs", () => {
  it("returns empty array for undefined", () => {
    expect(buildVarArgs(undefined)).toEqual([]);
  });

  it("builds -var flags", () => {
    expect(buildVarArgs(["region=us-east-1", "env=prod"])).toEqual([
      "-var", "region=us-east-1",
      "-var", "env=prod",
    ]);
  });

  it("throws on invalid var format", () => {
    expect(() => buildVarArgs(["badvalue"])).toThrow("Invalid var format");
  });
});

describe("buildVarFileArgs", () => {
  it("returns empty array for undefined", () => {
    expect(buildVarFileArgs(undefined)).toEqual([]);
  });

  it("builds -var-file flag", () => {
    expect(buildVarFileArgs("prod.tfvars")).toEqual(["-var-file", "prod.tfvars"]);
  });
});

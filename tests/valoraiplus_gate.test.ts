import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SCENARIOS_PATH } from "@valoraiplus/data";
import {
  POLICY_RULES,
  evaluateCompliance,
  type RetrievedRule,
  type ScenarioFile,
  type VendorRow,
} from "@valoraiplus/core";

const file = JSON.parse(readFileSync(SCENARIOS_PATH, "utf8")) as ScenarioFile;
const rules: RetrievedRule[] = POLICY_RULES.map((rule) => ({ id: rule.id, text: rule.text, source: "policy_catalog" }));

function vendorFor(scenarioId: string): VendorRow {
  const scenario = file.scenarios.find((item) => item.scenarioId === scenarioId)!;
  const vendor = file.vendors.find((item) => item.id === scenario.vendorId)!;
  return { ...vendor, createdAt: "2026-01-01T00:00:00.000Z" };
}

describe("compliance gate", () => {
  it("auto-approves a manager-tier request when every control passes", () => {
    const scenario = file.scenarios.find((item) => item.scenarioId === "VAP-001")!;
    const result = evaluateCompliance({
      scenario,
      vendor: vendorFor(scenario.scenarioId),
      priorRequests: [],
      retrievedRules: rules,
      retrievedMemories: [],
    });
    expect(result.verdict).toBe("APPROVE");
    expect(result.requiredApprovalTier).toBe("manager");
  });

  it("rejects a restricted vendor under POL-2.1", () => {
    const scenario = file.scenarios.find((item) => item.scenarioId === "VAP-003")!;
    const result = evaluateCompliance({
      scenario,
      vendor: vendorFor(scenario.scenarioId),
      priorRequests: [],
      retrievedRules: rules,
      retrievedMemories: [],
    });
    expect(result.verdict).toBe("REJECT");
    expect(result.findings.find((finding) => finding.ruleId === "POL-2.1")?.status).toBe("fail");
  });

  it("escalates a CFO-tier request under POL-1.1", () => {
    const scenario = file.scenarios.find((item) => item.scenarioId === "VAP-004")!;
    const result = evaluateCompliance({
      scenario,
      vendor: vendorFor(scenario.scenarioId),
      priorRequests: [],
      retrievedRules: rules,
      retrievedMemories: [],
    });
    expect(result.verdict).toBe("ESCALATE");
    expect(result.requiredApprovalTier).toBe("cfo");
  });

  it("requires a precedent memory for a new service line under POL-3.2", () => {
    const scenario = file.scenarios.find((item) => item.scenarioId === "VAP-008")!;
    const withoutPrecedent = evaluateCompliance({
      scenario,
      vendor: vendorFor(scenario.scenarioId),
      priorRequests: [],
      retrievedRules: rules,
      retrievedMemories: [],
    });
    expect(withoutPrecedent.verdict).not.toBe("APPROVE");
    expect(withoutPrecedent.findings.find((finding) => finding.ruleId === "POL-3.2")?.status).toBe("warn");

    const withPrecedent = evaluateCompliance({
      scenario,
      vendor: vendorFor(scenario.scenarioId),
      priorRequests: [],
      retrievedRules: rules,
      retrievedMemories: [],
      precedentMemoryId: "mem_precedent_test",
    });
    expect(withPrecedent.verdict).toBe("APPROVE");
    expect(withPrecedent.precedentMemoryId).toBe("mem_precedent_test");
  });
});

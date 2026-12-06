import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SCENARIOS_PATH } from "@valoraiplus/data";
import {
  POLICY_RULES,
  buildFlowTelemetry,
  buildQueryPlan,
  compilePolicies,
  computeFlowVector,
  deriveFacts,
  evaluateCompliance,
  optimizePolicyQuery,
  pruneRedundantContext,
  solvePolicyConstraints,
  verifyCompiledGate,
  type AgentTurn,
  type ScenarioFile,
  type VendorRow,
} from "@valoraiplus/core";

const file = JSON.parse(readFileSync(SCENARIOS_PATH, "utf8")) as ScenarioFile;
const vap001 = file.scenarios.find((scenario) => scenario.scenarioId === "VAP-001")!;
const vendor: VendorRow = {
  ...file.vendors.find((item) => item.id === vap001.vendorId)!,
  createdAt: new Date().toISOString(),
};
const retrievedRules = POLICY_RULES.map((rule) => ({ ...rule, source: "policy_catalog" as const }));

describe("Navier–Stokes context flow", () => {
  it("measures velocity, pressure, and viscosity from real token counts", () => {
    const vector = computeFlowVector({
      agent: "intake",
      stage: "test",
      inputText: "vendor ledger row and request context",
      outputText: "structured context written to Meko",
      latencyMs: 50,
      retrievedItems: 4,
      prunedItems: 1,
      prunedTokens: 12,
    });
    expect(vector.contextVelocity).toBeGreaterThan(0);
    expect(vector.tokenPressure).toBeGreaterThan(0);
    expect(vector.tokenPressure).toBeLessThanOrEqual(1);
    expect(vector.retrievalViscosity).toBe(0.75);
    expect(vector.advectedTokens).toBe(vector.inputTokens + vector.outputTokens - 12);
  });

  it("removes exact duplicates without dropping distinct evidence", () => {
    const result = pruneRedundantContext([
      { id: "mem_1", text: "Vendor approved for analytics" },
      { id: "mem_1", text: "duplicate id" },
      { id: "mem_2", text: "vendor approved   for analytics" },
      { id: "mem_3", text: "Different evidence" },
    ]);
    expect(result.kept.map((item) => item.id)).toEqual(["mem_1", "mem_3"]);
    expect(result.removed).toHaveLength(2);
    expect(result.savedTokens).toBeGreaterThan(0);
  });

  it("aggregates per-turn vectors into one telemetry object", () => {
    const turn: AgentTurn = {
      agent: "intake",
      label: "test",
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      latencyMs: 20,
      inputSummary: "in",
      outputSummary: "out",
      reasoning: "reason",
      plan: [],
      contextTokens: 100,
      toolCalls: [],
      retrievedMemoryIds: [],
      retrievedRuleIds: [],
      dbRowIds: [],
      writtenMemoryIds: [],
      flow: computeFlowVector({
        agent: "intake",
        stage: "test",
        inputText: "context",
        outputText: "result",
        latencyMs: 20,
        retrievedItems: 2,
        prunedItems: 0,
        prunedTokens: 0,
      }),
    };
    const telemetry = buildFlowTelemetry([turn]);
    expect(telemetry.vectors).toHaveLength(1);
    expect(telemetry.averageVelocity).toBeGreaterThan(0);
    expect(telemetry.prunedTokens).toBe(0);
  });
});

describe("Millennium constraint solver", () => {
  it("agrees with a clean VAP-001 approval and reports a bounded risk index", () => {
    const gate = evaluateCompliance({
      scenario: vap001,
      vendor,
      priorRequests: [],
      retrievedRules,
      retrievedMemories: [],
      precedentMemoryId: null,
    });
    expect(gate.verdict).toBe("APPROVE");
    const facts = deriveFacts(vap001, vendor, gate.budget!, null);
    const solver = solvePolicyConstraints({
      scenario: vap001,
      vendor,
      budget: gate.budget!,
      findings: gate.findings,
      gateVerdict: gate.verdict,
      precedentMemoryId: null,
      memories: [],
    });
    expect(solver.consistent).toBe(true);
    expect(solver.constraints.length).toBeGreaterThanOrEqual(9);
    expect(solver.riskIndex).toBeGreaterThanOrEqual(0);
    expect(solver.riskIndex).toBeLessThanOrEqual(1);
    expect(facts.needsDpa).toBe(false);
  });

  it("flags an APPROVE that contradicts a restricted vendor", () => {
    const restricted = { ...vendor, restricted: true };
    const gate = evaluateCompliance({
      scenario: vap001,
      vendor: restricted,
      priorRequests: [],
      retrievedRules,
      retrievedMemories: [],
      precedentMemoryId: null,
    });
    expect(gate.verdict).toBe("REJECT");
    const solver = solvePolicyConstraints({
      scenario: vap001,
      vendor: restricted,
      budget: gate.budget!,
      findings: gate.findings,
      gateVerdict: "APPROVE",
      precedentMemoryId: null,
      memories: [],
    });
    expect(solver.consistent).toBe(false);
    expect(solver.contradictions.length).toBeGreaterThan(0);
  });

  it("is deterministic across repeated spectral scoring", () => {
    const gate = evaluateCompliance({
      scenario: vap001,
      vendor,
      priorRequests: [],
      retrievedRules,
      retrievedMemories: [],
      precedentMemoryId: null,
    });
    const input = {
      scenario: vap001,
      vendor,
      budget: gate.budget!,
      findings: gate.findings,
      gateVerdict: gate.verdict,
      precedentMemoryId: null,
      memories: [],
    };
    expect(solvePolicyConstraints(input).riskIndex).toBe(solvePolicyConstraints(input).riskIndex);
    expect(solvePolicyConstraints(input).spectralRadius).toBe(solvePolicyConstraints(input).spectralRadius);
  });
});

describe("ValorAiCoder++", () => {
  it("compiles every catalog rule into an assertion and re-checks the gate", () => {
    const policies = compilePolicies(retrievedRules);
    expect(policies.length).toBeGreaterThanOrEqual(9);
    expect(policies.every((policy) => policy.assertion.length > 0)).toBe(true);
    expect(new Set(policies.map((policy) => policy.ruleId)).size).toBe(policies.length);

    const gate = evaluateCompliance({
      scenario: vap001,
      vendor,
      priorRequests: [],
      retrievedRules,
      retrievedMemories: [],
      precedentMemoryId: null,
    });
    const facts = deriveFacts(vap001, vendor, gate.budget!, null);
    const check = verifyCompiledGate(policies, facts, gate.findings);
    expect(check.discrepancies).toEqual([]);
    expect(check.policyHash).toHaveLength(64);
  });

  it("builds an index-aware query plan and deduplicates retrieval terms", () => {
    const plan = buildQueryPlan({
      vendorId: vendor.id,
      category: vap001.category,
      createdAt: new Date().toISOString(),
      expectedRuleIds: vap001.expectedRuleIds,
    });
    expect(plan.join(" ")).toContain("requests_vendor_idx");
    expect(plan.join(" ")).toContain("decisions_vendor_idx");

    const optimized = optimizePolicyQuery("vendor risk vendor risk policy policy");
    expect(optimized.optimizedTerms).toBeLessThan(optimized.originalTerms);
    expect(optimized.savedPct).toBeGreaterThan(0);
  });
});

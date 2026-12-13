import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POLICIES_PATH, SCENARIOS_PATH } from "@valoraiplus/data";
import {
  ValorDb,
  ValorPipeline,
  createMekoClient,
  verifyTraceIntegrity,
  publicKeyFingerprint,
  publicKeyBase64,
  signingKeyFromSeed,
  type DecisionRecord,
  type IntegritySources,
  type MekoClient,
  type ScenarioFile,
} from "@valoraiplus/core";

const TEST_SEED = "integration-test-signing-seed-000000000000";
const trustedFingerprint = publicKeyFingerprint(publicKeyBase64(signingKeyFromSeed(TEST_SEED)));
const TEST_DB = process.env.TEST_DATABASE_URL || "postgresql://valor:valor@localhost:5432/valoraiplus_test";
const file = JSON.parse(readFileSync(SCENARIOS_PATH, "utf8")) as ScenarioFile;

describe("ValorAiAgent++ integration", () => {
  let db: ValorDb;
  let meko: MekoClient;
  let pipeline: ValorPipeline;
  const decisions: DecisionRecord[] = [];
  let failed: DecisionRecord;
  let resumed: DecisionRecord;

  beforeAll(async () => {
    db = new ValorDb({ connectionString: TEST_DB });
    await db.migrate();
    await db.reset();
    await db.upsertVendors(file.vendors);
    await db.insertRequests(file.scenarios);

    meko = createMekoClient({ baseUrl: "mock://test", apiKey: "", mock: true });
    pipeline = new ValorPipeline(db, meko, {
      signingSeed: TEST_SEED,
      model: "deterministic-test",
      intakeDatapackName: "valoraiplus_test_intake_dp",
      complianceDatapackName: "valoraiplus_test_compliance_dp",
    });

    const { compliance } = await pipeline.init();
    const conversation = await meko.createConversation({
      datapackId: compliance.id,
      agentId: "valoraiplus_system",
      title: "Integration test bootstrap",
    });
    const upload = await meko.uploadKnowledgeFile(compliance.id, POLICIES_PATH, conversation.id);
    await meko.waitForKnowledge(compliance.id, upload.documentKey);
  }, 120_000);

  afterAll(async () => {
    await db.close();
  });

  it("runs VAP-001..VAP-011 and matches every expected verdict", async () => {
    for (const scenario of file.scenarios.filter((item) => item.scenarioId !== "VAP-012")) {
      const decision = await pipeline.runScenario(scenario, { simulateFailure: false });
      decisions.push(decision);
      expect(decision.verdict, scenario.scenarioId).toBe(scenario.expectedVerdict);
      expect(decision.status, scenario.scenarioId).toBe("completed");
      expect(decision.flow?.vectors.length, scenario.scenarioId).toBe(3);
      expect(decision.gate.solver?.consistent, scenario.scenarioId).toBe(true);
      expect(decision.gate.riskIndex, scenario.scenarioId).toBeGreaterThanOrEqual(0);
      expect(decision.gate.riskIndex, scenario.scenarioId).toBeLessThanOrEqual(1);
      expect(decision.coder?.compiledPolicies, scenario.scenarioId).toBeGreaterThanOrEqual(9);
      expect(decision.coder?.discrepancies, scenario.scenarioId).toEqual([]);
    }
    expect(decisions).toHaveLength(11);
  });

  it("resolves the VAP-001 precedent by memory ID for VAP-008", () => {
    const vap008 = decisions.find((decision) => decision.scenarioId === "VAP-008");
    expect(vap008?.verdict).toBe("APPROVE");
    expect(vap008?.gate.precedentMemoryId).toBeTruthy();
    expect(vap008?.citedRuleIds).toContain("POL-4.2");
    expect(vap008?.gate.precedentScenarioId).toBe("VAP-001");
  });

  it("pauses VAP-012 at Agent 2 and resumes without repeating Agent 1", async () => {
    const scenario = file.scenarios.find((item) => item.scenarioId === "VAP-012")!;
    failed = await pipeline.runScenario(scenario, { simulateFailure: true });
    expect(failed.status).toBe("failed");
    expect(failed.failure?.agent).toBe("compliance");
    expect(failed.failure?.checkpointStep).toBe("agent1_complete");

    const checkpoint = await db.loadCheckpoint("wf_VAP-012");
    expect(checkpoint?.status).toBe("failed");
    expect(checkpoint?.checkpoint.conversationIds).toHaveLength(3);

    resumed = await pipeline.resumeScenario("dec_VAP-012");
    expect(resumed.status).toBe("resumed");
    expect(resumed.verdict).toBe(scenario.expectedVerdict);
    expect(resumed.resumedFrom).toBe("wf_VAP-012");
    expect(resumed.previousRoot).toBe(failed.merkleRoot);
    expect(resumed.turns[0]?.startedAt).toBe(failed.turns[0]?.startedAt);
    expect(resumed.coder?.selfHealing?.status).toBe("patched-and-resumed");
    expect(resumed.coder?.selfHealing?.patchMemoryId).toBeTruthy();
    expect(resumed.turns[1]?.toolCalls.some((event) => event.kind === "coder_self_heal")).toBe(true);
    decisions.push(resumed);
  });

  it("verifies all twelve traces against Meko and PostgreSQL", async () => {
    const sources: IntegritySources = {
      getLeaves: (id) => db.getLeaves(id),
      getManifest: (id) => db.getManifest(id),
      getMekoConversation: (conversationId, datapackId) => meko.getConversation(datapackId, conversationId),
      getConversationDatapack: (id) => db.getDecisionDatapack(id),
    };
    for (const decision of decisions) {
      const result = await verifyTraceIntegrity(decision.id, sources, { mode: "mock", trustedFingerprint });
      expect(result.verified, decision.id).toBe(true);
      expect(result.root.matches, decision.id).toBe(true);
      expect(result.meko.status, decision.id).toBe("verified");
      expect(result.signature.valid, decision.id).toBe(true);
      expect(result.signature.trusted, decision.id).toBe(true);
    }
    expect(decisions).toHaveLength(12);
  });

  it("detects a simulated tamper without altering the stored trace", async () => {
    const sources: IntegritySources = {
      getLeaves: (id) => db.getLeaves(id),
      getManifest: (id) => db.getManifest(id),
      getMekoConversation: (conversationId, datapackId) => meko.getConversation(datapackId, conversationId),
      getConversationDatapack: (id) => db.getDecisionDatapack(id),
    };
    const result = await verifyTraceIntegrity("dec_VAP-001", sources, { tamper: true, mode: "mock", trustedFingerprint });
    expect(result.verified).toBe(false);
    expect(result.tamper).toBe(true);
    expect(result.root.matches).toBe(false);
    expect(result.tamperedLeaf?.proofValidAgainstStoredRoot).toBe(false);

    const clean = await verifyTraceIntegrity("dec_VAP-001", sources, { mode: "mock", trustedFingerprint });
    expect(clean.verified).toBe(true);
  });
});

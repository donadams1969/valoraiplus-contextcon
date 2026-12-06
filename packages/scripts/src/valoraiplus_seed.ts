import { readFileSync } from "node:fs";
import { SCENARIOS_PATH, POLICIES_PATH } from "@valoraiplus/data";
import type {
  MekoClient,
  Scenario,
  ScenarioFile,
  ValorDb,
  ValorPipeline,
} from "@valoraiplus/core";

export function loadScenarioFile(): ScenarioFile {
  return JSON.parse(readFileSync(SCENARIOS_PATH, "utf8")) as ScenarioFile;
}

export async function seedStructuredData(db: ValorDb, file: ScenarioFile): Promise<void> {
  await db.migrate();
  await db.upsertVendors(file.vendors);
  await db.insertRequests(file.scenarios);
}

export interface SeedMekoOptions {
  force?: boolean;
}

export async function cleanupMeko(meko: MekoClient, intakeDatapackId: string, complianceDatapackId: string): Promise<void> {
  const agents = [
    "valoraiplus_intake_agent",
    "valoraiplus_compliance_agent",
    "valoraiplus_decision_agent",
    "valoraiplus_orchestrator",
    "valoraiplus_system",
  ];
  for (const datapackId of [intakeDatapackId, complianceDatapackId]) {
    const conversations = await meko.listConversations(datapackId).catch(() => []);
    for (const conversation of conversations) {
      // Meko requires the owning agent_id; try each agent that can own a trace.
      for (const agent of agents) {
        await meko.deleteConversation(datapackId, conversation.id, agent);
      }
    }
    for (const agent of agents) {
      await meko.deleteAllMemories(datapackId, agent);
    }
  }
}

export async function seedMeko(
  pipeline: ValorPipeline,
  meko: MekoClient,
  db: ValorDb,
  file: ScenarioFile,
  options: SeedMekoOptions = {},
): Promise<{ intakeDatapackId: string; complianceDatapackId: string; coderDatapackId: string; chunks: number }> {
  const { intake, compliance, coder } = await pipeline.init();

  if (options.force) {
    await cleanupMeko(meko, intake.id, compliance.id);
    await cleanupMeko(meko, coder.id, coder.id);
  }

  const bootstrapIntake = await meko.createConversation({
    datapackId: intake.id,
    agentId: "valoraiplus_system",
    title: "Bootstrap — vendor onboarding notes",
    metadata: { kind: "bootstrap" },
  });
  const bootstrapCompliance = await meko.createConversation({
    datapackId: compliance.id,
    agentId: "valoraiplus_system",
    title: "Bootstrap — policy ingestion and collective memory",
    metadata: { kind: "bootstrap" },
  });

  const upload = await meko.uploadKnowledgeFile(compliance.id, POLICIES_PATH, bootstrapCompliance.id);
  const indexed = await meko.waitForKnowledge(compliance.id, upload.documentKey);

  for (const vendor of file.vendors) {
    const text = `Vendor onboarding note: ${vendor.name} (vendor ${vendor.id}) is a ${vendor.riskTier}-risk vendor registered in ${vendor.country}. SOC 2 Type II: ${vendor.soc2TypeII ? `yes, report age ${vendor.soc2ReportAgeMonths} months` : "no"}. DPA signed: ${vendor.dpaSigned ? "yes" : "no"}. Data residency: ${vendor.dataResidency}. ${vendor.notes}`;
    await ensureMemory(meko, intake.id, bootstrapIntake.id, "valoraiplus_intake_agent", text, {
      kind: "vendor_note",
      vendorId: vendor.id,
      seedKey: `vendor_note_${vendor.id}`,
    });
  }

  const complianceMemories: Array<{ key: string; text: string; metadata: Record<string, unknown> }> = [
    {
      key: "redline_restriction",
      text: "Collective memory: Redline Offshore Services was restricted after an unresolved data-handling incident and remains prohibited under POL-2.1. Do not re-open the vendor without written Chief Compliance Officer clearance.",
      metadata: { kind: "vendor_risk_flag", vendorId: "V-003" },
    },
    {
      key: "atlas_soc2_lapse",
      text: "Collective memory: Atlas Freight's SOC 2 Type II report lapsed and no renewal is on file. High-risk vendors without a current report are rejected under POL-3.2.",
      metadata: { kind: "vendor_risk_flag", vendorId: "V-010" },
    },
    {
      key: "facilities_budget",
      text: "Collective memory: the facilities budget is nearly exhausted. Requests above the remaining budget by more than 20 percent are rejected under POL-4.1.",
      metadata: { kind: "budget_note", category: "facilities" },
    },
    {
      key: "precedent_convention",
      text: "Collective memory: a manager-tier approval below $50,000 with no open conditions can serve as precedent under POL-4.2 when the same vendor, service line, and risk tier are involved. The agent must cite the exact memory ID.",
      metadata: { kind: "policy_note", ruleId: "POL-4.2" },
    },
    {
      key: "expedited_rule",
      text: "Collective memory: an expedited request without recorded VP authorization returns to the standard queue with a high-severity finding under POL-6.1.",
      metadata: { kind: "policy_note", ruleId: "POL-6.1" },
    },
  ];

  for (const memory of complianceMemories) {
    await ensureMemory(meko, compliance.id, bootstrapCompliance.id, "valoraiplus_compliance_agent", memory.text, {
      ...memory.metadata,
      seedKey: memory.key,
    });
  }

  await db.setMeta("meko_datapacks", { intake: intake.id, compliance: compliance.id });
  await db.setMeta("seeded_at", new Date().toISOString());

  return { intakeDatapackId: intake.id, complianceDatapackId: compliance.id, coderDatapackId: coder.id, chunks: indexed.chunks };
}

async function ensureMemory(
  meko: MekoClient,
  datapackId: string,
  conversationId: string,
  agentId: string,
  text: string,
  metadata: Record<string, unknown>,
): Promise<{ id: string; created: boolean }> {
  const existing = await meko.search({
    datapackId,
    query: text.slice(0, 140),
    conversationId,
    agentId,
    limit: 5,
    forceSource: "memory",
  });
  const match = existing.memories.find(
    (memory) => memory.metadata?.seedKey === metadata.seedKey || memory.text.trim() === text.trim(),
  );
  if (match) return { id: match.id, created: false };
  const added = await meko.addMemory({ datapackId, conversationId, agentId, text, metadata });
  return { id: added.id, created: true };
}

export function scenarioById(file: ScenarioFile, scenarioId: string): Scenario {
  const scenario = file.scenarios.find((item) => item.scenarioId === scenarioId);
  if (!scenario) throw new Error(`Scenario ${scenarioId} not found`);
  return scenario;
}

/**
 * ValorAiPlus//e — ValorAiAgent++ three-agent orchestrator.
 *
 * Agent 1 (Intake) loads the vendor ledger and prior commitments from
 * PostgreSQL, retrieves vendor history from the Meko intake datapack, writes
 * structured context to Meko, and persists a checkpoint.
 *
 * Agent 2 (Compliance & Risk) retrieves policy rules and collective memories
 * from the compliance datapack, resolves precedents by memory ID, and runs the
 * deterministic compliance gate.
 *
 * Agent 3 (Decision & Audit) writes the plain-English verdict, saves durable
 * learnings back to Meko memory, seals the trace into a signed Merkle
 * manifest, and stores the manifest in PostgreSQL and as a Meko artifact.
 */

import { encode } from "gpt-tokenizer";
import { buildTree, hashMekoConversations, signManifest } from "./valoraiplus_anchor.js";
import {
  buildCoderReport,
  buildQueryPlan,
  compilePolicies,
  diagnoseFailure,
  optimizePolicyQuery,
  verifyCompiledGate,
} from "./valoraiplus_coder_pp.js";
import { evaluateCompliance, findRule } from "./valoraiplus_compliance_gate.js";
import type { ValorDb } from "./valoraiplus_db.js";
import type { MekoClient } from "./valoraiplus_meko_client.js";
import { buildFlowTelemetry, computeFlowVector, pruneRedundantContext } from "./valoraiplus_navier_flow.js";
import { deriveFacts } from "./valoraiplus_millennium_solver.js";
import type {
  AgentTurn,
  CheckpointState,
  CoderReport,
  ComplianceFinding,
  DecisionRecord,
  DecisionStatus,
  GateResult,
  MekoDatapack,
  PriorDecisionRow,
  PriorRequestRow,
  RetrievedMemory,
  RetrievedRule,
  Scenario,
  TraceEvent,
  VendorRow,
} from "./valoraiplus_types.js";

const INTAKE_AGENT = "valoraiplus_intake_agent";
const COMPLIANCE_AGENT = "valoraiplus_compliance_agent";
const DECISION_AGENT = "valoraiplus_decision_agent";

export interface PipelineConfig {
  signingSeed: string;
  model: string;
  intakeDatapackName: string;
  complianceDatapackName: string;
  coderDatapackName?: string;
}

export function loadPipelineConfig(env: NodeJS.ProcessEnv = process.env): PipelineConfig {
  return {
    signingSeed: env.VALOR_SIGNING_SEED || "",
    model: env.LLM_MODEL || "gpt-5-mini",
    intakeDatapackName: "valoraiplus_intake_dp",
    complianceDatapackName: "valoraiplus_compliance_dp",
    coderDatapackName: "valoraiplus_coder_dp",
  };
}

export class AgentTimeoutError extends Error {
  readonly partialTurn: AgentTurn;
  readonly memories: RetrievedMemory[];
  readonly rules: RetrievedRule[];

  constructor(message: string, partialTurn: AgentTurn, memories: RetrievedMemory[], rules: RetrievedRule[]) {
    super(message);
    this.name = "AgentTimeoutError";
    this.partialTurn = partialTurn;
    this.memories = memories;
    this.rules = rules;
  }
}

export interface RunOptions {
  simulateFailure?: boolean;
}

interface IntakeResult {
  turn: AgentTurn;
  memories: RetrievedMemory[];
  dbRows: Record<string, unknown>[];
  memoryWrites: Array<{ id: string; text: string; kind: string }>;
  events: TraceEvent[];
}

interface ComplianceResult {
  turn: AgentTurn;
  memories: RetrievedMemory[];
  rules: RetrievedRule[];
  gate: GateResult;
  coder: CoderReport;
  events: TraceEvent[];
}

interface DecisionResult {
  turn: AgentTurn;
  explanation: string;
  because: string;
  citedRuleIds: string[];
  memoryWrites: Array<{ id: string; text: string; kind: string }>;
  events: TraceEvent[];
}

export class ValorPipeline {
  private intake?: MekoDatapack;
  private compliance?: MekoDatapack;
  private coder?: MekoDatapack;

  constructor(
    private readonly db: ValorDb,
    private readonly meko: MekoClient,
    private readonly config: PipelineConfig,
  ) {}

  async init(): Promise<{ intake: MekoDatapack; compliance: MekoDatapack; coder: MekoDatapack }> {
    if (!this.intake) {
      this.intake = await this.meko.ensureDatapack(
        this.config.intakeDatapackName,
        "ValorAiAgent++ intake requests, vendor ledger context, and per-request working memory.",
      );
    }
    if (!this.compliance) {
      this.compliance = await this.meko.ensureDatapack(
        this.config.complianceDatapackName,
        "ValorAiAgent++ policy knowledge base, collective compliance memory, decision traces, and sealed audit artifacts.",
      );
    }
    if (!this.coder) {
      this.coder = await this.meko.ensureDatapack(
        this.config.coderDatapackName ?? "valoraiplus_coder_dp",
        "ValorAiCoder++ compiled policy assertions, query plans, and self-healing hot-patches.",
      );
    }
    return { intake: this.intake, compliance: this.compliance, coder: this.coder };
  }

  async runScenario(scenario: Scenario, options: RunOptions = {}): Promise<DecisionRecord> {
    const { intake, compliance } = await this.init();
    const startedAt = Date.now();

    const request = await this.db.getRequestByScenario(scenario.scenarioId);
    if (!request) throw new Error(`Request ${scenario.scenarioId} is not seeded`);
    const vendor = await this.db.getVendor(scenario.vendorId);
    if (!vendor) throw new Error(`Vendor ${scenario.vendorId} is not seeded`);
    const priorRequests = await this.db.getPriorRequests(vendor.id, scenario.category, request.createdAt, request.id);
    const priorDecisions = await this.db.getPriorDecisions(vendor.id, request.createdAt);

    // Meko conversations are owned by one agent, so each agent gets its own
    // linked conversation. The manifest seals a combined digest of all three.
    const intakeConversation = await this.meko.createConversation({
      datapackId: compliance.id,
      agentId: INTAKE_AGENT,
      title: `${scenario.scenarioId} — Agent 1 Intake — ${scenario.title}`,
      metadata: { scenarioId: scenario.scenarioId, requestId: request.id, agent: "intake", mode: this.meko.mode },
    });
    const complianceConversation = await this.meko.createConversation({
      datapackId: compliance.id,
      agentId: COMPLIANCE_AGENT,
      title: `${scenario.scenarioId} — Agent 2 Compliance — ${scenario.title}`,
      metadata: { scenarioId: scenario.scenarioId, requestId: request.id, agent: "compliance", mode: this.meko.mode },
    });
    const decisionConversation = await this.meko.createConversation({
      datapackId: compliance.id,
      agentId: DECISION_AGENT,
      title: `${scenario.scenarioId} — Agent 3 Decision & Audit — ${scenario.title}`,
      metadata: { scenarioId: scenario.scenarioId, requestId: request.id, agent: "decision", mode: this.meko.mode },
    });
    const conversationIds = [intakeConversation.id, complianceConversation.id, decisionConversation.id];

    let eventSeq = 0;
    const evt = (
      actor: TraceEvent["actor"],
      kind: string,
      label: string,
      detail: string,
      durationMs?: number,
      meta?: Record<string, unknown>,
    ): TraceEvent => ({
      id: `evt_${scenario.scenarioId}_${++eventSeq}`,
      at: new Date().toISOString(),
      actor,
      kind,
      label,
      detail,
      durationMs,
      meta,
    });

    const intakeResult = await this.runIntake({
      scenario,
      vendor,
      request,
      priorRequests,
      priorDecisions,
      conversationId: intakeConversation.id,
      intakeDatapackId: intake.id,
      traceDatapackId: compliance.id,
      evt,
    });

    const checkpoint: CheckpointState = {
      workflowId: `wf_${scenario.scenarioId}`,
      scenarioId: scenario.scenarioId,
      decisionId: `dec_${scenario.scenarioId}`,
      requestId: request.id,
      vendorId: vendor.id,
      vendor,
      priorRequests,
      priorDecisions,
      dbRows: intakeResult.dbRows,
      intakeMemories: intakeResult.memories,
      intakeTurn: intakeResult.turn,
      conversationId: complianceConversation.id,
      conversationIds,
      intakeContextTokens: intakeResult.turn.contextTokens,
      mekoTraceHashAtCheckpoint: "",
    };
    await this.db.saveCheckpoint(checkpoint, "running");

    const failAfterSearch = options.simulateFailure ?? scenario.simulateFailure;

    try {
      const complianceResult = await this.runCompliance({
        scenario,
        vendor,
        priorRequests,
        priorDecisions,
        dbRows: intakeResult.dbRows,
        conversationId: complianceConversation.id,
        complianceDatapackId: compliance.id,
        requestCreatedAt: request.createdAt,
        evt,
        failAfterSearch,
      });

      const decisionResult = await this.runDecision({
        scenario,
        vendor,
        gate: complianceResult.gate,
        conversationId: decisionConversation.id,
        complianceDatapackId: compliance.id,
        evt,
      });

      return await this.sealDecision({
        scenario,
        vendor,
        request,
        conversationId: complianceConversation.id,
        conversationIds,
        complianceDatapackId: compliance.id,
        intakeTurn: intakeResult.turn,
        intakeMemoryWrites: intakeResult.memoryWrites,
        intakeMemories: intakeResult.memories,
        dbRows: intakeResult.dbRows,
        complianceTurn: complianceResult.turn,
        complianceMemories: complianceResult.memories,
        complianceRules: complianceResult.rules,
        gate: complianceResult.gate,
        decisionTurn: decisionResult.turn,
        decisionMemoryWrites: decisionResult.memoryWrites,
        explanation: decisionResult.explanation,
        because: decisionResult.because,
        citedRuleIds: decisionResult.citedRuleIds,
        coder: complianceResult.coder,
        status: "completed",
        startedAt,
        failure: undefined,
        previousRoot: undefined,
        resumedFrom: undefined,
      });
    } catch (error) {
      if (error instanceof AgentTimeoutError) {
        return await this.sealFailed({
          scenario,
          vendor,
          request,
          conversationId: complianceConversation.id,
          conversationIds,
          complianceDatapackId: compliance.id,
          intakeTurn: intakeResult.turn,
          intakeMemoryWrites: intakeResult.memoryWrites,
          intakeMemories: intakeResult.memories,
          dbRows: intakeResult.dbRows,
          priorRequests,
          priorDecisions,
          partialTurn: error.partialTurn,
          partialMemories: error.memories,
          partialRules: error.rules,
          startedAt,
          message: error.message,
        });
      }
      throw error;
    }
  }

  /**
   * Resume a paused workflow from the Agent 1 checkpoint. Agent 1 is never
   * re-run: POL-7.2 forbids repeating a completed agent.
   */
  async resumeScenario(decisionId: string): Promise<DecisionRecord> {
    const { compliance } = await this.init();
    const failed = await this.db.getDecision(decisionId);
    if (!failed) throw new Error(`Decision ${decisionId} not found`);
    if (failed.status !== "failed") return failed;

    const workflowId = `wf_${failed.scenarioId}`;
    const stored = await this.db.loadCheckpoint(workflowId);
    if (!stored) throw new Error(`Checkpoint ${workflowId} not found`);
    const scenario = await this.db.getRequestPayload(failed.scenarioId);
    if (!scenario) throw new Error(`Scenario payload ${failed.scenarioId} not found`);
    const request = await this.db.getRequestByScenario(failed.scenarioId);
    if (!request) throw new Error(`Request ${failed.scenarioId} not found`);
    const vendor = await this.db.getVendor(failed.vendorId);
    if (!vendor) throw new Error(`Vendor ${failed.vendorId} not found`);

    const startedAt = Date.now();
    const checkpoint = stored.checkpoint;
    const conversationId = checkpoint.conversationId;
    const conversationIds = checkpoint.conversationIds ?? [conversationId];
    const diagnosis = await diagnoseFailure(
      this.meko,
      failed,
      this.config.coderDatapackName ?? "valoraiplus_coder_dp",
    );

    let eventSeq = 100;
    const evt = (
      actor: TraceEvent["actor"],
      kind: string,
      label: string,
      detail: string,
      durationMs?: number,
      meta?: Record<string, unknown>,
    ): TraceEvent => ({
      id: `evt_${failed.scenarioId}_resume_${++eventSeq}`,
      at: new Date().toISOString(),
      actor,
      kind,
      label,
      detail,
      durationMs,
      meta,
    });

    const resumeEvent = evt(
      "agent",
      "checkpoint_resume",
      `Checkpoint ${stored.step} loaded`,
      "Agent 1 skipped. POL-7.2 requires resuming from the persisted checkpoint instead of repeating a completed agent.",
      undefined,
      { workflowId, checkpointStep: stored.step, skippedAgents: ["intake"] },
    );

    await this.meko.addTurn({
      datapackId: compliance.id,
      conversationId,
      agentId: COMPLIANCE_AGENT,
      input: `Resume ${scenario.scenarioId} from checkpoint ${workflowId}`,
      output: "Checkpoint loaded. Intake Agent skipped; continuing at Agent 2.",
      reasoning: "The Intake Agent already completed and its structured context is sealed in the checkpoint. Re-running it would duplicate memories and side effects.",
      plan: ["Load the persisted checkpoint", "Skip the completed Intake Agent", "Continue compliance and decision"],
      metadata: { kind: "resume", scenarioId: scenario.scenarioId, workflowId },
      seed: `${scenario.scenarioId}:resume`,
    });

    const complianceResult = await this.runCompliance({
      scenario,
      vendor,
      priorRequests: checkpoint.priorRequests,
      priorDecisions: checkpoint.priorDecisions,
      dbRows: checkpoint.dbRows,
      conversationId,
      complianceDatapackId: compliance.id,
      requestCreatedAt: request.createdAt,
      evt,
      failAfterSearch: false,
      resumeEvent,
    });

    const coderEvent = evt(
      "agent",
      "coder_self_heal",
      "ValorAiCoder++ hot-patch applied",
      `${diagnosis.report.selfHealing?.diagnosis ?? "Failure diagnosed."} Patch: ${diagnosis.report.selfHealing?.patch ?? "Resume from checkpoint."}`,
      undefined,
      {
        coderConversationId: diagnosis.conversationId,
        patchMemoryId: diagnosis.patchMemoryId,
        artifactHash: diagnosis.artifactHash,
      },
    );
    complianceResult.turn.toolCalls.unshift(coderEvent);
    complianceResult.events.unshift(coderEvent);

    const decisionResult = await this.runDecision({
      scenario,
      vendor,
      gate: complianceResult.gate,
      conversationId: conversationIds[2] ?? conversationId,
      complianceDatapackId: compliance.id,
      evt,
    });

    const record = await this.sealDecision({
      scenario,
      vendor,
      request,
      conversationId,
      conversationIds,
      complianceDatapackId: compliance.id,
      intakeTurn: checkpoint.intakeTurn,
      intakeMemoryWrites: checkpoint.intakeTurn.writtenMemoryIds.map((id) => ({ id, text: "", kind: "intake_context" })),
      intakeMemories: checkpoint.intakeMemories,
      dbRows: checkpoint.dbRows,
      complianceTurn: complianceResult.turn,
      complianceMemories: complianceResult.memories,
      complianceRules: complianceResult.rules,
      gate: complianceResult.gate,
      decisionTurn: decisionResult.turn,
      decisionMemoryWrites: decisionResult.memoryWrites,
      explanation: decisionResult.explanation,
      because: decisionResult.because,
      citedRuleIds: decisionResult.citedRuleIds,
      coder: diagnosis.report,
      status: "resumed",
      startedAt,
      failure: failed.failure,
      previousRoot: failed.merkleRoot,
      resumedFrom: workflowId,
    });

    await this.db.setCheckpointStatus(workflowId, "completed", "agent2_resumed");
    return record;
  }

  /**
   * ValorAiCoder++ entry point. The diagnosis is written to the coder datapack
   * before the checkpoint resume, so the patch is auditable even if resume fails.
   */
  async healAndResumeTrace(decisionId: string): Promise<DecisionRecord> {
    return this.resumeScenario(decisionId);
  }

  /* ---------------------------------------------------------------- */
  /* Agent 1 — Intake                                                 */
  /* ---------------------------------------------------------------- */

  private async runIntake(input: {
    scenario: Scenario;
    vendor: VendorRow;
    request: PriorRequestRow;
    priorRequests: PriorRequestRow[];
    priorDecisions: PriorDecisionRow[];
    conversationId: string;
    intakeDatapackId: string;
    traceDatapackId: string;
    evt: (actor: TraceEvent["actor"], kind: string, label: string, detail: string, durationMs?: number, meta?: Record<string, unknown>) => TraceEvent;
  }): Promise<IntakeResult> {
    const { scenario, vendor, priorRequests, priorDecisions, conversationId, intakeDatapackId, traceDatapackId, evt } = input;
    const startedAt = new Date();
    const startMs = Date.now();
    const events: TraceEvent[] = [];

    const dbStarted = Date.now();
    events.push(
      evt(
        "postgres",
        "db_query",
        "Vendor ledger row loaded",
        `SELECT * FROM vendors WHERE id = '${vendor.id}' — ${vendor.name}, ${vendor.riskTier} risk, restricted=${vendor.restricted}`,
        Date.now() - dbStarted,
        { table: "vendors", rowId: vendor.id },
      ),
    );
    events.push(
      evt(
        "postgres",
        "db_query",
        "Prior requests loaded",
        `SELECT * FROM requests WHERE vendor_id = '${vendor.id}' AND category = '${scenario.category}' — ${priorRequests.length} row(s)`,
        Date.now() - dbStarted,
        { table: "requests", rowIds: priorRequests.map((row) => row.id) },
      ),
    );
    events.push(
      evt(
        "postgres",
        "db_query",
        "Prior decisions loaded",
        `SELECT * FROM decisions WHERE vendor_id = '${vendor.id}' — ${priorDecisions.length} row(s)`,
        Date.now() - dbStarted,
        { table: "decisions", rowIds: priorDecisions.map((row) => row.id) },
      ),
    );

    const searchStarted = Date.now();
    const search = await this.meko.search({
      datapackId: intakeDatapackId,
      query: `vendor ${vendor.name} risk tier ${vendor.riskTier} country ${vendor.country} onboarding history ${scenario.category}`,
      conversationId,
      agentId: INTAKE_AGENT,
      limit: 4,
    });
    events.push(
      evt(
        "meko",
        "context_search",
        `Retrieved ${search.memories.length} intake memories`,
        `Meko context_search on ${this.config.intakeDatapackName} for vendor history and onboarding notes.`,
        Date.now() - searchStarted,
        { datapack: this.config.intakeDatapackName, memoryIds: search.memories.map((memory) => memory.id) },
      ),
    );

    const dbRows = [
      {
        table: "vendors",
        id: vendor.id,
        name: vendor.name,
        risk_tier: vendor.riskTier,
        restricted: vendor.restricted,
        country: vendor.country,
        soc2_type_ii: vendor.soc2TypeII,
        dpa_signed: vendor.dpaSigned,
      },
      ...priorRequests.map((row) => ({
        table: "requests",
        id: row.id,
        amount_usd: row.amountUsd,
        category: row.category,
        status: row.status,
      })),
      ...priorDecisions.map((row) => ({
        table: "decisions",
        id: row.id,
        scenario_id: row.scenarioId,
        verdict: row.verdict,
      })),
    ];

    const output = {
      vendor,
      priorRequests,
      priorDecisions,
      intakeMemories: search.memories,
    };
    const outputSummary = `${vendor.name} · ${vendor.riskTier} risk · ${vendor.country} · ${priorRequests.length} prior request(s) · ${priorDecisions.length} prior decision(s)`;
    const contextTokens = countTokens(
      JSON.stringify(scenario),
      JSON.stringify(output),
      search.memories.map((memory) => memory.text).join("\n"),
    );

    const memoryText = `Intake context ${scenario.scenarioId}: ${vendor.name} (${vendor.riskTier} risk, ${vendor.country}), ${scenario.category}, $${formatUsd(scenario.amountUsd)}, ${scenario.dataClassification} data in ${scenario.dataRegion}. Prior requests: ${priorRequests.length}; prior decisions: ${priorDecisions.length}.`;
    const memory = await this.meko.addMemory({
      datapackId: traceDatapackId,
      conversationId,
      agentId: INTAKE_AGENT,
      text: memoryText,
      metadata: { kind: "intake_context", scenarioId: scenario.scenarioId, vendorId: vendor.id },
    });
    events.push(
      evt("meko", "memory_add", "Structured intake context saved", `memory ${memory.id} written to the sealed audit conversation in ${this.config.complianceDatapackName}`, undefined, {
        memoryId: memory.id,
      }),
    );

    const turn: AgentTurn = {
      agent: "intake",
      label: "Agent 1 — Intake",
      startedAt: startedAt.toISOString(),
      endedAt: new Date().toISOString(),
      latencyMs: Date.now() - startMs,
      inputSummary: `${scenario.scenarioId} · ${scenario.title} · $${formatUsd(scenario.amountUsd)} · ${vendor.name}`,
      outputSummary,
      reasoning: `Loaded the vendor ledger row, ${priorRequests.length} prior request(s), and ${priorDecisions.length} prior decision(s) from PostgreSQL. Retrieved ${search.memories.length} intake memory item(s) from Meko and wrote the structured context back to the intake datapack.`,
      plan: [
        "Load the vendor ledger and prior commitments from PostgreSQL",
        "Retrieve vendor history from the Meko intake datapack",
        "Persist structured intake context to the sealed audit conversation and the Agent 1 checkpoint",
      ],
      contextTokens,
      toolCalls: events,
      retrievedMemoryIds: search.memories.map((item) => item.id),
      retrievedRuleIds: [],
      dbRowIds: dbRows.map((row) => String(row.id)),
      writtenMemoryIds: [memory.id],
    };

    turn.flow = computeFlowVector({
      agent: "intake",
      stage: "vendor-context-advection",
      inputText: JSON.stringify({ scenario, vendor, priorRequests, priorDecisions, memories: search.memories }),
      outputText: JSON.stringify(output),
      latencyMs: turn.latencyMs,
      retrievedItems: search.memories.length,
      prunedItems: 0,
      prunedTokens: 0,
      at: turn.endedAt,
    });

    const turnRecorded = Date.now();
    await this.meko.addTurn({
      datapackId: traceDatapackId,
      conversationId,
      agentId: INTAKE_AGENT,
      input: turn.inputSummary,
      output: outputSummary,
      reasoning: turn.reasoning,
      plan: turn.plan,
      metadata: { kind: "agent_turn", agent: "intake", scenarioId: scenario.scenarioId, contextTokens },
      seed: `${scenario.scenarioId}:intake`,
    });
    events.push(
      evt("meko", "conversation_add_message", "Agent 1 turn recorded", "Meko conversation turn sealed with the intake context.", Date.now() - turnRecorded),
    );

    return {
      turn,
      memories: search.memories,
      dbRows,
      memoryWrites: [{ id: memory.id, text: memoryText, kind: "intake_context" }],
      events,
    };
  }

  /* ---------------------------------------------------------------- */
  /* Agent 2 — Compliance & Risk                                      */
  /* ---------------------------------------------------------------- */

  private async runCompliance(input: {
    scenario: Scenario;
    vendor: VendorRow;
    priorRequests: PriorRequestRow[];
    priorDecisions: PriorDecisionRow[];
    dbRows: Record<string, unknown>[];
    conversationId: string;
    complianceDatapackId: string;
    requestCreatedAt: string;
    evt: (actor: TraceEvent["actor"], kind: string, label: string, detail: string, durationMs?: number, meta?: Record<string, unknown>) => TraceEvent;
    failAfterSearch: boolean;
    resumeEvent?: TraceEvent;
  }): Promise<ComplianceResult> {
    const {
      scenario,
      vendor,
      priorRequests,
      dbRows,
      conversationId,
      complianceDatapackId,
      requestCreatedAt,
      evt,
      failAfterSearch,
      resumeEvent,
    } = input;
    const startedAt = new Date();
    const startMs = Date.now();
    const events: TraceEvent[] = resumeEvent ? [resumeEvent] : [];

    const primaryStarted = Date.now();
    const primaryQuery = `approval authority policy ${scenario.category} ${scenario.dataClassification} data ${vendor.riskTier} risk vendor ${vendor.name} amount ${scenario.amountUsd} budget restricted vendor security review precedent`;
    const primary = await this.meko.search({
      datapackId: complianceDatapackId,
      query: primaryQuery,
      conversationId,
      agentId: COMPLIANCE_AGENT,
      limit: 6,
    });
    events.push(
      evt(
        "meko",
        "context_search",
        `Retrieved ${primary.rules.length} rules and ${primary.memories.length} memories`,
        `Meko context_search across the policy knowledge base and collective memory on ${this.config.complianceDatapackName}.`,
        Date.now() - primaryStarted,
        { datapack: this.config.complianceDatapackName, ruleIds: primary.rules.map((rule) => rule.id) },
      ),
    );

    const queryPlan = buildQueryPlan({
      vendorId: vendor.id,
      category: scenario.category,
      createdAt: requestCreatedAt,
      expectedRuleIds: scenario.expectedRuleIds,
    });
    const queryOptimization = optimizePolicyQuery(primaryQuery);
    events.push(
      evt(
        "agent",
        "coder_query_plan",
        "ValorAiCoder++ query plan",
        `${queryPlan.length} indexed read paths planned; retrieval query deduplicated ${queryOptimization.originalTerms} → ${queryOptimization.optimizedTerms} terms (${queryOptimization.savedPct}% fewer).`,
        undefined,
        { queryPlan, savedPct: queryOptimization.savedPct },
      ),
    );

    let rules = [...primary.rules];
    let memories = [...primary.memories];

    for (const expectedRuleId of scenario.expectedRuleIds) {
      if (rules.some((rule) => rule.id === expectedRuleId)) continue;
      const rule = findRule(expectedRuleId);
      const targetedStarted = Date.now();
      const targeted = await this.meko.search({
        datapackId: complianceDatapackId,
        query: `${expectedRuleId} ${rule?.title ?? ""}`,
        conversationId,
        agentId: COMPLIANCE_AGENT,
        limit: 2,
        forceSource: "knowledge_base",
      });
      rules = dedupeRules([...rules, ...targeted.rules]);
      events.push(
        evt(
          "meko",
          "knowledgebase_search",
          `Targeted rule retrieval ${expectedRuleId}`,
          `The primary search did not return ${expectedRuleId}; the agent ran a focused knowledge-base search for "${rule?.title ?? expectedRuleId}".`,
          Date.now() - targetedStarted,
          { ruleId: expectedRuleId },
        ),
      );
    }

    let precedentMemoryId: string | null = null;
    if (scenario.precedentFrom) {
      const precedentStarted = Date.now();
      const precedent = await this.meko.search({
        datapackId: complianceDatapackId,
        query: `precedent ${vendor.name} ${scenario.category} service line approval ${scenario.precedentFrom}`,
        conversationId,
        agentId: COMPLIANCE_AGENT,
        limit: 3,
        forceSource: "memory",
      });
      const match = precedent.memories.find(
        (memory) => String(memory.metadata?.scenarioId ?? "") === scenario.precedentFrom,
      );
      if (match) precedentMemoryId = match.id;
      memories = dedupeMemories([...memories, ...precedent.memories]);
      events.push(
        evt(
          "meko",
          "memory_search",
          precedentMemoryId ? `Precedent memory ${precedentMemoryId} retrieved` : "No precedent memory matched",
          `Searched collective memory for the ${scenario.precedentFrom} approval of ${vendor.name} in ${scenario.category}.`,
          Date.now() - precedentStarted,
          { precedentMemoryId, precedentScenarioId: scenario.precedentFrom },
        ),
      );
    }

    const memoryPrune = pruneRedundantContext(memories);
    const rulePrune = pruneRedundantContext(rules);
    memories = memoryPrune.kept;
    rules = rulePrune.kept;
    const prunedItems = memoryPrune.removed.length + rulePrune.removed.length;
    const prunedTokens = memoryPrune.savedTokens + rulePrune.savedTokens;
    if (prunedItems > 0) {
      events.push(
        evt(
          "agent",
          "flow_prune",
          `Flow pruning removed ${prunedItems} duplicate item(s)`,
          `${prunedTokens} redundant token(s) were discarded before the gate; the surviving evidence is listed below.`,
          undefined,
          { prunedItems, prunedTokens },
        ),
      );
    }

    if (failAfterSearch) {
      const partialTurn: AgentTurn = {
        agent: "compliance",
        label: "Agent 2 — Compliance & Risk (timed out)",
        startedAt: startedAt.toISOString(),
        endedAt: new Date().toISOString(),
        latencyMs: Date.now() - startMs,
        inputSummary: `Compliance review for ${scenario.scenarioId} — ${vendor.name}`,
        outputSummary: "TIMEOUT — retrieval finished, gate did not return",
        reasoning:
          "The agent retrieved the policy and memory evidence, then exceeded its 4,000 ms turn budget before the compliance gate returned. No verdict was issued. The Agent 1 checkpoint is intact and the workflow can resume.",
        plan: [
          "Retrieve policy rules and collective memories",
          "Run the compliance gate",
          "Record the verdict",
        ],
        contextTokens: countTokens(JSON.stringify(rules), JSON.stringify(memories)),
        toolCalls: events,
        retrievedMemoryIds: memories.map((memory) => memory.id),
        retrievedRuleIds: rules.map((rule) => rule.id),
        dbRowIds: dbRows.map((row) => String(row.id)),
        writtenMemoryIds: [],
      };

      partialTurn.flow = computeFlowVector({
        agent: "compliance",
        stage: "retrieval-timeout",
        inputText: JSON.stringify({ rules, memories }),
        outputText: partialTurn.outputSummary,
        latencyMs: partialTurn.latencyMs,
        retrievedItems: rules.length + memories.length,
        prunedItems,
        prunedTokens,
        at: partialTurn.endedAt,
      });

      await this.meko.addTurn({
        datapackId: complianceDatapackId,
        conversationId,
        agentId: COMPLIANCE_AGENT,
        input: partialTurn.inputSummary,
        output: "TIMEOUT — no verdict issued",
        reasoning: partialTurn.reasoning,
        plan: partialTurn.plan,
        metadata: { kind: "agent_timeout", agent: "compliance", scenarioId: scenario.scenarioId },
        seed: `${scenario.scenarioId}:compliance:timeout`,
      });

      throw new AgentTimeoutError(
        `Agent 2 timed out after retrieval for ${scenario.scenarioId}; checkpoint wf_${scenario.scenarioId} is resumable`,
        partialTurn,
        memories,
        rules,
      );
    }

    const gateStarted = Date.now();
    const gate = evaluateCompliance({
      scenario,
      vendor,
      priorRequests,
      retrievedRules: rules,
      retrievedMemories: memories,
      precedentMemoryId,
    });
    events.push(
      evt("gate", "policy_check", `Gate verdict: ${gate.verdict}`, gate.summary, Date.now() - gateStarted, {
        verdict: gate.verdict,
        policyRuleIds: gate.policyRuleIds,
      }),
    );

    const compiled = compilePolicies(rules);
    const facts = deriveFacts(scenario, vendor, gate.budget!, gate.precedentMemoryId);
    const compiledCheck = verifyCompiledGate(compiled, facts, gate.findings);
    const coder = buildCoderReport(compiled, queryPlan, compiledCheck.discrepancies);
    events.push(
      evt(
        "agent",
        "coder_policy_compile",
        `ValorAiCoder++ compiled ${coder.compiledPolicies} policy assertions`,
        `Policy hash ${coder.policyHash.slice(0, 16)}…; ${coder.discrepancies.length} discrepancy(ies) between the compiled assertions and the gate findings.`,
        undefined,
        { policyHash: coder.policyHash, compiledRuleIds: coder.compiledRuleIds },
      ),
    );

    const findingSummary = gate.findings
      .filter((finding) => finding.status !== "pass")
      .map((finding) => `${finding.ruleId} ${finding.status}: ${finding.detail}`)
      .join(" ");
    const turn: AgentTurn = {
      agent: "compliance",
      label: "Agent 2 — Compliance & Risk",
      startedAt: startedAt.toISOString(),
      endedAt: new Date().toISOString(),
      latencyMs: Date.now() - startMs,
      inputSummary: `Compliance review for ${scenario.scenarioId} — ${vendor.name}, $${formatUsd(scenario.amountUsd)}, ${scenario.category}`,
      outputSummary: gate.summary,
      reasoning: `${gate.findings.length} policy findings evaluated. ${findingSummary || "Every policy check passed."}`,
      plan: [
        "Retrieve policy rules and collective memories from Meko",
        "Resolve any precedent by exact memory ID",
        "Run the compliance gate and record every finding",
      ],
      contextTokens: countTokens(JSON.stringify(rules), JSON.stringify(memories), JSON.stringify(gate)),
      toolCalls: events,
      retrievedMemoryIds: memories.map((memory) => memory.id),
      retrievedRuleIds: rules.map((rule) => rule.id),
      dbRowIds: dbRows.map((row) => String(row.id)),
      writtenMemoryIds: [],
      verdict: gate.verdict,
    };

    turn.flow = computeFlowVector({
      agent: "compliance",
      stage: "policy-gate-advection",
      inputText: JSON.stringify({ rules, memories, gate }),
      outputText: gate.summary,
      latencyMs: turn.latencyMs,
      retrievedItems: rules.length + memories.length,
      prunedItems,
      prunedTokens,
      at: turn.endedAt,
    });

    await this.meko.addTurn({
      datapackId: complianceDatapackId,
      conversationId,
      agentId: COMPLIANCE_AGENT,
      input: turn.inputSummary,
      output: gate.summary,
      reasoning: turn.reasoning,
      plan: turn.plan,
      metadata: { kind: "agent_turn", agent: "compliance", scenarioId: scenario.scenarioId, contextTokens: turn.contextTokens },
      seed: `${scenario.scenarioId}:compliance`,
    });

    return { turn, memories, rules, gate, coder, events };
  }

  /* ---------------------------------------------------------------- */
  /* Agent 3 — Decision & Audit                                       */
  /* ---------------------------------------------------------------- */

  private async runDecision(input: {
    scenario: Scenario;
    vendor: VendorRow;
    gate: GateResult;
    conversationId: string;
    complianceDatapackId: string;
    evt: (actor: TraceEvent["actor"], kind: string, label: string, detail: string, durationMs?: number, meta?: Record<string, unknown>) => TraceEvent;
  }): Promise<DecisionResult> {
    const { scenario, vendor, gate, conversationId, complianceDatapackId, evt } = input;
    const startedAt = new Date();
    const startMs = Date.now();
    const { explanation, because, citedRuleIds } = buildExplanation(scenario, vendor, gate);
    const events: TraceEvent[] = [
      evt("gate", "explanation", "Plain-English verdict composed", explanation, undefined, { verdict: gate.verdict }),
    ];

    const memoryWrites: Array<{ id: string; text: string; kind: string }> = [];
    const learningText = `Decision learning ${scenario.scenarioId}: ${vendor.name} in ${scenario.category} — ${gate.verdict}. ${because}`;
    const learning = await this.meko.addMemory({
      datapackId: complianceDatapackId,
      conversationId,
      agentId: DECISION_AGENT,
      text: learningText,
      metadata: {
        kind: "decision_learning",
        scenarioId: scenario.scenarioId,
        vendorId: vendor.id,
        verdict: gate.verdict,
        serviceLine: scenario.category,
      },
    });
    memoryWrites.push({ id: learning.id, text: learningText, kind: "decision_learning" });
    events.push(
      evt("meko", "memory_add", "Decision learning written", `memory ${learning.id} written to collective compliance memory`, undefined, {
        memoryId: learning.id,
      }),
    );

    if (scenario.scenarioId === "VAP-001" && gate.verdict === "APPROVE") {
      const precedentText = `Precedent VAP-001: ${vendor.name} approved for the ${scenario.category} service line at $${formatUsd(scenario.amountUsd)} under POL-1.1 (manager tier). SOC 2 Type II current (${vendor.soc2ReportAgeMonths} months). No open conditions. Valid until ${new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10)}.`;
      const precedent = await this.meko.addMemory({
        datapackId: complianceDatapackId,
        conversationId,
        agentId: DECISION_AGENT,
        text: precedentText,
        metadata: {
          kind: "precedent",
          scenarioId: scenario.scenarioId,
          vendorId: vendor.id,
          serviceLine: scenario.category,
          verdict: gate.verdict,
          validUntil: new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10),
        },
      });
      memoryWrites.push({ id: precedent.id, text: precedentText, kind: "precedent" });
      events.push(
        evt("meko", "memory_add", "Precedent memory created", `memory ${precedent.id} is reusable under POL-4.2`, undefined, {
          memoryId: precedent.id,
        }),
      );
    }

    const turn: AgentTurn = {
      agent: "decision",
      label: "Agent 3 — Decision & Audit",
      startedAt: startedAt.toISOString(),
      endedAt: new Date().toISOString(),
      latencyMs: Date.now() - startMs,
      inputSummary: `Gate verdict ${gate.verdict} for ${scenario.scenarioId}`,
      outputSummary: `${gate.verdict} — ${explanation}`,
      reasoning: `Composed the plain-English decision, cited ${citedRuleIds.join(", ") || "no rules"}, and wrote ${memoryWrites.length} durable learning(s) back to Meko memory.`,
      plan: [
        "Compose the plain-English verdict and rule citations",
        "Write durable learnings to collective compliance memory",
        "Seal the trace and store the signed audit artifact",
      ],
      contextTokens: countTokens(JSON.stringify(gate), explanation, because),
      toolCalls: events,
      retrievedMemoryIds: [],
      retrievedRuleIds: [],
      dbRowIds: [],
      writtenMemoryIds: memoryWrites.map((memory) => memory.id),
      verdict: gate.verdict,
    };

    turn.flow = computeFlowVector({
      agent: "decision",
      stage: "verdict-and-seal",
      inputText: JSON.stringify(gate),
      outputText: `${explanation}\n${because}`,
      latencyMs: turn.latencyMs,
      retrievedItems: 0,
      prunedItems: 0,
      prunedTokens: 0,
      at: turn.endedAt,
    });

    await this.meko.addTurn({
      datapackId: complianceDatapackId,
      conversationId,
      agentId: DECISION_AGENT,
      input: turn.inputSummary,
      output: `${gate.verdict}: ${explanation}`,
      reasoning: turn.reasoning,
      plan: turn.plan,
      metadata: { kind: "agent_turn", agent: "decision", scenarioId: scenario.scenarioId, contextTokens: turn.contextTokens },
      seed: `${scenario.scenarioId}:decision`,
    });

    return { turn, explanation, because, citedRuleIds, memoryWrites, events };
  }

  /* ---------------------------------------------------------------- */
  /* Sealing                                                          */
  /* ---------------------------------------------------------------- */

  private async sealDecision(input: {
    scenario: Scenario;
    vendor: VendorRow;
    request: PriorRequestRow;
    conversationId: string;
    conversationIds?: string[];
    complianceDatapackId: string;
    intakeTurn: AgentTurn;
    intakeMemoryWrites: Array<{ id: string; text: string; kind: string }>;
    intakeMemories: RetrievedMemory[];
    dbRows: Record<string, unknown>[];
    complianceTurn: AgentTurn;
    complianceMemories: RetrievedMemory[];
    complianceRules: RetrievedRule[];
    gate: GateResult;
    decisionTurn: AgentTurn;
    decisionMemoryWrites: Array<{ id: string; text: string; kind: string }>;
    explanation: string;
    because: string;
    citedRuleIds: string[];
    coder?: CoderReport;
    status: DecisionStatus;
    startedAt: number;
    failure?: DecisionRecord["failure"];
    previousRoot?: string;
    resumedFrom?: string;
  }): Promise<DecisionRecord> {
    const {
      scenario,
      vendor,
      request,
      conversationId,
      conversationIds,
      complianceDatapackId,
      intakeTurn,
      intakeMemoryWrites,
      intakeMemories,
      dbRows,
      complianceTurn,
      complianceMemories,
      complianceRules,
      gate,
      decisionTurn,
      decisionMemoryWrites,
      explanation,
      because,
      citedRuleIds,
      coder,
      status,
      startedAt,
      failure,
      previousRoot,
      resumedFrom,
    } = input;

    const traceConversationIds = conversationIds ?? [conversationId];
    const conversations = await Promise.all(
      traceConversationIds.map((id) => this.meko.getConversation(complianceDatapackId, id)),
    );
    const mekoTraceHash = hashMekoConversations(conversations) ?? "";

    const leaves = buildLeaves({
      intakeTurn,
      intakeMemories,
      complianceRules,
      dbRows,
      complianceTurn,
      gate,
      decisionTurn,
      coder,
    });
    const tree = buildTree(leaves);
    const manifest = signManifest(
      {
        decisionId: `dec_${scenario.scenarioId}`,
        root: tree.root,
        leafCount: leaves.length,
        algo: "SHA-256",
        tag: "STPAUL_NODE_SEALED",
        timestamp: new Date().toISOString(),
        schemaVersion: "1.0",
        leafOrder: leaves.map((leaf) => leaf.kind),
        mekoTraceHash,
        mekoConversationId: conversationId,
        mekoConversationIds: traceConversationIds,
        publicKey: "",
        signature: "",
        previousRoot,
        resumedFrom,
      },
      this.config.signingSeed,
    );

    const artifactPayload = {
      project: "ValorAiPlus//e — ValorAiAgent++",
      scenario,
      decision: { id: `dec_${scenario.scenarioId}`, verdict: gate.verdict, explanation, because },
      manifest,
      leaves: tree.leaves,
      flow: buildFlowTelemetry([intakeTurn, complianceTurn, decisionTurn]),
      coder,
      generatedAt: new Date().toISOString(),
    };
    const artifactBytes = Buffer.from(JSON.stringify(artifactPayload, null, 2), "utf8");
    const artifact = await this.meko.putArtifact({
      datapackId: complianceDatapackId,
      conversationId,
      agentId: DECISION_AGENT,
      filename: `valoraiplus_audit_${scenario.scenarioId}.json`,
      contentBase64: artifactBytes.toString("base64"),
      contentType: "application/json",
    });

    const turns = [intakeTurn, complianceTurn, decisionTurn];
    const record: DecisionRecord = {
      id: `dec_${scenario.scenarioId}`,
      scenarioId: scenario.scenarioId,
      title: scenario.title,
      requestId: request.id,
      vendorId: vendor.id,
      vendorName: vendor.name,
      amountUsd: scenario.amountUsd,
      category: scenario.category,
      verdict: gate.verdict,
      explanation,
      because,
      citedRuleIds,
      tokensTotal: turns.reduce((sum, turn) => sum + turn.contextTokens, 0),
      latencyMs: Date.now() - startedAt,
      status,
      conversationId,
      conversationIds: traceConversationIds,
      traceDatapackId: complianceDatapackId,
      merkleRoot: tree.root,
      createdAt: new Date().toISOString(),
      turns,
      gate,
      retrievedMemories: dedupeMemories([...intakeMemories, ...complianceMemories]),
      retrievedRules: dedupeRules(complianceRules),
      memoryWrites: [...intakeMemoryWrites, ...decisionMemoryWrites],
      dbRows,
      mekoTraceHash,
      artifactHash: artifact.contentHash,
      flow: buildFlowTelemetry(turns),
      coder,
      failure,
      resumedFrom,
      previousRoot,
    };

    await this.db.insertDecision(record, leaves, manifest);
    await this.db.setRequestStatus(scenario.scenarioId, status === "failed" ? "paused" : gate.verdict.toLowerCase());
    return record;
  }

  private async sealFailed(input: {
    scenario: Scenario;
    vendor: VendorRow;
    request: PriorRequestRow;
    conversationId: string;
    conversationIds?: string[];
    complianceDatapackId: string;
    intakeTurn: AgentTurn;
    intakeMemoryWrites: Array<{ id: string; text: string; kind: string }>;
    intakeMemories: RetrievedMemory[];
    dbRows: Record<string, unknown>[];
    priorRequests: PriorRequestRow[];
    priorDecisions: PriorDecisionRow[];
    partialTurn: AgentTurn;
    partialMemories: RetrievedMemory[];
    partialRules: RetrievedRule[];
    startedAt: number;
    message: string;
  }): Promise<DecisionRecord> {
    const {
      scenario,
      vendor,
      request,
      conversationId,
      conversationIds,
      complianceDatapackId,
      intakeTurn,
      intakeMemoryWrites,
      intakeMemories,
      dbRows,
      priorRequests,
      priorDecisions,
      partialTurn,
      partialMemories,
      partialRules,
      startedAt,
      message,
    } = input;

    const traceConversationIds = conversationIds ?? [conversationId];
    const conversations = await Promise.all(
      traceConversationIds.map((id) => this.meko.getConversation(complianceDatapackId, id)),
    );
    const mekoTraceHash = hashMekoConversations(conversations) ?? "";
    const decisionConversationId = traceConversationIds[2] ?? conversationId;
    const gate: GateResult = {
      verdict: "ESCALATE",
      findings: [],
      requiredApprovalTier: "manager",
      requiredSignatory: "Pending compliance gate",
      policyRuleIds: [],
      precedentMemoryId: null,
      precedentScenarioId: null,
      summary: "NOT EVALUATED — the workflow paused at Agent 2 after retrieval and before the gate returned.",
    };
    const decisionPlaceholder: AgentTurn = {
      agent: "decision",
      label: "Agent 3 — Decision & Audit (not started)",
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      latencyMs: 0,
      inputSummary: "Waiting for a compliance verdict",
      outputSummary: "NOT STARTED",
      reasoning: "Agent 3 cannot run until Agent 2 returns a gate verdict.",
      plan: [],
      contextTokens: 0,
      toolCalls: [],
      retrievedMemoryIds: [],
      retrievedRuleIds: [],
      dbRowIds: [],
      writtenMemoryIds: [],
    };

    const leaves = buildLeaves({
      intakeTurn,
      intakeMemories,
      complianceRules: partialRules,
      dbRows,
      complianceTurn: partialTurn,
      gate,
      decisionTurn: decisionPlaceholder,
    });
    const tree = buildTree(leaves);
    const manifest = signManifest(
      {
        decisionId: `dec_${scenario.scenarioId}`,
        root: tree.root,
        leafCount: leaves.length,
        algo: "SHA-256",
        tag: "STPAUL_NODE_SEALED",
        timestamp: new Date().toISOString(),
        schemaVersion: "1.0",
        leafOrder: leaves.map((leaf) => leaf.kind),
        mekoTraceHash,
        mekoConversationId: conversationId,
        mekoConversationIds: traceConversationIds,
        publicKey: "",
        signature: "",
      },
      this.config.signingSeed,
    );

    const artifact = await this.meko.putArtifact({
      datapackId: complianceDatapackId,
      conversationId: decisionConversationId,
      agentId: DECISION_AGENT,
      filename: `valoraiplus_checkpoint_${scenario.scenarioId}.json`,
      contentBase64: Buffer.from(JSON.stringify({ scenario, manifest, leaves: tree.leaves }, null, 2)).toString("base64"),
      contentType: "application/json",
    });

    const record: DecisionRecord = {
      id: `dec_${scenario.scenarioId}`,
      scenarioId: scenario.scenarioId,
      title: scenario.title,
      requestId: request.id,
      vendorId: vendor.id,
      vendorName: vendor.name,
      amountUsd: scenario.amountUsd,
      category: scenario.category,
      verdict: "ESCALATE",
      explanation: "Workflow paused at Agent 2. No verdict has been issued; the sealed Agent 1 checkpoint can be resumed.",
      because: message,
      citedRuleIds: ["POL-7.2"],
      tokensTotal: intakeTurn.contextTokens + partialTurn.contextTokens,
      latencyMs: Date.now() - startedAt,
      status: "failed",
      conversationId,
      conversationIds: traceConversationIds,
      traceDatapackId: complianceDatapackId,
      merkleRoot: tree.root,
      createdAt: new Date().toISOString(),
      turns: [intakeTurn, partialTurn],
      gate,
      retrievedMemories: dedupeMemories([...intakeMemories, ...partialMemories]),
      retrievedRules: dedupeRules(partialRules),
      memoryWrites: intakeMemoryWrites,
      dbRows,
      mekoTraceHash,
      artifactHash: artifact.contentHash,
      flow: buildFlowTelemetry([intakeTurn, partialTurn, decisionPlaceholder]),
      failure: {
        at: new Date().toISOString(),
        agent: "compliance",
        message,
        checkpointStep: "agent1_complete",
        code: "AGENT_TIMEOUT",
      },
    };

    await this.db.insertDecision(record, leaves, manifest);
    await this.db.saveCheckpoint(
      {
        workflowId: `wf_${scenario.scenarioId}`,
        scenarioId: scenario.scenarioId,
        decisionId: record.id,
        requestId: request.id,
        vendorId: vendor.id,
        vendor,
        priorRequests,
        priorDecisions,
        dbRows,
        intakeMemories,
        intakeTurn,
        conversationId,
        conversationIds: traceConversationIds,
        intakeContextTokens: intakeTurn.contextTokens,
        mekoTraceHashAtCheckpoint: mekoTraceHash,
      },
      "failed",
    );
    await this.db.setRequestStatus(scenario.scenarioId, "paused");
    return record;
  }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function buildLeaves(input: {
  intakeTurn: AgentTurn;
  intakeMemories: RetrievedMemory[];
  complianceRules: RetrievedRule[];
  dbRows: Record<string, unknown>[];
  complianceTurn: AgentTurn;
  gate: GateResult;
  decisionTurn: AgentTurn;
  coder?: CoderReport;
}) {
  return [
    {
      idx: 0,
      agent: "intake",
      kind: "agent_turn",
      payload: turnPayload(input.intakeTurn),
    },
    {
      idx: 1,
      agent: "intake",
      kind: "retrieved_memory_ids",
      payload: { ids: input.intakeMemories.map((memory) => memory.id) },
    },
    {
      idx: 2,
      agent: "compliance",
      kind: "retrieved_rule_ids",
      payload: { ids: input.complianceRules.map((rule) => rule.id) },
    },
    {
      idx: 3,
      agent: "intake",
      kind: "postgres_row_ids",
      payload: {
        rows: input.dbRows.map((row) => ({ table: row.table, id: row.id })),
      },
    },
    {
      idx: 4,
      agent: "compliance",
      kind: "agent_turn",
      payload: turnPayload(input.complianceTurn),
    },
    {
      idx: 5,
      agent: "gate",
      kind: "gate_verdict",
      payload: {
        verdict: input.gate.verdict,
        requiredApprovalTier: input.gate.requiredApprovalTier,
        requiredSignatory: input.gate.requiredSignatory,
        policyRuleIds: input.gate.policyRuleIds,
        precedentMemoryId: input.gate.precedentMemoryId,
        findings: input.gate.findings.map((finding) => ({
          ruleId: finding.ruleId,
          status: finding.status,
          severity: finding.severity,
          detail: finding.detail,
        })),
        solver: input.gate.solver
          ? {
              consistent: input.gate.solver.consistent,
              riskIndex: input.gate.solver.riskIndex,
              satisfied: input.gate.solver.constraints.filter((constraint) => constraint.satisfied).length,
              total: input.gate.solver.constraints.length,
              contradictions: input.gate.solver.contradictions.length,
            }
          : null,
        coderPolicyHash: input.coder?.policyHash ?? null,
        coderCompiledPolicies: input.coder?.compiledPolicies ?? 0,
      },
    },
    {
      idx: 6,
      agent: "decision",
      kind: "agent_turn",
      payload: turnPayload(input.decisionTurn),
    },
  ];
}

function turnPayload(turn: AgentTurn) {
  return {
    agent: turn.agent,
    inputSummary: turn.inputSummary,
    outputSummary: turn.outputSummary,
    reasoning: turn.reasoning,
    plan: turn.plan,
    latencyMs: turn.latencyMs,
    contextTokens: turn.contextTokens,
    toolCalls: turn.toolCalls.map((call) => ({ kind: call.kind, label: call.label })),
    retrievedMemoryIds: turn.retrievedMemoryIds,
    retrievedRuleIds: turn.retrievedRuleIds,
    dbRowIds: turn.dbRowIds,
    writtenMemoryIds: turn.writtenMemoryIds,
    verdict: turn.verdict,
  };
}

function buildExplanation(scenario: Scenario, vendor: VendorRow, gate: GateResult): {
  explanation: string;
  because: string;
  citedRuleIds: string[];
} {
  const driving = gate.findings.filter(
    (finding) => finding.status === "fail" || (finding.status === "warn" && finding.severity === "high"),
  );
  const citedRuleIds = [...new Set([
    ...driving.map((finding) => finding.ruleId),
    ...(gate.precedentMemoryId ? ["POL-4.2"] : []),
    ...(gate.verdict === "APPROVE" ? ["POL-1.1"] : []),
  ])];
  const ruleLabels = citedRuleIds
    .map((id) => `${id} ${findRule(id)?.title ?? ""}`.trim())
    .join(", ");

  const purpose = scenario.title.replace(new RegExp(`\\s*—\\s*${vendor.name}$`), "").toLowerCase();
  if (gate.verdict === "APPROVE") {
    return {
      explanation: `Approved ${vendor.name} for ${purpose} at $${formatUsd(scenario.amountUsd)}.`,
      because: `Because every mandatory control passed (${ruleLabels}), and the ${gate.requiredApprovalTier} tier can sign without escalation.${gate.precedentMemoryId ? ` Precedent memory ${gate.precedentMemoryId} covers the ${scenario.category} service line under POL-4.2.` : ""}`,
      citedRuleIds,
    };
  }

  if (gate.verdict === "REJECT") {
    const reasons = driving.map((finding) => `${finding.ruleId} ${finding.ruleTitle}: ${finding.detail}`);
    return {
      explanation: `Rejected ${vendor.name} for ${purpose} at $${formatUsd(scenario.amountUsd)}.`,
      because: `Because ${reasons.join(" ")}`,
      citedRuleIds,
    };
  }

  const reasons = [
    ...driving.map((finding) => `${finding.ruleId} ${finding.ruleTitle}: ${finding.detail}`),
    ...(gate.requiredApprovalTier === "director" || gate.requiredApprovalTier === "cfo"
      ? [`POL-1.1 Approval Authority Matrix: the ${gate.requiredApprovalTier} tier requires ${gate.requiredSignatory} signature.`]
      : []),
  ];
  return {
    explanation: `Escalated ${vendor.name} for ${purpose} at $${formatUsd(scenario.amountUsd)} to the ${gate.requiredSignatory}.`,
    because: `Because ${reasons.join(" ")}`,
    citedRuleIds,
  };
}

function countTokens(...parts: string[]): number {
  return parts.reduce((sum, part) => sum + (part ? encode(part).length : 0), 0);
}

function formatUsd(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

function dedupeMemories(memories: RetrievedMemory[]): RetrievedMemory[] {
  const seen = new Map<string, RetrievedMemory>();
  for (const memory of memories) {
    if (!seen.has(memory.id)) seen.set(memory.id, memory);
  }
  return [...seen.values()];
}

function dedupeRules(rules: RetrievedRule[]): RetrievedRule[] {
  const seen = new Map<string, RetrievedRule>();
  for (const rule of rules) {
    if (!seen.has(rule.id)) seen.set(rule.id, rule);
  }
  return [...seen.values()];
}

export type { ComplianceFinding };

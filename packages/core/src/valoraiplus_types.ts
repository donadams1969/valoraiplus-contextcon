/**
 * ValorAiPlus//e — shared types for the three-agent compliance pipeline.
 * All identifiers are ASCII; the branded spelling appears only in display strings.
 */

export type Verdict = "APPROVE" | "REJECT" | "ESCALATE";
export type RiskTier = "low" | "medium" | "high";
export type DataClassification = "public" | "internal" | "confidential" | "regulated";
export type AgentName = "intake" | "compliance" | "decision";
export type DecisionStatus = "completed" | "failed" | "resumed";

export interface Vendor {
  id: string;
  name: string;
  riskTier: RiskTier;
  restricted: boolean;
  country: string;
  soc2TypeII: boolean;
  soc2ReportAgeMonths: number | null;
  dpaSigned: boolean;
  dataResidency: string;
  notes: string;
}

export interface VendorRow extends Vendor {
  createdAt: string;
}

export interface Scenario {
  scenarioId: string;
  title: string;
  vendorId: string;
  vendorName: string;
  amountUsd: number;
  category: string;
  department: string;
  requesterRole: string;
  dataClassification: DataClassification;
  dataRegion: string;
  urgency: "standard" | "expedited";
  conflictDeclared: boolean;
  notes: string;
  expectedVerdict: Verdict;
  expectedRuleIds: string[];
  tags: string[];
  simulateFailure: boolean;
  precedentFrom: string | null;
}

export interface ScenarioFile {
  version: string;
  generatedFor: string;
  currency: string;
  note: string;
  vendors: Vendor[];
  scenarios: Scenario[];
}

export interface PolicyRule {
  id: string;
  title: string;
  category: string;
  text: string;
}

export interface ComplianceFinding {
  ruleId: string;
  ruleTitle: string;
  status: "pass" | "fail" | "warn";
  severity: "info" | "medium" | "high" | "critical";
  detail: string;
  evidenceIds?: string[];
}

export interface GateResult {
  verdict: Verdict;
  findings: ComplianceFinding[];
  requiredApprovalTier: "auto" | "manager" | "director" | "cfo";
  requiredSignatory: string;
  policyRuleIds: string[];
  precedentMemoryId: string | null;
  precedentScenarioId: string | null;
  summary: string;
  solver?: SolverResult;
  riskIndex?: number;
  budget?: {
    category: string;
    annualUsd: number;
    committedUsd: number;
    remainingUsd: number;
    requestedUsd: number;
    overageUsd: number;
    overagePct: number;
  };
}

export interface RetrievedMemory {
  id: string;
  text: string;
  score?: number;
  metadata?: Record<string, unknown>;
}

export interface RetrievedRule {
  id: string;
  text: string;
  score?: number;
  source: "knowledge_base" | "policy_catalog";
}

export interface TraceEvent {
  id: string;
  at: string;
  actor: "agent" | "meko" | "postgres" | "gate";
  kind: string;
  label: string;
  detail: string;
  durationMs?: number;
  meta?: Record<string, unknown>;
}

export interface AgentTurn {
  agent: AgentName;
  label: string;
  startedAt: string;
  endedAt: string;
  latencyMs: number;
  inputSummary: string;
  outputSummary: string;
  reasoning: string;
  plan: string[];
  contextTokens: number;
  toolCalls: TraceEvent[];
  retrievedMemoryIds: string[];
  retrievedRuleIds: string[];
  dbRowIds: string[];
  writtenMemoryIds: string[];
  verdict?: Verdict;
  flow?: FlowVector;
}

export interface FailureRecord {
  at: string;
  agent: AgentName;
  message: string;
  checkpointStep: string;
  code: "AGENT_TIMEOUT" | "AGENT_ERROR";
}

export interface DecisionRecord {
  id: string;
  scenarioId: string;
  title: string;
  requestId: string;
  vendorId: string;
  vendorName: string;
  amountUsd: number;
  category: string;
  verdict: Verdict;
  explanation: string;
  because: string;
  citedRuleIds: string[];
  tokensTotal: number;
  latencyMs: number;
  status: DecisionStatus;
  conversationId: string;
  conversationIds?: string[];
  traceDatapackId: string;
  merkleRoot: string;
  createdAt: string;
  turns: AgentTurn[];
  gate: GateResult;
  retrievedMemories: RetrievedMemory[];
  retrievedRules: RetrievedRule[];
  memoryWrites: Array<{ id: string; text: string; kind: string }>;
  dbRows: Record<string, unknown>[];
  mekoTraceHash: string;
  artifactHash?: string;
  failure?: FailureRecord;
  resumedFrom?: string;
  previousRoot?: string;
  flow?: FlowTelemetry;
  coder?: CoderReport;
}

export interface MerkleLeafInput {
  idx: number;
  agent: string;
  kind: string;
  payload: unknown;
}

export interface MerkleLeaf extends MerkleLeafInput {
  leafHash: string;
}

export interface MerkleTree {
  root: string;
  levels: string[][];
  leaves: MerkleLeaf[];
}

export interface MerkleProofStep {
  sibling: string | null;
  side: "left" | "right" | "promote";
}

export interface MerkleProof {
  leafIndex: number;
  leafHash: string;
  root: string;
  steps: MerkleProofStep[];
}

export interface MerkleManifest {
  decisionId: string;
  root: string;
  leafCount: number;
  algo: "SHA-256";
  tag: "STPAUL_NODE_SEALED";
  timestamp: string;
  schemaVersion: "1.0";
  leafOrder: string[];
  mekoTraceHash: string;
  mekoConversationId: string;
  publicKey: string;
  signature: string;
  mekoConversationIds?: string[];
  previousRoot?: string;
  resumedFrom?: string;
}

export interface VerificationResult {
  decisionId: string;
  verified: boolean;
  mode: "live" | "mock" | "snapshot";
  tamper: boolean;
  root: {
    stored: string;
    recomputed: string;
    matches: boolean;
  };
  meko: {
    status: "verified" | "mismatch" | "unavailable";
    storedDigest: string;
    recomputedDigest: string | null;
    matches: boolean;
    conversationId: string;
    detail: string;
  };
  signature: {
    valid: boolean;
    publicKey: string;
    /** Independent signer trust; absent in historical verification exports. */
    trusted?: boolean;
    fingerprint?: string | null;
    trustStatus?: "trusted" | "unconfigured" | "mismatch" | "invalid-signature";
    detail: string;
  };
  leafCount: number;
  tamperedLeaf: {
    idx: number;
    agent: string;
    kind: string;
    originalHash: string;
    tamperedHash: string;
    proof: MerkleProof;
    proofValidAgainstStoredRoot: boolean;
  } | null;
  firstMismatchIdx: number | null;
  checkedAt: string;
}

export interface CheckpointState {
  workflowId: string;
  scenarioId: string;
  decisionId: string;
  requestId: string;
  vendorId: string;
  vendor: VendorRow;
  priorRequests: PriorRequestRow[];
  priorDecisions: PriorDecisionRow[];
  dbRows: Record<string, unknown>[];
  intakeMemories: RetrievedMemory[];
  intakeTurn: AgentTurn;
  conversationId: string;
  conversationIds?: string[];
  intakeContextTokens: number;
  mekoTraceHashAtCheckpoint: string;
}

export interface PriorRequestRow {
  id: string;
  scenarioId: string;
  vendorId: string;
  amountUsd: number;
  category: string;
  status: string;
  createdAt: string;
}

export interface PriorDecisionRow {
  id: string;
  scenarioId: string;
  vendorId: string;
  verdict: Verdict;
  createdAt: string;
}

export interface DecisionSummary {
  id: string;
  scenarioId: string;
  title: string;
  vendorName: string;
  amountUsd: number;
  category: string;
  verdict: Verdict;
  status: DecisionStatus;
  tokensTotal: number;
  latencyMs: number;
  merkleRoot: string;
  merkleVerified: boolean;
  createdAt: string;
  tags: string[];
  hasFailure: boolean;
  resumedFrom?: string;
  flow?: FlowTelemetry;
  riskIndex?: number;
}

export interface ContextSearchHit {
  id: string;
  text: string;
  score?: number;
  metadata?: Record<string, unknown>;
  source: "memory" | "knowledge_base" | "conversation";
}

export interface ContextSearchResult {
  memories: RetrievedMemory[];
  rules: RetrievedRule[];
  conversationHits: ContextSearchHit[];
  tokenSavings: Record<string, unknown> | null;
  raw: unknown;
}

export interface MekoDatapack {
  id: string;
  name: string;
  description: string;
}

export interface MekoConversation {
  id: string;
  title: string;
  agentId: string;
  turns: MekoConversationTurn[];
  raw: unknown;
}

export interface MekoConversationTurn {
  id: string;
  input: string;
  output: string;
  reasoning: string;
  plan: string[];
  agentId: string;
  createdAt: string;
  calls: Array<{ tool: string; ok: boolean | null; ms: number | null }>;
}

export interface BenchmarkRun {
  run: number;
  arm: "baseline" | "meko";
  scenarioId: string;
  contextTokens: number;
  latencyMs: number;
  verdict: Verdict;
  correct: boolean;
  citedRules: string[];
  contextVelocityTokensPerSec: number;
}

export interface BenchmarkSummary {
  generatedAt: string;
  model: string;
  runs: number;
  scenarios: number;
  inputPricePerMillionUsd: number;
  arm: "baseline" | "meko";
  totalTokens: number;
  tokensPerTask: number;
  tokensPerTaskStdDev: number;
  latencyMs: number;
  latencyMsStdDev: number;
  estimatedCostUsd: number;
  qualityScore: number;
  decisions: number;
  contextVelocityTokensPerSec: number;
  contextVelocityStdDev: number;
  prunedTokensPerTask: number;
}

/* ------------------------------------------------------------------ */
/* Navier–Stokes context flow telemetry                                */
/* ------------------------------------------------------------------ */

export interface FlowVector {
  agent: AgentName;
  stage: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  /** Context tokens processed per second of agent wall-clock time. */
  contextVelocity: number;
  /** Context-window saturation, 0..1 (tokens / 8,192). */
  tokenPressure: number;
  /** Share of retrieved evidence that was unique and reused, 0..1. */
  retrievalViscosity: number;
  /** Redundant tokens removed before the agent used the context. */
  prunedTokens: number;
  prunedItems: number;
  /** Tokens actually carried into the next handoff. */
  advectedTokens: number;
  at: string;
}

export interface FlowTelemetry {
  vectors: FlowVector[];
  averageVelocity: number;
  averagePressure: number;
  averageViscosity: number;
  prunedTokens: number;
  prunedItems: number;
  contextWindowTokens: number;
}

/* ------------------------------------------------------------------ */
/* Millennium-grade verification core                                  */
/* ------------------------------------------------------------------ */

export interface SolverConstraint {
  id: string;
  ruleId: string;
  expression: string;
  satisfied: boolean;
  detail: string;
}

export interface SolverResult {
  consistent: boolean;
  constraints: SolverConstraint[];
  contradictions: string[];
  riskIndex: number;
  spectralRadius: number;
  graphNodes: number;
  graphEdges: number;
  solvedInMs: number;
  method: "constraint-satisfaction+spectral-graph";
}

/* ------------------------------------------------------------------ */
/* ValorAiCoder++                                                      */
/* ------------------------------------------------------------------ */

export interface CoderReport {
  compiledPolicies: number;
  compiledRuleIds: string[];
  policyHash: string;
  queryPlan: string[];
  queryOptimization: string;
  discrepancies: string[];
  selfHealing?: {
    status: "patched-and-resumed" | "no-action";
    diagnosis: string;
    patch: string;
    appliedAt: string;
    coderConversationId: string;
    patchMemoryId: string;
    artifactHash?: string;
  };
}

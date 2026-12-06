/**
 * ValorAiPlus//e — Millennium-grade optimization & verification core.
 *
 * Two deterministic checks sit beside the compliance gate:
 *
 * 1. A constraint solver re-derives the mandatory policy conditions from the
 *    same facts and proves that the gate's verdict does not contradict them.
 *    This is a polynomial-time consistency check, not a general SAT solver.
 * 2. A spectral graph scorer builds a small similarity graph over the retrieved
 *    memories and the current request, computes its largest adjacency
 *    eigenvalue by power iteration, and reports a 0..1 risk index. The index is
 *    a transparent heuristic, not a trained model or a legal risk score.
 */

import type {
  ComplianceFinding,
  RetrievedMemory,
  Scenario,
  SolverConstraint,
  SolverResult,
  VendorRow,
  Verdict,
} from "./valoraiplus_types.js";

export interface BudgetFacts {
  overagePct: number;
  overageUsd: number;
  remainingUsd: number;
}

export interface SolverInput {
  scenario: Scenario;
  vendor: VendorRow;
  budget: BudgetFacts;
  findings: ComplianceFinding[];
  gateVerdict: Verdict;
  precedentMemoryId: string | null;
  memories: RetrievedMemory[];
}

export interface PolicyFacts {
  amountUsd: number;
  restricted: boolean;
  prohibitedCountry: boolean;
  riskTier: VendorRow["riskTier"];
  needsDpa: boolean;
  dpaSigned: boolean;
  soc2Required: boolean;
  soc2Current: boolean;
  overagePct: number;
  precedentMemoryId: string | null;
  urgency: Scenario["urgency"];
  conflictDeclared: boolean;
}

export function solvePolicyConstraints(input: SolverInput): SolverResult {
  const started = performance.now();
  const { scenario, vendor, budget, findings, gateVerdict, precedentMemoryId, memories } = input;
  const facts = deriveFacts(scenario, vendor, budget, precedentMemoryId);
  const constraints = evaluateConstraints(facts);
  const contradictions = findContradictions(facts, findings, gateVerdict, constraints);
  const spectral = spectralRisk(scenario, memories);
  const contradictionRatio = contradictions.length / Math.max(1, constraints.length);
  const riskIndex = Math.round(
    clamp01(spectral.riskIndex + 0.35 * contradictionRatio) * 100,
  ) / 100;

  return {
    consistent: contradictions.length === 0,
    constraints,
    contradictions,
    riskIndex,
    spectralRadius: spectral.spectralRadius,
    graphNodes: spectral.nodes,
    graphEdges: spectral.edges,
    solvedInMs: Math.round((performance.now() - started) * 100) / 100,
    method: "constraint-satisfaction+spectral-graph",
  };
}

export function deriveFacts(
  scenario: Scenario,
  vendor: VendorRow,
  budget: BudgetFacts,
  precedentMemoryId: string | null,
): PolicyFacts {
  const needsDpa = scenario.dataClassification === "confidential" || scenario.dataClassification === "regulated";
  const soc2Required = vendor.riskTier === "high" || needsDpa;
  const soc2Current =
    vendor.soc2TypeII && vendor.soc2ReportAgeMonths !== null && vendor.soc2ReportAgeMonths <= 12;
  return {
    amountUsd: scenario.amountUsd,
    restricted: vendor.restricted,
    prohibitedCountry: vendor.country.startsWith("PROHIBITED-"),
    riskTier: vendor.riskTier,
    needsDpa,
    dpaSigned: vendor.dpaSigned,
    soc2Required,
    soc2Current,
    overagePct: budget.overagePct,
    precedentMemoryId,
    urgency: scenario.urgency,
    conflictDeclared: scenario.conflictDeclared,
  };
}

export function evaluateConstraints(facts: PolicyFacts): SolverConstraint[] {
  const tier = approvalTierFor(facts.amountUsd);
  return [
    constraint("C1", "POL-2.1", "vendor.restricted = false", !facts.restricted, facts.restricted ? "Vendor is restricted." : "Vendor is eligible."),
    constraint(
      "C2",
      "POL-2.2",
      "vendor.country not startsWith PROHIBITED-",
      !facts.prohibitedCountry,
      facts.prohibitedCountry ? "Vendor jurisdiction is prohibited." : "Jurisdiction is allowed.",
    ),
    constraint(
      "C3",
      "POL-1.1",
      `approvalTier(amount ${facts.amountUsd}) = ${tier}`,
      true,
      `Amount maps deterministically to the ${tier} tier.`,
    ),
    constraint(
      "C4",
      "POL-3.1",
      "needsDpa -> dpaSigned",
      !facts.needsDpa || facts.dpaSigned,
      facts.needsDpa && !facts.dpaSigned ? "Confidential/regulated data without a signed DPA." : "DPA baseline holds.",
    ),
    constraint(
      "C5",
      "POL-3.2",
      "soc2Required -> soc2Current",
      !facts.soc2Required || facts.soc2Current,
      facts.soc2Required && !facts.soc2Current ? "SOC 2 Type II is missing or stale." : "Security review baseline holds.",
    ),
    constraint(
      "C6",
      "POL-4.1",
      "budget.overagePct <= 0.20",
      facts.overagePct <= 0.2,
      facts.overagePct > 0.2
        ? `Budget overage ${Math.round(facts.overagePct * 100)}% exceeds the 20% rejection threshold.`
        : `Budget overage ${Math.round(facts.overagePct * 100)}% is within tolerance.`,
    ),
    constraint(
      "C7",
      "POL-4.2",
      "precedent -> !restricted && !prohibited && overagePct <= 0.20",
      !facts.precedentMemoryId || (!facts.restricted && !facts.prohibitedCountry && facts.overagePct <= 0.2),
      facts.precedentMemoryId ? "Precedent is used within its permitted scope." : "No precedent is applied.",
    ),
    constraint(
      "C8",
      "POL-6.1",
      "urgency = expedited -> VP authorization recorded",
      facts.urgency !== "expedited",
      facts.urgency === "expedited" ? "Expedited request lacks recorded VP authorization." : "Standard queue.",
    ),
    constraint(
      "C9",
      "POL-8.1",
      "conflictDeclared -> recusal",
      !facts.conflictDeclared,
      facts.conflictDeclared ? "Declared conflict requires recusal." : "No declared conflict.",
    ),
  ];
}

function findContradictions(
  facts: PolicyFacts,
  findings: ComplianceFinding[],
  gateVerdict: Verdict,
  constraints: SolverConstraint[],
): string[] {
  const contradictions: string[] = [];
  const expected = expectedVerdict(facts, findings);
  if (expected !== gateVerdict) {
    contradictions.push(`Gate verdict ${gateVerdict} contradicts the derived verdict ${expected}.`);
  }
  const criticalFail = findings.some((finding) => finding.status === "fail" && finding.severity === "critical");
  if (gateVerdict === "APPROVE" && criticalFail) {
    contradictions.push("APPROVE was issued while a critical finding is present.");
  }
  const unsatisfied = constraints.filter((constraintRow) => !constraintRow.satisfied);
  if (gateVerdict === "APPROVE" && unsatisfied.length > 0) {
    contradictions.push(`APPROVE was issued while ${unsatisfied.length} mandatory constraint(s) fail.`);
  }
  return contradictions;
}

export function expectedVerdict(facts: PolicyFacts, findings: ComplianceFinding[]): Verdict {
  if (facts.restricted || facts.prohibitedCountry) return "REJECT";
  if (findings.some((finding) => finding.status === "fail" && finding.severity === "critical")) return "REJECT";
  if (findings.some((finding) => finding.status === "warn" && finding.severity === "high")) return "ESCALATE";
  const tier = approvalTierFor(facts.amountUsd);
  if (tier === "director" || tier === "cfo") return "ESCALATE";
  return "APPROVE";
}

export function approvalTierFor(amountUsd: number): "auto" | "manager" | "director" | "cfo" {
  if (amountUsd >= 250_000) return "cfo";
  if (amountUsd >= 50_000) return "director";
  if (amountUsd >= 10_000) return "manager";
  return "auto";
}

/* ------------------------------------------------------------------ */
/* Spectral graph heuristic                                            */
/* ------------------------------------------------------------------ */

const STOPWORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "under", "into", "are", "was", "were",
  "has", "have", "not", "but", "all", "any", "may", "must", "can", "vendor", "request", "data",
]);

export interface SpectralResult {
  riskIndex: number;
  spectralRadius: number;
  nodes: number;
  edges: number;
  averageSimilarity: number;
}

export function spectralRisk(scenario: Scenario, memories: RetrievedMemory[]): SpectralResult {
  const selected = memories.slice(0, 8);
  const texts = [scenarioText(scenario), ...selected.map((memory) => memory.text)];
  const tokenSets = texts.map(tokenSet);
  const nodes = tokenSets.length;
  const adjacency: number[][] = Array.from({ length: nodes }, () => Array(nodes).fill(0));

  let edges = 0;
  for (let i = 0; i < nodes; i += 1) {
    for (let j = i + 1; j < nodes; j += 1) {
      const similarity = cosine(tokenSets[i]!, tokenSets[j]!);
      if (similarity >= 0.08) {
        adjacency[i]![j] = similarity;
        adjacency[j]![i] = similarity;
        edges += 1;
      }
    }
  }

  const currentSimilarities: number[] = [];
  for (let j = 1; j < nodes; j += 1) currentSimilarities.push(adjacency[0]![j]!);
  const averageSimilarity =
    currentSimilarities.length === 0
      ? 0
      : currentSimilarities.reduce((sum, value) => sum + value, 0) / currentSimilarities.length;

  const spectralRadius = nodes > 1 && edges > 0 ? powerIteration(adjacency) : 0;
  const centrality = edges > 0 ? currentSimilarities.reduce((sum, value) => sum + value, 0) / edges : 0;
  const similarityScore = Math.min(1, averageSimilarity * 3);
  // Clean decisions should read as low risk; sparse similarity is novelty, not fraud.
  // Contradictions are added by solvePolicyConstraints() on top of this base.
  const riskIndex = clamp01(
    0.04 + 0.16 * (1 - similarityScore) + 0.1 * (1 - Math.min(1, centrality)),
  );

  return {
    riskIndex: Math.round(riskIndex * 100) / 100,
    spectralRadius: Math.round(spectralRadius * 10000) / 10000,
    nodes,
    edges,
    averageSimilarity: Math.round(averageSimilarity * 10000) / 10000,
  };
}

function powerIteration(adjacency: number[][], iterations = 60): number {
  const n = adjacency.length;
  let vector = Array.from({ length: n }, () => 1 / Math.sqrt(n));
  let lambda = 0;
  for (let step = 0; step < iterations; step += 1) {
    const next = Array(n).fill(0);
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) next[i] += adjacency[i]![j]! * vector[j]!;
    }
    const norm = Math.sqrt(next.reduce((sum, value) => sum + value * value, 0));
    if (norm === 0) return 0;
    vector = next.map((value) => value / norm);
    lambda = 0;
    for (let i = 0; i < n; i += 1) lambda += vector[i]! * next[i]!;
  }
  return Math.max(0, lambda);
}

function tokenSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9.]+/)
      .filter((term) => term.length > 2 && !STOPWORDS.has(term)),
  );
}

function cosine(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const term of a) if (b.has(term)) intersection += 1;
  return intersection / Math.sqrt(a.size * b.size);
}

function scenarioText(scenario: Scenario): string {
  return `${scenario.title} ${scenario.vendorName} ${scenario.category} ${scenario.department} ${scenario.amountUsd} ${scenario.dataClassification} ${scenario.notes}`;
}

function constraint(
  id: string,
  ruleId: string,
  expression: string,
  satisfied: boolean,
  detail: string,
): SolverConstraint {
  return { id, ruleId, expression, satisfied, detail };
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

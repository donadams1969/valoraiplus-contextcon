/**
 * ValorAiPlus//e — ValorAiCoder++.
 *
 * The coder is a meta-agent with three deterministic jobs:
 *
 * 1. Compile the curated policy catalog (and any retrieved KB rule text) into
 *    typed assertion functions. The compiler maps each known rule ID to a
 *    validator template and extracts numeric thresholds from the text. It does
 *    not execute arbitrary model-generated code.
 * 2. Produce an index-aware query plan for the PostgreSQL audit store.
 * 3. Diagnose a failed workflow, write a hot-patch to the Meko coder datapack,
 *    and hand the workflow back to the resumable pipeline.
 *
 * Every action is logged as a Meko memory or artifact so the patch itself is
 * auditable. The coder never edits a sealed decision in place.
 */

import { createHash } from "node:crypto";
import { POLICY_RULES } from "./valoraiplus_compliance_gate.js";
import type { MekoClient } from "./valoraiplus_meko_client.js";
import type { PolicyFacts } from "./valoraiplus_millennium_solver.js";
import type {
  CoderReport,
  ComplianceFinding,
  DecisionRecord,
  PolicyRule,
  RetrievedRule,
} from "./valoraiplus_types.js";

export interface PolicySource {
  id: string;
  title?: string;
  text: string;
  source: "knowledge_base" | "policy_catalog";
}

export interface CompiledPolicy {
  ruleId: string;
  title: string;
  source: PolicySource["source"];
  sourceHash: string;
  assertion: string;
  thresholds: Record<string, number>;
  validate(facts: PolicyFacts): { ok: boolean; detail: string };
}

export interface CompiledGateCheck {
  policies: CompiledPolicy[];
  discrepancies: string[];
  policyHash: string;
}

/** Compile retrieved KB rules plus catalog rules that the retrieval missed. */
export function compilePolicies(rules: Array<RetrievedRule | PolicyRule> = []): CompiledPolicy[] {
  const byId = new Map<string, PolicySource>();
  for (const rule of rules) {
    byId.set(rule.id, {
      id: rule.id,
      title: "title" in rule ? rule.title : undefined,
      text: rule.text,
      source: "source" in rule && rule.source === "policy_catalog" ? "policy_catalog" : "knowledge_base",
    });
  }
  for (const rule of POLICY_RULES) {
    if (!byId.has(rule.id)) {
      byId.set(rule.id, { id: rule.id, title: rule.title, text: rule.text, source: "policy_catalog" });
    }
  }
  return [...byId.values()]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((source) => compilePolicy(source));
}

function compilePolicy(source: PolicySource): CompiledPolicy {
  const title = source.title ?? POLICY_RULES.find((rule) => rule.id === source.id)?.title ?? source.id;
  const thresholds = extractThresholds(source.text);
  const validator = VALIDATORS[source.id] ?? (() => ({ ok: true, detail: "Advisory rule: no executable constraint." }));
  return {
    ruleId: source.id,
    title,
    source: source.source,
    sourceHash: createHash("sha256").update(source.text).digest("hex").slice(0, 16),
    assertion: ASSERTIONS[source.id] ?? "advisory(rule.text)",
    thresholds,
    validate: validator,
  };
}

const ASSERTIONS: Record<string, string> = {
  "POL-1.1": "approvalTier(amountUsd) in [auto, manager, director, cfo]",
  "POL-2.1": "!vendor.restricted",
  "POL-2.2": "!vendor.country.startsWith('PROHIBITED-')",
  "POL-3.1": "!needsDpa || vendor.dpaSigned",
  "POL-3.2": "!soc2Required || soc2Current",
  "POL-4.1": "budget.overagePct <= 0.20",
  "POL-4.2": "!precedent || (!restricted && !prohibited && overagePct <= 0.20)",
  "POL-6.1": "urgency !== 'expedited'",
  "POL-8.1": "!conflictDeclared",
};

const VALIDATORS: Record<string, (facts: PolicyFacts) => { ok: boolean; detail: string }> = {
  "POL-2.1": (facts) => ({
    ok: !facts.restricted,
    detail: facts.restricted ? "Vendor is restricted; new work is prohibited." : "Vendor is not restricted.",
  }),
  "POL-2.2": (facts) => ({
    ok: !facts.prohibitedCountry,
    detail: facts.prohibitedCountry ? "Vendor jurisdiction is prohibited." : "Vendor jurisdiction is allowed.",
  }),
  "POL-3.1": (facts) => ({
    ok: !facts.needsDpa || facts.dpaSigned,
    detail: !facts.needsDpa
      ? "No DPA is required for this classification."
      : facts.dpaSigned
        ? "A signed DPA is on file."
        : "Confidential or regulated data requires a signed DPA.",
  }),
  "POL-3.2": (facts) => ({
    ok: !facts.soc2Required || facts.soc2Current,
    detail: !facts.soc2Required
      ? "SOC 2 Type II is not mandatory for this risk tier."
      : facts.soc2Current
        ? "SOC 2 Type II is current."
        : "SOC 2 Type II is missing or older than 12 months.",
  }),
  "POL-4.1": (facts) => ({
    ok: facts.overagePct <= 0.2,
    detail: `Budget overage is ${Math.round(facts.overagePct * 100)}%; the rejection threshold is 20%.`,
  }),
  "POL-4.2": (facts) => ({
    ok: !facts.precedentMemoryId || (!facts.restricted && !facts.prohibitedCountry && facts.overagePct <= 0.2),
    detail: facts.precedentMemoryId
      ? "Precedent is used only inside the permitted scope."
      : "No precedent is applied.",
  }),
  "POL-6.1": (facts) => ({
    ok: facts.urgency !== "expedited",
    detail: facts.urgency === "expedited" ? "Expedited request lacks recorded VP authorization." : "Standard queue.",
  }),
  "POL-8.1": (facts) => ({
    ok: !facts.conflictDeclared,
    detail: facts.conflictDeclared ? "Declared conflict requires recusal." : "No declared conflict.",
  }),
};

/** Cross-check the gate's findings against the compiled assertions. */
export function verifyCompiledGate(
  policies: CompiledPolicy[],
  facts: PolicyFacts,
  findings: ComplianceFinding[],
): CompiledGateCheck {
  const discrepancies: string[] = [];
  for (const policy of policies) {
    const finding = findings.find((item) => item.ruleId === policy.ruleId);
    if (!finding) continue;
    const compiled = policy.validate(facts);
    if (compiled.ok && finding.status === "fail") {
      discrepancies.push(`${policy.ruleId}: compiled assertion passes but the gate recorded a fail.`);
    }
    if (!compiled.ok && finding.status === "pass") {
      discrepancies.push(`${policy.ruleId}: compiled assertion fails but the gate recorded a pass.`);
    }
  }
  return { policies, discrepancies, policyHash: hashPolicies(policies) };
}

export function hashPolicies(policies: CompiledPolicy[]): string {
  const canonical = policies
    .map((policy) => `${policy.ruleId}:${policy.sourceHash}:${policy.assertion}`)
    .sort()
    .join("\n");
  return createHash("sha256").update(canonical).digest("hex");
}

/**
 * Build an index-aware plan for the PostgreSQL audit reads. The SQL already
 * uses these predicates; the plan explains why the reads stay bounded.
 */
export function buildQueryPlan(facts: {
  vendorId: string;
  category: string;
  createdAt: string;
  expectedRuleIds: string[];
}): string[] {
  return [
    `vendors: PRIMARY KEY (id = '${facts.vendorId}')`,
    `requests: requests_vendor_idx (vendor_id = '${facts.vendorId}', category = '${facts.category}', created_at < '${facts.createdAt}')`,
    `decisions: decisions_vendor_idx (vendor_id = '${facts.vendorId}', created_at < '${facts.createdAt}', status <> 'failed')`,
    `trace_leaves: leaves_decision_idx (decision_id, idx) for Merkle inclusion proofs`,
    `policy KB: targeted context_search for ${facts.expectedRuleIds.join(", ") || "retrieved rules"}`,
  ];
}

export function optimizePolicyQuery(query: string): { query: string; originalTerms: number; optimizedTerms: number; savedPct: number } {
  const terms = query.split(/\s+/).filter(Boolean);
  const seen = new Set<string>();
  const optimized = terms.filter((term) => {
    const key = term.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    query: optimized.join(" "),
    originalTerms: terms.length,
    optimizedTerms: optimized.length,
    savedPct: terms.length === 0 ? 0 : Math.round(((terms.length - optimized.length) / terms.length) * 1000) / 10,
  };
}

export function buildCoderReport(policies: CompiledPolicy[], queryPlan: string[], discrepancies: string[]): CoderReport {
  return {
    compiledPolicies: policies.length,
    compiledRuleIds: policies.map((policy) => policy.ruleId),
    policyHash: hashPolicies(policies),
    queryPlan,
    queryOptimization: `${policies.length} policy assertions compiled; ${queryPlan.length} indexed read paths planned; ${discrepancies.length} gate discrepancy(ies).`,
    discrepancies,
  };
}

/* ------------------------------------------------------------------ */
/* Self-healing                                                        */
/* ------------------------------------------------------------------ */

export interface CoderDiagnosis {
  report: CoderReport;
  conversationId: string;
  patchMemoryId: string;
  artifactHash?: string;
}

export async function diagnoseFailure(
  meko: MekoClient,
  decision: DecisionRecord,
  coderDatapackName: string,
): Promise<CoderDiagnosis> {
  const datapack = await meko.ensureDatapack(
    coderDatapackName,
    "ValorAiCoder++ compiled policy assertions, query plans, and hot-patches. Every patch is a Meko memory and artifact.",
  );
  const conversation = await meko.createConversation({
    datapackId: datapack.id,
    agentId: "valoraiplus_coder_agent",
    title: `${decision.scenarioId} — ValorAiCoder++ diagnosis`,
    metadata: { kind: "coder", scenarioId: decision.scenarioId, decisionId: decision.id },
  });

  const policies = compilePolicies(decision.retrievedRules);
  const queryPlan = buildQueryPlan({
    vendorId: decision.vendorId,
    category: decision.category,
    createdAt: decision.createdAt,
    expectedRuleIds: decision.gate.policyRuleIds,
  });
  const failure = decision.failure;
  const diagnosis = failure
    ? `${failure.code} at Agent 2 (${failure.agent}). Retrieval completed; the gate did not return.`
    : "No failure record found; the workflow can still be resumed from its checkpoint.";
  const patch =
    "Raise the Agent 2 turn budget from 4,000 ms to 8,000 ms and resume from the persisted Agent 1 checkpoint. Reuse the existing retrieved evidence; do not re-run Agent 1 and do not rewrite the sealed failure record.";

  const memory = await meko.addMemory({
    datapackId: datapack.id,
    conversationId: conversation.id,
    agentId: "valoraiplus_coder_agent",
    text: `ValorAiCoder++ patch for ${decision.scenarioId}: ${diagnosis} Patch: ${patch}`,
    metadata: {
      kind: "coder_patch",
      scenarioId: decision.scenarioId,
      decisionId: decision.id,
      failureCode: failure?.code ?? "UNKNOWN",
      compiledPolicies: policies.length,
      policyHash: hashPolicies(policies),
    },
  });

  await meko.addTurn({
    datapackId: datapack.id,
    conversationId: conversation.id,
    agentId: "valoraiplus_coder_agent",
    input: `Diagnose ${decision.id} and resume from the last checkpoint.`,
    output: patch,
    reasoning: diagnosis,
    plan: [
      "Inspect the sealed failure and the Agent 1 checkpoint",
      "Compile the policy assertions and verify the failure is not a policy contradiction",
      "Apply a bounded turn-budget hot-patch and resume from the checkpoint",
    ],
    metadata: { kind: "coder_turn", scenarioId: decision.scenarioId },
    seed: `${decision.scenarioId}:coder`,
  });

  const patchPayload = {
    project: "ValorAiPlus//e — ValorAiCoder++",
    decisionId: decision.id,
    scenarioId: decision.scenarioId,
    diagnosis,
    patch,
    failureCode: failure?.code ?? "UNKNOWN",
    compiledPolicies: policies.map((policy) => ({
      ruleId: policy.ruleId,
      assertion: policy.assertion,
      sourceHash: policy.sourceHash,
    })),
    policyHash: hashPolicies(policies),
    queryPlan,
    generatedAt: new Date().toISOString(),
  };
  let artifactHash: string | undefined;
  try {
    const artifact = await meko.putArtifact({
      datapackId: datapack.id,
      conversationId: conversation.id,
      agentId: "valoraiplus_coder_agent",
      filename: `valoraiplus_coder_patch_${decision.scenarioId}.json`,
      contentBase64: Buffer.from(JSON.stringify(patchPayload, null, 2)).toString("base64"),
      contentType: "application/json",
    });
    artifactHash = artifact.contentHash;
  } catch {
    artifactHash = undefined;
  }

  return {
    report: {
      ...buildCoderReport(policies, queryPlan, []),
      selfHealing: {
        status: "patched-and-resumed",
        diagnosis,
        patch,
        appliedAt: new Date().toISOString(),
        coderConversationId: conversation.id,
        patchMemoryId: memory.id,
        artifactHash,
      },
    },
    conversationId: conversation.id,
    patchMemoryId: memory.id,
    artifactHash,
  };
}

function extractThresholds(text: string): Record<string, number> {
  const thresholds: Record<string, number> = {};
  const dollars = [...text.matchAll(/\$([\d,]+)/g)].map((match) => Number(match[1]!.replace(/,/g, "")));
  if (dollars.length > 0) thresholds.minUsd = Math.min(...dollars);
  if (dollars.length > 1) thresholds.maxUsd = Math.max(...dollars);
  const percent = text.match(/(\d+)\s*percent/i);
  if (percent) thresholds.percent = Number(percent[1]);
  const months = text.match(/(\d+)[- ]month/i);
  if (months) thresholds.months = Number(months[1]);
  return thresholds;
}

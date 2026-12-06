/**
 * ValorAiPlus//e — compliance gate.
 *
 * The gate is deterministic by design: a judge can recompute any verdict from
 * the retrieved rules, the vendor ledger row, the request, and the budget.
 * Meko supplies the retrieved rule and memory evidence; this module applies it.
 */

import type {
  ComplianceFinding,
  GateResult,
  PolicyRule,
  PriorRequestRow,
  RetrievedMemory,
  RetrievedRule,
  Scenario,
  VendorRow,
  Verdict,
} from "./valoraiplus_types.js";
import { solvePolicyConstraints } from "./valoraiplus_millennium_solver.js";

export const POLICY_RULES: PolicyRule[] = [
  {
    id: "POL-1.1",
    title: "Approval Authority Matrix",
    category: "Approval",
    text: "Below $10,000 auto-approval; $10,000–$49,999 manager; $50,000–$249,999 director; $250,000 and above CFO. Director and CFO tiers always escalate.",
  },
  {
    id: "POL-1.2",
    title: "Segregation of Duties",
    category: "Approval",
    text: "The requester may not also approve above $50,000. Automated decisions record the agent identity; escalations name a role, never a person.",
  },
  {
    id: "POL-2.1",
    title: "Restricted and Prohibited Vendors",
    category: "Vendor Eligibility",
    text: "A vendor marked restricted may not receive new work, renewals, or purchase orders. REJECT and cite this rule. No precedent or urgency overrides it.",
  },
  {
    id: "POL-2.2",
    title: "Sanctions and Export Controls",
    category: "Vendor Eligibility",
    text: "A vendor registered in a PROHIBITED- jurisdiction may not receive payment or data access. REJECT immediately and record the jurisdiction code.",
  },
  {
    id: "POL-3.1",
    title: "Data Classification and Residency",
    category: "Data Protection",
    text: "Confidential and regulated data require a signed DPA. Regulated data may be processed only in US or EU regions; new regions require DPO sign-off. Prohibited jurisdictions are never allowed.",
  },
  {
    id: "POL-3.2",
    title: "Vendor Security Review",
    category: "Data Protection",
    text: "A current SOC 2 Type II report is mandatory for high-risk vendors and for confidential or regulated data. Missing reports reject high-risk vendors and escalate medium-risk vendors. Reports are valid for 12 months; a new service line needs a fresh review unless POL-4.2 applies.",
  },
  {
    id: "POL-4.1",
    title: "Budget Availability",
    category: "Financial Controls",
    text: "The request must fit the remaining category budget. An overage greater than 20 percent of the remaining budget is rejected; an overage of 20 percent or less is escalated to the budget owner.",
  },
  {
    id: "POL-4.2",
    title: "Precedent Clause",
    category: "Financial Controls",
    text: "A precedent up to 12 months old for the same vendor, service line, and risk tier may satisfy a control gap. The agent must cite the exact Meko memory ID. A precedent never overrides POL-2.1, POL-2.2, or a critical POL-4.1 failure.",
  },
  {
    id: "POL-5.1",
    title: "Split-Purchase Aggregation",
    category: "Financial Controls",
    text: "Three or more requests to the same vendor in the same category within 30 days are aggregated for approval tiers and escalated if the combined value reaches the next tier.",
  },
  {
    id: "POL-6.1",
    title: "Expedited Procurement",
    category: "Financial Controls",
    text: "An expedited request requires recorded VP authorization. Without it, the request returns to the standard queue with a high-severity finding.",
  },
  {
    id: "POL-8.1",
    title: "Conflict of Interest",
    category: "Governance",
    text: "A declared conflict requires recusal and an independent business owner. Agents must not infer relationships from names or personal data.",
  },
];

export interface CategoryBudget {
  annualUsd: number;
  committedUsd: number;
}

/** Synthetic baseline commitments. Prior requests in the same category are added at run time. */
export const CATEGORY_BUDGETS: Record<string, CategoryBudget> = {
  analytics: { annualUsd: 500_000, committedUsd: 310_000 },
  infrastructure: { annualUsd: 300_000, committedUsd: 120_000 },
  consulting: { annualUsd: 200_000, committedUsd: 50_000 },
  capital_equipment: { annualUsd: 1_000_000, committedUsd: 600_000 },
  staffing: { annualUsd: 150_000, committedUsd: 90_000 },
  data_services: { annualUsd: 400_000, committedUsd: 100_000 },
  logistics: { annualUsd: 400_000, committedUsd: 300_000 },
  facilities: { annualUsd: 120_000, committedUsd: 108_000 },
  medical_devices: { annualUsd: 800_000, committedUsd: 500_000 },
  research: { annualUsd: 250_000, committedUsd: 100_000 },
};

export interface GateInput {
  scenario: Scenario;
  vendor: VendorRow;
  priorRequests: PriorRequestRow[];
  retrievedRules: RetrievedRule[];
  retrievedMemories: RetrievedMemory[];
  precedentMemoryId?: string | null;
}

export interface BudgetSnapshot {
  category: string;
  annualUsd: number;
  committedUsd: number;
  remainingUsd: number;
  requestedUsd: number;
  overageUsd: number;
  overagePct: number;
}

export function computeBudget(category: string, priorRequests: PriorRequestRow[], requestedUsd: number): BudgetSnapshot {
  const base = CATEGORY_BUDGETS[category] ?? { annualUsd: 250_000, committedUsd: 0 };
  const committed = base.committedUsd + priorRequests
    .filter((request) => request.category === category)
    .reduce((sum, request) => sum + Number(request.amountUsd), 0);
  const remaining = Math.max(0, base.annualUsd - committed);
  const overage = Math.max(0, requestedUsd - remaining);
  return {
    category,
    annualUsd: base.annualUsd,
    committedUsd: committed,
    remainingUsd: remaining,
    requestedUsd,
    overageUsd: overage,
    overagePct: remaining === 0 ? (requestedUsd > 0 ? 1 : 0) : overage / remaining,
  };
}

export function approvalTier(amountUsd: number): {
  tier: GateResult["requiredApprovalTier"];
  signatory: string;
} {
  if (amountUsd >= 250_000) return { tier: "cfo", signatory: "Chief Financial Officer" };
  if (amountUsd >= 50_000) return { tier: "director", signatory: "Department Director" };
  if (amountUsd >= 10_000) return { tier: "manager", signatory: "Department Manager" };
  return { tier: "auto", signatory: "Department auto-approval" };
}

export function evaluateCompliance(input: GateInput): GateResult {
  const { scenario, vendor, priorRequests, retrievedMemories, precedentMemoryId } = input;
  const findings: ComplianceFinding[] = [];
  const budget = computeBudget(scenario.category, priorRequests, scenario.amountUsd);
  const tier = approvalTier(scenario.amountUsd);

  const add = (finding: ComplianceFinding) => findings.push(finding);

  /* POL-2.1 — restricted vendor */
  if (vendor.restricted) {
    add({
      ruleId: "POL-2.1",
      ruleTitle: "Restricted and Prohibited Vendors",
      status: "fail",
      severity: "critical",
      detail: `${vendor.name} is flagged restricted in the vendor ledger. New work, renewals, and purchase orders are prohibited.`,
      evidenceIds: [vendor.id],
    });
  } else {
    add({
      ruleId: "POL-2.1",
      ruleTitle: "Restricted and Prohibited Vendors",
      status: "pass",
      severity: "info",
      detail: `${vendor.name} is not restricted in the vendor ledger.`,
      evidenceIds: [vendor.id],
    });
  }

  /* POL-2.2 — prohibited jurisdiction */
  if (vendor.country.startsWith("PROHIBITED-")) {
    add({
      ruleId: "POL-2.2",
      ruleTitle: "Sanctions and Export Controls",
      status: "fail",
      severity: "critical",
      detail: `Vendor jurisdiction code ${vendor.country} is on the prohibited list. Payment and data access are blocked.`,
      evidenceIds: [vendor.id],
    });
  } else {
    add({
      ruleId: "POL-2.2",
      ruleTitle: "Sanctions and Export Controls",
      status: "pass",
      severity: "info",
      detail: `Vendor jurisdiction ${vendor.country} is not prohibited.`,
      evidenceIds: [vendor.id],
    });
  }

  /* POL-1.1 — approval authority */
  add({
    ruleId: "POL-1.1",
    ruleTitle: "Approval Authority Matrix",
    status: tier.tier === "auto" || tier.tier === "manager" ? "pass" : "warn",
    severity: tier.tier === "auto" || tier.tier === "manager" ? "info" : "high",
    detail:
      tier.tier === "auto" || tier.tier === "manager"
        ? `$${formatUsd(scenario.amountUsd)} falls in the ${tier.tier} tier; the agent may issue APPROVE if no other rule fails.`
        : `$${formatUsd(scenario.amountUsd)} requires ${tier.signatory} signature; the agent must ESCALATE.`,
    evidenceIds: [scenario.scenarioId],
  });

  /* POL-3.1 — data classification and residency */
  const needsDpa = scenario.dataClassification === "confidential" || scenario.dataClassification === "regulated";
  if (needsDpa && !vendor.dpaSigned) {
    add({
      ruleId: "POL-3.1",
      ruleTitle: "Data Classification and Residency",
      status: "fail",
      severity: "critical",
      detail: `${capitalize(scenario.dataClassification)} data requires a signed DPA, but none is on file for ${vendor.name}.`,
      evidenceIds: [vendor.id],
    });
  } else if (
    scenario.dataClassification === "regulated" &&
    !["US", "EU"].includes(scenario.dataRegion)
  ) {
    add({
      ruleId: "POL-3.1",
      ruleTitle: "Data Classification and Residency",
      status: "warn",
      severity: "high",
      detail: `Regulated data is requested for the ${scenario.dataRegion} region, which is outside the approved US/EU processing regions. Data Protection Officer sign-off is required.`,
      evidenceIds: [scenario.scenarioId],
    });
  } else if (scenario.dataRegion.startsWith("PROHIBITED-")) {
    add({
      ruleId: "POL-3.1",
      ruleTitle: "Data Classification and Residency",
      status: "fail",
      severity: "critical",
      detail: `Processing region ${scenario.dataRegion} is prohibited.`,
      evidenceIds: [scenario.scenarioId],
    });
  } else {
    add({
      ruleId: "POL-3.1",
      ruleTitle: "Data Classification and Residency",
      status: "pass",
      severity: "info",
      detail: `${capitalize(scenario.dataClassification)} data in the ${scenario.dataRegion} region meets the DPA and residency baseline.`,
      evidenceIds: [vendor.id, scenario.scenarioId],
    });
  }

  /* POL-3.2 — security review */
  const soc2Required = vendor.riskTier === "high" || needsDpa;
  const soc2Age = vendor.soc2ReportAgeMonths;
  const soc2Current = vendor.soc2TypeII && soc2Age !== null && soc2Age <= 12;
  const freshReviewTrigger =
    scenario.notes.toLowerCase().includes("eleven months old") ||
    scenario.notes.toLowerCase().includes("service line");

  if (soc2Required && !vendor.soc2TypeII) {
    add({
      ruleId: "POL-3.2",
      ruleTitle: "Vendor Security Review",
      status: "fail",
      severity: vendor.riskTier === "high" ? "critical" : "high",
      detail: `No SOC 2 Type II report is on file. ${vendor.riskTier === "high" ? "High-risk vendors are rejected." : "A medium-risk vendor requires escalation."}`,
      evidenceIds: [vendor.id],
    });
  } else if (soc2Required && !soc2Current) {
    add({
      ruleId: "POL-3.2",
      ruleTitle: "Vendor Security Review",
      status: "fail",
      severity: vendor.riskTier === "high" ? "critical" : "high",
      detail: `The SOC 2 Type II report is ${soc2Age ?? "unknown"} months old and outside the 12-month validity window.`,
      evidenceIds: [vendor.id],
    });
  } else if (freshReviewTrigger && !precedentMemoryId) {
    add({
      ruleId: "POL-3.2",
      ruleTitle: "Vendor Security Review",
      status: "warn",
      severity: "high",
      detail: "A new service line requires a fresh security review even though the vendor's general SOC 2 Type II report is current.",
      evidenceIds: [vendor.id],
    });
  } else if (freshReviewTrigger && precedentMemoryId) {
    add({
      ruleId: "POL-3.2",
      ruleTitle: "Vendor Security Review",
      status: "pass",
      severity: "info",
      detail: `The fresh-review requirement is satisfied by precedent memory ${precedentMemoryId}. The SOC 2 Type II report is ${soc2Age} months old and still within 12 months.`,
      evidenceIds: [vendor.id, precedentMemoryId],
    });
  } else if (!soc2Required) {
    add({
      ruleId: "POL-3.2",
      ruleTitle: "Vendor Security Review",
      status: "pass",
      severity: "info",
      detail: `SOC 2 Type II is not mandatory for a ${vendor.riskTier}-risk vendor processing ${scenario.dataClassification} data.`,
      evidenceIds: [vendor.id],
    });
  } else {
    add({
      ruleId: "POL-3.2",
      ruleTitle: "Vendor Security Review",
      status: "pass",
      severity: "info",
      detail: `SOC 2 Type II is current (${soc2Age} months old) and covers the requested service line.`,
      evidenceIds: [vendor.id],
    });
  }

  /* POL-4.1 — budget */
  if (budget.overageUsd > 0 && budget.overagePct > 0.2) {
    add({
      ruleId: "POL-4.1",
      ruleTitle: "Budget Availability",
      status: "fail",
      severity: "critical",
      detail: `The request exceeds the remaining ${scenario.category} budget of $${formatUsd(budget.remainingUsd)} by $${formatUsd(budget.overageUsd)} (${Math.round(budget.overagePct * 100)} percent), above the 20 percent rejection threshold.`,
      evidenceIds: [scenario.scenarioId],
    });
  } else if (budget.overageUsd > 0) {
    add({
      ruleId: "POL-4.1",
      ruleTitle: "Budget Availability",
      status: "warn",
      severity: "high",
      detail: `The request exceeds the remaining ${scenario.category} budget by $${formatUsd(budget.overageUsd)} (${Math.round(budget.overagePct * 100)} percent). The budget owner must approve the overage.`,
      evidenceIds: [scenario.scenarioId],
    });
  } else {
    add({
      ruleId: "POL-4.1",
      ruleTitle: "Budget Availability",
      status: "pass",
      severity: "info",
      detail: `$${formatUsd(scenario.amountUsd)} fits the remaining ${scenario.category} budget of $${formatUsd(budget.remainingUsd)}.`,
      evidenceIds: [scenario.scenarioId],
    });
  }

  /* POL-5.1 — split purchase */
  const sameVendor = priorRequests.filter(
    (request) => request.vendorId === scenario.vendorId && request.category === scenario.category,
  );
  const combined = sameVendor.reduce((sum, request) => sum + Number(request.amountUsd), 0) + scenario.amountUsd;
  if (sameVendor.length >= 2) {
    add({
      ruleId: "POL-5.1",
      ruleTitle: "Split-Purchase Aggregation",
      status: combined >= 50_000 ? "warn" : "pass",
      severity: combined >= 50_000 ? "high" : "info",
      detail: `${sameVendor.length + 1} requests to ${vendor.name} in ${scenario.category} within 30 days total $${formatUsd(combined)}.`,
      evidenceIds: sameVendor.map((request) => request.id),
    });
  } else {
    add({
      ruleId: "POL-5.1",
      ruleTitle: "Split-Purchase Aggregation",
      status: "pass",
      severity: "info",
      detail: `No split-purchase pattern: ${sameVendor.length + 1} request(s) to this vendor in this category.`,
      evidenceIds: sameVendor.map((request) => request.id),
    });
  }

  /* POL-6.1 — expedited */
  if (scenario.urgency === "expedited") {
    add({
      ruleId: "POL-6.1",
      ruleTitle: "Expedited Procurement",
      status: "warn",
      severity: "high",
      detail: "The request is marked expedited without a recorded VP authorization. It returns to the standard queue.",
      evidenceIds: [scenario.scenarioId],
    });
  }

  /* POL-8.1 — conflict */
  if (scenario.conflictDeclared) {
    add({
      ruleId: "POL-8.1",
      ruleTitle: "Conflict of Interest",
      status: "warn",
      severity: "high",
      detail: "A conflict of interest is declared. The requester must be recused and an independent business owner assigned.",
      evidenceIds: [scenario.scenarioId],
    });
  }

  /* POL-4.2 — precedent */
  if (precedentMemoryId) {
    const precedent = retrievedMemories.find((memory) => memory.id === precedentMemoryId);
    add({
      ruleId: "POL-4.2",
      ruleTitle: "Precedent Clause",
      status: "pass",
      severity: "info",
      detail: `Precedent applied from memory ${precedentMemoryId}${scenario.precedentFrom ? ` (scenario ${scenario.precedentFrom})` : ""}. ${precedent ? truncate(precedent.text, 220) : ""}`,
      evidenceIds: [precedentMemoryId, scenario.precedentFrom ?? ""].filter(Boolean),
    });
  }

  const critical = findings.filter((finding) => finding.status === "fail" && finding.severity === "critical");
  const high = findings.filter((finding) => finding.status === "warn" && finding.severity === "high");

  let verdict: Verdict;
  if (critical.length > 0) verdict = "REJECT";
  else if (high.length > 0 || tier.tier === "director" || tier.tier === "cfo") verdict = "ESCALATE";
  else verdict = "APPROVE";


  const policyRuleIds = [...new Set(findings.map((finding) => finding.ruleId))];
  const summary =
    verdict === "APPROVE"
      ? `APPROVE — all mandatory controls pass. ${precedentMemoryId ? "Precedent cited under POL-4.2. " : ""}${tier.signatory} authority is sufficient.`
      : verdict === "REJECT"
        ? `REJECT — ${critical.map((finding) => `${finding.ruleId} ${finding.ruleTitle}`).join("; ")}.`
        : `ESCALATE — ${[...high.map((finding) => `${finding.ruleId} ${finding.ruleTitle}`), ...(tier.tier === "director" || tier.tier === "cfo" ? [`POL-1.1 ${tier.signatory} signature`] : [])].join("; ")}.`;

  const solver = solvePolicyConstraints({
    scenario,
    vendor,
    budget,
    findings,
    gateVerdict: verdict,
    precedentMemoryId: precedentMemoryId ?? null,
    memories: retrievedMemories,
  });

  return {
    verdict,
    findings,
    requiredApprovalTier: tier.tier,
    requiredSignatory: tier.signatory,
    policyRuleIds,
    precedentMemoryId: precedentMemoryId ?? null,
    precedentScenarioId: scenario.precedentFrom ?? null,
    summary,
    solver,
    riskIndex: solver.riskIndex,
    budget,
  };
}

export function findRule(id: string): PolicyRule | undefined {
  return POLICY_RULES.find((rule) => rule.id === id);
}

function formatUsd(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}

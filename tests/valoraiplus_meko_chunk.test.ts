import { describe, expect, it } from "vitest";
import { splitPolicyChunk } from "@valoraiplus/core";

describe("Meko knowledge chunk normalization", () => {
  const mekoChunk = [
    "Document: valoraiplus_policies",
    "Section: ValorAiPlus//e®©™ Procurement & Compliance Policy Playbook > 3. Data Protection and Security > POL-3.2 Vendor Security Review",
    "",
    "A current SOC 2 Type II report is mandatory for high-risk vendors. A new service line",
    "requires a fresh review unless a documented precedent covers it under POL-4.2.",
    "",
    "Document: valoraiplus_policies",
    "Section: ValorAiPlus//e®©™ Procurement & Compliance Policy Playbook > 4. Financial Controls > POL-4.2 Precedent Clause",
    "",
    "A precedent up to twelve months old may satisfy a control gap. Cite the exact memory ID.",
    "A precedent never overrides POL-2.1 or POL-2.2.",
  ].join("\n");

  it("splits Meko's rendered Section headings into separate rules", () => {
    const rules = splitPolicyChunk(mekoChunk, 0.91);
    expect(rules.map((rule) => rule.id)).toEqual(["POL-3.2", "POL-4.2"]);
    expect(rules[0]!.text).toContain("SOC 2 Type II report");
    expect(rules[0]!.text).not.toContain("A precedent up to twelve months");
    expect(rules[1]!.text).toContain("A precedent up to twelve months");
    expect(rules[1]!.text).not.toContain("SOC 2 Type II report");
  });

  it("strips document and section prefixes but keeps the rule body", () => {
    const [rule] = splitPolicyChunk(mekoChunk);
    expect(rule!.text.startsWith("POL-3.2 Vendor Security Review")).toBe(true);
    expect(rule!.text).not.toContain("Document:");
    expect(rule!.text).not.toContain("Section:");
    expect(rule!.score).toBeUndefined();
  });

  it("supports markdown headings and ignores body cross-references", () => {
    const rules = splitPolicyChunk(
      [
        "### POL-1.1 Approval Authority Matrix",
        "Manager tier applies from $10,000 to $49,999.",
        "",
        "### POL-4.2 Precedent Clause",
        "A precedent never overrides POL-2.1. See POL-1.1 for tiers.",
      ].join("\n"),
    );
    expect(rules.map((rule) => rule.id)).toEqual(["POL-1.1", "POL-4.2"]);
    expect(rules[1]!.text).toContain("never overrides POL-2.1");
  });
});

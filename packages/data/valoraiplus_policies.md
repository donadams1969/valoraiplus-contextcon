# ValorAiPlus//e®©™ Procurement & Compliance Policy Playbook

**Document:** VAP-POL-2026.4  
**Owner:** Office of the Chief Procurement Officer (synthetic)  
**Effective:** 1 December 2026  
**Applies to:** Every procurement, vendor engagement, and renewal processed by ValorAiAgent++.

This playbook is the authoritative policy source for the three-agent pipeline. Each numbered
section is a retrieval unit in the Meko knowledge base. A decision may cite only a rule that was
retrieved by the Compliance & Risk Agent and recorded in its decision trace.

## 1. Approval Authority

### POL-1.1 Approval Authority Matrix

The approval tier is determined by the total contract value in US dollars.

| Total contract value | Required approval | Agent handling |
|---|---|---|
| $0 – $9,999.99 | Department auto-approval | APPROVE when no other rule fails |
| $10,000 – $49,999.99 | Department manager | APPROVE when no other rule fails |
| $50,000 – $249,999.99 | Director | ESCALATE to the director for signature |
| $250,000 and above | Chief Financial Officer | ESCALATE to the CFO for signature |

An agent may issue APPROVE only at or below the manager tier. Director and CFO tiers always
produce ESCALATE, with the required signatory named in the explanation. A higher tier is never
downgraded because the vendor is familiar or the request is urgent.

### POL-1.2 Segregation of Duties

The agent that records the request may not also sign the final approval at director level or above.
Automated decisions are recorded under the agent identity that produced them, and every escalation
names a human role, never a named individual. The same role may not both request and approve a
contract above $50,000.

## 2. Vendor Eligibility

### POL-2.1 Restricted and Prohibited Vendors

A vendor marked `restricted = true` in the vendor ledger is prohibited from receiving new work,
renewals, or purchase orders. The Compliance & Risk Agent must issue REJECT and cite this rule.
No precedent, urgency flag, or executive request overrides a restricted-vendor flag. Removing a
restriction requires a completed remediation case and a written clearance from the Chief Compliance
Officer; neither can be created by an agent.

### POL-2.2 Sanctions and Export Controls

A vendor whose registered country is on the prohibited-jurisdiction list may not receive any
payment or data access. The list is maintained in the vendor ledger as `country` values beginning
with `PROHIBITED-`. A match is a critical failure: REJECT immediately and record the jurisdiction
code. Agents must not attempt to route work through a reseller, affiliate, or managed-service
provider to avoid this rule.

## 3. Data Protection and Security

### POL-3.1 Data Classification and Residency

Every request carries a data classification: `public`, `internal`, `confidential`, or `regulated`.
The minimum controls are:

| Classification | DPA required | Approved processing regions | Additional control |
|---|---|---|---|
| public | No | Any | None |
| internal | No | US, EU | Annual security review |
| confidential | Yes | US, EU | Encryption at rest and in transit |
| regulated | Yes | US, EU | SOC 2 Type II, DPO sign-off for new regions |

A missing Data Processing Agreement (DPA) for confidential or regulated data is a critical failure:
REJECT and cite POL-3.1. A regulated workload outside the approved US/EU regions is a high-severity
finding: ESCALATE to the Data Protection Officer. Regulated data may never be processed in a
prohibited jurisdiction.

### POL-3.2 Vendor Security Review

A current SOC 2 Type II report is mandatory for every vendor with risk tier `high` and for every
vendor processing confidential or regulated data. A missing report is a critical failure for high-
risk vendors (REJECT) and a high-severity finding for medium-risk vendors (ESCALATE). Reports are
valid for twelve months from the report date. A new service line requires a fresh review even when
the vendor's general report is current, unless a documented precedent covers the same service line
under POL-4.2.

## 4. Financial Controls

### POL-4.1 Budget Availability

The requesting department must hold sufficient remaining budget in the request's category. The
ledger records the annual budget and year-to-date commitments. If the request exceeds the remaining
budget, the agent must reject the request when the overage is greater than 20 percent of the
remaining budget. An overage of 20 percent or less is a high-severity finding and is escalated to
the budget owner. Agents may not split a purchase to fit under a budget line.

### POL-4.2 Precedent Clause

A prior approval may satisfy a control gap when all of the following are true: the precedent is no
more than twelve months old; it covers the same vendor, service line, and risk tier; the original
approval was recorded by a director or above, or was a manager-level approval with no open
conditions; and the precedent memory is retrieved from the shared compliance datapack during the
current decision. The agent must cite the exact Meko memory ID in the finding and in the final
explanation. A precedent never overrides POL-2.1, POL-2.2, or a critical failure under POL-4.1.

### POL-5.1 Split-Purchase Aggregation

Three or more requests to the same vendor in the same category within thirty calendar days are
aggregated for approval-tier purposes. If the combined value reaches the next approval tier, the
agent must escalate to that tier's signatory even when each individual request is below the
threshold. Two requests are not aggregated. The agent must show the prior request IDs and the
combined value in the trace.

### POL-6.1 Expedited Procurement

An `expedited` request requires a written vice-presidential authorization recorded in the request
metadata. Without it, the agent must downgrade the request to the standard queue and record a
high-severity finding. Urgency never removes a required control, approval tier, or vendor
eligibility check.

## 5. Audit and Evidence

### POL-7.1 Decision Record and Evidence Retention

Every decision must record the requesting scenario, vendor ledger rows, retrieved policy rule IDs,
retrieved memory IDs, compliance gate findings, and all three agent turns. The complete decision
trace is hashed into a SHA-256 Merkle tree and sealed with a `STPAUL_NODE_SEALED` manifest. The
manifest and its Ed25519 signature are stored in the structured audit database and as a Meko
artifact. A decision without a verifiable manifest is not an approval and must not be paid.

### POL-7.2 Replay and Resume

A workflow that fails mid-decision must persist a checkpoint after the Intake Agent completes. A
resumed workflow must load that checkpoint, skip the completed Intake Agent, and record the skip in
the trace. Re-running a completed agent is prohibited because it can create duplicate memories and
duplicate side effects. Every resume records the checkpoint ID, the failing step, and the agent that
continued the work.

### POL-8.1 Conflict of Interest

A requester with a declared relationship to a vendor must be recused. The request metadata field
`conflictDeclared` must be `false` before an agent may approve. A declared conflict is a high-
severity finding and requires an independent business owner to take over the request. Agents must
not infer relationships from names or personal data; only the declared field is authoritative.

---

*ValorAiPlus//e®©™ is a Valor Ai+ product. That's Edutainment. This playbook contains synthetic
policy text for a hackathon demonstration and is not legal or procurement advice.*

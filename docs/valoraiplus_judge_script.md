# The 2-minute judge script

**Setup:** `pnpm setup` (leaves VAP-012 paused), then `pnpm dev`, then open
`http://localhost:3000`.

The goal is not to watch a chatbot. The goal is to inspect a decision, its context,
its evidence, and its seal — then break the seal on purpose.

## 0:00 — The claim

![Home page](screenshots/valoraiplus_home.webp)

The home page states the claim in one line: **"Show your work. Then prove it."**
Three counters are visible: 12 synthetic decisions, 12 Merkle-verified traces, and
the measured context-token reduction.

The header shows the data mode. **Live Meko + PostgreSQL** means the app is reading
the real stores. **Mock Meko — labelled** and **Snapshot mode — read only** are never
presented as live.

## 0:20 — Step 1: Open a decision

Open **VAP-001 — Analytics platform renewal — Northwind Analytics**.

![Decision page](screenshots/valoraiplus_decision.webp)

Read the verdict card:

- **APPROVE** for **$42,000**.
- The one-sentence verdict: *"Approved Northwind Analytics for analytics platform renewal at $42,000."*
- The **because** clause names **POL-1.1 Approval Authority Matrix** and the manager tier.
- The approval chip says **manager · Department Manager**.
- The gate snapshot shows every check passed.

The right rail already shows a green **Verified** badge because the page re-verifies
on load.

Below the gate, the **Context flow, solver, and compiler evidence** panel shows the
three upgrade components on the same decision:

- **ValorIntellitreeFlow** metrics: context velocity, token pressure, retrieval
  viscosity, flow-pruned tokens, and one vector per agent.
- **Millennium solver**: 9/9 constraints satisfied, zero contradictions, and the
  spectral Risk Index (0.30 for VAP-001).
- **ValorAiCoder++**: 11 compiled policy assertions, the indexed read-path count,
  zero gate discrepancies, and the policy hash that is also sealed in leaf 5.

![Context flow, solver, and compiler evidence](screenshots/valoraiplus_flow_panel.webp)

## 0:40 — Step 2: Inspect the trace

Scroll to **What each agent actually did**.

![Execution trace and retrieved Meko context](screenshots/valoraiplus_trace_timeline.webp)

Each turn is color-coded and timestamped:

- **Agent 1 — Intake** (blue): three PostgreSQL queries, one Meko `context_search`,
  one `memory_add`, one conversation turn. The retrieved memory IDs and the written
  memory ID are listed.
- **Agent 2 — Compliance & Risk** (amber): the primary `context_search`, a targeted
  knowledge-base search for a missing rule, and the gate verdict. Every policy
  finding is shown with pass/warn/fail.
- **Agent 3 — Decision & Audit** (emerald): the plain-English verdict, two durable
  memory writes (a learning and the VAP-001 precedent), and the seal.

Open **Tool calls and evidence** on each turn to see the SQL text, the Meko datapack
name, the memory IDs, and the duration.

## 1:00 — Step 3: Verify the seal

In the **Merkle integrity proof** panel, press **Verify trace**.

Expected result:

- Badge: **Verified** (green).
- Stored root and recomputed root are identical.
- Leaves: 7 · schema v1.0 · STPAUL_NODE_SEALED.
- Meko digest: **verified**, with the combined digest of the three agent-owned
  conversations.
- Ed25519 signature: **valid**.
- The inclusion proof for leaf 5 (`gate_verdict`) shows three sibling steps and the
  root.

This is a dual-source check: the root is recomputed from PostgreSQL leaves, and the
Meko conversations are re-fetched and re-hashed.

## 1:20 — Step 4: Simulate tamper

Press **Simulate tamper**.

![Tamper state](screenshots/valoraiplus_tamper.webp)

Expected result:

- Badge: **Tamper detected** (red).
- The recomputed root changes.
- The mutated gate leaf's inclusion proof is **false** against the stored root.
- The panel shows the original and tampered leaf hashes.
- The database and Meko are untouched; the note says **in-memory only**.

Press **Verify trace** to restore the green state.

## 1:40 — Step 5: Resume a failure

Return to the feed and open **VAP-012 — Research services purchase — Summit Research**
(the amber **Paused — resumable** row).

![Resume state](screenshots/valoraiplus_resume.webp)

Expected result:

- The verdict card says **ESCALATE** and **Paused — resumable**.
- The checkpoint banner names `wf_VAP-012` and explains that Agent 2 timed out after
  retrieval.
- Press **Resume from Agent 1 checkpoint**.
- The page refreshes to a **Resumed from checkpoint** record with verdict **APPROVE**.
- The trace shows Agent 1 with a **Skipped on resume** badge; Agents 2 and 3 ran.
- Agent 2's tool calls include `coder_self_heal`; the flow panel reports
  **patched-and-resumed**, and the patch memory ID is recorded in the trace.
- The manifest shows `previousRoot` (the failed root) and the resume marker.
- Verification is green again.

## 2:00 — The close

Return to the home page and scroll to the benchmark. The measured table shows the
baseline and Meko arms at equal decision quality, plus the context velocity and
flow-pruned tokens for each arm. The point is not that Meko is "faster" — retrieval
costs latency. The point is that the agent can show exactly which context it used,
and the auditor can recompute the seal from both stores.

![Measured benchmark](screenshots/valoraiplus_benchmark.webp)

**What the judge should remember:**

1. Every agent action is attributable.
2. Every retrieved rule and memory has an ID.
3. Every decision has a signed, reproducible root.
4. Tampering is detectable without mutating the source data.
5. A failed workflow resumes from a checkpoint without repeating completed work.

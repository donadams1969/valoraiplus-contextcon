# ValorAiPlus//e®©™ — ValorAiAgent++

**An auditable three-agent compliance and procurement approval pipeline for YugabyteDB ContextCon, Challenge 7: Show Your Work.**

**Permanent judge mirror:** [donadams1969.github.io/valoraiplus-contextcon](https://donadams1969.github.io/valoraiplus-contextcon/) — all 12 sealed decisions, the flow panel, and build-time Merkle verification, with no install required. The mirror is read-only; resume runs in the live stack described below.

[![CI](https://github.com/donadams1969/valoraiplus-contextcon/actions/workflows/ci.yml/badge.svg)](https://github.com/donadams1969/valoraiplus-contextcon/actions/workflows/ci.yml)

ValorAiAgent++ uses **Meko** as the shared context layer and **PostgreSQL 16 / YugabyteDB YSQL** as the structured audit store. Every decision ships with a replayable agent trace, the exact policy and memory IDs the agents retrieved, the PostgreSQL rows they read, a deterministic policy gate, and an **Ed25519-signed Merkle manifest** that can be verified against both stores.

The upgraded build adds three inspectable components on top of the three-agent pipeline: **ValorAiCoder++** compiles the policy playbook into executable checks and can diagnose and patch a failing run; the **Navier-Stokes Context Flow Engine** measures how context moves through each agent (velocity, pressure, viscosity, pruning); and the **Millennium solver** independently re-derives the verdict from nine constraints while a spectral anomaly scorer produces a 0.00–1.00 Risk Index. All three are deterministic heuristics, not physical simulations or trained models, and they are labelled as such in the UI.

> **Synthetic data only.** All vendors, requests, and amounts are fictional. No real credentials or PII are included. Mock mode is labelled everywhere and is never presented as real Meko.

**Authored by Donny Gillson SGAU · That's Edutainment**  
Landing pages: [www.18fu.ai](https://www.18fu.ai) · [www.18fu.cash](https://www.18fu.cash)

---

## The 2-minute judge test

The interface is built around five inspectable steps. Each step takes about 20 seconds.

| Step | What to do | What you should see |
|---|---|---|
| **1. Open a decision** | Open [`/decision/dec_VAP-001`](http://localhost:3000/decision/dec_VAP-001) after `pnpm dev`. | A $42,000 analytics approval with a one-sentence verdict, the "because" clause, and **POL-1.1** as the cited rule. |
| **2. Inspect the trace** | Scroll to **What each agent actually did**. | Three color-coded agent turns. Every PostgreSQL query, Meko `context_search`, memory write, gate check, and conversation turn is timestamped and attributed. |
| **3. Verify the seal** | Press **Verify trace** in the Merkle panel. | Green **Verified** badge. The root is recomputed from the seven PostgreSQL leaves, the three agent-owned Meko conversations are re-fetched, and the combined digest plus Ed25519 signature are checked. |
| **4. Simulate tamper** | Press **Simulate tamper**. | Red **Tamper detected** badge. The gate leaf is mutated in memory, the recomputed root no longer matches, and its inclusion proof fails against the stored root. The database and Meko are untouched. Press **Verify trace** to restore the green state. |
| **5. Resume a failure** | Run `pnpm setup -- --force`, then open **VAP-012** and press **Resume from Agent 1 checkpoint**. | Agent 2 times out after retrieval. Resume skips Agent 1 (marked **Skipped on resume**), continues at Agent 2, and seals a new manifest whose `previousRoot` points at the failed trace. ValorAiCoder++ diagnoses the failure, logs a patch to the coder datapack, and the flow panel shows the patched-and-resumed status. |

![Decision page](docs/screenshots/valoraiplus_decision.webp)

A longer, screenshot-led walkthrough is in [`docs/valoraiplus_judge_script.md`](docs/valoraiplus_judge_script.md).

---

## Demo video (4 min 0 s)

[`video/ValorAiAgent_ContextCon_Demo.mp4`](video/ValorAiAgent_ContextCon_Demo.mp4) follows the same five-step path against the live Meko + PostgreSQL instance, then shows the measured benchmark and the failure/resume trace. It is 1920x1080 H.264/AAC with synthetic narration. The scene-by-scene script and timing table are in [`video/valoraiplus_demo_script.md`](video/valoraiplus_demo_script.md).

**Public copy:** [watch the demo](https://files.manuscdn.com/user_upload_by_module/session_file/310419663031533189/STFaCzdYXXinYArX.mp4) *(direct MP4; replace with the YouTube/Vimeo link when published).*

---

## Quick start

### Prerequisites

- **Node.js 22+** and **pnpm 11+**
- **PostgreSQL 16** (or YugabyteDB YSQL), reachable at `DATABASE_URL`
- **Meko** installed locally. The verified version for this build is **1.20261126.1**. Start the server with `meko serve`; `meko token` prints the client token.

### One command

```bash
git clone https://github.com/donadams1969/valoraiplus-contextcon.git
cd valoraiplus-contextcon
docker compose up -d postgres          # or point DATABASE_URL at your own Postgres/YugabyteDB
pnpm install
pnpm setup                             # creates .env, migrates, seeds, runs 12 scenarios, benchmarks
pnpm dev                               # http://localhost:3000
```

`pnpm setup` is idempotent for completed scenarios. It leaves **VAP-012 paused** on a fresh run so the resume button is available. Use `pnpm setup -- --force` to reset PostgreSQL rows and Meko conversations/memories and rebuild the demo from scratch.

To complete all twelve scenarios from the command line:

```bash
pnpm scenarios      # runs 001–011, then resumes VAP-012; verifies every trace
pnpm benchmark      # 10 measured runs × 12 scenarios
pnpm test           # Merkle, gate, and integration tests (uses valoraiplus_test)
```

### Offline mock mode

```bash
MOCK_MEKO=true pnpm setup
MOCK_MEKO=true pnpm dev
```

The header changes to **Mock Meko — labelled**, the verification panel reports `mode: mock`, and the README benchmark is not regenerated from mock numbers. Mock mode is useful for a laptop without Meko, not for claiming Meko results.

### Environment contract

| Variable | Required | Meaning |
|---|---|---|
| `MEKO_API_KEY` | live mode | Meko client token from `meko token` (64 hex characters). Not a cloud API key. |
| `MEKO_BASE_URL` | live mode | Defaults to `http://127.0.0.1:7777`. |
| `DATABASE_URL` | yes | PostgreSQL or YugabyteDB YSQL connection string. |
| `VALOR_SIGNING_SEED` | yes | Seed for the Ed25519 manifest key. Generated by `pnpm setup`; never commit `.env`. |
| `MOCK_MEKO` | no | `true` selects the in-memory mock. Always labelled. |
| `VALOR_DATA_MODE` | no | `postgres` (default) or `snapshot` (read-only export). |
| `LLM_API_KEY` | no | Optional narrative polish. The pipeline is deterministic without it. |
| `LLM_MODEL` | no | Model label used in traces and benchmark cost. |
| `LLM_INPUT_PRICE_PER_M` | no | List price used only for the benchmark cost column. |
| `PORT` | no | Web port, default `3000`. |

The web app loads the repository-root `.env` at startup. `.env` is gitignored; `.env.example` contains no populated secrets.

---

## Architecture

```mermaid
flowchart LR
  U[Judge / operator] --> W[Next.js judge UI]
  W --> A1[Agent 1 · Intake]
  A1 -->|SQL: vendor, prior requests, prior decisions| PG[(PostgreSQL / YugabyteDB)]
  A1 -->|context_search| MI[(Meko intake datapack)]
  A1 -->|checkpoint + intake memory| PG
  A1 --> A2[Agent 2 · Compliance & Risk]
  A2 -->|policy KB + collective memory| MC[(Meko compliance datapack)]
  A2 -->|compiled policies + query plan| C[(Meko coder datapack)]
  A2 --> G{Deterministic policy gate}
  A2 --> S[Millennium solver · 9 constraints + spectral risk]
  G --> S
  G --> A3[Agent 3 · Decision & Audit]
  S --> A3
  A3 -->|durable learnings + precedent| MC
  A3 -->|7 trace leaves + signed manifest| PG
  A3 -->|sealed audit artifact| MC
  A1 --> F[Navier-Stokes Context Flow Engine]
  A2 --> F
  A3 --> F
  PG --> V[Verify: recompute root + re-fetch Meko + Ed25519]
  MC --> V
  C --> V
  V --> W
```

### Why two stores?

**Meko is the context layer.** It holds the vendor onboarding corpus (`valoraiplus_intake_dp`), the policy knowledge base and collective compliance memory (`valoraiplus_compliance_dp`), the compiled policy catalog and self-heal patches (`valoraiplus_coder_dp`), per-request agent conversations, and sealed audit artifacts. Retrieval is scoped by datapack and agent, so the trace shows *what context the agent actually saw*, not a reconstructed prompt.

**PostgreSQL/YugabyteDB is the structured audit store.** It holds vendors, requests, decisions, checkpoints, the seven canonical trace leaves, and the signed manifests. The schema avoids extensions and vendor-only types so the same migration runs on PostgreSQL 16 and YugabyteDB YSQL.

Meko conversations are **agent-owned**: a conversation created by the Intake Agent cannot receive a turn from the Decision Agent. The pipeline therefore creates **three linked conversations per request** (one per agent) and seals a combined digest across all three. This is a verified platform behavior, documented in [`docs/valoraiplus_meko_mapping.md`](docs/valoraiplus_meko_mapping.md).

### The three agents

| Agent | Responsibility | Writes |
|---|---|---|
| **Agent 1 · Intake** | Load the vendor ledger and prior commitments from PostgreSQL; retrieve vendor onboarding memory from Meko; persist a resumable checkpoint. | Intake memory, Agent 1 conversation turn, checkpoint |
| **Agent 2 · Compliance & Risk** | Retrieve policy rules and collective memory; resolve precedent by exact memory ID; run the deterministic gate. | Agent 2 conversation turn, gate findings |
| **Agent 3 · Decision & Audit** | Compose the plain-English verdict; write durable learnings and a precedent memory; seal the Merkle manifest and artifact. | Decision learning, precedent, Agent 3 turn, manifest, artifact |

### The seven Merkle leaves

The leaf order is fixed and documented in [`docs/valoraiplus_saint_paul_format.md`](docs/valoraiplus_saint_paul_format.md):

```
0  Agent 1 turn
1  retrieved intake memory IDs
2  retrieved policy rule IDs
3  PostgreSQL row IDs
4  Agent 2 turn
5  compliance gate verdict
6  Agent 3 turn
```

Leaf hash = `SHA-256(0x00 || canonical JSON)`; node hash = `SHA-256(0x01 || left || right)`; odd nodes are promoted, never duplicated. The manifest embeds the Ed25519 public key and signature, the combined Meko digest, the conversation IDs, and optional `previousRoot` / `resumedFrom` fields for resumed workflows.

The gate leaf also carries the Millennium solver's result (nine constraint evaluations, agreement flag, spectral Risk Index) and the hash of the ValorAiCoder++ compiled policy set, so a change to the solver logic or the compiled rules breaks verification.

`STPAUL_NODE_SEALED` is this project's own manifest layout. It is **not** an external standard.

---

## The upgrade layer

The three additions are deterministic and fully inspectable; none of them calls an LLM. The judge page shows each one next to the trace it explains.

| Component | What it does | Where to see it |
|---|---|---|
| **ValorAiCoder++** | Compiles the policy playbook into a typed check catalog, verifies the compiled gate against the gate, hashes the policy set into the Merkle leaf, builds and optimizes the Agent 2 retrieval query plan, and on failure produces a diagnosis, a patch record in `valoraiplus_coder_dp`, and a self-heal event before resume. | **Coder** block on each decision page; `pnpm scenarios` output; `healAndResumeTrace` in the integration test. |
| **Navier-Stokes Context Flow Engine** | Per agent turn, computes a flow vector (velocity in tokens/s, token pressure against the 8,192-token window, retrieval viscosity, pruned tokens), prunes redundant retrieved context, and drives the live **ValorIntellitreeFlow** canvas. | Home page `#flow` section and the **Flow** panel on each decision page. |
| **Millennium solver** | Re-derives the verdict from nine named constraints (C1–C9) over the scenario facts; reports agreement or discrepancy against the gate; scores anomalies with a cosine-similarity graph and power iteration to produce a 0.00–1.00 Risk Index. | **Solver** block on each decision page; `solver` in `output/benchmark.json`. |

The flow metrics are **heuristic measurements** of context assembly, not a fluid simulation. The solver is a deterministic constraint evaluator, not a trained model. The Risk Index is a spectral score over the decision's own evidence graph, not a probability of fraud.

![Context flow, Millennium solver, and ValorAiCoder++ evidence on the VAP-001 decision page](docs/screenshots/valoraiplus_flow_panel.webp)

---

## Benchmark

<!-- BENCHMARK:START -->

Measured 2026-12-06T04:45:01.558Z · 10 runs × 12 scenarios · tokenizer: cl100k_base · price: $0.25/1M input tokens (gpt-5-mini).

| Arm | Context tokens per task | Context assembly latency per task | Context velocity | Estimated input cost per 12-task run | Decision quality |
|---|---:|---:|---:|---:|---:|
| Baseline — full policy + full ledger + history | 4,150 ± 0 | 7 ms ± 0 ms | 566,705 tok/s | $0.0124 | 100.0% |
| **Meko-retrieved context** | **1,203 ± 0** | **718 ms ± 5 ms** | **1,675 tok/s** | **$0.0036** | **100.0%** |

**71.0% fewer context tokens** at the same measured decision quality.

Token counts are measured, not estimated. Latency is wall-clock context assembly (PostgreSQL reads plus Meko searches) on the benchmark machine. The pipeline's narrative layer is deterministic, so this is not an LLM billing claim.

Navier–Stokes flow pruning removed 310 redundant token(s) per task in the Meko arm before the gate. Context velocity is tokens processed per second of context assembly; the retrieval-bound Meko arm is slower, which is why the win is measured in tokens and auditability, not speed.

<!-- BENCHMARK:END -->

![Measured benchmark: 71.0% fewer context tokens at 100% decision quality](docs/screenshots/valoraiplus_benchmark.webp)

### Method

- **Same 12 scenarios, same deterministic gate, same expected verdicts** in both arms.
- **Baseline**: full policy playbook + full vendor ledger + full request ledger + all prior decision summaries. This is what a naive "load everything" agent would carry.
- **Meko**: the same agent queries used in production, returning a bounded set of policy rules and memories.
- **Tokens** are counted with `gpt-tokenizer` (`cl100k_base`), not estimated from characters.
- **Latency** is wall-clock context assembly (PostgreSQL reads plus Meko searches) per task.
- **Cost** multiplies measured input tokens by the configured list price. It is an input-context estimate, not a bill.
- **Quality** is the percentage of decisions matching the expected verdict.
- **Context velocity** is measured tokens per second of context assembly, and **pruned tokens** counts redundant retrieved chunks removed by the flow engine before the prompt is assembled. Both are reported per arm in `output/benchmark.json`.

The narrative layer is deterministic; no LLM call is made during the benchmark. The Meko arm's retrieval latency is higher than the baseline's local SQL reads — the token win is real but not free. Full method and raw JSON are in [`docs/valoraiplus_benchmark_method.md`](docs/valoraiplus_benchmark_method.md) and `output/benchmark.json`.

### Graphics engine: ValorGraphix Aquarium & Waterfall Codex

The [graphics page](https://donadams1969.github.io/valoraiplus-contextcon/graphics/) embeds the ValorGraphix Codex: a 160 × 160 staggered-grid 2D flow and passive-dye instrument with waterfall, aquarium, and cylinder scenes; viscosity, jet-strength, and pressure-iteration controls; live divergence, energy, and dye diagnostics; and a SHA-256 diagnostic chain. It is an educational demonstration, not a free-surface water solver, a validated CFD instrument, or a proof. The standalone engine is at [`apps/web/public/graphics/aquarium.html`](apps/web/public/graphics/aquarium.html), and the companion 2026.6 preprint is at [`apps/web/public/research/valoraiplus_ns_2026_6.pdf`](apps/web/public/research/valoraiplus_ns_2026_6.pdf).

The page also runs the typed **ValorFlow** core, [`apps/web/lib/valorflow_engine.ts`](apps/web/lib/valorflow_engine.ts): a 96 × 96 stable-fluids solver with circular obstacle management, real discrete-enstrophy diagnostics, an observed speed² range, and SHA-256 VALORCHAIN-C blocks that commit to the full velocity and dye state. The supplied listings were hardened before integration: the boundary routine's shadowed array name was fixed, the placeholder enstrophy was replaced, and the hash payload was widened from scalars to the complete state. Five unit tests in [`tests/valorflow_engine.test.ts`](tests/valorflow_engine.test.ts) cover the step, walls, obstacles, deterministic hashes, and tamper detection. The range is an observed min/max, not a rigorous interval-arithmetic enclosure, and no Lean theorem or machine-checked proof is bundled; the site does not repeat the supplied revision's "rigorous" or "Lean-compatible" claims. The hashes remain integrity metadata, not a proof of correctness.

### Synthetic threat-deception lab (separate prototype)

The [threat-deception lab](https://donadams1969.github.io/valoraiplus-contextcon/labs/) is a client-side synthetic tabletop for lure design and local hash chaining. It is explicitly **not** a live honeypot: it does not listen on a port, capture probe data, query a database, or connect to Meko. All IPs are RFC 5737 documentation ranges, the "trapped" sessions and hold times are scripted demo values, and the block ledger is a browser-side SHA-256 demonstration rather than an audit trail for the compliance pipeline. The page's styling fonts and icons load from public CDNs; no probe data is sent to them. It is not part of the three-agent pipeline and makes no containment, compression, or live-telemetry claims.

### Context-theory note: Theorem D

The [Theorem D page](https://donadams1969.github.io/valoraiplus-contextcon/research/theorem-d/) publishes Donny Gillson's 6 December 2026 ContextCon research note on multi-agent context load. Under its two explicit assumptions, siloed replay costs N²·K·T₀ tokens and a shared bounded datapack costs T₀, giving a ratio of 144,000 at N = 12 and K = 10³. The note is explicit that this is an exact accounting identity, not a benchmark, an information-theoretic bound, a zero-drift result, or a proof of O(1) retrieval. Its companion interactive model runs the arithmetic and records local SHA-256 blocks; the PDF is at [`apps/web/public/research/valoraiplus_meko_theorem_d_v1_0_dec2026.pdf`](apps/web/public/research/valoraiplus_meko_theorem_d_v1_0_dec2026.pdf).

### Interactive finite-experiment lab: VALORMATH++ v11

The [ValorMath lab](https://donadams1969.github.io/valoraiplus-contextcon/labs/valormath/) publishes the supplied v11 Millennium Research Engine as seven self-contained, client-side experiments: a 2D staggered-grid fluid solver, a finite Euler-transformed eta approximation to zeta, planted 3-SAT enumeration, a 2D compact U(1) lattice toy model, bounded rational-point search for y² = x³ − 2x + 2, the exact Hodge diamond of CP², and an exact shrinking round-S³ Ricci-flow model with a projected Clifford torus. Each module names its own proof obligation and experimental boundary; finite computations are labelled finite, toy models as toy models, and established examples as established examples. The package reports 12 passing numerical/SHA checks and seven browser module checks, and the source ZIP includes `test.js`, `browser_test.py`, `verify-export.js`, and the reported results so they can be rerun. Exported SHA-256 digests authenticate the serialized record relative to a trusted copy; they are not an external timestamp, a signature, or a proof of the underlying mathematics. No general Millennium Prize solution is claimed. The engine is at [`apps/web/public/labs/valormath_engine_v11.html`](apps/web/public/labs/valormath_engine_v11.html), and the source archive is at [`apps/web/public/research/valormath_millennium_research_engine_v11_source.zip`](apps/web/public/research/valormath_millennium_research_engine_v11_source.zip).

### Research extension: VALORCHAIN-G v4

The [VALORCHAIN-G research page](https://donadams1969.github.io/valoraiplus-contextcon/valorchain/) reports a separate local prototype's cryptographic commitment benchmark: 41.1806% weighted byte reduction over 120 paired synthetic executions, SHA3-256 commitments, and Ed25519-signed Merkle manifests. Its numbers were reported by that prototype, not re-run against this repository's live Meko + PostgreSQL pipeline, and are labelled accordingly. Details and blocked measurements are in [`docs/valorchain_benchmark.md`](docs/valorchain_benchmark.md).

### Research integrity: what we do not claim

The [research-integrity page](https://donadams1969.github.io/valoraiplus-contextcon/research/) publishes a critical review of a supplied Navier–Stokes and spectral-zeta specification. The review finds the standard identities correct but the claimed global-regularity and Riemann-Hypothesis conclusions unsupported. The flow engine and Millennium solver are therefore labelled heuristics, not PDE solvers or Millennium Prize solutions. The full review is at [`apps/web/public/research/navier-stokes-review.pdf`](apps/web/public/research/navier-stokes-review.pdf).

### Zenodo deposit metadata

The [Zenodo metadata page](https://donadams1969.github.io/valoraiplus-contextcon/research/zenodo/) provides a prepared DataCite/Zenodo JSON record for the 2026.6 preprint, with a readable preview, copy button, and direct download. It is **not** an upload: no Zenodo deposit, DOI, or independent schema certification is claimed. The supplied record title differs from the published PDF title, and the record's abstract describes a conditional reduction while disclaiming an unconditional proof; both points are shown on the page so the author can reconcile them before deposit. The JSON is at [`apps/web/public/research/zenodo_navier_stokes_metadata.json`](apps/web/public/research/zenodo_navier_stokes_metadata.json).

### Planning model: value and build-cost estimates

The [value model page](https://donadams1969.github.io/valoraiplus-contextcon/valuation/) publishes the author-supplied USD planning model: a build-equivalent range of $38,500–$72,000, a pre-revenue IP prototype range of $85,000–$175,000, a milestone-gated commercial-ready range of $450,000–$1,250,000+, a bottom-up component replacement-cost table totalling $42,450–$71,300, and the milestones that would be required to move between tiers. **This is not an appraisal, an offer, or a verified market value.** No paying customers, verified ARR, government contract, SOC 2 report, or independent cost audit is claimed, and the tiers are not additive. The structured JSON is at [`apps/web/public/research/valoraiplus_usd_certifications_table.json`](apps/web/public/research/valoraiplus_usd_certifications_table.json).

---

## Failure, checkpoint, and resume

VAP-012 is deliberately configured to fail at Agent 2 **after** retrieval. The failure path:

1. Agent 1 completes and persists `wf_VAP-012` with the vendor row, prior requests/decisions, retrieved intake memories, the intake turn, and all three conversation IDs.
2. Agent 2 retrieves policy and memory evidence, then throws `AgentTimeoutError` before the gate returns.
3. A **failed** decision record is sealed with an `ESCALATE` placeholder, a checkpoint artifact, and a Merkle root.
4. **Resume** loads the checkpoint, writes a `checkpoint_resume` event, **skips Agent 1**, continues at Agent 2, and seals a **resumed** record.
5. The resumed manifest carries `previousRoot` (the failed root) and `resumedFrom: "wf_VAP-012"`. The original failure remains in `failure` for audit.

The UI marks Agent 1 as **Skipped on resume**, and the test suite asserts that the intake turn's `startedAt` is identical before and after resume.

![VAP-012 paused with a resumable Agent 1 checkpoint](docs/screenshots/valoraiplus_resume_paused.webp)

![The resumed trace: Agent 1 is skipped and Agents 2–3 continue from the checkpoint](docs/screenshots/valoraiplus_resume_trace.webp)

---

## API contract

| Method | Route | Purpose |
|---|---|---|
| `GET` | `/api/health` | Data mode, PostgreSQL, and Meko health. |
| `GET` | `/api/decisions` | Decision summaries for the feed. |
| `GET` | `/api/decisions/:id` | Full decision record, manifest, leaves, and mode. |
| `POST` | `/api/decisions/:id/verify?tamper=0\|1` | Recompute the root, re-fetch Meko, verify the signature; optionally simulate tamper in memory. |
| `POST` | `/api/decisions/:id/resume` | Load the Agent 1 checkpoint and resume Agents 2–3. |
| `GET` | `/api/benchmark` | Measured benchmark payload. |

All routes are dynamic (`force-dynamic`) and never cache a verification result.

---

## Tests and CI

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm secrets:scan
```

- **Merkle unit tests**: empty tree, one leaf, even tree, odd promotion, proof for every leaf, tamper rejection, canonical JSON, Ed25519 signature.
- **Gate unit tests**: manager approval, restricted-vendor rejection, CFO escalation, and the POL-3.2 precedent requirement.
- **Flow, solver, and coder unit tests**: flow vectors and pruning, solver agreement and contradiction, coder policy compilation and query planning.
- **Integration test**: all 12 scenarios against a disposable PostgreSQL database and the mock Meko client; asserts every expected verdict, VAP-008 precedent resolution, VAP-012 failure/resume with Agent 1 reuse, all 12 live verifications, tamper detection, three flow vectors per decision, solver agreement, a bounded Risk Index, a compiled policy set, and the coder's patched-and-resumed self-heal.

The GitHub Actions workflow is at [`.github/workflows/ci.yml`](.github/workflows/ci.yml) and runs on every push to `main`. It starts PostgreSQL 16, creates `valoraiplus_test`, then runs typecheck, lint, tests, build, and the secrets scan. Meko is not required in CI because the integration test uses the labelled mock. A copy of the workflow is kept at [`docs/valoraiplus_ci.yml`](docs/valoraiplus_ci.yml) for reference.

---

## Repository layout

```
apps/web/                       Next.js 15 judge interface (App Router, Tailwind v4)
  app/decision/[id]/            Verdict, trace, context, proof, resume
  app/api/                      Decisions, verify, resume, benchmark, health
  components/                   Timeline, context inspector, proof panel, badges
packages/core/src/              Merkle engine, Meko client, gate, DB, agents
                                + valoraiplus_navier_flow, valoraiplus_millennium_solver, valoraiplus_coder_pp
packages/data/                  Policy playbook, 12 synthetic scenarios, vendors
packages/scripts/src/           Setup, seed, scenarios, benchmark, reset, secrets scan
tests/                          Unit and integration tests
docs/                           Meko mapping, manifest format, benchmark, judge script
```

## Design decisions and limitations

- **No hidden LLM calls.** The compliance gate and narrative templates are deterministic. The optional LLM polish is not required for any demo path. This keeps the benchmark measured and the verdicts reproducible.
- **Meko `track_token_usage` is Cloud-only** in the verified local build. The pipeline records token counts in turn metadata and PostgreSQL, and labels them "context tokens (cl100k)" rather than claiming Meko recorded them.
- **Retrieval is approximate by design.** Meko returns reranked chunks; the agent normalizes rule IDs and runs targeted searches when an expected rule is missing. The trace records both the primary and targeted searches.
- **Synthetic data only.** There is no real vendor, requester, contract, or payment data.
- **A seal is not a correctness claim.** It proves that the recorded trace was not altered after the decision; it does not prove that the policy itself is fair or complete.

## License

MIT. See [LICENSE](LICENSE).

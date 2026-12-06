import Link from "next/link";
import { getBenchmark, listDecisions } from "@/lib/valoraiplus_store";
import { DecisionCard } from "@/components/valor_decision_card";
import { ValorIntellitreeFlow } from "@/components/valor_intellitree_flow";

export const dynamic = "force-dynamic";

const usdPrecise = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 4, maximumFractionDigits: 4 });

function pct(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

export default async function HomePage() {
  const [{ decisions, mode }, benchmark] = await Promise.all([listDecisions(), getBenchmark()]);
  const paused = decisions.find((decision) => decision.status === "failed");
  const reduction = benchmark
    ? ((benchmark.baseline.tokensPerTask - benchmark.meko.tokensPerTask) / benchmark.baseline.tokensPerTask) * 100
    : null;
  const verified = decisions.filter((decision) => decision.merkleVerified).length;
  const totalTokens = decisions.reduce((sum, decision) => sum + decision.tokensTotal, 0);
  const latest = decisions[decisions.length - 1];

  return (
    <div className="shell pb-10">
      <section className="pt-14 md:pt-20 grid lg:grid-cols-[1.25fr_0.75fr] gap-10 items-start">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-amber">Challenge 7 · Show Your Work</span>
            <span className="badge badge-gray">YugabyteDB ContextCon</span>
            <span className="badge badge-blue">Meko context layer</span>
          </div>
          <h1 className="display text-5xl md:text-7xl font-bold mt-5 leading-[0.95]">
            Show your work.
            <span className="block" style={{ color: "var(--amber)" }}>Then prove it.</span>
          </h1>
          <p className="text-lg muted mt-5 max-w-2xl leading-relaxed">
            <strong style={{ color: "var(--ink)" }}>ValorAiAgent++</strong> is a three-agent compliance and procurement approval pipeline. Every verdict is explainable, every context retrieval is visible, and every trace is sealed into an Ed25519-signed Merkle manifest across Meko and PostgreSQL.
          </p>
          <div className="flex flex-wrap gap-3 mt-7">
            <Link href="#judge-test" className="btn btn-primary">Run the 2-minute judge test →</Link>
            <Link href={paused ? `/decision/${paused.id}` : "/decision/dec_VAP-012"} className="btn">
              {paused ? "Resume the paused workflow" : "Inspect the resume trace"}
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-3 mt-8 max-w-2xl">
            <div className="surface p-3">
              <div className="text-2xl font-bold">{decisions.length}</div>
              <div className="text-[11px] muted">synthetic decisions</div>
            </div>
            <div className="surface p-3">
              <div className="text-2xl font-bold">{verified}/{decisions.length}</div>
              <div className="text-[11px] muted">Merkle-verified</div>
            </div>
            <div className="surface p-3">
              <div className="text-2xl font-bold">{reduction === null ? "—" : `${reduction.toFixed(1)}%`}</div>
              <div className="text-[11px] muted">fewer context tokens</div>
            </div>
          </div>
        </div>

        <aside className="surface-strong p-5 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-px" style={{ background: "linear-gradient(90deg, transparent, var(--amber), transparent)" }} />
          <div className="flex items-center justify-between">
            <span className="kicker">Live seal preview</span>
            <span className="badge badge-green"><span className="badge-dot" />SHA-256</span>
          </div>
          <div className="mt-4">
            <div className="text-[11px] faint">Merkle root</div>
            <div className="hash mt-1 text-[12px]" style={{ color: "var(--amber)" }}>
              {decisions[0]?.merkleRoot ?? "No trace yet"}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-5">
            {[
              ["Leaves", "7"],
              ["Signature", "Ed25519"],
              ["Manifest", "STPAUL_NODE_SEALED"],
              ["Store", mode === "live" ? "PostgreSQL 16" : mode === "mock" ? "Mock Meko" : "Snapshot"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border hairline p-2.5" style={{ background: "rgba(255,255,255,0.02)" }}>
                <div className="text-[9.5px] uppercase tracking-[0.14em] faint">{label}</div>
                <div className="mono text-[10.5px] mt-1">{value}</div>
              </div>
            ))}
          </div>
          <div className="mt-5 border-t hairline pt-4">
            <div className="flex items-center justify-between text-xs">
              <span className="muted">Total context measured</span>
              <span className="mono">{totalTokens.toLocaleString()} tok</span>
            </div>
            <div className="flex items-center justify-between text-xs mt-1.5">
              <span className="muted">Agent turns sealed</span>
              <span className="mono">{decisions.reduce((sum, decision) => sum + (decision.status === "failed" ? 2 : 3), 0)}</span>
            </div>
          </div>
          <p className="text-[10px] faint mt-4 leading-relaxed">
            A seal is not a claim of correctness. It is evidence that the recorded trace was not altered after the decision.
          </p>
        </aside>
      </section>

      <section id="flow" className="mt-14 scroll-mt-24">
        <div className="surface-strong p-5 md:p-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="kicker">Navier–Stokes context flow</div>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight mt-1">Watch context advect between the agents.</h2>
              <p className="text-sm muted mt-2 max-w-2xl">
                Each particle is measured context. Velocity is tokens per second, pressure is context-window saturation, and viscosity is the share of retrieved evidence that was unique and reusable. Duplicate evidence is pruned before the gate.
              </p>
            </div>
            <span className="badge badge-blue">ValorIntellitreeFlow · live telemetry</span>
          </div>
          <div className="grid lg:grid-cols-[1.35fr_0.65fr] gap-4 mt-4 items-stretch">
            <div className="rounded-xl border hairline overflow-hidden" style={{ background: "radial-gradient(700px 220px at 50% 50%, rgba(114,183,255,0.08), transparent 70%)" }}>
              <ValorIntellitreeFlow flow={latest?.flow ?? null} />
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-2">
              {[
                ["Average velocity", latest?.flow ? `${Math.round(latest.flow.averageVelocity).toLocaleString()} tok/s` : "—"],
                ["Average pressure", latest?.flow ? pct(latest.flow.averagePressure) : "—"],
                ["Retrieval viscosity", latest?.flow ? pct(latest.flow.averageViscosity) : "—"],
                ["Flow-pruned tokens", latest?.flow ? latest.flow.prunedTokens.toLocaleString() : "—"],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border hairline p-3">
                  <div className="text-[9.5px] uppercase tracking-[0.14em] faint">{label}</div>
                  <div className="mono text-base mt-1">{value}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="judge-test" className="mt-16 scroll-mt-24">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="kicker">The 2-minute judge test</div>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight mt-1">Five steps. Every claim inspectable.</h2>
          </div>
          <span className="badge badge-gray hidden md:inline-flex">No login · synthetic data</span>
        </div>
        <div className="grid md:grid-cols-5 gap-3 mt-5">
          {[
            { n: "1", title: "Open a decision", body: "Start with VAP-001, a $42,000 analytics approval. Read the one-sentence verdict and the rule that drives it.", href: "/decision/dec_VAP-001" },
            { n: "2", title: "Inspect the trace", body: "See every agent turn, PostgreSQL query, Meko retrieval, memory write, and gate check in order.", href: "/decision/dec_VAP-001#trace-title" },
            { n: "3", title: "Verify the seal", body: "Press Verify trace. The root is recomputed from DB leaves and the Meko conversations are re-fetched.", href: "/decision/dec_VAP-001#proof-title" },
            { n: "4", title: "Simulate tamper", body: "Mutate the gate leaf in memory. The inclusion proof fails against the stored root; the data is untouched.", href: "/decision/dec_VAP-001#proof-title" },
            { n: "5", title: "Resume a failure", body: paused ? "Open VAP-012, press Resume, and see Agent 1 skipped while Agents 2 and 3 finish from the checkpoint." : "Open VAP-012 to see the resumed trace and the Agent 1 skip marker.", href: paused ? `/decision/${paused.id}` : "/decision/dec_VAP-012" },
          ].map((step) => (
            <Link key={step.n} href={step.href} className="surface p-4 hover:border-[#3b5360] transition-colors">
              <div className="flex items-center gap-2">
                <span className="step-number">{step.n}</span>
                <span className="text-sm font-bold">{step.title}</span>
              </div>
              <p className="text-[11.5px] muted mt-2 leading-relaxed">{step.body}</p>
            </Link>
          ))}
        </div>
      </section>

      <section id="benchmark" className="mt-16 scroll-mt-24">
        <div className="surface-strong p-6 md:p-7">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="kicker">Measured benchmark</div>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight mt-1">
                {reduction === null ? "Benchmark pending" : `${reduction.toFixed(1)}% fewer context tokens.`}
              </h2>
              <p className="text-sm muted mt-2 max-w-2xl">
                Ten runs × twelve scenarios, tokenized with cl100k_base. The baseline loads the full policy playbook, full vendor and request ledger, and prior decision history. The Meko arm retrieves only the evidence each agent needs.
              </p>
            </div>
            {benchmark ? <span className="badge badge-green">Quality {pct(benchmark.meko.qualityScore)} · both arms</span> : null}
          </div>

          {benchmark ? (
            <div className="grid md:grid-cols-2 gap-6 mt-6">
              {[
                { label: "Baseline — full context", value: benchmark.baseline.tokensPerTask, width: 100, color: "#ff9a76" },
                { label: "Meko-retrieved context", value: benchmark.meko.tokensPerTask, width: (benchmark.meko.tokensPerTask / benchmark.baseline.tokensPerTask) * 100, color: "var(--emerald)" },
              ].map((bar) => (
                <div key={bar.label}>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold">{bar.label}</span>
                    <span className="mono text-sm">{Math.round(bar.value).toLocaleString()} tok/task</span>
                  </div>
                  <div className="bench-bar mt-2">
                    <span style={{ width: `${bar.width}%`, background: bar.color }} />
                  </div>
                  <div className="flex justify-between text-[10px] faint mt-1.5">
                    <span>± {Math.round(bar.label.startsWith("Baseline") ? benchmark.baseline.tokensPerTaskStdDev : benchmark.meko.tokensPerTaskStdDev).toLocaleString()} tokens</span>
                    <span>{Math.round(bar.label.startsWith("Baseline") ? benchmark.baseline.latencyMs : benchmark.meko.latencyMs)} ms retrieval</span>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          <div className="grid sm:grid-cols-3 gap-3 mt-6">
            <div className="rounded-lg border hairline p-3">
              <div className="text-[10px] uppercase tracking-[0.14em] faint">Estimated input cost / 12 tasks</div>
              <div className="text-lg font-bold mt-1">{benchmark ? usdPrecise.format(benchmark.meko.estimatedCostUsd) : "—"}</div>
              <div className="text-[10px] faint">baseline {benchmark ? usdPrecise.format(benchmark.baseline.estimatedCostUsd) : "—"} at configured list price</div>
            </div>
            <div className="rounded-lg border hairline p-3">
              <div className="text-[10px] uppercase tracking-[0.14em] faint">Decision quality</div>
              <div className="text-lg font-bold mt-1">{benchmark ? pct(benchmark.meko.qualityScore) : "—"}</div>
              <div className="text-[10px] faint">same gate, same 12 expected verdicts</div>
            </div>
            <div className="rounded-lg border hairline p-3">
              <div className="text-[10px] uppercase tracking-[0.14em] faint">Retrieval latency</div>
              <div className="text-lg font-bold mt-1">{benchmark ? `${Math.round(benchmark.meko.latencyMs)} ms` : "—"}</div>
              <div className="text-[10px] faint">per task, wall-clock; the token win is not free</div>
            </div>
          </div>
          <p className="text-[10px] faint mt-4">
            Measured, not estimated. The pipeline narrative is deterministic; no model call is made during the benchmark. Full method and raw JSON are in the repository.
          </p>
        </div>
      </section>

      <section id="decisions" className="mt-16 scroll-mt-24">
        <div className="flex items-end justify-between gap-4">
          <div>
            <div className="kicker">Decision feed</div>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight mt-1">Twelve synthetic procurement scenarios</h2>
            <p className="text-sm muted mt-1">Approvals, rejections, escalations, a precedent reuse, a budget failure, and one workflow that times out and resumes.</p>
          </div>
          <span className="badge badge-gray">{mode} data</span>
        </div>
        <div className="surface mt-5 overflow-hidden">
          <div className="hidden md:grid grid-cols-[4.7rem_1.6fr_0.8fr_0.8fr_7.2rem] gap-4 px-4 py-2.5 text-[10px] uppercase tracking-[0.14em] faint border-b hairline">
            <span>Verdict</span><span>Request</span><span className="text-right">Amount</span><span className="text-right">Context</span><span className="text-right">Integrity</span>
          </div>
          {decisions.length === 0 ? (
            <div className="p-8 text-sm muted">No decisions yet. Run <span className="mono">pnpm setup</span> to seed the demo.</div>
          ) : (
            decisions.map((decision, index) => <DecisionCard key={decision.id} decision={decision} index={index} />)
          )}
        </div>
      </section>

      <section className="mt-16">
        <div className="kicker">Architecture</div>
        <h2 className="text-2xl md:text-3xl font-bold tracking-tight mt-1">Two stores, three agents, one verifiable trace.</h2>
        <div className="grid lg:grid-cols-[1fr_auto_1fr] gap-4 items-stretch mt-5">
          <div className="surface p-5">
            <div className="badge badge-blue mb-3">Meko · context layer</div>
            <ul className="space-y-2.5 text-sm muted">
              <li><strong style={{ color: "var(--ink)" }}>Intake datapack</strong> — vendor onboarding memory, retrieved by Agent 1.</li>
              <li><strong style={{ color: "var(--ink)" }}>Compliance datapack</strong> — policy knowledge base (14 indexed chunks), collective memory, three agent-owned conversations per request, and sealed audit artifacts.</li>
              <li><strong style={{ color: "var(--ink)" }}>Retrieval</strong> — context_search + targeted knowledge-base and memory searches; precedent resolved by exact memory ID.</li>
            </ul>
          </div>
          <div className="hidden lg:flex items-center justify-center">
            <div className="text-center">
              <div className="mono text-[10px] faint">sealed by</div>
              <div className="text-2xl" style={{ color: "var(--amber)" }}>⇄</div>
              <div className="mono text-[10px] faint">SHA-256</div>
            </div>
          </div>
          <div className="surface p-5">
            <div className="badge badge-green mb-3">PostgreSQL / YugabyteDB · audit store</div>
            <ul className="space-y-2.5 text-sm muted">
              <li><strong style={{ color: "var(--ink)" }}>Operational rows</strong> — vendors, requests, decisions, checkpoints.</li>
              <li><strong style={{ color: "var(--ink)" }}>Trace leaves</strong> — seven canonical leaves per decision, with the leaf hash stored alongside the payload.</li>
              <li><strong style={{ color: "var(--ink)" }}>Manifests</strong> — root, Ed25519 public key, signature, Meko digest, and prior root for resumed workflows.</li>
            </ul>
          </div>
        </div>
        <div className="grid md:grid-cols-3 gap-3 mt-3">
          {[
            ["Agent 1 · Intake", "Loads vendor ledger and prior commitments from PostgreSQL, retrieves onboarding memory from Meko, writes a checkpoint."],
            ["Agent 2 · Compliance & Risk", "Retrieves policy rules and collective memory, resolves precedent by memory ID, runs the deterministic gate."],
            ["Agent 3 · Decision & Audit", "Composes the plain-English verdict, writes durable learnings back to Meko, seals the Merkle manifest and artifact."],
          ].map(([title, body]) => (
            <div key={title} className="surface p-4">
              <div className="text-sm font-bold">{title}</div>
              <p className="text-[11.5px] muted mt-1.5 leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

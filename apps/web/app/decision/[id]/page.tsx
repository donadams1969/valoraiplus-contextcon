import Link from "next/link";
import { notFound } from "next/navigation";
import { buildTree, getProof } from "@valoraiplus/core";
import { getDecisionDetail, listDecisions, verifyDecision } from "@/lib/valoraiplus_store";
import { MerkleBadge, RuleChips, StatusBadge, VerdictBadge } from "@/components/valor_badges";
import { TraceTimeline } from "@/components/valor_trace_timeline";
import { ContextInspector } from "@/components/valor_context_inspector";
import { ProofPanel } from "@/components/valor_proof_panel";
import { ResumeButton } from "@/components/valor_resume_button";
import { FlowPanel } from "@/components/valor_flow_panel";

export const dynamic = "force-dynamic";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

// Used only by `NEXT_STATIC_EXPORT=1`; ignored by the live server, which stays
// force-dynamic so every verification re-reads PostgreSQL and Meko.
export async function generateStaticParams() {
  const { decisions } = await listDecisions();
  return decisions.map((decision) => ({ id: decision.id }));
}

export default async function DecisionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getDecisionDetail(id);
  if (!detail) notFound();

  const { decision, manifest, leaves, mode } = detail;
  const tree = buildTree(leaves);
  const gateLeaf = leaves.find((leaf) => leaf.kind === "gate_verdict") ?? leaves[leaves.length - 1]!;
  const proof = getProof(tree, gateLeaf.idx);
  const initial = await verifyDecision(id, false);
  const badge = initial.verified ? "verified" : initial.meko.status === "mismatch" ? "tampered" : "unknown";

  return (
    <div className="shell pb-10">
      <div className="pt-7 flex items-center gap-2 text-xs muted">
        <Link href="/" className="hover:text-white">Decision feed</Link>
        <span className="faint">/</span>
        <span className="mono">{decision.scenarioId}</span>
        <span className="faint">/</span>
        <span>trace</span>
      </div>

      <section className="mt-4 grid lg:grid-cols-[1.35fr_0.65fr] gap-5 items-start">
        <div className="surface-strong p-6 md:p-7 relative overflow-hidden">
          <div className="absolute left-0 top-0 bottom-0 w-1" style={{ background: decision.verdict === "APPROVE" ? "var(--emerald)" : decision.verdict === "REJECT" ? "var(--red)" : "var(--amber)" }} />
          <div className="flex flex-wrap items-center gap-2">
            <span className="mono text-xs muted">{decision.scenarioId}</span>
            <StatusBadge status={decision.status} />
            <MerkleBadge state={badge} />
            <span className="badge badge-gray">{decision.category}</span>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4 mt-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{decision.title}</h1>
              <p className="text-sm muted mt-1">{decision.vendorName} · {decision.category} · synthetic vendor</p>
            </div>
            <div className="text-right">
              <VerdictBadge verdict={decision.verdict} size="lg" />
              <div className="text-2xl font-bold mt-1">{usd.format(decision.amountUsd)}</div>
            </div>
          </div>

          <div className="mt-5 border-t hairline pt-4">
            <p className="text-[15px] leading-relaxed">{decision.explanation}</p>
            <p className="text-sm muted mt-2 leading-relaxed"><span className="font-semibold" style={{ color: "var(--ink)" }}>Because</span> {decision.because}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-[11px] faint">Cited policy</span>
              <RuleChips ids={decision.citedRuleIds} />
              <span className="text-[11px] faint ml-2">Approval</span>
              <span className="chip">{decision.gate.requiredApprovalTier} · {decision.gate.requiredSignatory}</span>
            </div>
          </div>

          <div className="grid sm:grid-cols-5 gap-2 mt-5">
            {[
              ["Context tokens", decision.tokensTotal.toLocaleString()],
              ["Latency", `${decision.latencyMs.toLocaleString()} ms`],
              ["Agent turns", String(decision.turns.length)],
              ["Meko conversations", String(decision.conversationIds?.length ?? 1)],
              ["Risk index", (decision.gate.riskIndex ?? 0).toFixed(2)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border hairline p-2.5">
                <div className="text-[9.5px] uppercase tracking-[0.14em] faint">{label}</div>
                <div className="mono text-sm mt-1">{value}</div>
              </div>
            ))}
          </div>

          <div className="mt-4 border-t hairline pt-4 grid sm:grid-cols-3 gap-3">
            <div>
              <div className="kicker">Gate snapshot</div>
              <div className="text-xs mt-1">
                <span style={{ color: "var(--emerald)" }}>{decision.gate.findings.filter((f) => f.status === "pass").length} pass</span>
                <span className="faint"> · </span>
                <span style={{ color: "var(--amber)" }}>{decision.gate.findings.filter((f) => f.status === "warn").length} warn</span>
                <span className="faint"> · </span>
                <span style={{ color: "var(--red)" }}>{decision.gate.findings.filter((f) => f.status === "fail").length} fail</span>
              </div>
            </div>
            <div>
              <div className="kicker">Durable memory writes</div>
              <div className="text-xs mt-1">{decision.memoryWrites.length} learning(s) written back to Meko</div>
            </div>
            <div>
              <div className="kicker">Structured evidence</div>
              <div className="text-xs mt-1">{decision.dbRows.length} PostgreSQL row(s) hashed into the trace</div>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <ProofPanel decisionId={decision.id} initial={initial} proof={proof} leafKind={gateLeaf.kind} />

          <div className="surface-strong p-4">
            <div className="kicker">Manifest</div>
            <div className="detail-row mt-1">
              <span className="faint">Root</span>
              <span className="hash">{manifest.root}</span>
            </div>
            <div className="detail-row">
              <span className="faint">Meko trace</span>
              <span className="hash">{manifest.mekoTraceHash}</span>
            </div>
            <div className="detail-row">
              <span className="faint">Conversation IDs</span>
              <span className="hash">{(manifest.mekoConversationIds ?? [manifest.mekoConversationId]).join(" · ")}</span>
            </div>
            <div className="detail-row">
              <span className="faint">Artifact hash</span>
              <span className="hash">{decision.artifactHash ?? "—"}</span>
            </div>
            <div className="detail-row">
              <span className="faint">Sealed at</span>
              <span>{new Date(manifest.timestamp).toLocaleString("en-US", { timeZone: "UTC" })} UTC</span>
            </div>
            {decision.previousRoot ? (
              <div className="detail-row">
                <span className="faint">Previous root</span>
                <span className="hash">{decision.previousRoot}</span>
              </div>
            ) : null}
            <p className="text-[10px] faint mt-2">
              STPAUL_NODE_SEALED is this project&apos;s own manifest layout, documented in docs/valoraiplus_saint_paul_format.md. It is not an external standard.
            </p>
          </div>
        </div>
      </section>

      {decision.status === "failed" ? (
        <section className="mt-5 surface-strong p-5" style={{ borderColor: "rgba(245,181,68,0.4)" }}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="badge badge-amber">Checkpoint available</span>
                <span className="mono text-[10px] faint">wf_{decision.scenarioId}</span>
              </div>
              <h2 className="text-lg font-bold mt-2">Agent 2 timed out after retrieval. Agent 1 is sealed and reusable.</h2>
              <p className="text-xs muted mt-1 max-w-2xl leading-relaxed">
                The checkpoint stores the vendor row, prior requests and decisions, retrieved intake memories, and the Agent 1 turn. Resume skips Agent 1 entirely and continues at Agent 2 under POL-7.2. The new manifest links to the failed root as <span className="mono">previousRoot</span>.
              </p>
            </div>
            <ResumeButton decisionId={decision.id} />
          </div>
        </section>
      ) : null}

      {decision.failure ? (
        <section className="mt-5 surface p-4" style={{ borderColor: "rgba(255,115,115,0.25)" }}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="badge badge-red">{decision.failure.code}</span>
            <span className="mono text-[10px] faint">{decision.failure.at}</span>
            <span className="text-xs muted">Original failure preserved in the resumed record.</span>
          </div>
          <p className="text-xs muted mt-2">{decision.failure.message}</p>
        </section>
      ) : null}

      <div id="trace" className="grid lg:grid-cols-[1.15fr_0.85fr] gap-6 mt-8 scroll-mt-24">
        <TraceTimeline decision={decision} />
        <ContextInspector decision={decision} />
      </div>

      <div className="mt-6">
        <FlowPanel decision={decision} />
      </div>

      <section className="mt-10 surface p-5">
        <div className="kicker">What this page proves</div>
        <div className="grid md:grid-cols-3 gap-4 mt-3 text-sm muted">
          <p><strong style={{ color: "var(--ink)" }}>Context was real.</strong> Every retrieved rule and memory ID is shown, and the same IDs are hashed into leaf 1 and leaf 2.</p>
          <p><strong style={{ color: "var(--ink)" }}>The verdict was computed.</strong> The gate findings show pass, fail, and warn for each policy rule, with the required approval tier.</p>
          <p><strong style={{ color: "var(--ink)" }}>The record was sealed.</strong> Recomputing the Merkle root and re-fetching Meko must match the signed manifest, or the badge turns red.</p>
        </div>
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/" className="btn">← Back to decision feed</Link>
        <Link href="/#benchmark" className="btn">See the benchmark</Link>
        <span className="badge badge-gray self-center">{mode} data · synthetic only</span>
      </div>
    </div>
  );
}

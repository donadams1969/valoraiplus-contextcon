import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "VALORCHAIN-G v4 — local benchmark | ValorAiAgent++",
  description:
    "A separately reported local cryptographic commitment benchmark: 41.1806% byte reduction across 120 paired synthetic executions, with SHA3-256 commitments and Ed25519-signed Merkle manifests.",
};

const headline = [
  ["41.1806%", "weighted byte reduction", "269,350 → 158,430 UTF-8 bytes"],
  ["120/120", "paired checks passed", "integrity, tamper, evidence, outcomes"],
  ["0.0479 ms", "mean SHA3-256 commitment", "p95 0.0789 ms"],
  ["0.5779 ms", "mean full-chain verification", "local, in-process"],
];

const metrics: [string, string, string][] = [
  ["Scenarios × repetitions", "12 × 10", "120 paired executions"],
  ["Baseline context", "269,350 bytes", "full-history profile"],
  ["VALORAI+ optimized context", "158,430 bytes", "flow-pruned profile"],
  ["Mean commitment creation", "0.0479 ms", "SHA3-256"],
  ["p95 commitment creation", "0.0789 ms", "local runtime"],
  ["Mean classical signing", "0.1263 ms", "Ed25519"],
  ["Mean full-chain verification", "0.5779 ms", "manifest + commitment + replay"],
  ["Integrity / tamper / replay", "120/120 pairs", "all rejected when mutated"],
  ["Required evidence preserved", "120/120 pairs", "policy evidence retained"],
  ["Expected outcomes / recovery", "120/120 pairs", "including the resume case"],
  ["Exact BPE token reduction", "BLOCKED", "tokenizer dependency unavailable"],
  ["ML-DSA-65 signing", "BLOCKED", "runtime support unavailable"],
  ["Consensus latency saved", "NOT MEASURED", "no blockchain network used"],
];

export default function ValorChainPage() {
  return (
    <div className="shell pb-10">
      <div className="pt-7 flex items-center gap-2 text-xs muted">
        <Link href="/" className="hover:text-white">Decision feed</Link>
        <span className="faint">/</span>
        <span>research extension</span>
      </div>

      <section className="mt-4 surface-strong p-6 md:p-8 relative overflow-hidden">
        <div className="absolute left-0 top-0 bottom-0 w-1" style={{ background: "var(--blue)" }} />
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-blue">Research extension</span>
          <span className="badge badge-amber">Separate local prototype</span>
          <span className="badge badge-gray">Not part of the live Meko/PostgreSQL pipeline</span>
        </div>
        <h1 className="text-3xl md:text-5xl font-bold tracking-tight mt-4">
          VALORCHAIN-G <span style={{ color: "var(--blue)" }}>v4</span>
        </h1>
        <p className="text-lg muted mt-3 max-w-3xl leading-relaxed">
          A cryptographic commitment layer over the same twelve synthetic procurement scenarios: SHA3-256 payload
          commitments, an Ed25519-signed Merkle decision root, tamper and replay rejection, and a paired
          full-history-versus-flow-pruned context benchmark.
        </p>
        <p className="text-sm mt-4 max-w-3xl leading-relaxed rounded-lg border hairline p-3" style={{ borderColor: "rgba(245,181,68,0.35)", background: "rgba(245,181,68,0.05)" }}>
          <strong style={{ color: "var(--amber)" }}>Provenance note.</strong> These are the numbers reported by the
          separate VALORCHAIN-G v4 prototype. That prototype targets a different local pipeline API; it is not wired
          into this repository&apos;s live Meko + PostgreSQL build and its benchmark was not re-run here. Treat this page
          as a research note, not as a second live verification of the audited pipeline above.
        </p>
      </section>

      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
        {headline.map(([value, label, sub]) => (
          <div key={label} className="surface p-4">
            <div className="text-2xl md:text-3xl font-bold" style={{ color: "var(--blue)" }}>{value}</div>
            <div className="text-xs mt-1">{label}</div>
            <div className="text-[10px] faint mt-1">{sub}</div>
          </div>
        ))}
      </section>

      <section className="mt-6 grid lg:grid-cols-[1.1fr_0.9fr] gap-5 items-start">
        <div className="surface-strong p-5">
          <div className="kicker">Reported measurements</div>
          <h2 className="text-lg font-bold tracking-tight mt-1">Local synthetic benchmark</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[10px] uppercase tracking-[0.14em] faint border-b hairline">
                  <th className="py-2 pr-3 font-medium">Metric</th>
                  <th className="py-2 pr-3 font-medium">Result</th>
                  <th className="py-2 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody>
                {metrics.map(([metric, result, note]) => (
                  <tr key={metric} className="border-b hairline last:border-0">
                    <td className="py-2 pr-3">{metric}</td>
                    <td className="py-2 pr-3 mono" style={{ color: result === "BLOCKED" || result === "NOT MEASURED" ? "var(--amber)" : "var(--ink)" }}>{result}</td>
                    <td className="py-2 text-xs muted">{note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-4">
          <div className="surface-strong p-5">
            <div className="kicker">Commitment chain</div>
            <h2 className="text-lg font-bold tracking-tight mt-1">What the prototype binds</h2>
            <ol className="mt-3 space-y-2 text-sm muted">
              <li><strong style={{ color: "var(--ink)" }}>1. Request + evidence.</strong> The synthetic procurement request and its mandatory policy evidence.</li>
              <li><strong style={{ color: "var(--ink)" }}>2. Flow-pruned context.</strong> The optimized context payload routed by the flow profile.</li>
              <li><strong style={{ color: "var(--ink)" }}>3. Decision root.</strong> The seven-leaf SHA-256 Merkle manifest and its Ed25519 signature.</li>
              <li><strong style={{ color: "var(--ink)" }}>4. PRIME_H42_MONAD.</strong> A canonical JSON body and SHA3-256 commitment over payload, manifest root, run, and profile.</li>
              <li><strong style={{ color: "var(--ink)" }}>5. VALORCHAIN-G.</strong> The signed commitment plus wrong-key, tamper, and cross-run replay rejection.</li>
            </ol>
          </div>

          <div className="surface-strong p-5">
            <div className="kicker">Boundaries</div>
            <h2 className="text-lg font-bold tracking-tight mt-1">What was not measured</h2>
            <ul className="mt-3 space-y-2 text-sm muted">
              <li>No LLM calls, provider token usage, or live Meko/YugabyteDB execution.</li>
              <li>No blockchain, consensus, finality, or network-security measurement.</li>
              <li>No exact cl100k/o200k token counts; those rows are <span className="mono">BLOCKED</span>, not estimated.</li>
              <li>No ML-DSA-65 post-quantum signature; the runtime gate reports <span className="mono">BLOCKED</span>.</li>
              <li>The dimensionless acceleration index is not physical acceleration.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="mt-6 surface p-5">
        <div className="kicker">How to read this page</div>
        <div className="grid md:grid-cols-3 gap-4 mt-3 text-sm muted">
          <p><strong style={{ color: "var(--ink)" }}>Separate from the live proof.</strong> The audited pipeline on the decision pages is verified against PostgreSQL and Meko. This page is a local prototype report and is labelled as such.</p>
          <p><strong style={{ color: "var(--ink)" }}>Same synthetic scenarios.</strong> The prototype reports twelve scenarios × ten repetitions, paired by execution order to reduce run-order bias.</p>
          <p><strong style={{ color: "var(--ink)" }}>Fail closed.</strong> Missing tokenizer or ML-DSA support produces a blocked row, never a fabricated number.</p>
        </div>
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/" className="btn">← Back to the audited pipeline</Link>
        <a className="btn" href="https://github.com/donadams1969/valoraiplus-contextcon/blob/main/docs/valorchain_benchmark.md" target="_blank" rel="noreferrer">Read the benchmark note ↗</a>
      </div>
    </div>
  );
}

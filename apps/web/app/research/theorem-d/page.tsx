import Link from "next/link";
import type { Metadata } from "next";
import TheoremDModel from "./TheoremDModel";

export const metadata: Metadata = {
  title: "Theorem D — Meko context-theory modelling note | ValorAiAgent++",
  description:
    "A modelling note on the 144,000× harmonic ratio for multi-agent context load: an exact accounting identity under explicit assumptions, not a benchmark or a measurement of a deployed system.",
};

const limits: [string, string][] = [
  [
    "Not an information-theoretic lower bound",
    "No coding argument is made. T₀ is assumed, not derived.",
  ],
  [
    "Not a benchmark",
    "No latency, throughput, or cost measurement of a retrieval system is reported.",
  ],
  [
    "Not a zero-drift result",
    "A SHA-256 chain records order and integrity. Whether a retrieved slice preserves the semantics a downstream agent needs is a separate task-level question.",
  ],
  [
    "Not a proof of O(1) retrieval",
    "The bounded-slice premise belongs to the architecture under study and must be measured or bounded for the store in question.",
  ],
];

export default function TheoremDPage() {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const pdf = `${basePath}/research/valoraiplus_meko_theorem_d_v1_0_dec2026.pdf`;

  return (
    <div className="shell pb-10">
      <div className="pt-7 flex items-center gap-2 text-xs muted">
        <Link href="/" className="hover:text-white">Decision feed</Link>
        <span className="faint">/</span>
        <Link href="/research" className="hover:text-white">Research integrity</Link>
        <span className="faint">/</span>
        <span>Theorem D</span>
      </div>

      <section className="mt-4 surface-strong p-6 md:p-8 relative overflow-hidden">
        <div className="absolute left-0 top-0 bottom-0 w-1" style={{ background: "var(--blue)" }} />
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-blue">Meko context theory</span>
          <span className="badge badge-amber">Modelling note v1.0</span>
          <span className="badge badge-gray">Not a benchmark</span>
        </div>
        <h1 className="text-3xl md:text-5xl font-bold tracking-tight mt-4">
          Theorem <span style={{ color: "var(--blue)" }}>D</span>
        </h1>
        <p className="text-xl md:text-2xl font-semibold tracking-tight mt-2">
          Quadratic-depth collapse and the 144,000× harmonic ratio
        </p>
        <p className="text-lg muted mt-3 max-w-4xl leading-relaxed">
          Under two explicit modelling assumptions, N agent clusters replaying every peer&apos;s state at every turn
          carry N²·K·T₀ tokens, while a shared datapack that returns one bounded slice carries T₀. At N = 12 and
          K = 10³ the ratio is 144,000. The arithmetic is exact; it is a consequence of the assumptions, not a
          measurement of a deployed system.
        </p>
        <div className="flex flex-wrap gap-2 mt-5">
          <a className="btn btn-primary" href={pdf} target="_blank" rel="noreferrer">
            Read the note (PDF) ↗
          </a>
          <a className="btn" href="#model">Run the interactive model</a>
          <Link className="btn" href="/research">Research integrity review</Link>
        </div>
      </section>

      <section className="grid md:grid-cols-3 gap-3 mt-5">
        <div className="surface p-5">
          <div className="kicker">Siloed full-history replay</div>
          <div className="mono text-lg mt-2">T_raw = N² · K · T₀</div>
          <p className="text-sm muted mt-2 leading-relaxed">
            Each of N clusters ingests every peer&apos;s canonical T₀-token state at each of K turns.
          </p>
        </div>
        <div className="surface p-5">
          <div className="kicker">Shared-datapack projection</div>
          <div className="mono text-lg mt-2">T_Meko = T₀</div>
          <p className="text-sm muted mt-2 leading-relaxed">
            A governed datapack returns one bounded invariant slice per synchronization, with lookup cost assumed
            independent of N and K.
          </p>
        </div>
        <div className="surface p-5">
          <div className="kicker">Harmonic ratio</div>
          <div className="mono text-lg mt-2">η = N² · K</div>
          <p className="text-sm muted mt-2 leading-relaxed">
            At N = 12 and K = 10³, η = 12² · 10³ = 144,000. The complement is 1 − 1/η ≈ 99.9993%.
          </p>
        </div>
      </section>

      <section className="mt-6 surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="kicker">Worked parameter instantiation</div>
            <h2 className="text-lg font-bold tracking-tight mt-1">T₀ = 1,000 tokens, chosen for illustration</h2>
          </div>
          <span className="badge badge-gray">Not measured traffic</span>
        </div>
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left muted border-b" style={{ borderColor: "var(--line)" }}>
                <th className="py-2 pr-4 font-medium">Quantity</th>
                <th className="py-2 pr-4 font-medium">Model</th>
                <th className="py-2 font-medium">Value</th>
              </tr>
            </thead>
            <tbody className="mono">
              <tr className="border-b" style={{ borderColor: "var(--line)" }}>
                <td className="py-2 pr-4">Siloed replay</td>
                <td className="py-2 pr-4">144,000 × 1,000</td>
                <td className="py-2">144,000,000 tokens</td>
              </tr>
              <tr className="border-b" style={{ borderColor: "var(--line)" }}>
                <td className="py-2 pr-4">Shared datapack</td>
                <td className="py-2 pr-4">1,000</td>
                <td className="py-2">1,000 tokens</td>
              </tr>
              <tr className="border-b" style={{ borderColor: "var(--line)" }}>
                <td className="py-2 pr-4">Difference</td>
                <td className="py-2 pr-4">144,000,000 − 1,000</td>
                <td className="py-2">143,999,000 tokens</td>
              </tr>
              <tr>
                <td className="py-2 pr-4">Modelled reduction</td>
                <td className="py-2 pr-4">1 − 1/144,000</td>
                <td className="py-2">99.9993%</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs muted mt-3 leading-relaxed">
          If the same accounting is applied after each mount or memory write, the figures scale linearly with the
          added slice. The interactive model below labels its output &ldquo;model,&rdquo; not &ldquo;measured.&rdquo;
        </p>
      </section>

      <section id="model">
        <TheoremDModel />
      </section>

      <section className="mt-6 surface p-5">
        <div className="kicker">What the ratio does not show</div>
        <h2 className="text-lg font-bold tracking-tight mt-1">The assumptions are the claim.</h2>
        <div className="grid md:grid-cols-2 gap-4 mt-3 text-sm muted">
          {limits.map(([title, body]) => (
            <p key={title}>
              <strong style={{ color: "var(--ink)" }}>{title}.</strong> {body}
            </p>
          ))}
        </div>
      </section>

      <section className="mt-6 surface p-5">
        <div className="kicker">Provenance and boundary</div>
        <p className="text-sm muted mt-2 leading-relaxed">
          <strong style={{ color: "var(--ink)" }}>Author:</strong> Donny Gillson, SGAU · ORCID 0009-0007-0768-5486 ·
          N.E.W.T. · That&apos;s Edutainment LLC · 18fu.ai · Saint Paul Genesis Node. Published 6 December 2026 as
          ContextCon Research Note v1.0. © 2025–2026, all rights reserved, patents pending.
        </p>
        <p className="text-sm muted mt-2 leading-relaxed">
          This is a design-model exposition. It is not a claim of a solved Millennium problem, a certified benchmark,
          or investment advice. The companion interactive model hashes its recorded inputs and outputs locally; the
          chain is evidence of order and integrity, not a proof of the retrieval premise or of semantic fidelity.
        </p>
        <div className="flex flex-wrap gap-2 mt-4">
          <a className="btn" href={pdf} target="_blank" rel="noreferrer">Open the PDF ↗</a>
          <Link className="btn" href="/research">← Research integrity review</Link>
          <Link className="btn" href="/">Back to the audited pipeline</Link>
        </div>
      </section>
    </div>
  );
}

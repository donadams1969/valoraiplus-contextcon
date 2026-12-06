import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "ValorMath Millennium Research Engine v11 — Finite Experiments | ValorAiAgent++",
  description:
    "Seven local, interactive research experiments: a 2D fluid solver, a finite zeta approximation, bounded SAT enumeration, a 2D U(1) lattice toy model, bounded BSD point search, the exact CP² Hodge diamond, and an exact round S³ Ricci-flow model. Numerical experiments are not proofs and no Millennium Prize certification is claimed.",
};

const cards: [string, string, string][] = [
  [
    "What it is",
    "A self-contained, client-side research instrument. It runs a 2D staggered-grid fluid solver, a finite Euler-transformed eta approximation to zeta, a planted 3-SAT search, a 2D compact U(1) lattice toy model, bounded rational-point enumeration for one elliptic curve, the exact Hodge diamond of CP², and an exact shrinking round-S³ metric with a projected Clifford torus.",
    "Seven local experiments",
  ],
  [
    "What it does not show",
    "It does not prove 3D Navier–Stokes regularity, census the zeros of zeta, separate P from NP, demonstrate a 4D Yang–Mills mass gap, compute the BSD rank or analytic order of vanishing, establish the Hodge conjecture, or implement Ricci flow with surgery. Every module names its own proof obligation and experimental boundary.",
    "No general theorem certification",
  ],
  [
    "What the hashes mean",
    "Each export is a JSON envelope with the original payload and a SHA-256 digest. That authenticates the serialized record relative to a trusted copy; it is not a blockchain timestamp, a signature, an external trust anchor, or a proof of the underlying mathematics.",
    "Evidence, not proof",
  ],
];

const modules: [string, string, string][] = [
  ["2D fluid", "Periodic staggered-grid solver: semi-Lagrangian advection, iterative diffusion, compatible conjugate-gradient projection; five presets and obstacle scenes.", "Finite numerical"],
  ["Riemann ζ", "Finite Euler-transformed eta series over the critical strip, with a logarithmic-magnitude heatmap and the σ = ½ reference line.", "Finite approximation"],
  ["P vs NP", "Planted satisfiable 3-CNF, exhaustive assignment enumeration up to 2ⁿ, and independent witness checks for this instance.", "Bounded experiment"],
  ["Yang–Mills", "Metropolis sampling of a 2D periodic compact U(1) Wilson-action lattice; plaquette colors encode cos θ.", "2D toy model"],
  ["Birch–Swinnerton-Dyer", "Exact integer enumeration of rational points on y² = x³ − 2x + 2 within chosen bounds, plus good-prime point counts.", "Bounded arithmetic"],
  ["Hodge", "The exact Hodge diamond of CP² and its algebraic hyperplane-class generators.", "Established example"],
  ["Poincaré", "The exact shrinking round-S³ metric, with a Clifford torus section projected from four dimensions into three.", "Exact model"],
];

export default function ValorMathLabPage() {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return (
    <div className="shell pb-10">
      <div className="pt-7 flex items-center gap-2 text-xs muted">
        <Link href="/" className="hover:text-white">Decision feed</Link>
        <span className="faint">/</span>
        <Link href="/labs" className="hover:text-white">Labs</Link>
        <span className="faint">/</span>
        <span>ValorMath engine</span>
      </div>

      <section className="mt-4 surface-strong p-6 md:p-8 relative overflow-hidden">
        <div className="absolute left-0 top-0 bottom-0 w-1" style={{ background: "var(--blue)" }} />
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-blue">Interactive research lab</span>
          <span className="badge badge-gray">Client-side · no CDN</span>
          <span className="badge badge-amber">Numerical experiments ≠ proofs</span>
        </div>
        <h1 className="text-3xl md:text-5xl font-bold tracking-tight mt-4">
          VALORMATH<span style={{ color: "var(--blue)" }}>++</span> Millennium Research Engine v11
        </h1>
        <p className="text-lg muted mt-3 max-w-4xl leading-relaxed">
          Seven local experiments spanning fluid dynamics, analytic number theory, complexity, lattice gauge theory,
          elliptic curves, Hodge theory, and Ricci flow. Exact where the mathematics is exact; finite, bounded, or a
          toy model everywhere else. The engine runs entirely in your browser and makes no Millennium Prize claim.
        </p>
        <div className="flex flex-wrap gap-2 mt-5">
          <a className="btn btn-primary" href={`${basePath}/labs/valormath_engine_v11.html`} target="_blank" rel="noreferrer">
            Open full screen ↗
          </a>
          <a className="btn" href={`${basePath}/research/valormath_millennium_research_engine_v11_source.zip`} download>
            Download source + tests (.zip)
          </a>
          <Link className="btn" href="/research">Research integrity review</Link>
          <Link className="btn" href="/labs">Synthetic deception lab</Link>
        </div>
      </section>

      <section className="mt-5 surface-strong p-2 md:p-3">
        <iframe
          className="lab-frame valormath-frame"
          src={`${basePath}/labs/valormath_engine_v11.html`}
          title="VALORMATH++ Millennium Research Engine v11 interactive lab"
          loading="lazy"
        />
      </section>

      <section className="grid md:grid-cols-3 gap-3 mt-5">
        {cards.map(([title, body, tag]) => (
          <div key={title} className="surface p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="kicker">{tag}</div>
            </div>
            <h2 className="text-base font-bold tracking-tight mt-1">{title}</h2>
            <p className="text-sm muted mt-2 leading-relaxed">{body}</p>
          </div>
        ))}
      </section>

      <section className="mt-6 surface p-5">
        <div className="kicker">Module ledger</div>
        <h2 className="text-lg font-bold tracking-tight mt-1">What each module actually computes</h2>
        <div className="overflow-x-auto mt-3">
          <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr className="text-left muted">
                <th className="py-2 pr-4" style={{ borderBottom: "1px solid var(--line)" }}>Module</th>
                <th className="py-2 pr-4" style={{ borderBottom: "1px solid var(--line)" }}>Computation</th>
                <th className="py-2" style={{ borderBottom: "1px solid var(--line)" }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {modules.map(([name, what, status]) => (
                <tr key={name}>
                  <td className="py-2 pr-4 align-top font-semibold" style={{ borderBottom: "1px solid var(--line)" }}>{name}</td>
                  <td className="py-2 pr-4 align-top muted" style={{ borderBottom: "1px solid var(--line)" }}>{what}</td>
                  <td className="py-2 align-top" style={{ borderBottom: "1px solid var(--line)" }}>
                    <span className="badge badge-gray">{status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 surface p-5">
        <div className="kicker">Test and provenance note</div>
        <p className="text-sm muted mt-2 leading-relaxed">
          The bundled package reports 12 passing numerical and SHA-256 checks, plus seven browser module checks with
          zero uncaught JavaScript errors. The source ZIP includes <code>test.js</code>,{" "}
          <code>browser_test.py</code>, <code>verify-export.js</code>, and the reported results so those checks can be
          rerun. This page verifies that the engine loads and that its modules switch in the published site; it does
          not independently certify the mathematical content. The engine is a research and teaching artifact, separate
          from the three-agent ContextCon pipeline and its measured benchmark.
        </p>
        <p className="text-sm muted mt-3 leading-relaxed">
          Author: Donny Gillson, Ed.D. · That&apos;s Edutainment, LLC · Saint Paul Genesis Node. VALORMATH++ ·
          ValorGeometry++ · VALORCHAIN-G research provenance. Local experiments only; no claim of Millennium Prize
          certification.
        </p>
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/labs" className="btn">← All labs</Link>
        <Link href="/research" className="btn">Research integrity</Link>
        <Link href="/research/theorem-d" className="btn">Theorem D note</Link>
        <a className="btn" href="https://github.com/donadams1969/valoraiplus-contextcon" target="_blank" rel="noreferrer">Repository ↗</a>
      </div>
    </div>
  );
}

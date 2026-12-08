import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Research integrity — what we do not claim | ValorAiAgent++",
  description:
    "A published review of the supplied Navier–Stokes and spectral-zeta specification: the standard identities are real, but the claimed global regularity and Riemann Hypothesis conclusions are not established. This project's flow engine and Millennium solver are labelled heuristics.",
};

const findings: [string, string, string][] = [
  [
    "Energy estimate",
    "The energy identity is standard, but the displayed supremum bound combines a supremum with full-interval dissipation and has a forcing-coefficient problem. A corrected bound requires a strong-solution interval and a careful Young split.",
    "Not a global regularity proof",
  ],
  [
    "Enstrophy and BKM",
    "The vorticity equation is standard. The claimed cubic enstrophy bound does not follow from the stated Sobolev embedding, and Beale–Kato–Majda is a conditional continuation criterion, not a consequence of the proposed shell heuristic.",
    "Conditional criterion, not proof",
  ],
  [
    "Spectral zeta correspondence",
    "The Dirichlet series, Euler product, and completed functional equation are standard. The operator is defined using imaginary parts already written as 1/2 + iγ, which assumes the critical-line conclusion; no self-adjoint operator or spectral trace identity is constructed.",
    "Circular premise",
  ],
  [
    "Discrete verification and hashing",
    "A Fourier projection, CFL guardrail, and SHA-256 hash chain can support numerical consistency and tamper evidence. They do not validate a PDE theorem, a solver's correctness, or a mathematical claim.",
    "Audit evidence, not a proof",
  ],
];

export default function ResearchPage() {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return (
    <div className="shell pb-10">
      <div className="pt-7 flex items-center gap-2 text-xs muted">
        <Link href="/" className="hover:text-white">Decision feed</Link>
        <span className="faint">/</span>
        <span>research integrity</span>
      </div>

      <section className="mt-4 surface-strong p-6 md:p-8 relative overflow-hidden">
        <div className="absolute left-0 top-0 bottom-0 w-1" style={{ background: "var(--amber)" }} />
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-amber">Research integrity</span>
          <span className="badge badge-gray">Published review</span>
          <span className="badge badge-blue">Show your work</span>
        </div>
        <h1 className="text-3xl md:text-5xl font-bold tracking-tight mt-4">
          What we do <span style={{ color: "var(--amber)" }}>not</span> claim.
        </h1>
        <p className="text-lg muted mt-3 max-w-3xl leading-relaxed">
          A supplied mathematical specification proposed global smoothness bounds for the 3D incompressible
          Navier–Stokes equations and a spectral route to the Riemann Hypothesis. We had it reviewed. The review
          finds the standard identities correct, but the claimed theorems unsupported. We publish that result here
          rather than presenting a heuristic as a proof.
        </p>
        <p className="text-sm muted mt-4 max-w-3xl leading-relaxed">
          Reviewer: Manus AI · Prepared for Donny Gillson, SGAU · 2026-12-06 (UTC) · Scope: review of the supplied
          specification only; not a production-mathematics certification. The external announcements referenced in the
          review do not validate the uploaded argument, and this page makes no claim about their proof details or prize
          adjudication.
        </p>
        <div className="flex flex-wrap gap-2 mt-5">
          <a className="btn btn-primary" href={`${basePath}/research/navier-stokes-review.pdf`} target="_blank" rel="noreferrer">
            Read the full review (PDF) ↗
          </a>
          <a className="btn" href={`${basePath}/research/valoraiplus_ns_2026_6.pdf`} target="_blank" rel="noreferrer">
            Read the 2026.6 preprint (PDF) ↗
          </a>
          <Link className="btn" href="/valorchain">VALORCHAIN-G research note</Link>
        </div>
      </section>

      <section className="grid md:grid-cols-2 gap-3 mt-5">
        {findings.map(([title, body, verdict]) => (
          <div key={title} className="surface p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold tracking-tight">{title}</h2>
              <span className="badge badge-gray shrink-0">{verdict}</span>
            </div>
            <p className="text-sm muted mt-2 leading-relaxed">{body}</p>
          </div>
        ))}
      </section>

      <section className="mt-6 surface-strong p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="kicker">Context-theory note · Theorem D</div>
            <h2 className="text-xl md:text-2xl font-bold tracking-tight mt-1">
              Quadratic-depth collapse and the 144,000× harmonic ratio
            </h2>
          </div>
          <span className="badge badge-blue">Modelling note · not a benchmark</span>
        </div>
        <p className="text-sm muted mt-3 max-w-4xl leading-relaxed">
          Under explicit assumptions, N clusters replaying every peer&apos;s state at every turn carry N²·K·T₀
          tokens, while a shared datapack returning one bounded slice carries T₀. At N = 12 and K = 10³ the ratio is
          144,000. The note is explicit that this is an accounting identity, not a measurement of a deployed system;
          its companion model runs the arithmetic and hashes recorded blocks locally.
        </p>
        <div className="flex flex-wrap gap-2 mt-4">
          <Link className="btn btn-primary" href="/research/theorem-d">Open Theorem D + interactive model</Link>
          <a
            className="btn"
            href={`${basePath}/research/valoraiplus_meko_theorem_d_v1_0_dec2026.pdf`}
            target="_blank"
            rel="noreferrer"
          >
            Read the note (PDF) ↗
          </a>
        </div>
      </section>

      <section className="mt-6 surface-strong p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="kicker">Interactive finite-experiment lab · VALORMATH++ v11</div>
            <h2 className="text-xl md:text-2xl font-bold tracking-tight mt-1">
              Seven numerical experiments, each with its proof boundary
            </h2>
          </div>
          <span className="badge badge-amber">Not a Millennium proof</span>
        </div>
        <p className="text-sm muted mt-3 max-w-4xl leading-relaxed">
          The engine runs a 2D fluid solver, a finite Euler-transformed zeta approximation, planted SAT enumeration,
          a 2D U(1) lattice toy model, bounded BSD point search, the exact CP² Hodge diamond, and an exact round-S³
          Ricci-flow model. It labels finite computations as finite, toy models as toy models, and established
          examples as established examples. Exported SHA-256 digests authenticate the serialized record; they do not
          prove the underlying conjecture.
        </p>
        <div className="flex flex-wrap gap-2 mt-4">
          <Link className="btn btn-primary" href="/labs/valormath">Open the ValorMath lab</Link>
          <a
            className="btn"
            href={`${basePath}/research/valormath_millennium_research_engine_v11_source.zip`}
            download
          >
            Source + tests (.zip)
          </a>
        </div>
      </section>

      <section className="mt-6 surface p-5">
        <div className="kicker">Why this page is part of the submission</div>
        <h2 className="text-lg font-bold tracking-tight mt-1">Auditability includes publishing the negative result.</h2>
        <div className="grid md:grid-cols-3 gap-4 mt-3 text-sm muted">
          <p>
            <strong style={{ color: "var(--ink)" }}>The flow engine is a heuristic.</strong> The Navier–Stokes Context
            Flow Engine measures token velocity, pressure, viscosity, and pruning. It is a context-routing metaphor,
            not a PDE solver and not a physical simulation.
          </p>
          <p>
            <strong style={{ color: "var(--ink)" }}>The Millennium solver is a constraint checker.</strong> It
            deterministically re-derives a procurement verdict from nine business constraints and produces a spectral
            Risk Index. It does not solve any Millennium Prize problem.
          </p>
          <p>
            <strong style={{ color: "var(--ink)" }}>The hash chain is evidence.</strong> The Merkle manifest and Ed25519
            signature make the recorded trace tamper-evident. They do not prove that a decision is correct, that a
            policy is lawful, or that a mathematical theorem holds.
          </p>
        </div>
      </section>

      <section className="mt-6 surface p-5">
        <div className="kicker">Companion manuscript</div>
        <h2 className="text-lg font-bold tracking-tight mt-1">Conditional regularity and residual-based verification</h2>
        <p className="text-sm muted mt-2 max-w-4xl leading-relaxed">
          The 2026.6 preprint develops conditional compactness and finite-horizon verification results for the 3D
          Navier–Stokes equations, with an explicit evidence-status paragraph in each section. It states that it neither
          proves a universal regularity estimate nor constructs an admissible singular solution, and that no Millennium
          Prize solution, formal proof certification, or Clay submission is claimed. It is published here as a research
          preprint for independent review, not as a validated result.
        </p>
        <a className="btn mt-4" href={`${basePath}/research/valoraiplus_ns_2026_6.pdf`} target="_blank" rel="noreferrer">
          Open the 2026.6 preprint (PDF) ↗
        </a>
      </section>

      <section className="mt-6 surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="kicker">Deposit preparation · 2026.6 preprint</div>
            <h2 className="text-lg font-bold tracking-tight mt-1">Zenodo metadata record</h2>
          </div>
          <span className="badge badge-gray">Not uploaded · no DOI</span>
        </div>
        <p className="text-sm muted mt-2 max-w-4xl leading-relaxed">
          A prepared DataCite/Zenodo JSON record for the 2026.6 preprint is available to preview, copy, and download.
          It has not been uploaded to Zenodo, no DOI is claimed, and the supplied record title differs from the
          published PDF title; reconcile both before deposit. The record&apos;s abstract describes a conditional
          reduction and disclaims an unconditional proof.
        </p>
        <div className="flex flex-wrap gap-2 mt-4">
          <Link className="btn btn-primary" href="/research/zenodo">Open the metadata page</Link>
          <a
            className="btn"
            href={`${basePath}/research/zenodo_navier_stokes_metadata.json`}
            download
          >
            Download JSON
          </a>
        </div>
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/" className="btn">← Back to the audited pipeline</Link>
        <a className="btn" href="https://github.com/donadams1969/valoraiplus-contextcon" target="_blank" rel="noreferrer">Repository ↗</a>
      </div>
    </div>
  );
}

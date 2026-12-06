import Link from "next/link";
import type { Metadata } from "next";
import ValorFlowDemo from "./ValorFlowDemo";

export const metadata: Metadata = {
  title: "ValorGraphix Engine — Aquarium & Waterfall Codex | ValorAiAgent++",
  description:
    "An interactive 160×160 staggered-grid fluid and dye instrument: waterfall, aquarium, and cylinder modes, live divergence diagnostics, and a SHA-256 diagnostic chain. Educational, not a CFD validation or a prize proof.",
};

const features: [string, string, string][] = [
  [
    "Staggered-grid flow",
    "160 × 160 cells",
    "Semi-Lagrangian transport, iterative diffusion, and a masked pressure projection on a fixed unit square.",
  ],
  [
    "Three scenes",
    "Waterfall · Aquarium · Cylinders",
    "A localized jet, a still tank you can stir by dragging, or a driven flow past three circular obstacles.",
  ],
  [
    "Live diagnostics",
    "Divergence · energy · dye",
    "RMS and maximum divergence, mean kinetic energy, mean dye, simulation time, and measured update time.",
  ],
  [
    "Diagnostic chain",
    "SHA-256",
    "Hash the selected scalar diagnostics into a previous-hash chain and export the records as JSON. It is integrity metadata, not a proof certificate.",
  ],
];

export default function GraphicsPage() {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return (
    <div className="shell pb-10">
      <div className="pt-7 flex items-center gap-2 text-xs muted">
        <Link href="/" className="hover:text-white">Decision feed</Link>
        <span className="faint">/</span>
        <span>graphics engine</span>
      </div>

      <section className="mt-4 surface-strong p-6 md:p-8 relative overflow-hidden">
        <div className="absolute left-0 top-0 bottom-0 w-1" style={{ background: "var(--blue)" }} />
        <div className="flex flex-col md:flex-row md:items-center gap-5">
          <img
            src={`${basePath}/brand/valor_logo_512.webp`}
            alt="VALOR Ai++//e logo"
            width={96}
            height={96}
            style={{ borderRadius: 20, border: "1px solid rgba(245,181,68,0.35)", flex: "none" }}
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge badge-blue">ValorGraphix Engine</span>
              <span className="badge badge-amber">Interactive instrument</span>
              <span className="badge badge-gray">Educational · not CFD validation</span>
            </div>
            <h1 className="text-3xl md:text-5xl font-bold tracking-tight mt-3">
              ValorGraphix <span style={{ color: "var(--blue)" }}>Engine</span>
            </h1>
            <p className="text-lg muted mt-2 max-w-3xl leading-relaxed">
              The Aquarium &amp; Waterfall Codex is a fixed-domain 2D flow and passive-dye instrument you can run in
              the browser. Switch scenes, change viscosity, jet strength, and pressure iterations, stir the tank with
              a pointer, then hash and export the diagnostics.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-5">
          <a className="btn btn-primary" href={`${basePath}/graphics/aquarium.html`} target="_blank" rel="noreferrer">
            Open full screen ↗
          </a>
          <a className="btn" href={`${basePath}/research/valoraiplus_ns_2026_6.pdf`} target="_blank" rel="noreferrer">
            Companion preprint (PDF) ↗
          </a>
          <Link className="btn" href="/research">Research integrity review</Link>
        </div>
      </section>

      <section className="mt-5 surface-strong p-2 md:p-3">
        <iframe
          className="graphics-frame"
          src={`${basePath}/graphics/aquarium.html`}
          title="ValorGraphix Aquarium and Waterfall Codex"
          loading="lazy"
        />
      </section>

      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
        {features.map(([title, kicker, body]) => (
          <div key={title} className="surface p-4">
            <div className="kicker">{kicker}</div>
            <h2 className="text-base font-bold tracking-tight mt-1">{title}</h2>
            <p className="text-sm muted mt-2 leading-relaxed">{body}</p>
          </div>
        ))}
      </section>

      <section className="mt-6 surface-strong p-5 md:p-6" id="valorflow">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="kicker">ValorFlow · TypeScript core</div>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight mt-1">
              A typed stable-fluids engine with a full-state hash chain
            </h2>
          </div>
          <span className="badge badge-blue">Runs in this page</span>
        </div>
        <p className="text-sm muted mt-3 max-w-3xl leading-relaxed">
          The committed module <span className="mono">apps/web/lib/valorflow_engine.ts</span> implements the same
          fixed-domain solver in TypeScript: semi-Lagrangian transport, iterative diffusion, a masked pressure
          projection, circular obstacle management, live kinetic-energy, enstrophy, and observed speed²-range
          diagnostics, and SHA-256 VALORCHAIN-C blocks. This demo runs it at 96 × 96 in your browser. Drag on the
          tank to add dye and velocity.
        </p>
        <ValorFlowDemo />
        <div className="grid md:grid-cols-3 gap-4 mt-5 text-sm muted">
          <p>
            <strong style={{ color: "var(--ink)" }}>Boundary fix.</strong> The original listing reused the name
            <span className="mono"> x </span>for both the field array and the inner loop index, so the obstacle mask
            indexed a number instead of the field. The integrated module keeps the field named
            <span className="mono"> field </span>and zeroes solid cells correctly.
          </p>
          <p>
            <strong style={{ color: "var(--ink)" }}>Real enstrophy.</strong> The placeholder zero is replaced by a
            discrete vorticity proxy: central differences of the velocity field, summed as 0.5 ω² over fluid cells.
            It is a relative diagnostic, not a calibrated physical quantity.
          </p>
          <p>
            <strong style={{ color: "var(--ink)" }}>Full-state commitment.</strong> Each block hashes the frame,
            resolution, viscosity, gravity, diagnostics, the previous hash, and the complete velocity and dye arrays.
            It is stronger than a scalar-only chain, but still integrity metadata rather than a proof of correctness.
          </p>
        </div>
        <p className="text-sm muted mt-3 leading-relaxed">
          <strong style={{ color: "var(--ink)" }}>Enclosure, not proof.</strong> The speed² range is the observed
          minimum and maximum over fluid cells. The supplied revision called this a “rigorous interval-arithmetic
          enclosure” and a “Lean-compatible state proof manifest,” but the listing computes a padded min/max and
          bundles no Lean theorem or machine-checked proof. The site keeps the range as a diagnostic and does not
          repeat those proof claims.
        </p>
        <div className="flex flex-wrap gap-2 mt-4">
          <a
            className="btn"
            href="https://github.com/donadams1969/valoraiplus-contextcon/blob/main/apps/web/lib/valorflow_engine.ts"
            target="_blank"
            rel="noreferrer"
          >
            Read the engine source ↗
          </a>
          <a
            className="btn"
            href="https://github.com/donadams1969/valoraiplus-contextcon/blob/main/tests/valorflow_engine.test.ts"
            target="_blank"
            rel="noreferrer"
          >
            Read the tests ↗
          </a>
        </div>
      </section>

      <section className="mt-6 surface p-5">
        <div className="kicker">Scientific boundary</div>
        <div className="grid md:grid-cols-3 gap-4 mt-3 text-sm muted">
          <p>
            <strong style={{ color: "var(--ink)" }}>A demonstration, not a solver claim.</strong> The model uses
            approximate transport and iterative projection. Residual divergence is expected after a finite number of
            pressure iterations; the wall treatment is not a verified no-slip method.
          </p>
          <p>
            <strong style={{ color: "var(--ink)" }}>Dye is a tracer.</strong> It is not water mass, a free surface, or
            a validated CFD quantity. The three scenes are educational configurations of the same fixed domain.
          </p>
          <p>
            <strong style={{ color: "var(--ink)" }}>Hashes are integrity metadata.</strong> The SHA-256 chain covers
            selected scalar diagnostics in the standalone Codex; the TypeScript ValorFlow module additionally commits
            to the full velocity and dye state. Neither records every input or proves correctness.
          </p>
        </div>
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/" className="btn">← Back to the audited pipeline</Link>
        <Link href="/valorchain" className="btn">VALORCHAIN-G research note</Link>
        <a className="btn" href="https://github.com/donadams1969/valoraiplus-contextcon" target="_blank" rel="noreferrer">Repository ↗</a>
      </div>
    </div>
  );
}

import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "PoohBearHoneyPot — Synthetic Deception Tabletop | ValorAiAgent++",
  description:
    "A client-side synthetic honeypot tabletop: decoy lures, a local SHA-256 block chain, and a demo risk range. No live honeypot, network capture, or Meko connection; all IPs are RFC 5737 documentation ranges.",
};

const cards: [string, string][] = [
  [
    "What it demonstrates",
    "A synthetic deception console: four decoy lures, a custom probe form, a multi-vector wave, a local SHA-256 block ledger, and a copyable demo manifest. Everything runs in the browser; the hashes are real SHA-256 over the displayed synthetic records.",
  ],
  [
    "What it does not do",
    "It does not run a honeypot, listen on a port, capture probe data, resolve an IP, query a database, call Meko, or send probe data to any external service. The “trapped” sessions and hold times are scripted demo values, not observations. The page's styling fonts and icons load from public CDNs.",
  ],
  [
    "Why it is separate",
    "This is a concept prototype, not part of the audited three-agent compliance pipeline. It is labelled synthetic throughout, uses only RFC 5737 documentation ranges (203.0.113.0/24, 198.51.100.0/24, 192.0.2.0/24), and makes no compression or containment claims.",
  ],
];

export default function LabsPage() {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return (
    <div className="shell pb-10">
      <div className="pt-7 flex items-center gap-2 text-xs muted">
        <Link href="/" className="hover:text-white">Decision feed</Link>
        <span className="faint">/</span>
        <span>threat-deception lab</span>
      </div>

      <section className="mt-4 surface-strong p-6 md:p-8 relative overflow-hidden">
        <div className="absolute left-0 top-0 bottom-0 w-1" style={{ background: "var(--amber)" }} />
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
              <span className="badge badge-amber">Synthetic tabletop</span>
              <span className="badge badge-blue">Client-side logic</span>
              <span className="badge badge-gray">Not a live honeypot</span>
            </div>
            <h1 className="text-3xl md:text-5xl font-bold tracking-tight mt-3">
              PoohBear<span style={{ color: "var(--amber)" }}>HoneyPot</span>
            </h1>
            <p className="text-lg muted mt-2 max-w-3xl leading-relaxed">
              A fictional deception console for exploring lure design and local hash chaining. The lures, probes,
              hold times, and risk ranges are synthetic; the SHA-256 chain is computed in your browser. No honeypot
              traffic is generated, no probe data is captured, and no Meko connection is made. Styling assets load
              from public CDNs.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 mt-5">
          <a className="btn btn-primary" href={`${basePath}/labs/poohbear_honeypot.html`} target="_blank" rel="noreferrer">
            Open full screen ↗
          </a>
          <Link className="btn" href="/labs/valormath">ValorMath research engine</Link>
          <Link className="btn" href="/graphics">ValorGraphix engine</Link>
          <Link className="btn" href="/research">Research integrity review</Link>
        </div>
      </section>

      <section className="mt-5 surface-strong p-2 md:p-3">
        <iframe
          className="lab-frame"
          src={`${basePath}/labs/poohbear_honeypot.html`}
          title="PoohBearHoneyPot synthetic deception tabletop"
          loading="lazy"
        />
      </section>

      <section className="grid md:grid-cols-3 gap-3 mt-5">
        {cards.map(([title, body]) => (
          <div key={title} className="surface p-4">
            <div className="kicker">Synthetic boundary</div>
            <h2 className="text-base font-bold tracking-tight mt-1">{title}</h2>
            <p className="text-sm muted mt-2 leading-relaxed">{body}</p>
          </div>
        ))}
      </section>

      <section className="mt-6 surface p-5">
        <div className="kicker">Integrity note</div>
        <p className="text-sm muted mt-2 leading-relaxed">
          The console&apos;s block ledger is a demonstration of client-side hash chaining, not an audit trail for the
          compliance pipeline. It is not synced to Meko, does not prove containment, and does not measure compression.
          The site&apos;s measured benchmark and Merkle verification remain on the{" "}
          <Link href="/" className="hover:text-white" style={{ color: "var(--blue)" }}>decision feed</Link> and the{" "}
          <Link href="/research" className="hover:text-white" style={{ color: "var(--blue)" }}>research page</Link>.
        </p>
      </section>

      <section className="mt-6 surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="kicker">Second lab · finite experiments</div>
            <h2 className="text-lg font-bold tracking-tight mt-1">VALORMATH++ Millennium Research Engine v11</h2>
          </div>
          <span className="badge badge-blue">Interactive · client-side</span>
        </div>
        <p className="text-sm muted mt-2 max-w-4xl leading-relaxed">
          Seven local experiments: a 2D fluid solver, a finite zeta approximation, planted SAT enumeration, a 2D U(1)
          lattice toy model, bounded BSD point search, the exact CP² Hodge diamond, and an exact round-S³ Ricci-flow
          model. Every module states its proof obligation; none claims a Millennium Prize result.
        </p>
        <Link className="btn mt-4" href="/labs/valormath">Open the ValorMath lab</Link>
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/" className="btn">← Back to the audited pipeline</Link>
        <Link href="/graphics" className="btn">ValorGraphix engine</Link>
        <a className="btn" href="https://github.com/donadams1969/valoraiplus-contextcon" target="_blank" rel="noreferrer">Repository ↗</a>
      </div>
    </div>
  );
}

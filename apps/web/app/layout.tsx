import type { Metadata } from "next";
import Link from "next/link";
import { dataMode } from "@/lib/valoraiplus_store";
import "./globals.css";

export const metadata: Metadata = {
  title: "ValorAiAgent++ — auditable compliance decisions",
  description:
    "Three-agent compliance and procurement approvals with Meko context, PostgreSQL audit rows, and Ed25519-signed Merkle traces. Built for YugabyteDB ContextCon Challenge 7.",
};

function ModePill({ mode }: { mode: "live" | "mock" | "snapshot" }) {
  const copy = {
    live: { label: "Live Meko + PostgreSQL", className: "badge-green" },
    mock: { label: "Mock Meko — labelled", className: "badge-amber" },
    snapshot: { label: "Snapshot mode — read only", className: "badge-gray" },
  }[mode];
  const short = { live: "Live", mock: "Mock", snapshot: "Snapshot" }[mode];
  return (
    <span className={`badge ${copy.className} shrink-0 whitespace-nowrap`} title="Data mode is always shown; mock numbers are never presented as real.">
      <span className="badge-dot" />
      <span className="hidden sm:inline">{copy.label}</span>
      <span className="sm:hidden">{short}</span>
    </span>
  );
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const mode = dataMode();
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return (
    <html lang="en">
      <body>
        <header className="border-b hairline sticky top-0 z-30 backdrop-blur-md" style={{ background: "rgba(7, 11, 15, 0.82)" }}>
          <div className="shell flex items-center justify-between gap-4 py-3">
            <Link href="/" className="flex items-center gap-3" aria-label="ValorAiPlus home">
              <span className="logo-badge" aria-hidden="true">
                <img src={`${basePath}/brand/valor_logo_128.webp`} alt="" width={42} height={42} />
              </span>
              <span className="leading-tight">
                <span className="brandmark text-[15px]">
                  ValorAiPlus<span className="slash">//e</span><sup>®©™</sup>
                </span>
                <span className="block text-[10px] uppercase tracking-[0.19em] faint">ValorAiAgent++ · ContextCon 2027</span>
              </span>
            </Link>
            <nav className="hidden md:flex items-center gap-6" aria-label="Main">
              <Link className="nav-link" href="/#judge-test">2-minute test</Link>
              <Link className="nav-link" href="/#decisions">Decision feed</Link>
              <Link className="nav-link" href="/#benchmark">Benchmark</Link>
              <Link className="nav-link" href="/graphics">Graphics</Link>
              <Link className="nav-link" href="/research">Research</Link>
              <a className="nav-link" href="https://github.com/donadams1969/valoraiplus-contextcon" target="_blank" rel="noreferrer">GitHub ↗</a>
            </nav>
            <ModePill mode={mode} />
          </div>
        </header>
        <main>{children}</main>
        <footer className="border-t hairline mt-20">
          <div className="shell py-8 flex flex-col md:flex-row md:items-start md:justify-between gap-5">
            <div>
              <div className="flex items-center gap-2.5">
                <img src={`${basePath}/brand/valor_logo_64.png`} alt="" width={30} height={30} style={{ borderRadius: 8 }} />
                <div className="brandmark text-sm">
                  ValorAiPlus<span className="slash">//e</span><sup>®©™</sup>
                  <span className="muted font-normal ml-2">ValorAiAgent++</span>
                </div>
              </div>
              <p className="text-xs muted mt-2 max-w-xl">
                Synthetic vendors, synthetic requests, no real credentials or PII. Meko is the shared context layer; PostgreSQL/YugabyteDB is the structured audit store.
              </p>
            </div>
            <div className="text-xs muted md:text-right leading-relaxed">
              <div>YugabyteDB ContextCon · Challenge 7: Show Your Work</div>
              <div>Authored by Donny Gillson SGAU · That&apos;s Edutainment</div>
              <div className="faint">www.18fu.ai · www.18fu.cash</div>
              <div className="mt-1">
                <Link className="hover:text-white" href="/graphics">ValorGraphix engine →</Link>
                <span className="faint"> · </span>
                <Link className="hover:text-white" href="/labs">Threat-deception lab →</Link>
                <span className="faint"> · </span>
                <Link className="hover:text-white" href="/labs/valormath">ValorMath lab →</Link>
                <span className="faint"> · </span>
                <Link className="hover:text-white" href="/valorchain">Research extension: VALORCHAIN-G v4 →</Link>
                <span className="faint"> · </span>
                <Link className="hover:text-white" href="/research">Research integrity review →</Link>
                <span className="faint"> · </span>
                <Link className="hover:text-white" href="/research/theorem-d">Theorem D note →</Link>
              </div>
              <div className="mt-1">
                <Link className="hover:text-white" href="/research/zenodo">Zenodo metadata →</Link>
                <span className="faint"> · </span>
                <Link className="hover:text-white" href="/valuation">Value model →</Link>
              </div>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}

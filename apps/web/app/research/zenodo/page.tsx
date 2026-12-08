import Link from "next/link";
import type { Metadata } from "next";
import zenodoRecord from "@/public/research/zenodo_navier_stokes_metadata.json";
import JsonDownloadPanel from "@/app/components/JsonDownloadPanel";

export const metadata: Metadata = {
  title: "Zenodo metadata — 2026.6 Navier–Stokes preprint | ValorAiAgent++",
  description:
    "A prepared DataCite/Zenodo metadata record for the 2026.6 Navier–Stokes preprint. Preview, copy, or download the JSON. The record has not been uploaded to Zenodo and no DOI is claimed.",
};

const record = zenodoRecord.metadata as Record<string, unknown>;
const requiredFields = [
  "title",
  "upload_type",
  "publication_type",
  "publication_date",
  "creators",
  "description",
  "access_right",
  "license",
];
const missingFields = requiredFields.filter((key) => !(key in record));
const json = JSON.stringify(zenodoRecord, null, 2);

const summary: [string, string][] = [
  ["Creator", "Gillson, Donny E."],
  ["ORCID", "0009-0007-0768-5486"],
  ["Affiliation", "Independent Researcher, San Francisco, California, USA"],
  ["Publication date", "2026-12-06"],
  ["Type", "Preprint · open access"],
  ["License", "CC BY 4.0"],
  ["Version", "1.0.0"],
  ["Contributor", "N.E.W.T. (assistive workflow)"],
];

export default function ZenodoMetadataPage() {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return (
    <div className="shell pb-10">
      <div className="pt-7 flex items-center gap-2 text-xs muted">
        <Link href="/" className="hover:text-white">Decision feed</Link>
        <span className="faint">/</span>
        <Link href="/research" className="hover:text-white">Research</Link>
        <span className="faint">/</span>
        <span>Zenodo metadata</span>
      </div>

      <section className="mt-4 surface-strong p-6 md:p-8 relative overflow-hidden">
        <div className="absolute left-0 top-0 bottom-0 w-1" style={{ background: "var(--blue)" }} />
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-blue">Prepared deposit metadata</span>
          <span className="badge badge-amber">Not uploaded · no DOI</span>
          <span className="badge badge-gray">Author-supplied</span>
        </div>
        <h1 className="text-3xl md:text-5xl font-bold tracking-tight mt-4">
          Zenodo metadata for the <span style={{ color: "var(--blue)" }}>2026.6</span> Navier–Stokes preprint
        </h1>
        <p className="text-lg muted mt-3 max-w-4xl leading-relaxed">
          A prepared DataCite/Zenodo record for Donny E. Gillson&apos;s 2026.6 preprint. Preview the complete JSON,
          copy it, or download it for deposit preparation. This page does not upload to Zenodo, mint a DOI, or
          substitute for Zenodo&apos;s own validation.
        </p>
        <div className="flex flex-wrap gap-2 mt-5">
          <a
            className="btn btn-primary"
            href={`${basePath}/research/zenodo_navier_stokes_metadata.json`}
            download
          >
            Download JSON ↗
          </a>
          <a
            className="btn"
            href={`${basePath}/research/valoraiplus_ns_2026_6.pdf`}
            target="_blank"
            rel="noreferrer"
          >
            Open the 2026.6 preprint (PDF) ↗
          </a>
          <Link className="btn" href="/research">Research integrity review</Link>
        </div>
      </section>

      <section className="mt-5 surface-strong p-5 md:p-6">
        <div className="kicker">Deposit status</div>
        <p className="text-sm muted mt-2 max-w-4xl leading-relaxed">
          This is a preparation artifact, not a published record. No Zenodo deposit, DOI, external timestamp, or
          independent schema certification is claimed. The JSON parses and contains the eight core fields checked
          below; that is a structural check, not a full validation against Zenodo&apos;s current schema.
        </p>
        <div className="flex flex-wrap gap-2 mt-3">
          <span className="badge badge-green">JSON parses</span>
          <span className="badge badge-green">{requiredFields.length - missingFields.length}/{requiredFields.length} core fields present</span>
          <span className="badge badge-gray">Full schema validation: not run</span>
          <span className="badge badge-gray">Zenodo upload: not performed</span>
        </div>
      </section>

      <section className="grid lg:grid-cols-3 gap-4 mt-5">
        <div className="lg:col-span-2">
          <JsonDownloadPanel
            json={json}
            filename="zenodo_navier_stokes_metadata.json"
            title="Prepared Zenodo / DataCite JSON"
            description="The complete author-supplied metadata record. No auto-download; use the buttons below."
          />
        </div>
        <aside className="surface p-5">
          <div className="kicker">Record summary</div>
          <dl className="mt-3 space-y-3">
            {summary.map(([label, value]) => (
              <div key={label}>
                <dt className="text-[11px] uppercase tracking-wider faint">{label}</dt>
                <dd className="text-sm mt-0.5" style={{ color: "var(--ink)" }}>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 pt-4" style={{ borderTop: "1px solid var(--line)" }}>
            <div className="text-[11px] uppercase tracking-wider faint">Subjects</div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {["35Q30", "76D05", "65M70", "65G20"].map((code) => (
                <span key={code} className="badge badge-gray">{code}</span>
              ))}
            </div>
          </div>
        </aside>
      </section>

      <section className="grid md:grid-cols-3 gap-3 mt-5">
        <div className="surface p-4">
          <div className="kicker">What this is</div>
          <p className="text-sm muted mt-2 leading-relaxed">
            A convenience layer over the supplied metadata: a readable preview, a copy button, and a direct JSON
            download. It keeps the record in one place next to the preprint and the research-integrity review.
          </p>
        </div>
        <div className="surface p-4">
          <div className="kicker">What this is not</div>
          <p className="text-sm muted mt-2 leading-relaxed">
            It is not a Zenodo upload, a DOI, a peer review, a DataCite endorsement, or proof of the preprint&apos;s
            mathematical claims. Zenodo&apos;s validator remains the authority on what it will accept.
          </p>
        </div>
        <div className="surface p-4">
          <div className="kicker">Provenance check</div>
          <p className="text-sm muted mt-2 leading-relaxed">
            The supplied record title differs from the published 2026.6 PDF title. Confirm the intended deposit
            version before uploading. The abstract describes a conditional reduction and explicitly disclaims an
            unconditional proof.
          </p>
        </div>
      </section>

      <section className="mt-5 surface p-5">
        <div className="kicker">Title reconciliation</div>
        <div className="grid md:grid-cols-2 gap-4 mt-3 text-sm">
          <div>
            <div className="text-[11px] uppercase tracking-wider faint">Prepared record title</div>
            <p className="mt-1" style={{ color: "var(--ink)" }}>{String(record.title)}</p>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-wider faint">Published 2026.6 PDF title</div>
            <p className="mt-1" style={{ color: "var(--ink)" }}>
              Conditional Regularity and Residual-Based Verification for Three-Dimensional Navier–Stokes
            </p>
          </div>
        </div>
        <p className="text-sm muted mt-3 leading-relaxed">
          These are not identical. The record may describe a different deposit version or an expanded title. The
          author should reconcile the title, abstract, and version before uploading; this page does not silently
          rewrite the supplied metadata.
        </p>
      </section>

      <section className="mt-5 surface p-5">
        <div className="kicker">Abstract boundary</div>
        <p className="text-sm muted mt-2 leading-relaxed">
          The supplied abstract describes a conditional fixed-data reduction and a finite-horizon certification
          framework. It states that no unconditional proof for arbitrary smooth initial data, finite-time breakdown
          theorem, Lean kernel validation, or general-purpose 3D validated integrator output is claimed. That is the
          author&apos;s scope statement, not an independent mathematical certification.
        </p>
        <p className="text-sm muted mt-2 leading-relaxed">
          The site&apos;s <Link href="/research" className="hover:text-white" style={{ color: "var(--blue)" }}>research-integrity page</Link>{" "}
          publishes the separate review of the supplied Navier–Stokes and spectral-zeta specification. The two
          documents should be read together.
        </p>
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/research" className="btn">← Research integrity</Link>
        <Link href="/" className="btn">Decision feed</Link>
        <a className="btn" href="https://github.com/donadams1969/valoraiplus-contextcon" target="_blank" rel="noreferrer">Repository ↗</a>
      </div>
    </div>
  );
}

import Link from "next/link";
import type { Metadata } from "next";
import valuation from "@/public/research/valoraiplus_usd_certifications_table.json";
import JsonDownloadPanel from "@/app/components/JsonDownloadPanel";

export const metadata: Metadata = {
  title: "Value and build-cost model — planning estimates | ValorAiAgent++",
  description:
    "A structured USD planning model for VALOR AI+ ContextCon: build-equivalent, pre-revenue IP prototype, and commercial-ready SaaS tiers; component replacement costs; and milestone gates. Not an appraisal, offer, or verified market value.",
};

type Tier = {
  tier: string;
  label: string;
  low_usd: number;
  high_usd: number;
  high_is_open_ended: boolean;
  status: string;
  certification: string;
  what_it_assumes: string;
  what_it_excludes: string;
};

type LineItem = {
  component: string;
  low_hours: number;
  low_rate_usd: number;
  low_cost_usd: number;
  high_hours: number;
  high_rate_usd: number;
  high_cost_usd: number;
  basis: string;
};

type Milestone = {
  milestone: string;
  status: string;
  valuation_effect: string;
  evidence_needed: string;
  current_evidence: string;
};

type ValueDriver = {
  driver: string;
  status: string;
  why_it_may_matter: string;
  current_evidence: string;
  limitation: string;
};

type Discount = {
  discount: string;
  current_state: string;
  effect: string;
  what_would_change_it: string;
};

type ValuationData = {
  schema_version: string;
  generated_at: string;
  subject: { name: string; repository: string; public_site: string; stage: string };
  currency: string;
  disclaimer: string;
  valuation_tiers_table: Tier[];
  component_replacement_cost_table: {
    method: string;
    line_items: LineItem[];
    total: { low_hours: number; high_hours: number; low_usd: number; high_usd: number };
  };
  value_drivers: ValueDriver[];
  valuation_discounts: Discount[];
  milestone_unlock_table: Milestone[];
};

const data = valuation as unknown as ValuationData;
const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

function statusBadge(status: string): string {
  if (status === "partially_addressed") return "badge-green";
  if (status === "aspirational_milestone_gated" || status === "not_started") return "badge-amber";
  return "badge-gray";
}

function range(tier: Tier): string {
  return `${usd.format(tier.low_usd)} – ${usd.format(tier.high_usd)}${tier.high_is_open_ended ? "+" : ""}`;
}

export default function ValuationPage() {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const json = JSON.stringify(valuation, null, 2);
  const costs = data.component_replacement_cost_table;

  return (
    <div className="shell pb-10">
      <div className="pt-7 flex items-center gap-2 text-xs muted">
        <Link href="/" className="hover:text-white">Decision feed</Link>
        <span className="faint">/</span>
        <span>value and build-cost model</span>
      </div>

      <section className="mt-4 surface-strong p-6 md:p-8 relative overflow-hidden">
        <div className="absolute left-0 top-0 bottom-0 w-1" style={{ background: "var(--amber)" }} />
        <div className="flex flex-wrap items-center gap-2">
          <span className="badge badge-amber">Planning model</span>
          <span className="badge badge-gray">USD estimates</span>
          <span className="badge badge-blue">Not an appraisal</span>
        </div>
        <h1 className="text-3xl md:text-5xl font-bold tracking-tight mt-4">
          Value and <span style={{ color: "var(--amber)" }}>build-cost</span> model
        </h1>
        <p className="text-lg muted mt-3 max-w-4xl leading-relaxed">
          The structured planning ranges behind the VALOR AI+ ContextCon valuation discussion: three valuation tiers,
          a bottom-up component replacement-cost table, the qualitative value drivers and discounts, and the milestones
          required to move between tiers.
        </p>
        <div className="mt-4 surface p-4" style={{ borderColor: "rgba(245,181,68,0.3)" }}>
          <p className="text-sm muted leading-relaxed">
            <strong style={{ color: "var(--ink)" }}>Read this first.</strong> These are author-supplied planning
            estimates, not an appraisal, broker opinion, offer, or verified market value. The tiers are not additive.
            No paying customers, verified ARR, government contract, SOC 2 report, or independent cost audit is claimed.
            The public submission&apos;s measured claims remain the benchmark, tests, and live site.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 mt-5">
          <a
            className="btn btn-primary"
            href={`${basePath}/research/valoraiplus_usd_certifications_table.json`}
            download
          >
            Download the planning JSON ↗
          </a>
          <Link className="btn" href="/research">Research integrity</Link>
          <a
            className="btn"
            href="https://github.com/donadams1969/valoraiplus-contextcon"
            target="_blank"
            rel="noreferrer"
          >
            Repository ↗
          </a>
        </div>
      </section>

      <section className="mt-5 surface-strong p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="kicker">Valuation tiers</div>
            <h2 className="text-xl md:text-2xl font-bold tracking-tight mt-1">Three planning ranges, three evidence gaps</h2>
          </div>
          <span className="badge badge-gray">Not additive</span>
        </div>
        <div className="overflow-x-auto mt-4">
          <table className="w-full text-sm" style={{ borderCollapse: "collapse", minWidth: 760 }}>
            <thead>
              <tr className="text-left muted">
                <th className="py-2 pr-4" style={{ borderBottom: "1px solid var(--line)" }}>Tier</th>
                <th className="py-2 pr-4" style={{ borderBottom: "1px solid var(--line)" }}>Planning range</th>
                <th className="py-2 pr-4" style={{ borderBottom: "1px solid var(--line)" }}>Status</th>
                <th className="py-2" style={{ borderBottom: "1px solid var(--line)" }}>Assumptions and exclusions</th>
              </tr>
            </thead>
            <tbody>
              {data.valuation_tiers_table.map((tier) => (
                <tr key={tier.tier}>
                  <td className="py-3 pr-4 align-top font-semibold" style={{ borderBottom: "1px solid var(--line)" }}>{tier.label}</td>
                  <td className="py-3 pr-4 align-top whitespace-nowrap" style={{ borderBottom: "1px solid var(--line)", color: "var(--ink)" }}>{range(tier)}</td>
                  <td className="py-3 pr-4 align-top" style={{ borderBottom: "1px solid var(--line)" }}>
                    <span className={`badge ${statusBadge(tier.status)}`}>{tier.status.replaceAll("_", " ")}</span>
                  </td>
                  <td className="py-3 align-top muted" style={{ borderBottom: "1px solid var(--line)" }}>
                    <p>{tier.what_it_assumes}</p>
                    <p className="mt-1"><strong style={{ color: "var(--ink)" }}>Excludes:</strong> {tier.what_it_excludes}</p>
                    <p className="mt-1 text-xs">{tier.certification}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-5 surface p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="kicker">Component replacement cost</div>
            <h2 className="text-xl md:text-2xl font-bold tracking-tight mt-1">Bottom-up hours × blended rates</h2>
          </div>
          <span className="badge badge-blue">{usd.format(costs.total.low_usd)} – {usd.format(costs.total.high_usd)}</span>
        </div>
        <div className="overflow-x-auto mt-4">
          <table className="w-full text-sm" style={{ borderCollapse: "collapse", minWidth: 820 }}>
            <thead>
              <tr className="text-left muted">
                <th className="py-2 pr-4" style={{ borderBottom: "1px solid var(--line)" }}>Component</th>
                <th className="py-2 pr-4" style={{ borderBottom: "1px solid var(--line)" }}>Low basis</th>
                <th className="py-2 pr-4" style={{ borderBottom: "1px solid var(--line)" }}>Low cost</th>
                <th className="py-2 pr-4" style={{ borderBottom: "1px solid var(--line)" }}>High basis</th>
                <th className="py-2" style={{ borderBottom: "1px solid var(--line)" }}>High cost</th>
              </tr>
            </thead>
            <tbody>
              {costs.line_items.map((item) => (
                <tr key={item.component}>
                  <td className="py-3 pr-4 align-top" style={{ borderBottom: "1px solid var(--line)" }}>
                    <span className="font-semibold" style={{ color: "var(--ink)" }}>{item.component}</span>
                    <p className="text-xs muted mt-1">{item.basis}</p>
                  </td>
                  <td className="py-3 pr-4 align-top whitespace-nowrap muted" style={{ borderBottom: "1px solid var(--line)" }}>{item.low_hours} h × {usd.format(item.low_rate_usd)}</td>
                  <td className="py-3 pr-4 align-top whitespace-nowrap" style={{ borderBottom: "1px solid var(--line)", color: "var(--ink)" }}>{usd.format(item.low_cost_usd)}</td>
                  <td className="py-3 pr-4 align-top whitespace-nowrap muted" style={{ borderBottom: "1px solid var(--line)" }}>{item.high_hours} h × {usd.format(item.high_rate_usd)}</td>
                  <td className="py-3 align-top whitespace-nowrap" style={{ borderBottom: "1px solid var(--line)", color: "var(--ink)" }}>{usd.format(item.high_cost_usd)}</td>
                </tr>
              ))}
              <tr>
                <td className="py-3 pr-4 font-bold" style={{ borderTop: "2px solid var(--line)" }}>Total</td>
                <td className="py-3 pr-4 whitespace-nowrap muted" style={{ borderTop: "2px solid var(--line)" }}>{costs.total.low_hours} h</td>
                <td className="py-3 pr-4 whitespace-nowrap font-bold" style={{ borderTop: "2px solid var(--line)", color: "var(--ink)" }}>{usd.format(costs.total.low_usd)}</td>
                <td className="py-3 pr-4 whitespace-nowrap muted" style={{ borderTop: "2px solid var(--line)" }}>{costs.total.high_hours} h</td>
                <td className="py-3 whitespace-nowrap font-bold" style={{ borderTop: "2px solid var(--line)", color: "var(--ink)" }}>{usd.format(costs.total.high_usd)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-sm muted mt-3 leading-relaxed">{costs.method}</p>
      </section>

      <section className="mt-5 surface p-5 md:p-6">
        <div className="kicker">Milestone unlock table</div>
        <h2 className="text-xl md:text-2xl font-bold tracking-tight mt-1">What would have to be true to move up a tier</h2>
        <div className="overflow-x-auto mt-4">
          <table className="w-full text-sm" style={{ borderCollapse: "collapse", minWidth: 860 }}>
            <thead>
              <tr className="text-left muted">
                <th className="py-2 pr-4" style={{ borderBottom: "1px solid var(--line)" }}>Milestone</th>
                <th className="py-2 pr-4" style={{ borderBottom: "1px solid var(--line)" }}>Status</th>
                <th className="py-2 pr-4" style={{ borderBottom: "1px solid var(--line)" }}>Valuation effect</th>
                <th className="py-2" style={{ borderBottom: "1px solid var(--line)" }}>Evidence needed / current</th>
              </tr>
            </thead>
            <tbody>
              {data.milestone_unlock_table.map((m) => (
                <tr key={m.milestone}>
                  <td className="py-3 pr-4 align-top font-semibold" style={{ borderBottom: "1px solid var(--line)" }}>{m.milestone}</td>
                  <td className="py-3 pr-4 align-top" style={{ borderBottom: "1px solid var(--line)" }}>
                    <span className={`badge ${statusBadge(m.status)}`}>{m.status.replaceAll("_", " ")}</span>
                  </td>
                  <td className="py-3 pr-4 align-top muted" style={{ borderBottom: "1px solid var(--line)" }}>{m.valuation_effect}</td>
                  <td className="py-3 align-top muted" style={{ borderBottom: "1px solid var(--line)" }}>
                    <p>{m.evidence_needed}</p>
                    <p className="text-xs mt-1"><strong style={{ color: "var(--ink)" }}>Current:</strong> {m.current_evidence}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid md:grid-cols-2 gap-4 mt-5">
        <div className="surface p-5">
          <div className="kicker">Value drivers</div>
          <h2 className="text-lg font-bold tracking-tight mt-1">Qualitative, not certified</h2>
          <div className="mt-3 space-y-4">
            {data.value_drivers.map((v) => (
              <div key={v.driver}>
                <h3 className="text-sm font-semibold" style={{ color: "var(--ink)" }}>{v.driver}</h3>
                <p className="text-sm muted mt-1">{v.why_it_may_matter}</p>
                <p className="text-xs muted mt-1"><strong style={{ color: "var(--ink)" }}>Current evidence:</strong> {v.current_evidence}</p>
                <p className="text-xs muted mt-1"><strong style={{ color: "var(--ink)" }}>Limitation:</strong> {v.limitation}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="surface p-5">
          <div className="kicker">Valuation discounts</div>
          <h2 className="text-lg font-bold tracking-tight mt-1">What holds the range down</h2>
          <div className="mt-3 space-y-4">
            {data.valuation_discounts.map((d) => (
              <div key={d.discount}>
                <h3 className="text-sm font-semibold" style={{ color: "var(--ink)" }}>{d.discount}</h3>
                <p className="text-sm muted mt-1">{d.effect}</p>
                <p className="text-xs muted mt-1"><strong style={{ color: "var(--ink)" }}>Current:</strong> {d.current_state}</p>
                <p className="text-xs muted mt-1"><strong style={{ color: "var(--ink)" }}>What changes it:</strong> {d.what_would_change_it}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-5">
        <JsonDownloadPanel
          json={json}
          filename="valoraiplus_usd_certifications_table.json"
          title="Structured USD certification table"
          description="Every tier, component line item, value driver, discount, and milestone in one JSON file. Planning estimates only."
        />
      </section>

      <section className="mt-5 surface p-5">
        <div className="kicker">Method and limits</div>
        <div className="grid md:grid-cols-3 gap-4 mt-3 text-sm muted">
          <p>
            <strong style={{ color: "var(--ink)" }}>Bottom-up, not invoiced.</strong> The component table multiplies
            stated hours by blended hourly rates. It is a replacement-cost model, not a record of money actually spent
            and not an audited financial statement.
          </p>
          <p>
            <strong style={{ color: "var(--ink)" }}>Tiers are alternatives.</strong> The build-equivalent, pre-revenue,
            and commercial-ready ranges describe different stages. They are not added together, and the high end of one
            does not imply the low end of another.
          </p>
          <p>
            <strong style={{ color: "var(--ink)" }}>Milestone multiples are heuristics.</strong> The 3x–5x pilot/LOI
            re-rate and 5x–10x ARR multiple are planning assumptions, not measured market multiples. No ARR, LOI, or
            customer contract is claimed.
          </p>
        </div>
        <p className="text-sm muted mt-3 leading-relaxed">
          Generated {data.generated_at} · Schema {data.schema_version} · Subject: {data.subject.name} · Stage:{" "}
          {data.subject.stage}. The JSON disclaimer is part of the artifact and should travel with any excerpt.
        </p>
      </section>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/" className="btn">← Decision feed</Link>
        <Link href="/research" className="btn">Research integrity</Link>
        <a className="btn" href="https://github.com/donadams1969/valoraiplus-contextcon" target="_blank" rel="noreferrer">Repository ↗</a>
      </div>
    </div>
  );
}

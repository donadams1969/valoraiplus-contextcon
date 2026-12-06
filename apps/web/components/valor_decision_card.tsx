import Link from "next/link";
import type { DecisionSummary } from "@valoraiplus/core";
import { MerkleBadge, StatusBadge, VerdictBadge } from "./valor_badges";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function DecisionCard({ decision, index }: { decision: DecisionSummary; index: number }) {
  return (
    <Link href={`/decision/${decision.id}`} className="decision-row group" aria-label={`Open ${decision.scenarioId}: ${decision.title}`}>
      <div className="flex items-center gap-2">
        <span className="mono text-[11px] faint">{String(index + 1).padStart(2, "0")}</span>
        <VerdictBadge verdict={decision.verdict} />
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="mono text-[11px] muted">{decision.scenarioId}</span>
          <StatusBadge status={decision.status} />
          {decision.resumedFrom ? <span className="badge badge-blue">Agent 1 skipped</span> : null}
        </div>
        <div className="font-semibold text-[15px] mt-1 truncate group-hover:text-white">{decision.title}</div>
        <div className="text-xs muted mt-0.5">{decision.vendorName} · {decision.category}</div>
      </div>
      <div className="optional text-right">
        <div className="text-sm font-semibold">{usd.format(decision.amountUsd)}</div>
        <div className="text-[11px] faint">request</div>
      </div>
      <div className="optional text-right">
        <div className="text-sm font-semibold">{decision.tokensTotal.toLocaleString()}</div>
        <div className="text-[11px] faint">context tokens</div>
      </div>
      <div className="flex flex-col items-end gap-1">
        <MerkleBadge state={decision.merkleVerified ? "verified" : "unknown"} />
        <span className="hash text-[10px] faint">{decision.merkleRoot.slice(0, 10)}…</span>
      </div>
    </Link>
  );
}

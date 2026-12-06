import type { DecisionStatus, Verdict } from "@valoraiplus/core";

export function VerdictBadge({ verdict, size = "sm" }: { verdict: Verdict; size?: "sm" | "lg" }) {
  return (
    <span className={`verdict verdict-${verdict} ${size === "lg" ? "text-4xl md:text-5xl" : "text-sm"}`}>
      {verdict}
    </span>
  );
}

export function StatusBadge({ status }: { status: DecisionStatus }) {
  const copy = {
    completed: { label: "Completed", className: "badge-gray" },
    resumed: { label: "Resumed from checkpoint", className: "badge-blue" },
    failed: { label: "Paused — resumable", className: "badge-amber" },
  }[status];
  return <span className={`badge ${copy.className}`}>{copy.label}</span>;
}

export function MerkleBadge({ state }: { state: "verified" | "tampered" | "checking" | "unknown" }) {
  const copy = {
    verified: { label: "Verified", className: "badge-green" },
    tampered: { label: "Tamper detected", className: "badge-red" },
    checking: { label: "Checking…", className: "badge-gray" },
    unknown: { label: "Not checked", className: "badge-gray" },
  }[state];
  return (
    <span className={`badge ${copy.className}`}>
      <span className="badge-dot" />
      {copy.label}
    </span>
  );
}

export function RuleChips({ ids }: { ids: string[] }) {
  if (ids.length === 0) return <span className="faint text-xs">No rule citations</span>;
  return (
    <span className="flex flex-wrap gap-1.5">
      {ids.map((id) => (
        <span className="chip" key={id}>{id}</span>
      ))}
    </span>
  );
}

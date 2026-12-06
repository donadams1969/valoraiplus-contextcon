import type { DecisionRecord } from "@valoraiplus/core";

function pct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function riskColor(value: number): string {
  if (value >= 0.66) return "var(--red)";
  if (value >= 0.33) return "var(--amber)";
  return "var(--emerald)";
}

export function FlowPanel({ decision }: { decision: DecisionRecord }) {
  const flow = decision.flow;
  const solver = decision.gate.solver;
  const coder = decision.coder;
  const satisfied = solver ? solver.constraints.filter((constraint) => constraint.satisfied).length : 0;
  const total = solver?.constraints.length ?? 0;
  const risk = decision.gate.riskIndex ?? solver?.riskIndex ?? 0;

  return (
    <section aria-labelledby="flow-title" className="surface-strong p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="kicker">ValorIntellitreeFlow</div>
          <h2 id="flow-title" className="text-xl font-bold tracking-tight">Context flow, solver, and compiler evidence</h2>
          <p className="text-xs muted mt-1">
            Advection, pressure, and viscosity are measured per agent. The solver re-derives the policy constraints; the compiler re-checks the gate. All three panels read the sealed trace.
          </p>
        </div>
        <span className="badge badge-gray">Navier–Stokes telemetry</span>
      </div>

      <div className="grid sm:grid-cols-4 gap-2 mt-4">
        {[
          ["Context velocity", flow ? `${Math.round(flow.averageVelocity).toLocaleString()} tok/s` : "—"],
          ["Token pressure", flow ? pct(flow.averagePressure) : "—"],
          ["Retrieval viscosity", flow ? pct(flow.averageViscosity) : "—"],
          ["Flow-pruned tokens", flow ? flow.prunedTokens.toLocaleString() : "—"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-lg border hairline p-2.5">
            <div className="text-[9.5px] uppercase tracking-[0.14em] faint">{label}</div>
            <div className="mono text-sm mt-1">{value}</div>
          </div>
        ))}
      </div>

      <div className="grid md:grid-cols-3 gap-2 mt-3">
        {(flow?.vectors ?? []).map((vector) => (
          <div key={`${vector.agent}-${vector.stage}`} className="rounded-lg border hairline p-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold">{vector.agent}</span>
              <span className="mono text-[10px] faint">{vector.stage}</span>
            </div>
            <div className="flex justify-between text-[10px] muted mt-1">
              <span>{Math.round(vector.contextVelocity).toLocaleString()} tok/s</span>
              <span>{pct(vector.tokenPressure)} pressure</span>
              <span>{pct(vector.retrievalViscosity)} viscosity</span>
            </div>
          </div>
        ))}
        {!flow || flow.vectors.length === 0 ? <p className="text-xs faint">No flow vectors on this record.</p> : null}
      </div>

      <div className="grid lg:grid-cols-2 gap-4 mt-5">
        <div className="rounded-lg border hairline p-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Millennium solver</h3>
            <span className={`badge ${solver?.consistent ? "badge-green" : "badge-red"}`}>
              {solver ? (solver.consistent ? "consistent" : "contradiction") : "not run"}
            </span>
          </div>
          <p className="text-[11px] muted mt-1">
            {solver
              ? `${satisfied}/${total} mandatory constraints satisfied · ${solver.contradictions.length} contradiction(s) · solved in ${solver.solvedInMs} ms.`
              : "The solver result is not present on this record."}
          </p>
          <div className="mt-2">
            <div className="flex items-center justify-between text-[10px] faint">
              <span>Spectral risk index</span>
              <span className="mono">{risk.toFixed(2)}</span>
            </div>
            <div className="bench-bar mt-1">
              <span style={{ width: `${Math.min(100, risk * 100)}%`, background: riskColor(risk) }} />
            </div>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 mono text-[10px] faint">
            <span>graph {solver?.graphNodes ?? 0} nodes / {solver?.graphEdges ?? 0} edges</span>
            <span>spectral radius {solver?.spectralRadius ?? 0}</span>
          </div>
        </div>

        <div className="rounded-lg border hairline p-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">ValorAiCoder++</h3>
            <span className={`badge ${coder && coder.discrepancies.length === 0 ? "badge-green" : "badge-amber"}`}>
              {coder ? `${coder.compiledPolicies} policies compiled` : "not compiled"}
            </span>
          </div>
          <p className="text-[11px] muted mt-1">
            {coder
              ? `${coder.queryOptimization} Policy hash ${coder.policyHash.slice(0, 16)}…`
              : "No compiler report on this record."}
          </p>
          {coder && coder.queryPlan.length > 0 ? (
            <details className="mt-2">
              <summary className="text-[11px] font-semibold" style={{ color: "var(--blue)" }}>Index-aware query plan ↓</summary>
              <ul className="mt-1 space-y-1 mono text-[10px] muted">
                {coder.queryPlan.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </details>
          ) : null}
          {coder?.discrepancies.length ? (
            <ul className="mt-2 text-[10.5px]" style={{ color: "var(--amber)" }}>
              {coder.discrepancies.map((line) => <li key={line}>{line}</li>)}
            </ul>
          ) : null}
          {coder?.selfHealing ? (
            <div className="mt-3 border-t hairline pt-2">
              <div className="flex items-center gap-2">
                <span className="badge badge-blue">{coder.selfHealing.status}</span>
                <span className="mono text-[10px] faint">{coder.selfHealing.patchMemoryId}</span>
              </div>
              <p className="text-[11px] muted mt-1 leading-relaxed">{coder.selfHealing.patch}</p>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

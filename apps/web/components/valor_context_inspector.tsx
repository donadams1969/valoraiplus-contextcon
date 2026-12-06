import { findRule, type DecisionRecord } from "@valoraiplus/core";

export function ContextInspector({ decision }: { decision: DecisionRecord }) {
  const { gate, retrievedRules, retrievedMemories } = decision;
  return (
    <section aria-labelledby="context-title" className="space-y-4">
      <div>
        <div className="kicker">Meko context</div>
        <h2 id="context-title" className="text-xl font-bold tracking-tight">The evidence the agents retrieved</h2>
        <p className="text-xs muted mt-1">
          Retrieval is scoped by datapack and agent. Policy rules come from the knowledge base; memories come from collective compliance memory. IDs are shown so a reviewer can reopen them in Meko.
        </p>
      </div>

      <div className="surface-strong p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Retrieved policy rules</h3>
          <span className="badge badge-blue">{retrievedRules.length} rules</span>
        </div>
        <div className="mt-3 space-y-2">
          {retrievedRules.map((rule) => (
            <div key={rule.id} className="border-t hairline pt-2 first:border-0 first:pt-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="chip">{rule.id}</span>
                  <span className="text-xs font-semibold">{findRule(rule.id)?.title ?? rule.source}</span>
                </div>
                {typeof rule.score === "number" ? <span className="mono text-[10px] faint">score {rule.score.toFixed(3)}</span> : null}
              </div>
              <p className="text-[11.5px] muted mt-1 leading-relaxed line-clamp-3">{rule.text}</p>
            </div>
          ))}
          {retrievedRules.length === 0 ? <p className="text-xs faint">No rules retrieved.</p> : null}
        </div>
      </div>

      <div className="surface-strong p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Collective memories</h3>
          <span className="badge badge-amber">{retrievedMemories.length} memories</span>
        </div>
        <div className="mt-3 space-y-2">
          {retrievedMemories.slice(0, 8).map((memory) => (
            <div key={memory.id} className="border-t hairline pt-2 first:border-0 first:pt-0">
              <div className="flex items-center justify-between gap-2">
                <span className="mono text-[10px] faint">{memory.id}</span>
                <span className="chip">{String(memory.metadata?.kind ?? "memory")}</span>
              </div>
              <p className="text-[11.5px] muted mt-1 leading-relaxed">{memory.text}</p>
            </div>
          ))}
          {retrievedMemories.length > 8 ? <p className="text-[11px] faint">+ {retrievedMemories.length - 8} more memory items</p> : null}
          {retrievedMemories.length === 0 ? <p className="text-xs faint">No memories retrieved.</p> : null}
        </div>
      </div>

      <div className="surface-strong p-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold">Gate findings</h3>
          <span className={`badge ${gate.verdict === "APPROVE" ? "badge-green" : gate.verdict === "REJECT" ? "badge-red" : "badge-amber"}`}>
            {gate.findings.length} checks
          </span>
        </div>
        <p className="text-xs muted mt-2">{gate.summary}</p>
        <ul className="mt-3 space-y-2">
          {gate.findings.map((finding) => (
            <li key={`${finding.ruleId}-${finding.status}`} className="flex items-start gap-2.5 border-t hairline pt-2 first:border-0 first:pt-0">
              <span className={`badge ${finding.status === "pass" ? "badge-green" : finding.status === "fail" ? "badge-red" : "badge-amber"}`} style={{ minWidth: "3.6rem", justifyContent: "center" }}>
                {finding.status}
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <span className="chip">{finding.ruleId}</span>
                  <span className="text-[11.5px] font-semibold">{finding.ruleTitle}</span>
                </div>
                <p className="text-[11px] muted mt-0.5 leading-relaxed">{finding.detail}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="detail-row mt-3">
          <span className="faint">Required approval</span>
          <span className="font-semibold">{gate.requiredApprovalTier} · {gate.requiredSignatory}</span>
        </div>
        <div className="detail-row">
          <span className="faint">Precedent memory</span>
          <span className="mono text-[11px]">{gate.precedentMemoryId ?? "none"}{gate.precedentScenarioId ? ` (${gate.precedentScenarioId})` : ""}</span>
        </div>
      </div>
    </section>
  );
}

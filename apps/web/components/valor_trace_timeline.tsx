import type { AgentTurn, DecisionRecord, TraceEvent } from "@valoraiplus/core";

const actorLabel: Record<TraceEvent["actor"], string> = {
  agent: "Agent",
  meko: "Meko",
  postgres: "PostgreSQL",
  gate: "Gate",
};

const agentAccent: Record<AgentTurn["agent"], string> = {
  intake: "var(--blue)",
  compliance: "var(--amber)",
  decision: "var(--emerald)",
};

function EventRow({ event }: { event: TraceEvent }) {
  return (
    <li className="flex items-start gap-2.5 py-1.5">
      <span className={`timeline-dot actor-${event.actor}`} style={{ position: "static", flex: "none", marginTop: 2 }} aria-hidden="true" />
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-[11px] font-bold" style={{ color: `var(--${event.actor === "postgres" ? "emerald" : event.actor === "meko" ? "violet" : event.actor === "gate" ? "amber" : "blue"})` }}>
            {actorLabel[event.actor]}
          </span>
          <span className="text-[12.5px] font-medium">{event.label}</span>
          {typeof event.durationMs === "number" ? <span className="mono text-[10px] faint">{Math.round(event.durationMs)} ms</span> : null}
        </div>
        <p className="text-[11.5px] muted mt-0.5 leading-relaxed">{event.detail}</p>
      </div>
    </li>
  );
}

function TurnCard({ turn, skipped = false }: { turn: AgentTurn; skipped?: boolean }) {
  return (
    <article className="turn-card" style={{ borderColor: skipped ? "rgba(114,183,255,0.35)" : undefined }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="badge badge-gray mono" style={{ color: agentAccent[turn.agent], borderColor: `${agentAccent[turn.agent]}55` }}>
            {turn.agent === "intake" ? "01" : turn.agent === "compliance" ? "02" : "03"}
          </span>
          <h3 className="text-sm font-bold">{turn.label}</h3>
          {skipped ? <span className="badge badge-blue">Skipped on resume</span> : null}
        </div>
        <div className="flex items-center gap-3 mono text-[10.5px] faint">
          <span>{turn.latencyMs} ms</span>
          <span>{turn.contextTokens.toLocaleString()} tok</span>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-3 mt-3">
        <div>
          <div className="kicker mb-1">Input</div>
          <p className="text-[12px] muted leading-relaxed">{turn.inputSummary}</p>
        </div>
        <div>
          <div className="kicker mb-1">Output</div>
          <p className="text-[12px] leading-relaxed">{turn.outputSummary}</p>
        </div>
      </div>

      <p className="text-[12px] muted leading-relaxed mt-3 border-t hairline pt-3">{turn.reasoning}</p>

      <details className="mt-2">
        <summary className="text-[11px] font-semibold" style={{ color: agentAccent[turn.agent] }}>
          Tool calls and evidence ({turn.toolCalls.length}) ↓
        </summary>
        <ul className="mt-1.5">
          {turn.toolCalls.map((event) => <EventRow key={event.id} event={event} />)}
        </ul>
      </details>

      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 mono text-[10px] faint">
        {turn.retrievedMemoryIds.length > 0 ? <span>memory ids: {turn.retrievedMemoryIds.join(", ")}</span> : null}
        {turn.retrievedRuleIds.length > 0 ? <span>rule ids: {turn.retrievedRuleIds.join(", ")}</span> : null}
        {turn.writtenMemoryIds.length > 0 ? <span>writes: {turn.writtenMemoryIds.join(", ")}</span> : null}
      </div>
    </article>
  );
}

export function TraceTimeline({ decision }: { decision: DecisionRecord }) {
  const [intake, ...rest] = decision.turns;
  return (
    <section aria-labelledby="trace-title">
      <div className="flex items-end justify-between gap-3 mb-4">
        <div>
          <div className="kicker">Execution trace</div>
          <h2 id="trace-title" className="text-xl font-bold tracking-tight">What each agent actually did</h2>
        </div>
        <span className="badge badge-gray">{decision.turns.length} agent turns</span>
      </div>

      {decision.resumedFrom ? (
        <div className="surface p-3 mb-4 flex items-start gap-3" style={{ borderColor: "rgba(114,183,255,0.3)" }}>
          <span className="badge badge-blue">Checkpoint</span>
          <p className="text-xs muted leading-relaxed">
            This workflow failed at Agent 2 after retrieval, then resumed from <span className="mono">{decision.resumedFrom}</span>.
            Agent 1 was <strong>not re-run</strong>; its persisted turn and memories are reused below. This is the POL-7.2 behavior.
          </p>
        </div>
      ) : null}

      <div className="timeline">
        <div className="timeline-item">
          <span className="timeline-dot actor-agent" aria-hidden="true" />
          {intake ? <TurnCard turn={intake} skipped={Boolean(decision.resumedFrom)} /> : null}
        </div>
        {rest.map((turn) => (
          <div className="timeline-item mt-3" key={`${turn.agent}-${turn.startedAt}`}>
            <span className={`timeline-dot actor-${turn.agent === "compliance" ? "gate" : "agent"}`} aria-hidden="true" />
            <TurnCard turn={turn} />
          </div>
        ))}
      </div>
    </section>
  );
}

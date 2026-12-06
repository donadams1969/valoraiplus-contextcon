/**
 * `pnpm scenarios` — run every scenario in order, then resume VAP-012 from its
 * Agent 1 checkpoint. Completed scenarios are not re-run, so the command is safe
 * to repeat after `pnpm setup`.
 */

import {
  ValorDb,
  ValorPipeline,
  createMekoClient,
  loadMekoConfig,
  loadPipelineConfig,
  verifyTraceIntegrity,
  type DecisionRecord,
  type IntegritySources,
  type VerificationResult,
} from "@valoraiplus/core";
import { loadEnv } from "./valoraiplus_env.js";
import { loadScenarioFile } from "./valoraiplus_seed.js";

function sources(db: ValorDb, meko: ReturnType<typeof createMekoClient>): IntegritySources {
  return {
    getLeaves: (id) => db.getLeaves(id),
    getManifest: (id) => db.getManifest(id),
    getMekoConversation: (conversationId, datapackId) => meko.getConversation(datapackId, conversationId),
    getConversationDatapack: (id) => db.getDecisionDatapack(id),
  };
}

async function main(): Promise<void> {
  loadEnv();
  const meko = createMekoClient(loadMekoConfig());
  const health = await meko.health();
  if (!health.ok) throw new Error(`Meko is not reachable at ${loadMekoConfig().baseUrl}; start it with \`meko serve\`.`);

  const db = new ValorDb();
  const file = loadScenarioFile();
  const pipeline = new ValorPipeline(db, meko, loadPipelineConfig());
  const results: Array<{ decision: DecisionRecord; verification: VerificationResult | null }> = [];

  try {
    await db.migrate();
    for (const scenario of file.scenarios) {
      let decision = await db.getDecision(`dec_${scenario.scenarioId}`);
      if (!decision) {
        decision = await pipeline.runScenario(scenario, { simulateFailure: false });
      } else if (decision.status === "failed") {
        decision = await pipeline.resumeScenario(decision.id);
      }
      let verification: VerificationResult | null = null;
      if (decision.status !== "failed") {
        verification = await verifyTraceIntegrity(decision.id, sources(db, meko), { mode: meko.mode });
      }
      results.push({ decision, verification });
      const expected = scenario.expectedVerdict;
      const match = decision.verdict === expected ? "expected" : `EXPECTED ${expected}`;
      console.log(
        `${decision.scenarioId}  ${decision.verdict.padEnd(8)}  ${match.padEnd(12)}  ${decision.status.padEnd(9)}  ${decision.tokensTotal} tokens  ${verification?.verified ? "verified" : "unverified"}`,
      );
    }

    const failedVerification = results.filter((item) => item.verification && !item.verification.verified);
    const correct = results.filter((item) => item.decision.verdict === file.scenarios.find((s) => s.scenarioId === item.decision.scenarioId)?.expectedVerdict);
    console.log(
      `\n${correct.length}/${results.length} verdicts match the expected outcome; ${results.length - failedVerification.length}/${results.length} traces verified.`,
    );
    if (failedVerification.length > 0) process.exitCode = 1;

    const benchmark = await db.getMeta("benchmark");
    const snapshot = await db.exportSnapshot(benchmark);
    const { mkdirSync, writeFileSync } = await import("node:fs");
    mkdirSync(new URL("../../../apps/web/data", import.meta.url), { recursive: true });
    writeFileSync(new URL("../../../apps/web/data/snapshot.json", import.meta.url), JSON.stringify(snapshot, null, 2));
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

/**
 * `pnpm setup` — one command from a clean checkout to a runnable judge demo.
 *
 * Steps: create .env, verify Meko, migrate PostgreSQL, seed vendors/requests,
 * create the three Meko datapacks, upload and index the policy KB, seed collective
 * memory, run scenarios VAP-001..VAP-011, run VAP-012 until Agent 2 times out
 * and leave its checkpoint paused, benchmark, then export the web snapshot.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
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
import { ensureEnvFile, loadEnv, ROOT } from "./valoraiplus_env.js";
import { loadScenarioFile, seedMeko, seedStructuredData } from "./valoraiplus_seed.js";
import { runBenchmark } from "./valoraiplus_benchmark.js";

const force = process.argv.includes("--force");

function integritySources(db: ValorDb, meko: ReturnType<typeof createMekoClient>): IntegritySources {
  return {
    getLeaves: (decisionId) => db.getLeaves(decisionId),
    getManifest: (decisionId) => db.getManifest(decisionId),
    getMekoConversation: (conversationId, datapackId) => meko.getConversation(datapackId, conversationId),
    getConversationDatapack: (decisionId) => db.getDecisionDatapack(decisionId),
  };
}

async function verifyAll(
  db: ValorDb,
  meko: ReturnType<typeof createMekoClient>,
  decisions: DecisionRecord[],
): Promise<VerificationResult[]> {
  const sources = integritySources(db, meko);
  const results: VerificationResult[] = [];
  for (const decision of decisions) {
    if (decision.status === "failed") continue;
    results.push(await verifyTraceIntegrity(decision.id, sources, { mode: meko.mode }));
  }
  return results;
}

function printDecision(decision: DecisionRecord): void {
  const mark = decision.status === "failed" ? "PAUSED" : decision.verdict.padEnd(8);
  console.log(
    `  ${decision.scenarioId}  ${mark}  ${decision.vendorName.padEnd(26)} $${String(decision.amountUsd).padStart(9)}  root ${decision.merkleRoot.slice(0, 12)}…`,
  );
}

async function main(): Promise<void> {
  const envFile = ensureEnvFile();
  if (envFile.created) console.log(`Created ${envFile.path} with a fresh Ed25519 signing seed.`);
  loadEnv();

  const pipelineConfig = loadPipelineConfig();
  if (!pipelineConfig.signingSeed || pipelineConfig.signingSeed.length < 32) {
    throw new Error("VALOR_SIGNING_SEED is missing or too short. Run `pnpm setup` again after checking .env.");
  }

  const mekoConfig = loadMekoConfig();
  const meko = createMekoClient(mekoConfig);
  const health = await meko.health();
  if (!health.ok) {
    console.error(
      [
        "",
        "Meko is not reachable.",
        `  Expected: ${mekoConfig.baseUrl}/healthz`,
        "",
        "Start the local server in another terminal:",
        "  meko serve",
        "",
        "Or run the fully labelled mock mode:",
        "  MOCK_MEKO=true pnpm setup",
        "",
      ].join("\n"),
    );
    process.exitCode = 1;
    return;
  }
  console.log(`Meko ${health.version ?? "unknown"} reachable at ${mekoConfig.baseUrl} (${health.mode} mode).`);

  const db = new ValorDb();
  const file = loadScenarioFile();
  const pipeline = new ValorPipeline(db, meko, pipelineConfig);

  try {
    await db.migrate();
    if (force) {
      console.log("Resetting structured tables and Meko conversations/memories…");
      await db.reset();
    }
    await seedStructuredData(db, file);
    console.log(`Seeded ${file.vendors.length} vendors and ${file.scenarios.length} requests.`);

    const seeded = await seedMeko(pipeline, meko, db, file, { force });
    console.log(
      `Meko datapacks ready: intake=${seeded.intakeDatapackId} compliance=${seeded.complianceDatapackId} coder=${seeded.coderDatapackId}; policy KB indexed ${seeded.chunks} chunks.`,
    );

    console.log("\nRunning the 12-scenario pipeline (VAP-012 is left paused for the resume demo):\n");
    const completed: DecisionRecord[] = [];
    for (const scenario of file.scenarios) {
      const existing = await db.getDecision(`dec_${scenario.scenarioId}`);
      if (existing && existing.status !== "failed") {
        completed.push(existing);
        printDecision(existing);
        continue;
      }
      if (scenario.scenarioId === "VAP-012" && scenario.simulateFailure) {
        const failed = await pipeline.runScenario(scenario, { simulateFailure: true });
        console.log(
          `  ${scenario.scenarioId}  PAUSED    ${failed.vendorName.padEnd(26)} $${String(failed.amountUsd).padStart(9)}  Agent 2 timed out; checkpoint wf_${scenario.scenarioId} is resumable.`,
        );
        continue;
      }
      const record = await pipeline.runScenario(scenario);
      completed.push(record);
      printDecision(record);
    }

    const verification = await verifyAll(db, meko, completed);
    const verified = verification.filter((result) => result.verified).length;
    console.log(`\nLive integrity checks: ${verified}/${verification.length} verified against Meko + PostgreSQL.`);
    if (verified !== verification.length) {
      console.error("One or more traces failed verification. Inspect output/setup-report.json.");
    }

    console.log("\nBenchmarking baseline vs Meko context (10 runs × 12 scenarios)…");
    const benchmark = await runBenchmark(db, meko, file, { runs: 10, writeReadme: true });
    await db.setMeta("benchmark", benchmark);
    await db.setMeta("verification", verification);

    const outputDir = resolve(ROOT, "output");
    mkdirSync(outputDir, { recursive: true });
    writeFileSync(
      resolve(outputDir, "setup-report.json"),
      JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          mode: meko.mode,
          datapacks: seeded,
          decisions: completed,
          verification,
          benchmark,
        },
        null,
        2,
      ),
    );

    const snapshot = await db.exportSnapshot(benchmark);
    const webDataDir = resolve(ROOT, "apps/web/data");
    mkdirSync(webDataDir, { recursive: true });
    writeFileSync(resolve(webDataDir, "snapshot.json"), JSON.stringify(snapshot, null, 2));

    console.log("\nSetup complete.");
    console.log("  Judge demo:  pnpm dev  →  http://localhost:3000");
    console.log("  Paused case: dec_VAP-012 (use Resume in the UI, or `pnpm scenarios`)");
    console.log(`  Report:      ${resolve(outputDir, "setup-report.json")}`);
    if (meko.mode === "mock") {
      console.log("\nMOCK MODE — every number in this run came from the in-memory mock, not real Meko.");
    }
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

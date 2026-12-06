/**
 * Demo helper: re-run VAP-012 until Agent 2 times out so the resume flow can be
 * recorded. Not part of the normal setup path.
 */
import { readFileSync } from "node:fs";
import { SCENARIOS_PATH } from "@valoraiplus/data";
import {
  ValorDb,
  ValorPipeline,
  createMekoClient,
  loadMekoConfig,
  loadPipelineConfig,
  type ScenarioFile,
} from "@valoraiplus/core";
import { loadEnv } from "./valoraiplus_env.js";

async function main(): Promise<void> {
  loadEnv();
  const file = JSON.parse(readFileSync(SCENARIOS_PATH, "utf8")) as ScenarioFile;
  const scenario = file.scenarios.find((entry) => entry.scenarioId === "VAP-012");
  if (!scenario) throw new Error("VAP-012 not found");

  const db = new ValorDb();
  const meko = createMekoClient(loadMekoConfig());
  try {
    const pipeline = new ValorPipeline(db, meko, loadPipelineConfig());
    const record = await pipeline.runScenario(scenario, { simulateFailure: true });
    console.log(`${record.id} ${record.status} ${record.verdict} ${record.failure?.code ?? "no-failure"}`);
  } finally {
    await db.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
